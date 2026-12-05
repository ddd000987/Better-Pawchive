import { describe, expect, it } from 'vitest'
import {
  buildInnerSlices,
  buildOuterCells,
  DEAD_ZONE,
  hitTest,
  INNER_OUTER,
  menuExtent,
  OUTER_OUTER,
  placeMenu,
  RATING_DEG,
  RATING_INNER,
  RATING_OUTER,
  VIEWPORT_MARGIN,
  type HitTestState,
  type InnerKind,
} from '../src/preview/radialGeometry'

const center = { x: 500, y: 500 }
const folders = [
  { id: 'unsorted', name: 'Unsorted' },
  { id: 'a', name: 'A' },
]

function state(
  over: Partial<HitTestState> = {},
  disabled: InnerKind[] = []
): HitTestState {
  return {
    center,
    innerSlices: buildInnerSlices(),
    outerCells: buildOuterCells(folders),
    expanded: false,
    disabled: new Set(disabled),
    ...over,
  }
}

/** Point at `dist` from the center, `deg` clockwise from 12 o'clock */
function at(deg: number, dist: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return {
    x: center.x + dist * Math.cos(rad),
    y: center.y + dist * Math.sin(rad),
  }
}

describe('radialGeometry', () => {
  it('lays out favorite, download, more, remove clockwise from the top', () => {
    const slices = buildInnerSlices()
    expect(slices.map((s) => [s.kind, s.angle])).toEqual([
      ['favorite', 0],
      ['download', 90],
      ['more', 180],
      ['remove', 270],
    ])
  })

  it('leaves out hidden slices and spreads the rest evenly', () => {
    const three = buildInnerSlices(new Set<InnerKind>(['download']))
    expect(three.map((s) => [s.kind, s.angle, s.index])).toEqual([
      ['favorite', 0, 0],
      ['more', 120, 1],
      ['remove', 240, 2],
    ])
    const two = buildInnerSlices(new Set<InnerKind>(['download', 'remove']))
    expect(two.map((s) => [s.kind, s.angle])).toEqual([
      ['favorite', 0],
      ['more', 180],
    ])
    // A point at 180 deg now picks "more"
    const r = hitTest(state({ innerSlices: two }), at(180, 60))
    expect(r.highlight).toEqual({ kind: 'inner', sliceIndex: 1 })
  })

  it('adds new, and more when there are over 9 folders', () => {
    expect(buildOuterCells(folders).map((c) => c.kind)).toEqual([
      'folder',
      'folder',
      'new',
    ])
    const many = Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      name: String(i),
    }))
    const cells = buildOuterCells(many)
    expect(cells).toHaveLength(10)
    expect(cells.slice(-2).map((c) => c.kind)).toEqual(['new', 'more'])
  })

  it('highlights nothing in the dead zone', () => {
    const r = hitTest(state(), at(90, DEAD_ZONE - 1))
    expect(r.highlight).toEqual({ kind: 'none' })
  })

  it('opens the folder ring on the favorite slice', () => {
    const r = hitTest(state(), at(0, (DEAD_ZONE + INNER_OUTER) / 2))
    expect(r).toEqual({
      highlight: { kind: 'inner', sliceIndex: 0 },
      expanded: true,
      ratingCell: null,
      lockedCell: null,
    })
  })

  it('picks a folder cell beyond the inner ring', () => {
    // Two folders + new: cells centered on 0 deg, 28 deg apart
    const r = hitTest(state({ expanded: true }), at(-28, OUTER_OUTER - 20))
    expect(r.highlight).toEqual({ kind: 'outer', cellIndex: 0 })
  })

  it('flicks straight out to a folder cell', () => {
    const r = hitTest(state(), at(0, OUTER_OUTER - 20))
    expect(r).toEqual({
      highlight: { kind: 'outer', cellIndex: 1 },
      expanded: true,
      // A folder cell opens its rating ring
      ratingCell: 1,
      lockedCell: null,
    })
  })

  it('skips disabled slices', () => {
    const r = hitTest(state({}, ['download']), at(90, 60))
    expect(r.highlight).toEqual({ kind: 'none' })
    const ok = hitTest(state(), at(90, 60))
    expect(ok.highlight).toEqual({ kind: 'inner', sliceIndex: 1 })
  })

  it('lays out favorite at 180 and the rest clockwise when flipped', () => {
    const slices = buildInnerSlices(new Set(), 180)
    expect(slices.map((s) => [s.kind, s.angle])).toEqual([
      ['favorite', 180],
      ['download', 270],
      ['more', 0],
      ['remove', 90],
    ])
  })

  it('hits slices, folders, and ratings correctly when startAngle is 180', () => {
    const flipped = (over: Partial<HitTestState> = {}) =>
      state({ innerSlices: buildInnerSlices(new Set(), 180), ...over })

    // Straight below center selects favorite and opens the folder ring
    const favHit = hitTest(flipped(), at(180, (DEAD_ZONE + INNER_OUTER) / 2))
    expect(favHit).toEqual({
      highlight: { kind: 'inner', sliceIndex: 0 },
      expanded: true,
      ratingCell: null,
      lockedCell: null,
    })

    // Straight above center selects the opposite slice ("more")
    const oppHit = hitTest(flipped(), at(0, (DEAD_ZONE + INNER_OUTER) / 2))
    expect(oppHit).toEqual({
      highlight: { kind: 'inner', sliceIndex: 2 },
      expanded: false,
      ratingCell: null,
      lockedCell: null,
    })

    // Folder cells are centered around 180 deg (2 folders + new -> 152, 180, 208)
    const cell0 = hitTest(
      flipped({ expanded: true }),
      at(180 - 28, OUTER_OUTER - 20)
    )
    expect(cell0.highlight).toEqual({ kind: 'outer', cellIndex: 0 })

    // Flicking straight down selects folder 1 and locks its rating ring
    const far = RATING_OUTER + 120
    const flick = hitTest(flipped(), at(180, far))
    expect(flick).toEqual({
      highlight: { kind: 'rating', cellIndex: 1, rating: 3 },
      expanded: true,
      ratingCell: 1,
      lockedCell: 1,
    })
  })

  it('computes menuExtent accurately', () => {
    const oneFolder = buildOuterCells([{ id: 'a', name: 'A' }])
    const ext = menuExtent(0, oneFolder)
    expect(ext.up).toBe(RATING_OUTER)
    expect(ext.down).toBe(INNER_OUTER)

    // With no folders, only the "new" cell is present and reaches OUTER_OUTER
    const noFolders = buildOuterCells([])
    const extNoFolders = menuExtent(0, noFolders)
    expect(extNoFolders.up).toBe(OUTER_OUTER)
    expect(extNoFolders.down).toBe(INNER_OUTER)
  })

  it('places the menu with orientation flip near the top and clamps to viewport', () => {
    const threeFolders = buildOuterCells([
      { id: '1', name: 'One' },
      { id: '2', name: 'Two' },
      { id: '3', name: 'Three' },
    ])
    const vp = { width: 1000, height: 1000 }

    // 150px from top: flips to 180 and stays at y = 150 without shifting
    const ext180 = menuExtent(180, threeFolders)
    expect(ext180.up).toBe(INNER_OUTER)
    expect(placeMenu({ x: 500, y: 150 }, vp, threeFolders)).toEqual({
      center: { x: 500, y: 150 },
      startAngle: 180,
    })

    // Middle of viewport: keeps startAngle 0 and unchanged center
    expect(placeMenu({ x: 500, y: 500 }, vp, threeFolders)).toEqual({
      center: { x: 500, y: 500 },
      startAngle: 0,
    })

    // Near bottom: keeps startAngle 0 and shifts up only as much as needed
    const ext0 = menuExtent(0, threeFolders)
    expect(placeMenu({ x: 500, y: 950 }, vp, threeFolders)).toEqual({
      center: { x: 500, y: vp.height - ext0.down - VIEWPORT_MARGIN },
      startAngle: 0,
    })

    // Viewport smaller than menu: centers in both axes
    expect(
      placeMenu({ x: 10, y: 10 }, { width: 200, height: 200 }, threeFolders)
    ).toEqual({
      center: { x: 100, y: 100 },
      startAngle: 0,
    })
  })

  describe('flick-through', () => {
    it('selects non-favorite inner slices far past INNER_OUTER', () => {
      const far = RATING_OUTER + 120
      expect(hitTest(state(), at(90, far)).highlight).toEqual({
        kind: 'inner',
        sliceIndex: 1,
      })
      expect(hitTest(state(), at(180, far)).highlight).toEqual({
        kind: 'inner',
        sliceIndex: 2,
      })
      expect(hitTest(state(), at(270, far)).highlight).toEqual({
        kind: 'inner',
        sliceIndex: 3,
      })
      // Disabled slice stays none even far out
      expect(hitTest(state({}, ['download']), at(90, far)).highlight).toEqual({
        kind: 'none',
      })
    })

    it('flicking past RATING_OUTER still selects the rating cell and locks the folder', () => {
      const far = RATING_OUTER + 120
      // Flick straight out from closed state along 0 deg (folder "A", cell 1)
      const direct = hitTest(state(), at(0, far))
      expect(direct).toEqual({
        highlight: { kind: 'rating', cellIndex: 1, rating: 3 },
        expanded: true,
        ratingCell: 1,
        lockedCell: 1,
      })
      // With cell 1 locked, far out at +2*RATING_DEG picks 5★
      const locked = hitTest(
        state({ expanded: true, ratingCell: 1, lockedCell: 1 }),
        at(2 * RATING_DEG, far)
      )
      expect(locked.highlight).toEqual({
        kind: 'rating',
        cellIndex: 1,
        rating: 5,
      })
    })

    it('flicking past OUTER_OUTER over non-folder outer cell keeps selecting it', () => {
      // Cell 2 ("new") is at +28 deg
      const r = hitTest(state({ expanded: true }), at(28, RATING_OUTER + 80))
      expect(r).toEqual({
        highlight: { kind: 'outer', cellIndex: 2 },
        expanded: true,
        ratingCell: null,
        lockedCell: null,
      })
    })
  })

  describe('rating ring and lock', () => {
    const midRating = (RATING_INNER + RATING_OUTER) / 2
    // Folder "A" (cell 1) is centered on 0 deg; ratings 1-5 around it
    const locked = () => state({ expanded: true, ratingCell: 1, lockedCell: 1 })

    it('picks a rating around the locked folder cell', () => {
      expect(hitTest(locked(), at(0, midRating)).highlight).toEqual({
        kind: 'rating',
        cellIndex: 1,
        rating: 3,
      })
      expect(
        hitTest(locked(), at(2 * RATING_DEG, midRating)).highlight
      ).toEqual({
        kind: 'rating',
        cellIndex: 1,
        rating: 5,
      })
      expect(
        hitTest(locked(), at(-2 * RATING_DEG, midRating)).highlight
      ).toEqual({ kind: 'rating', cellIndex: 1, rating: 1 })
    })

    it('highlights nothing past the rating arc angles while keeping the lock', () => {
      const r = hitTest(locked(), at(4 * RATING_DEG, midRating))
      expect(r).toEqual({
        highlight: { kind: 'none' },
        expanded: true,
        ratingCell: 1,
        lockedCell: 1,
      })
    })

    it('locks folder X when crossing OUTER_OUTER and keeps it even over neighbour Y', () => {
      // Enter rating ring over folder "A" (cell 1, 0 deg)
      const entered = hitTest(state({ expanded: true }), at(0, midRating))
      expect(entered).toEqual({
        highlight: { kind: 'rating', cellIndex: 1, rating: 3 },
        expanded: true,
        ratingCell: 1,
        lockedCell: 1,
      })
      // Drift angle to -28 deg (directly over neighbour folder 0) while still past OUTER_OUTER
      const drifted = hitTest(
        state({
          expanded: entered.expanded,
          ratingCell: entered.ratingCell,
          lockedCell: entered.lockedCell,
        }),
        at(-28, midRating)
      )
      // Still bound to folder 1 (at -28 deg, cell 1's 1★ sits at -36 deg ± 9 deg)
      expect(drifted).toEqual({
        highlight: { kind: 'rating', cellIndex: 1, rating: 1 },
        expanded: true,
        ratingCell: 1,
        lockedCell: 1,
      })
    })

    it('releases the rating lock after moving back inside OUTER_OUTER', () => {
      const backInside = hitTest(locked(), at(-28, OUTER_OUTER - 20))
      expect(backInside).toEqual({
        highlight: { kind: 'outer', cellIndex: 0 },
        expanded: true,
        ratingCell: 0,
        lockedCell: null,
      })
      // Crossing OUTER_OUTER again now locks neighbour folder 0
      const relocked = hitTest(
        state({
          expanded: backInside.expanded,
          ratingCell: backInside.ratingCell,
          lockedCell: backInside.lockedCell,
        }),
        at(-28, midRating)
      )
      expect(relocked).toEqual({
        highlight: { kind: 'rating', cellIndex: 0, rating: 3 },
        expanded: true,
        ratingCell: 0,
        lockedCell: 0,
      })
    })

    it('closes the rating ring on the new folder cell', () => {
      // Cell 2 ("new") is at +28 deg
      const r = hitTest(locked(), at(28, OUTER_OUTER - 20))
      expect(r).toEqual({
        highlight: { kind: 'outer', cellIndex: 2 },
        expanded: true,
        ratingCell: null,
        lockedCell: null,
      })
    })
  })

  describe('dead zone cancels', () => {
    it('returns none and clears expanded/rating/lock in the center', () => {
      const r = hitTest(
        state({ expanded: true, ratingCell: 1, lockedCell: 1 }),
        at(0, 5)
      )
      expect(r).toEqual({
        highlight: { kind: 'none' },
        expanded: false,
        ratingCell: null,
        lockedCell: null,
      })
    })
  })
})

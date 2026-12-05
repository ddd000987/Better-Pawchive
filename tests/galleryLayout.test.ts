/* license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt */
/* Unit tests for the gallery layout helpers: masonry row spans, image shape
 * limits, columns-per-row limits and the progress ring. */

import { describe, expect, it } from 'vitest'
import { ringProgress } from '../src/setting/FloatingButton'
import {
  DEFAULT_RATIO,
  ROW_UNIT,
  clampRatio,
  rowSpan,
} from '../src/watchpage/masonry'
import { folderHue } from '../src/watchpage/sidebar'
import { clampDensity } from '../src/watchpage/toolbar'

describe('masonry', () => {
  it('spans enough rows for the tile and the gap below it', () => {
    // 200px wide, 1.5 tall => 300px + 14px gap => 314 / 4 => 79 rows
    expect(rowSpan(200, 1.5, 14)).toBe(Math.ceil(314 / ROW_UNIT))
    expect(rowSpan(200, 1.5, 14) * ROW_UNIT).toBeGreaterThanOrEqual(314)
  })

  it('never spans less than one row', () => {
    expect(rowSpan(0, 1, 0)).toBe(1)
  })

  it('clamps extreme or invalid shapes', () => {
    expect(clampRatio(10)).toBe(2.4)
    expect(clampRatio(0.1)).toBe(0.42)
    expect(clampRatio(1.3)).toBe(1.3)
    expect(clampRatio(Number.NaN)).toBe(DEFAULT_RATIO)
    expect(clampRatio(-1)).toBe(DEFAULT_RATIO)
  })
})

describe('clampDensity', () => {
  it('keeps the column count in range', () => {
    expect(clampDensity(1)).toBe(2)
    expect(clampDensity(12)).toBe(8)
    expect(clampDensity(4.6)).toBe(5)
    expect(clampDensity(Number.NaN)).toBe(4)
  })
})

describe('ringProgress', () => {
  it('is unknown without a total', () => {
    expect(ringProgress(5, null)).toBeNull()
    expect(ringProgress(5, 0)).toBeNull()
  })

  it('is a fraction capped at 1', () => {
    expect(ringProgress(25, 100)).toBe(0.25)
    expect(ringProgress(120, 100)).toBe(1)
  })
})

describe('folderHue', () => {
  it('gives each folder a stable hue in range', () => {
    expect(folderHue('f-abc')).toBe(folderHue('f-abc'))
    for (const id of ['a', 'f-1', 'Character design', '']) {
      const hue = folderHue(id)
      expect(hue).toBeGreaterThanOrEqual(0)
      expect(hue).toBeLessThan(360)
    }
  })
})

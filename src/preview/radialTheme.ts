/*
 * license: GPL-3.0-or-later; http://www.gnu.org/licenses/gpl-3.0.txt
 * derived from: PixStash src/lib/radial/theme.ts (MIT, ddd000987)
 * changes: light and dark CSS custom properties via prefers-color-scheme
 *          only (no user theme override).
 */

// Surfaces and tints are opaque: radial slices use a same-color stroke for
// rounded corners, so a translucent fill would show a darker rim.
const LIGHT_VARS = `
  color-scheme: light;
  --surface: #ffffff;
  --surface-muted: #f2f2f2;
  --fill: rgba(0, 0, 0, 0.04);
  --fill-hover: rgba(0, 0, 0, 0.07);
  --text: #1f1f1f;
  --text-2: #5c5c5c;
  --text-3: #858585;
  --text-disabled: #b3b3b3;
  --brand: #0096fa;
  --brand-press: #007ed2;
  --brand-tint: #e3f3ff;
  --brand-tint-strong: #c7e7ff;
  --brand-ink: #0074c2;
  --on-brand: #ffffff;
  --danger: #ff2b00;
  --danger-tint: rgba(255, 43, 0, 0.08);
  --border: rgba(0, 0, 0, 0.08);
  --border-strong: rgba(0, 0, 0, 0.16);
  --wheel-shadow: drop-shadow(0 10px 28px rgba(0, 0, 0, 0.16))
    drop-shadow(0 1px 3px rgba(0, 0, 0, 0.12));
  --panel-shadow: 0 10px 28px rgba(0, 0, 0, 0.14), 0 1px 3px rgba(0, 0, 0, 0.1);
`

const DARK_VARS = `
  color-scheme: dark;
  --surface: #2b2b2b;
  --surface-muted: #232323;
  --fill: rgba(255, 255, 255, 0.06);
  --fill-hover: rgba(255, 255, 255, 0.1);
  --text: #f5f5f5;
  --text-2: #b8b8b8;
  --text-3: #8f8f8f;
  --text-disabled: #5c5c5c;
  --brand-tint: #224054;
  --brand-tint-strong: #1d4d6d;
  --brand-ink: #5cbcff;
  --danger: #ff5c3d;
  --danger-tint: rgba(255, 92, 61, 0.14);
  --border: rgba(255, 255, 255, 0.1);
  --border-strong: rgba(255, 255, 255, 0.2);
  --wheel-shadow: drop-shadow(0 12px 32px rgba(0, 0, 0, 0.5))
    drop-shadow(0 1px 3px rgba(0, 0, 0, 0.4));
  --panel-shadow: 0 12px 32px rgba(0, 0, 0, 0.5), 0 1px 3px rgba(0, 0, 0, 0.4);
`

/** Palette variables on :host, switching to dark via prefers-color-scheme. */
export const RADIAL_THEME_CSS = `
:host {${LIGHT_VARS}}

@media (prefers-color-scheme: dark) {
  :host {${DARK_VARS}}
}
`

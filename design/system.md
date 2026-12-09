# YT Practice Checkpoints — design system

Synced from the extension's own sources. The popup is the only surface that ships UI, so
`popup.html` (`:root` and the dark `@media` block) is the single source of tokens, together with
the component rules already living in `popup.html` / `popup.js` and the dark-only artboards under
`design/yt-practice-popup/`. No external fonts, images or CSS frameworks: the extension loads
local files only.

Source: `popup.html` — light in `:root`, dark in `@media (prefers-color-scheme: dark)`.

## Colors — light

| Token | Value | Usage |
| --- | --- | --- |
| `--bg` | `#ffffff` | Popup background |
| `--surface` | `#f6f7f9` | Header strip, checkpoint cards |
| `--surface-2` | `#eceef2` | Badge, speed stepper, ghost buttons |
| `--fg` | `#16181d` | Primary text |
| `--muted` | `#5b626d` | Times, hints, inactive rows |
| `--line` | `#e0e3e8` | Every 1px border and divider |
| `--live` | `#b3121a` | Primary action, filled badge, active drag, destructive accent |
| `--on-live` | `#ffffff` | Text and icons on `--live` |
| `--ok` | `#0a6b3d` | Loop-active dot |
| `--focus` | `#1a5fd0` | `:focus-visible` outline only |
| `--warn` | `#96650a` | "Clear this video" affordance |
| `--field` | `#ffffff` | Text inputs inside the settings sheet |

## Colors — dark

| Token | Value | Usage |
| --- | --- | --- |
| `--bg` | `#0f1115` | Popup background |
| `--surface` | `#181b21` | Header strip, checkpoint cards |
| `--surface-2` | `#21252d` | Badge, speed stepper, ghost buttons |
| `--fg` | `#f2f4f7` | Primary text |
| `--muted` | `#9aa3b2` | Times, hints, inactive rows |
| `--line` | `#2c313a` | Every 1px border and divider |
| `--live` | `#ff4e45` | Primary action, filled badge, active drag, destructive accent |
| `--on-live` | `#1a0503` | Text and icons on `--live` |
| `--ok` | `#4ad295` | Loop-active dot |
| `--focus` | `#8fb8ff` | `:focus-visible` outline only |
| `--warn` | `#e3b341` | "Clear this video" affordance |
| `--field` | `#1d2025` | Text inputs inside the settings sheet |

`color-scheme: light dark` is declared, so form controls follow the theme automatically.

## Typography

| Token | Value | Usage |
| --- | --- | --- |
| `--font` | `system-ui, -apple-system, "Segoe UI", sans-serif` | All copy and controls |
| `--mono` | `ui-monospace, "SF Mono", Menlo, monospace` | Times, speeds, slot numbers, `kbd`, data counts |

Scale in use: `13px` body and popup title (weight 650), `12.5px` checkpoint name (550), `12px`
card inputs and settings rows, `11.5px` footer, `11px` metadata and stepper output (600),
`10.5px` uppercase group labels (tracking `.07em`), `10px` `kbd`, `9.5px` jump-key chip.

Rule: any number that the user compares or edits (time, speed, slot, count) is `--mono` with
`font-variant-numeric: tabular-nums`.

## Spacing

| Token | Value | Usage |
| --- | --- | --- |
| `--space-1` | `4px` | Inside chips and pills |
| `--space-2` | `6px` | Card gaps, field rows |
| `--space-3` | `8px` | Card padding, button gaps |
| `--space-4` | `10px` | Section rhythm |
| `--space-5` | `12px` | Header and footer block padding |
| `--space-6` | `14px` | Horizontal page gutter (`.popup` padding) |

Popup width is fixed at `380px`; nothing may introduce horizontal scrolling.

## Radius

| Token | Value | Usage |
| --- | --- | --- |
| `--radius-xs` | `3px` | `kbd`, inline chips |
| `--radius-sm` | `6px` | Ghost icon buttons, grip |
| `--radius-md` | `8px` | Badge, speed stepper, sheet rows |
| `--radius-lg` | `10px` | Checkpoint cards, save bar, gear |
| `--radius-xl` | `14px` | Reserved for the popup frame in artboards |

## Elevation

| Token | Value | Usage |
| --- | --- | --- |
| `--shadow-pop` | `0 6px 16px rgb(0 0 0 / .18)` | Floating menus inside the popup (slot target list) |
| `--shadow-lift` | `0 8px 20px rgb(0 0 0 / .32)` | A row lifted by a drag gesture |

## Motion

| Rule | Value |
| --- | --- |
| Micro feedback | `120ms` ease-out for opacity and color |
| State settle | `180ms` ease-out for transform and opacity |
| Reorder | `180ms` `cubic-bezier(.2, .8, .2, 1)` for the FLIP slide of the rows that make room, and for the lifted row landing in its hole |
| Reduced motion | every transform and transition is dropped under `prefers-reduced-motion: reduce`; color changes stay |

## Component rules

- **Checkpoint card** (`li.card`): `1px solid --line`, `--surface`, `--radius-lg`, grid with a
  fixed left slot for identity (badge) and the fields column absorbing all slack. A filled row and
  an empty row must render at the same height (`48px` at the current density).
- **Slot badge**: `28px` tall, `--radius-md`, `--mono` 650. Empty = `--surface-2` on `--muted`;
  filled = `--live` on `--on-live`. Clicking a filled badge jumps to that checkpoint.
- **Speed stepper**: `−` / value / `+` inside one bordered pill; value is the control, always two
  decimals. Disabled and dimmed (`.5` opacity) on empty rows.
- **Save bar**: full-width `--live` button with the shortcut in a translucent `kbd`; the only
  filled-accent bar in the popup, so it stays the single primary action.
- **Grip**: the six-dot drag affordance, drawn as a mask so it inherits `currentColor`. It lives in
  the left identity column, never next to the destructive `✕`, and it is a real `button` so
  keyboard and touch have a path (click or Enter opens the destination list).
- **Reorder state**: the dragged row leaves the list (`position: fixed`, `--shadow-lift`, `scale(1.02)`)
  and a dashed `li.hole` of the same height holds its place; the hole only ever moves between filled
  rows, so a destination below the last checkpoint cannot exist. On drop the row lands in the hole
  and the keys renumber `1…N` in the new order, which keeps the key equal to the position.
- **Destructive `✕`**: right edge of the row, `--muted` at rest, `--live` on hover, hidden on
  empty rows.
- **Focus**: `:focus-visible` draws `2px --focus` with `2px` offset; never remove it.
- Copy is sentence case, no exclamation marks, and every icon-only control carries an
  `aria-label` plus a `title`.

## Deviations to fix

- `design/yt-practice-popup/*.html` are dark only; both themes are legal in production, and any new
  artboard must show the state it changes in both themes when the token differs.

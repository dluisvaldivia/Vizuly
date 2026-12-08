# Design

Plain SCSS with BEM names. Tokens in `src/styles/_themes.scss`, layout in
`src/styles/_aac.scss`. Product truth is in `PRODUCT.md`.

## Looks

`data-look="warm|calm"` and `data-theme="light|dark"` on `<html>`. Warm light is the default.
Chosen in the adult panel, saved per device.

| Token (light) | Warm and playful | Calm and soft |
|---|---|---|
| Page | `#fff3e2` cream | `#ecf4f6` pale blue |
| Text | `#38210f` | `#22343e` |
| Primary action | `#ff7d47` coral, dark text | `#a6cbe4` soft blue, dark text |
| Game | `#6a3bbf` | `#524d87` |
| Letters | `#0b6b63` | `#33604a` |
| Favourites | `#825200` | `#6f5723` |
| Stories | `#a81f58` | `#83445c` |

Each section colour has a `-soft` tint. Every theme block defines every colour. Text pairs
are at least 4.5:1 and control edges at least 3:1.

## Rules

- Pictograms sit on `--picto-bg`, white, in every theme.
- A section keeps its colour from header button to screen. Colour always comes with an icon,
  a caption and, when open, a ring.
- Nothing tappable is under 3rem on the child's screens. No red or cross for the child.
- Actions are pills. Cards and tiles have 1.25rem corners.
- Buttons shrink slightly when pressed and lift under a mouse. A pictogram never changes
  colour.

## Type

Nunito, self-hosted (`public/fonts/`, OFL). 900 for the wordmark and headings, 800 for
actions, 400 for adult help text.

## Logo

A speech bubble holding a picture of a sun and a hill: say it, see it.
`src/view/components/BrandMark.jsx` follows the look. `public/favicon.svg` and the PNG icons
use the warm colours. It is deliberately unlike any pictogram.

## Motion

A rated card flies off its side. The listening microphone pulses. The game celebrates a
match. Reduced motion stops all of it, and no state depends on motion alone.

# Tetris

A browser Tetris game — no build step, no dependencies, just HTML/CSS/JS.

**Play it: https://giannacrisha.github.io/tetris/**

## Controls

| Key | Action |
| --- | --- |
| `←` `→` | Move |
| `↓` | Soft drop |
| `↑` / `X` | Rotate clockwise |
| `Z` | Rotate counter-clockwise |
| `Space` | Hard drop |
| `C` | Hold piece |
| `P` | Pause |
| `R` | Restart |

On touch devices an on-screen button pad appears. You can also play directly on
the board: tap to rotate, swipe sideways to move, swipe down to drop.

## Design

Styled to match the [giannacrisha.com](https://giannacrisha.com) design system:

- **Type** — Lora for headings, Atkinson Hyperlegible Next for UI, Iosevka for
  labels and stats, Jacquard 12 as the decorative accent on the overlay
- **Colour** — `#FFFDFA` paper / `#3D2F1F` ink / `#90642F` gold in light,
  `#1A1A1A` / `#E8E0D0` / `#D8AF78` in dark
- **Shape** — soft 8–24px radii, pill buttons, gold-tinted shadows

Light and dark both ship, following your OS by default with a toggle that
remembers your choice.

The tetrominoes use a warm earthy palette per theme rather than the usual neon.
Both palettes were checked for contrast against their own board background
(3.3:1 minimum in light, 4.5:1 in dark) and for pairwise perceptual separation,
so no two pieces are confusable at speed.

## Features

- 7-bag randomiser, so you never wait forever for an I-piece
- Ghost piece showing where the current piece will land
- Hold slot (one swap per piece)
- Lock delay, so a piece can still be nudged the instant it touches down
- Rotation wall kicks near the walls and floor
- Level-based speed-up every 10 lines, standard 100/300/500/800 line scoring
- High score saved in `localStorage`
- Auto-pauses when the tab loses focus
- Board sizes itself to the viewport, so it fits a phone without scrolling

## Deploying

Pushing to `main` republishes automatically (GitHub Pages, `main` / root).

Pages serves assets with `cache-control: max-age=600`, so bump the `?v=`
query on `style.css` and `script.js` in `index.html` whenever either changes —
otherwise returning visitors keep a stale copy for up to ten minutes and the
change looks like it never shipped.

## Running locally

Any static file server works:

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123.

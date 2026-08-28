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

## Features

- 7-bag randomiser, so you never wait forever for an I-piece
- Ghost piece showing where the current piece will land
- Hold slot (one swap per piece)
- Lock delay, so a piece can still be nudged the instant it touches down
- Rotation wall kicks near the walls and floor
- Level-based speed-up every 10 lines, standard 100/300/500/800 line scoring
- High score saved in `localStorage`
- Auto-pauses when the tab loses focus

## Running locally

Any static file server works:

```bash
python3 -m http.server 8123
```

Then open http://localhost:8123.

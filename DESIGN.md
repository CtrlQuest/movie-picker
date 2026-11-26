# Movie Picker design

## The idea
Picking a film should feel like pulling a lever at a fairground booth, not filling in a form. Reels of cinema tickets spin and stop left to right. Three modes, one switch in the machine header:

- **Jackpot** (default): three reels line up on one title, which is announced as the winner.
- **Quick**: one reel, about 1.5s, straight to the pick.
- **Shortlist**: three different picks; hold the ones you like and spin the rest.

The scene: a living room at night, people on a sofa, a phone or laptop in hand, the TV waiting. So the screen is dark-ish, but it is a saturated violet, not black.

## Colour (drenched)
The page *is* the colour. One violet field, two ticket colours that carry meaning, and one action colour.

| Token | Value | Job |
|---|---|---|
| `--field` | `#2a1d8c` | Page ground |
| `--field-deep` | `#1f1470` | Panels, the machine housing |
| `--field-sunk` | `#160e55` | Inputs, reel windows |
| `--field-raise` | `#35279f` | Raised buttons |
| `--field-line` | `#4a3bb8` | Borders |
| `--text` / `--text-dim` | `#f7f4ff` / `#cbc3f5` | Text on violet (dim text is tinted violet, never grey) |
| `--ticket-film` | `#ffd24a` | Film tickets; also focus ring, caret, selection |
| `--ticket-show` | `#72e4bf` | TV tickets; episode card |
| `--ink` / `--ink-dim` | `#1b1340` / `#4a3f73` | Text on tickets and white surfaces |
| `--coral` | `#ff5c4d` | The one action colour: Spin, Watch, Connect |

Selected chips, segments and themes turn **white with ink text**, like the white frame around a landed ticket. Coral is only for "do the thing".

## Type
- Display: **Big Shoulders** (variable, self-hosted in `public/fonts`), uppercase, 700–900. Used for the wordmark, headings, ticket titles, the match count and SPIN.
- UI and body: the system stack. This is a tool you operate, so the workhorse face is right.
- Numbers that change (counts, years, codes) use `tabular-nums`.

## Shapes
- Tickets: 12px radius, perforation (a dashed line), and two half-circle notches cut with CSS masks at the perforation. Side by side (poster | details) when the reel is wider than 230px, poster on top below that (container query on `.reel`).
- Payline frame: a 2px white outline (3px coral on a jackpot) with inward notch triangles. 22% white when idle, solid white when landed, 3px plus a soft offset shadow when selected, dashed butter when held.
- Radii: 12px controls, 18px reel windows, 22–28px panels.
- Shadows always have a y-offset and blur. No glows, no hard offset shadows.

## Icons
Lucide, 1.75 stroke, inlined in `public/icons.js`. No emoji as icons.

## Motion
One authored moment: the spin. Everything else is quick feedback.

| Element | Role | Starts | Duration | Motion |
|---|---|---|---|---|
| Reels 1–3 | Lead | together | 1.7s / 2.35s / 3.0s main travel | 10px wind-up, ease-out cubic drop, blur tied to speed (max 3.2px), 14px overshoot, 260ms settle |
| Landed ticket | Support | as each reel lands | 260ms | scale 1 → 1.035 → 1, thunk sound |
| Bulbs | Decoration | while spinning | 220ms steps | opacity chase; 6 flashes when all have landed |
| Win line (Jackpot) | Lead | last reel lands | 420ms | coral line joins the frames, clip-path reveal left to right; frames turn coral |
| Winner flag (Jackpot) | Support | +220ms | 240ms | fade + 6px drop, scale 0.94 → 1 |
| Pick panel | Support | on tap, or by itself after a win | 220ms | fade + 8px rise |

In Jackpot the third reel spins 450ms longer than the others: two have matched, will the third? Quick mode travels 9 cards in 1.15s.

- Buttons press to `scale(0.97)` in 140ms with `cubic-bezier(0.23, 1, 0.32, 1)`.
- Hover effects only under `(hover: hover) and (pointer: fine)`.
- Reduced motion: reels don't travel; tickets fade in, still left to right, 120ms apart.

## Retro look (90s video store)
A second look, switched in the top bar (Modern / Retro) and saved per browser. It sets `<html data-look="retro">`, which remaps the tokens, restyles shared parts, and swaps the reels for a shop experience:

- **The counter (blind draw).** Instead of reels, a fan of face-down golden tickets (7, or 5 on a phone). Each hides a different random match, and a ticket only gets its title written onto it when it's pulled, so there's nothing to peek at. Pulling one: it lifts, flies to the middle (620ms, ease-in-out), turns over in 3D (560ms), a foil sheen sweeps across, then the CRT opens below. The rest of the fan sinks and fades. Shuffle deals a fresh fan. "Not this one" drops the title, re-deals and pulls again.
- **The shelves.** Every match, face-out in DVD-style cases (dark spine, plastic sheen, shelf label in VT323) standing on shelf planks. Sections under hanging signs: New releases (red), Staff picks (teal), then one shelf per first genre, biggest first. Each shelf scrolls sideways. Clicking a case lifts it, outlines it in yellow and opens the CRT directly under that shelf.

The scene: a Friday night at a 90s neighbourhood video rental shop. It is deliberately generic. No real chain's name, logo or colours.

| Part | Modern | Retro |
|---|---|---|
| Ground | violet field | dark arcade carpet (inline SVG pattern, 30% strength so text stays readable) |
| Picking | three slot reels | golden ticket blind draw at the counter |
| Browsing | none | store shelves of every match in DVD cases, with "New release" (this year or last) and "Staff pick" (8+) stickers |
| Display face | Big Shoulders | Bungee (shop signs) + VT323 (VCR on-screen display) for counts, metadata and SPIN |
| Selected state | white | yellow price sticker |
| Action colour | coral | magenta `#ff3fa4` |
| SPIN | coral arcade button | grey VCR Play button, teal OSD text |
| Spinning | speed blur | speed blur + VHS tracking lines rolling down each reel |
| Jackpot | coral line, "Winner" | yellow line, red "Tonight's rental" sticker |
| Pick panel | backdrop card | CRT: 12px black bezel, scanlines, "PLAY ▶" in the corner |
| Sounds | ticks and thunk | square-wave ticks, a tape-drop clunk |
| Radii | 12–28px | 3–10px |

Retro tokens: `--field #0e0c1d`, `--ticket-film #ffd23f`, `--ticket-show #19e6c1`, `--coral #ff3fa4`, `--sticker-red #ff4a1c`.

## Don'ts
Gradient text, eyebrow labels above headings, emoji icons, modals for things that don't need to interrupt, glows on near-black, confetti.

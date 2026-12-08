# makefun-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/jis987/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/jis987/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Harbor Derby — Harbor City vs Ember United.** A complete original six-a-side soccer game under floodlights: a marked pitch with two goals and nets, two readable kits, a scoreboard and a ninety-minute clock compressed into two real minutes. Shape a move with one-touch passes and through balls, press with a second defender covering, charge a shot that rises toward the corner, and mind your stamina — sprinting empties the tank. The crowd swells as the ball nears goal and erupts when it crosses the line; commentary, throw-ins, corners, goal kicks, keeper saves, woodwork, extra time and a full-time stats screen complete the match.

## Run it

```sh
node serve.ts
# then open http://localhost:8080 in desktop Chrome
```

Or serve `game/` with any static HTTP server and open `game/index.html`. No build step, no network requests, no install.

## Play

- **WASD / arrows** — move the highlighted Harbor City player
- **Shift** — sprint (drains stamina, shown bottom right)
- **J** — pass to the best-placed teammate toward your aim; click also passes to a point
- **K (hold, release)** — charge and shoot; the mouse aims the corner, overcharging skies it
- **L** — through ball when attacking, tackle when defending
- **Space** — switch to the next-nearest defender
- **Mouse** — aims passes and shots; **1/2/3** or the buttons pick Amateur / Pro / Legend
- **Enter / click KICK OFF** — start or rematch · **P** pause · **M** mute

Teammates offer angles and make support runs; the nearest defender presses while a second covers the lane to goal. Keepers track the ball, step out, and tip shots away. Sounds — crowd bed, whistle, kicks, post clang, goal roar — are synthesized live with WebAudio; all art is drawn on canvas.

## Layout

- `game/index.html` — the page (canvas + module script)
- `game/style.css` — page chrome around the canvas
- `game/src/main.js` — boot, keyboard/mouse input, frame loop, demo scenes
- `game/src/match.js` — match engine: possession, passing, pressing, shooting, stamina, clock
- `game/src/teams.js` — formations, invented squads, off-ball shape and keeper positioning
- `game/src/render.js` — stadium, pitch, players, ball, scoreboard and screens
- `game/src/commentary.js` — original commentary lines and result headlines
- `game/src/audio.js` — synthesized crowd and effects (WebAudio, no audio files)
- `main.ts` — the hand-in program: copies game/ + screenshots/ and writes dossier.json
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=coral-badger-64-9878&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>

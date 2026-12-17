# Tinkertilt

Build your own pinball tables in the browser, then play them.

Tinkertilt is an original pinball table builder. Drop brass rails, thumpers,
kickers, glow lanes, whirligigs and burrows onto a table, test it with an
endless ball, then play a full three-ball game for a high score. Tables save
in your browser and can be shared with friends as a line of text.

It is plain HTML, CSS and JavaScript with no build step and no dependencies.

## Play it

Open `index.html` in a browser. That's it.

Or serve the folder if you prefer (some browsers are stricter with `file://`):

```sh
npx serve .        # or: python3 -m http.server
```

### On GitHub Pages

In the repository, go to **Settings → Pages**, pick **Deploy from a branch**,
choose `main` and `/ (root)`, and save. The game then lives at
`https://<your-user>.github.io/<repo-name>/`.

## Modes

- **Play**: a full game. Three balls, a ball saver for the first 7 seconds of
  each ball, an end-of-ball bonus times the multiplier (up to 5×), and an extra
  ball at 50,000 and every 100,000 after that. The top 5 scores for each table
  are kept.
- **Build**: the table editor.
- **Test**: plays the table you are building with endless balls. Press Esc or B
  to go back to building.

## Controls

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Left paddle | Z, Left Shift or Left arrow | Left half of the table, or the left button |
| Right paddle | /, Right Shift or Right arrow | Right half of the table, or the right button |
| Launch | Hold Space, Down or Enter, then let go | Hold in the launch lane, or the launch button |
| Pause | P | Pause button |
| Sound on or off | M | Sound: on button |
| New game | N | New game button |

The longer you hold the launcher, the harder the ball goes. If the ball sits
still for 4 seconds, the table gives it a shake.

### Building

| Action | Keyboard | Mouse or touch |
| --- | --- | --- |
| Add a part | | Pick it in the palette, then click the table |
| Select or move | | Click or drag a part |
| Reshape a rail or arc | | Drag its dots |
| Nudge | Arrow keys (Shift for 10) | |
| Turn | Q and E (Shift for 5°) | Turn buttons |
| Mirror | F | Mirror button |
| Copy | D | Copy button |
| Remove | Delete or Backspace | Remove button |
| Undo and redo | Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | Undo and Redo buttons |
| Snap to grid | G | Snap to grid checkbox |
| Test the table | T | Test play button |

Your work in progress is kept as a draft, so a reload doesn't lose it. Use
**Save** to keep a named copy, and **Share as text** to get text you can send
someone. Paste that text into **Load from text** to load a table.

## Parts

| Part | What it does | Points |
| --- | --- | --- |
| Rail | A brass wall; drag its ends | |
| Arc rail | A curved wall; drag its dots to change size and sweep | |
| Paddle | Swings when you press its side | |
| Thumper | Bounces the ball away hard | 100 |
| Kicker | Its long face kicks the ball | 10 |
| Drop tile | Falls when hit; drop the whole bank for a bonus and +1 multiplier | 250, bank 5,000 |
| Bullseye | A standing target | 500 |
| Whirligig | The ball passes through and spins it | 100 a turn |
| Glow lane | Roll over to light; light them all for a bonus and +1 multiplier | 250, all 2,000 |
| Burrow | Catches the ball, then shoots it out the way it points | 2,500 |
| Peg | A small rubber post | |
| Launcher | Where each ball starts (one per table) | |

Each table also has a colour theme: Tide, Ember, Grove, Dusk or Sand.

## Sample tables

Tinkertilt comes with four tables to play or copy: **Tinker’s First**,
**Clockwork Orchard**, **Ember Forge** and **Night Kite**.

## Share text

A shared table is `TINKERTILT1:` followed by the table as base64 JSON. On
import it is checked and cleaned: at most 400 parts, numbers kept on the
table, and names stripped of odd characters.

## Development

```sh
npm test        # runs the tests with Node's built-in test runner (Node 18+)
npm run page    # bundles everything into one file: dist/tinkertilt.html
```

The tests cover the physics, table checking and sharing, the editor, saved
tables and scores, and the game rules. They also let a robot player play every
sample table for 90 seconds and check that the ball never escapes the table.

### Layout

```
index.html         the page
style.css          the look
src/core.js        shared helpers
src/physics.js     ball collisions with walls, posts and paddles
src/parts.js       the parts and their shapes
src/table.js       table checking, themes and share text
src/samples.js     the sample tables
src/game.js        the game rules and simulation
src/editor.js      editing actions and undo
src/storage.js     saved tables, scores and settings
src/audio.js       sound effects made with Web Audio
src/render.js      drawing on the canvas
src/main.js        wiring it all to the page
test/              the tests
tools/             the single-file page bundler and a preview helper
```

## License

MIT

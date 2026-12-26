# Midgard Offensive

A browser game about swinging through a walled town on a grappling hook and cutting down ice giants. Its movement is
inspired by Roark's RAoTFG.

Play it at https://quasarbright.github.io/jotunheim-offensive/ on a computer or a phone.

To run it yourself, serve this folder:

    python3 -m http.server 8941

Then go to http://localhost:8941. There's nothing to install or build.

`?fps` on the address shows how fast it runs, which helps on a phone. `npm test` checks the rules. The numbers behind the movement are in `src/config.js`, and
`docs/reference.md` compares them with the reference. `?dev` on the address exposes the running game
as `jotun` in the console, and `lab.html` stages scenes for screenshots.

`gallery.html` opens staged moments in the real game and `sounds.html` plays every sound. With `?dev`, the pause screen has a
button that copies the run, and `node tools/replay.mjs run.json` plays it back. Clip That on the pause and death screens replays the
last 30 seconds from the game's own state (`src/film.js`, `src/replay.js`), and Save Clip keeps it on the Clips board on the main menu (`src/clips.js`, `ui/clips-screen.js`). The copy button beside it gives about 13,000 characters,
which the Clips board plays again when you paste them there.
`node tools/replay.mjs paste.txt` plays such a paste back without a browser.
`node tools/clip-check.cjs` opens every kind of clip in a real browser. `docs/tricks.md` lists what the rules allow.

Three.js is included under its MIT license in `vendor/`.

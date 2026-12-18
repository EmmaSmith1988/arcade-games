# Gravity Golf - credits

- Engine: [Phaser 3](https://phaser.io) (MIT licence), bundled in `lib/phaser.min.js`.
- Font: Michroma (SIL Open Font Licence), via Fontsource, bundled in `fonts/`.
- Art and sound in `assets/` were generated for this game (planets, nebula, ball, portal, flag, UI, sound effects, ambient loop) and are free to reuse here.

Extra art (sector backgrounds, asteroids, beams, black holes) comes from `make_assets_extra.py`.

Levels live in `levels.js`; run `node check-levels.js` to check every level can be finished.

To swap in an asset pack (e.g. Kenney.nl, CC0), drop the PNGs into `assets/` with the same file names, or change the keys in `Preload.preload()` in `game.js`.

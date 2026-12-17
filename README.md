# Arcade

Small browser games in plain HTML/JS/canvas. Each game lives in its own folder.

- `index.html` - landing page
- `gravity-golf/` - Gravity Golf
- `gravity-golf-hd/` - the same game rebuilt with Phaser 3 and image/sound assets (compare with the classic)

## Publish with GitHub Pages

1. Create a new repo on GitHub (e.g. `arcade`) and push these files to `main`.
2. Repo **Settings > Pages**: set Source to "Deploy from a branch", branch `main`, folder `/ (root)`.
3. After a minute it's live at `https://<your-username>.github.io/arcade/`.

Tip: pin the repo on your GitHub profile and put the live link in the repo's About box.

## Adding a game

Make a new folder (e.g. `my-game/` with its own `index.html`), then add a card for it in the root `index.html`.

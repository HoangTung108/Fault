# Emberwake

A Phaser 3 and strict TypeScript starter with one complete side-scrolling adventure, **The Drowned Coast**. The simulation, saves, input maps and inventory work independently of Phaser. The package includes optional grid, movement and aiming helpers for other genres. Only the coast has a finished campaign and artwork.

## Play

Upload **game.zip** to a static game host or serve the extracted files over HTTP(S). Keep `index.html` at the root, preserve the asset directories and enable normal JavaScript module MIME types. A subdirectory works. Opening a file URL can block modules, requests and saves. The deployed game has no server logic, dependencies on a CDN or account requirements.

Meet Mira to the right of the starting point. Collect three gold sparks. Strike the crate, jump the spikes, and use the flag to heal and set a checkpoint. The second spark floats above a platform east of the flag. Pull the lever beyond the third spark. Talk to Mira again, take the key, interact at the gate and walk through the portal. You can collect sparks before accepting the quest.

| Action | Keyboard or mouse | Standard controller |
|---|---|---|
| Move | A / D or left / right arrows | Left stick or D-pad |
| Sprint | Hold left Shift | Left bumper |
| Jump twice | Space or up arrow | South |
| Blade combo | Hold J or primary click | West |
| Dash | K | East |
| Fire bolt | L or secondary click | Right bumper |
| Talk or activate | E | North |
| Inventory | I | Select |
| Pause | Escape | Start |
| Menu navigation | Arrows or Tab, Enter, Escape | Stick or D-pad, South, East |

On touchscreens drag the left stick farther to run. Use ↑ to jump, ╱ to strike, » to dash, ◎ to fire and ! to interact. Landscape gives the largest playable area. Settings includes language, controls, volume, motion, contrast, scaling and difficulty. Difficulty sets enemy health when entering a level.

**Saves** use browser storage per origin. Level select cycles through three independent slots. Save files provides JSON import, export and reset. Automatic saves follow pickups, the checkpoint, dialogue, lever and completion. Manual save is on Pause. Returning restores the checkpoint or spawn, quest, score and bag. Enemy positions, cooldowns and live projectiles reset. Death allows another attempt with full health. Export before moving between hosts or clearing browser data.

## Develop

Tested with Node 26 and npm 11. Use `npm ci` for the locked versions or `npm install`. Only development and packaging use Node.

```sh
npm install
npm run dev
npm run typecheck
npm run lint
npm test
npm run build
npm run package
npm run smoke
npm run source
```

- `npm run art` rebuilds the generated pixel art, icons, atlas and sample Tiled map. Back up custom replacements before regenerating. The checked-in assets are ready to use.
- `npm run package` typechecks, tests, builds `dist/` with Vite, validates file names, signatures and links, checks runtime references, writes `game.zip` and compares each decompressed entry with the corresponding build file. The hard limit is 200,000,000 bytes exclusive. Keep releases under 180 MB. Run lint separately.
- `npm run smoke` serves `dist/` under `/game/` on a temporary loopback port and starts installed Microsoft Edge using Playwright Core. Set `BROWSER=chrome` to use installed Chrome. Set `DEV_URL` to test a running dev server. Set `ROUTE=1` to play through the exit as well. In PowerShell use `$env:ROUTE='1'`. Screenshots use the ignored `.preview-*.png` names.
- `npm run source` builds **emberwake-source.zip** with editable code, docs, tests, lockfile and asset sources. Keep this archive separate from the playable upload.
- Format with `npx prettier --write src tests scripts`. Run `npm audit` after dependency changes. Third-party license text is generated into `public/notices.html` on dev and build.

## Deployment

The build contains `index.html`, `manifest.webmanifest`, `service-worker.js`, `notices.html`, `icons/` and `assets/` with minified JS and CSS, local fonts and game data. It requires no rewrite rules. Use HTTPS for installation and service workers. The optional worker uses network first with cached responses on failure. Only previously fetched assets are available offline. Visit gameplay online after registration before testing offline. Bump the cache suffix when changing the cache format. Remove registration in `src/main.ts` to disable caching on a new deployment.

Start with this HTTP Content-Security-Policy on a staging host. Phaser and UI scaling use element styles. Adapt the embedding policy to the host if needed. Keep dynamic content in text nodes and keep credentials outside the client.

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'
```

See [Architecture and extensions](docs/architecture.md), [test checklist](docs/testing.md) and [file tree](docs/tree.md). This project uses the existing [MIT license](LICENSE). Font and dependency licenses are in [notices](public/notices.html).

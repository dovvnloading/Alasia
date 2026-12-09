# Marlbank playable prototype

## Scope

The root application is a short, single-player 3D field mission on Marlbank. It follows a Shorer from Low Quay to Gauge Steps and South Cut, then back to the ferry crew. Its complete progression is: speak to Siv, record the gauge displacement, find three iron fittings, defeat the loaded keeper, repair the sluice, and return to Siv.

This prototype establishes movement, combat, interaction, authored voxel environments, character animation, the interface and browser delivery. It does not implement the entire Fourth Bell campaign, other islands, multiplayer, a general terrain-building system, or the Sounder and Linewright professions. The earlier Market Steps study remains separate and is included in the static site.

## Application structure

| File | Responsibility |
| --- | --- |
| `index.html` | Accessible DOM shell, loading/menu presentation, HUD, dialogue and panel containers. All application paths are relative. |
| `game/main.js` | Rendering setup, player input, simulation integration, cameras, UI, interactions and browser lifecycle. |
| `game/player-combat.js` | Shared player action timings, stamina costs/recovery, strike selection and dodge commitment. |
| `game/world.js` | Marlbank layout, ground height, walkable areas, collisions, interaction locations, encounter locations and environmental animation. |
| `game/world-art.js` | Reusable procedural geometry for masonry, timber, shoreline props and other environment details. |
| `game/characters.js` | Original voxel character construction, articulated parts and character animation. |
| `game/bridleshell.js` | Articulated six-legged shore creature, including shell ridges, feelers and exposed rear hinge. |
| `game/systems.js` | Renderer-independent quest rules, dialogue, validated save state, collision movement, enemy behavior and attack geometry. |
| `game/ui.js` | HUD updates, conversations, journal, chart, settings and keyboard-accessible panels. |
| `game/effects.js`, `game/audio.js` | Reusable combat feedback and synthesized ambient/action sound. |
| `game/style.css`, `game/responsive.css` | Muted interface palette, desktop layout and touch/responsive presentation. |
| `game/vendor/` | Pinned Three.js browser modules and upstream license. No runtime CDN request is necessary. |
| `tests/player-combat.test.mjs` | Player commitment, stamina recovery, counter/load consumption and failed-action invariants. |
| `tests/systems.test.mjs` | Deterministic tests for the field mission and the underlying movement, combat and persistence rules. |
| `tests/browser-journey.mjs`, `tests/mobile-acceptance.mjs` | Optional isolated Chromium acceptance tests using real keyboard and touch input. |
| `tests/published-smoke.mjs` | Short real-browser smoke test against the published GitHub Pages URL. |
| `scripts/` | Dependency-free Node.js syntax checks, static build and development/preview server. |

Environment and character geometry are created procedurally from authored dimensions and palettes. Repeated detail is combined into larger vertex-colored meshes instead of giving every small voxel its own draw call. Characters use separate articulated parts so their work tools, coats and limbs can move. These are implementation choices, not a measured performance guarantee.

The presentation uses WebGL through Three.js. Gameplay-critical messages, bars, objectives and conversations live in the DOM alongside the canvas. The application remains a static website, with no game server, authentication service or remote save backend.

## Gameplay contracts

`createProgress()` returns the versioned field state. `objectives(progress)` exposes a single current objective, including its target interaction ID. `interact(id, progress, context)` mutates the field state and returns the conversation or observation for the UI. Reading the gauge and collecting fittings before accepting the job is supported; the final repair still requires the work order, the measurement, all three fittings and the keeper's defeat.

Every salvage pickup and defeated actor has a stable ID. Repeating an interaction or replaying a defeat event cannot grant the same fitting twice. The fitting count is capped at the three collars required by the mission.

`createEnemy(kind, x, z, id)` initializes an encounter actor. `advanceEnemy(enemy, player, dt, { move })` mutates its state and emits events. The collision callback resolves movement before a rush can attempt contact. Windups lock their origin, direction and shape; a visible lane or sector uses the same dimensions as `attackHits`. An `attack` event starts the swing or rush, while `strike` attempts damage. The rush can attempt contact only once and stops against world collision.

The Bridleshell has frontal armor, a committed straight rush and an exposed recovery. Held workers make slower forward strokes. The keeper alternates narrow overhead lanes and broad sweeps. Crossing half health interrupts the keeper into a 1.45-second opening; phase two then introduces a delayed radial slam. Health budgets are unchanged from 0.2: 64 for the small enemies and 280 for the keeper.

`resolveEnemyHit` applies directional armor, vulnerability and poise before mutating HP. Breaking poise gives a bounded opening; hits cannot continually extend an existing stagger, and a short poise lock follows it. The thin pale bar under enemy vitality displays accumulated balance pressure.

Player strikes use durations of 0.52, 0.58 and 0.68 seconds, with stamina costs of 12, 14 and 18. Their mechanical contact point matches their authored animation. A 40-load release lasts 0.78 seconds. Ordinary strikes permit a dodge after contact; the heavier release commits for longer. Stamina recovery waits until the current action and its short expenditure delay have ended, so holding Strike cannot sustain an unlimited chain. Sprinting also costs stamina.

A normal facing brace absorbs a hit at a stamina cost. Raising the brace within 0.18 seconds of contact earns a true brace: low stamina cost, more load, an enemy interruption, and a 1.4-second opportunity for a stronger counter. Timing follows the original input press through other actions; holding Q through an attack cannot manufacture a new timed brace. A fresh brace clears older buffered strikes. Insufficient guard stamina breaks the brace, and attacks from behind still land.

`resolveMovement` treats the player as a circle against world obstacles and walkable ground. Movement is subdivided to prevent a fast dodge crossing a thin obstacle. Separate horizontal axes allow sliding along walls. Ground checks include the body's edge, not only its center.

Enemy time advancement is capped after a long frame so returning to a suspended tab does not fast-forward an entire fight. This is a local prototype simulation; it does not claim network determinism.

## Presentation refinement · 0.3

Voxel mesh generation bakes local surface occlusion into vertex colors. Human rigs articulate elbows, knees and ankles; foot targets keep boots planted in the deeper brace and release poses. The release links both hands to the actual hammer shaft. Creature windups, active attacks and recovery poses follow the combat state rather than returning to idle on a separate fixed timer.

The shore uses 18 static mesh batches. Building silhouettes, paving aprons, mortar, drains and tidal rocks establish different working spaces while keeping the quest and encounter routes clear. Cloth, reeds and water add restrained environmental movement. Cooler overcast lighting and flat slate UI panels replace the earlier olive cast. A closer camera uses a small movement lead and combat pullback, while reduced motion removes camera impulses and reduces hit-stop.

## Saves

The save schema is version 1. It records the work order, observations, fittings, stable defeated/collected IDs, repair and completion flags, checkpoint, health, restoratives and basic play statistics. `serializeProgress` writes only the validated schema. `loadProgress` accepts JSON or an object and returns an independent validated state, or `null` for a corrupted or incompatible record.

The loader bounds numeric resources, rejects non-finite coordinates and invalid field types, removes duplicate IDs and rejects impossible completed-repair states. The caller is responsible for presenting a recovery path when browser storage is unavailable. Local progress is device/browser-specific; clearing site data clears that progress.

## Commands

Use Node.js 24 to match CI. The runtime renderer is already in `game/vendor`, so installing dependencies is not required to run these commands.

```sh
npm run dev
npm run check
npm test
npm run build
npm run dev -- --dir dist
```

The development server listens on `0.0.0.0`, using port 4173 by default. `PORT` or `--port` changes the port; `SERVE_DIR` or `--dir` chooses the directory relative to the repository. It serves file MIME types, supports GET and HEAD, returns missing resources as 404, rejects hidden-path access and keeps resolved symlinks within the serving root. It is a development server, not a separate production service.

The build copies `index.html`, `.nojekyll`, `LICENSE`, `game/` and `studies/` into `dist/`. It validates the browser entry point and vendor files, refuses symlinks, and stages the new output before replacing the previous build. It makes no network requests and requires no bundler. Previewing `dist/` checks the same relative URLs that GitHub Pages serves.

## GitHub Pages

The repository Pages source must be set to **GitHub Actions**. `.github/workflows/pages.yml` runs syntax checking, automated tests and the static build for pull requests and pushes to `main`. Only a successful `main` build is uploaded and deployed. A manual workflow run is also supported; deployment is restricted to `main`.

The game is published at **https://dovvnloading.github.io/Alasia/**. Alasia is a public repository and its Pages source is GitHub Actions. The first public deployment succeeded on 9 December 2026 ([deployment run](https://github.com/dovvnloading/Alasia/actions/runs/48379439723)).

Publication is enabled automatically for public repositories. A private fork must have a GitHub plan that supports Pages and the repository Actions variable `ENABLE_PRIVATE_PAGES` set to `true`. Validation and builds still run when publication is disabled.

The workflow follows GitHub's documented custom workflow sequence: configure Pages, upload the static artifact, then deploy it in a dependent job with `pages: write` and `id-token: write`. Deployment uses the `github-pages` environment. All game assets are addressed relative to the root HTML or their importing module, allowing deployment at `/Alasia/` rather than requiring a domain root.

Official references:

- [Using custom workflows with GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
- [Configuring a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- [Building and testing Node.js](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs)

## Validation and limits

The automated gameplay tests cover the full work sequence with save/reload, out-of-order exploration, premature repairs, duplicate loot/deaths, invalid saves, resource bounds, fast movement against thin walls, wall sliding, body clearance at shore edges, locked enemy windups, dodging an attack arc, keeper lane/sweep/radial attack patterns, collision-stopped rushes, directional armor, bounded poise breaks, timed/held/exhausted guards, player action commitments, resource consumption, 30/60 Hz behavior consistency, dead actors, and safe-point restoration. The existing Market Steps tests remain part of `npm test`.

Syntax checks and state tests do not establish rendering quality or a frame-rate benchmark. Browser acceptance should separately include starting a new run, mouse and keyboard play, touch controls, every objective through completion, death/recovery, save/resume, resizing, pause/focus behavior, sound settings and missing-WebGL fallback. Review both the source server and the built site under the actual GitHub Pages project path. Record browser/device and observed issues before making compatibility or performance claims.

### Browser acceptance

The local browser tests start their own static server and use an isolated Chromium profile. They drive normal keyboard, pointer and touch input. The `?debug=1` query exposes a read-only `window.__alasia.snapshot()` for assertions; it does not provide a way to move characters, grant items or change mission state.

On a development machine, install the optional test tools without changing the project lockfile:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
npm run test:browser
npm run test:touch
npm run test:published
```

`CHROMIUM_EXECUTABLE_PATH` can select an existing Chromium binary for the local journey and touch tests. The scripts also support the optional `@sparticuz/chromium` package for environments where a portable browser is needed. The browser tests write screenshots and JSON evidence to the ignored `test-results/` directory. These tools are not downloaded by the game or the normal build.

After a successful Pages deployment, a separate CI job installs pinned Playwright and portable Chromium packages and runs `tests/published-smoke.mjs` against the actual HTTPS page. It checks loading, rendering, movement, the Siv interaction and pause behavior, then uploads screenshots and JSON evidence. Pull-request validation and the static build remain independent of browser downloads.

The desktop script follows Siv's work order, records the gauge, collects fittings through actual play, fights the keeper, repairs South Cut, returns to Siv and reloads the completed save. It also checks that opening the journal pauses the simulation. The touch script checks simultaneous joystick movement and bracing, independent finger releases, the Siv conversation, the journal, the chart, pause/resume and HUD bounds in portrait and landscape.

On 9 December 2026, the complete desktop journey passed in isolated Chromium 158.0.8127.0: all six enemies were defeated, all three fittings were recovered, the sluice was repaired, the ending was reached, and a real reload/Continue preserved completion and the defeated actors. The run produced no page or console errors. Touch acceptance separately passed at 390 × 844 and 844 × 390 with no page or console errors, including simultaneous movement/bracing and independent finger releases.

These are browser acceptance results and viewport/input emulation, not physical-device performance measurements. Actual desktop game and title captures are saved in `docs/04-presentation/`. Physical iOS/Android devices and other browser engines still need compatibility and performance testing. Each successful deployment is followed by the separate hosted smoke check described above; its screenshots and JSON evidence are retained in GitHub Actions.

### Refinement acceptance · 0.3

The 0.3 rules suite contains 32 tests, including the current naming update’s old-save migration case. Added checks cover the committed player actions, resource conservation after rejected inputs, armor and recovery bonuses, bounded poise breaks, exact rush contact after collision, keeper phase geometry, timed guard, and awareness ranges at the authored approach points.

The final desktop run on 9 December 2026 cleared all six enemies, exercised rush/stroke/overhead/sweep/slam, earned five true braces, used two dodges and ten exposed hits, completed the mission, and restored its completed save. It recorded no deaths or page/console errors. Touch acceptance passed at 390 × 844 and 844 × 390, including simultaneous movement and bracing, separate finger releases, conversations and pause. A shorter-screen camera adjustment keeps the character larger in landscape phone windows.

The desktop acceptance driver now deliberately reads the attack warnings, dodges, raises timed braces, and strikes during openings. Its read-only report records blocks, true braces, dodges, exposed hits and observed attack patterns. It must earn at least one timed brace and recovery hit through ordinary input before it can accept the completed mission. Current captures use the canonical Marlbank / The Fourth Bell title; previous captures remain in the presentation archive.

## Asset provenance

World and character meshes are authored in this repository as procedural geometry. Three.js is the bundled external renderer; retain `game/vendor/THREE-LICENSE.txt` when redistributing the static build. The repository's existing AGPL-3.0 license remains in place. Any future external models, textures, audio or fonts need their own provenance and compatible redistribution rights.

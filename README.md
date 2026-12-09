# Alasia: The Fourth Bell

*A maritime dark-fantasy action RPG.*

## [Play Marlbank — The long board](https://dovvnloading.github.io/Alasia/)

The game is live on GitHub Pages. Open the link in a browser with WebGL 2 support, then choose **Enter Marlbank**. No install or account is required.

Walk the low shore as a **Shorer** in a short, complete field mission. Speak to Siv, read the displaced gauge, recover three iron fittings, break the load at South Cut, and bring the ferry crew a shore that will hold. The harbor, characters, work tools and props are built from original voxel geometry, with a muted slate, chalk, charcoal and rust palette.

This is a single-player browser prototype of Marlbank, with exploration, conversations, telegraphed combat, bracing and load release, a keeper encounter, a field journal, a shore chart and local progress saves. It includes one playable profession and one mission. The wider campaign, other islands and the Sounder and Linewright professions remain design work.

![Marlbank in the playable 0.3 build, with detailed voxel shorehands, worn stone, a working quay and flat slate interface](docs/04-presentation/marlbank-prototype-play.jpg)

*Actual in-game capture. [View the title scene](docs/04-presentation/marlbank-prototype-title.jpg).*

### Gameplay and visual refinement · 0.3

The Shorer now has three distinct hammer strikes, a committed heavy release, stamina-driven footwork, and a timed **true brace** that opens an enemy to a stronger counter. Shell plates deflect frontal blows; flanking, broken balance, and recovery windows reward deliberate attacks. Ground warnings match the actual strike shapes. The keeper alternates overhead and sweep attacks, then adds a delayed radial blow after its bindings break.

Characters have sculpted voxel surfaces with baked ambient shading, articulated shoulders, elbows, knees and ankles, planted feet, and separate strike, brace, dodge and recovery poses. Marlbank has more distinct working buildings, broken masonry transitions, drainage, fractured tidal rocks, moving cloth and shoreline foam. The camera sits closer and follows the action with restrained impact feedback; the interface uses flat slate panels and muted chalk/rust accents.

### Recoverable equipment

Twenty authored pieces can be recovered from Marlbank’s six hostile encounters and the Reedward work stores. Each defeated enemy leaves a visible, chalk-ringed bundle containing two or three useful parts; approach and press **E** to recover them. The stores yield five spare pieces alongside the mission collar. Four individually illustrated pieces (Heron-foot return shoe, Third-course witness pin, Red-loop catch and Hatch-runner’s heel irons) have material studies, workshop histories and distinct combat tradeoffs. Uncollected bundles remain near the defeat location through death and reload, and appear as hollow brass diamonds on the shore chart. Drops are moved only when needed to keep them on accessible ground. Open **Field journal (Tab) → Equipment** (or Equipment in the pause menu) to compare actual fitted and candidate values, view the recovery ledger, fit one hammer part, harness and footwear, or return to the standard kit. Move clear of enemies and finish the current action before refitting. Equipment and selections survive saves and deaths; older saves recognize previously recovered sources. No equipment is needed to finish the field mission.

### Controls

| Action | Keyboard / mouse |
| --- | --- |
| Move | **W A S D** or **arrow keys** |
| Run | Hold **Shift** while moving |
| Strike | **J** or **left mouse** |
| Brace | Hold **Q** or **right mouse**; raise just before impact for a true brace |
| Release accumulated load | **R**, with at least 40 load |
| Dodge | **Space** |
| Use a field dressing | **F** |
| Talk, inspect or repair | **E** near the marked person or object |
| Field journal | **Tab** |
| Shore chart | **M** |
| Rotate the view | **Z / C** |
| Zoom | **Mouse wheel** |
| Pause / close a panel | **Esc** |
| Show controls | **H** |

Touch controls provide a virtual movement stick and on-screen action buttons. The game runs in the page; no account or game download is required. Progress belongs to the current browser and device.

### Run or build locally

Use Node.js 24, matching the publishing workflow. Three.js is vendored with its license, so these commands require no package download:

```sh
npm run dev
```

Open `http://localhost:4173/`. Serve the files over HTTP; the 3D prototype uses ES modules and should not be opened through `file://`.

```sh
npm run check
npm test
npm run build
npm run dev -- --dir dist
```

The static build is written to `dist/` and works under a GitHub Pages project path such as `/Alasia/`. Set the repository's **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The [publishing workflow](.github/workflows/pages.yml) checks, tests and builds changes on pull requests. In a public repository, pushes to `main` publish the successful build. For a private repository on a Pages-capable plan, also set the repository Actions variable `ENABLE_PRIVATE_PAGES` to `true`. The workflow can also be run from the Actions tab. See [prototype architecture and validation](docs/05-engineering/playable-prototype.md).

Optional real-browser acceptance scripts cover the complete field mission and touch input. They require Playwright and a Chromium installation; they are separate from the dependency-free build and unit tests. Setup and commands are in the [validation notes](docs/05-engineering/playable-prototype.md#browser-acceptance).

## The Fourth Bell

Siv walks out onto the ferry plank you mended and gives a little bounce. The passengers laugh. Minutes later, she is down under the quay with her hand knotted in another worker's belt, holding his mouth above the water. Something in the wall keeps lifting his arm. Your stamp is on the order that let the sea in.

Across the Sound a grain ship is unloading in Verran. Its harbor stays level because the great jacks at Selwick drive the strain through the rock into Marlbank. Every sling the crew takes ashore costs the island beneath your feet. You have six high waters before the repair at South Cut gives way.

The last time a shore went under, Ada Sen was the girl at the ferry rail. People had started uphill. She called them back. A boat was coming, and she had a brass tally to prove it. On one exceptional ebb you can go down with her to the ruined Market Steps and put your hand in the socket where she left it.

Read [The Fourth Bell, the complete three-act campaign](docs/02-narrative/campaign-spine.md). The [scene scripts](docs/02-narrative/writing-and-quest-standards.md) and [principal cast](docs/02-narrative/cast-and-arcs.md) accompany the manuscript. The broader campaign remains in narrative preproduction; the Marlbank prototype above gives its opening shore a playable form. An earlier short browser study follows Ada's crossing to Sere.

## Explore the Inner Sound

Open the [playable world atlas](docs/01-world/playable-world-atlas.md) for the basin chart, six illustrated shore plans and close-ups of Gauge Steps, South Cut and the Outer Sill. Each district follows the ground players can cross and what changes on their way back.

## Play Market Steps

On GitHub, choose **Code → Download ZIP**, extract it and open [studies/market-steps.html](studies/market-steps.html) in a browser. It runs offline. You arrive at an exceptional ebb with Ada Sen, who worked the landing when there was still a town here. Pick where the pilot should put the skiff, get Ada across the old market, and bring home one half of a passage tally. In Verran you can find out where the missing ferry went and what became of a family who rented a room behind the oven. Use the action buttons with a pointer or Tab and Enter.

For the opening on Marlbank, read [The long board](docs/03-gameplay/marlbank-field-sequence.md). For the working settlements across the Sound, read [Three landings in the Inner Sound](docs/01-world/island-life.md).

## The foundation — organized by discipline

| Area | Read |
| --- | --- |
| **Creative direction** | [World and story identity](docs/00-foundation/creative-constitution.md) · [Working glossary](docs/00-foundation/glossary.md) |
| **World** | [Physical premise](docs/01-world/seed-and-laws.md) · [Places and people](docs/01-world/atlas-and-societies.md) · [History](docs/01-world/history-and-daily-life.md) · [Routes and connections](docs/01-world/network-and-route-map.md) |
| **Story** | [Three-act campaign treatment](docs/02-narrative/campaign-spine.md) · [Character arcs](docs/02-narrative/cast-and-arcs.md) · [Scenes, quests and dialogue](docs/02-narrative/writing-and-quest-standards.md) |
| **Gameplay** | [Combat direction](docs/03-gameplay/combat-specification.md) · [Shorer, Sounder and Linewright](docs/03-gameplay/starter-classes.md) · [Enemies, loot and progression](docs/03-gameplay/enemies-loot-and-progression.md) |
| **Art and sound** | [Visual and audio direction](docs/04-presentation/visual-and-audio-direction.md) |
| **Development** | [Three.js architecture](docs/05-engineering/technical-architecture.md) · [Development outline](docs/06-production/development-outline.md) |

## Working approach

Write and build from the **seed outward**. Keep geography, history, social structure, enemy ecology and classes connected to things that actually happened in the world. Favor a smaller number of distinctive, fully realized places and mechanics over an ever-expanding inventory of names. Challenge tired language, derivative designs and easy plot devices by improving them in the work itself.

The first playable area is **Marlbank**: Low Quay, Gauge Steps, Reedward and South Cut. It provides a concrete place to express the world and test the combat, without treating the rest of the narrative as a bureaucratic dependency.

The existing repository [LICENSE](LICENSE) is AGPL-3.0; music, art, fonts, commissioned work and other assets will need appropriate rights. No third-party game assets or UI designs are to be copied.

The Sere study uses an illustrated, turn-based chart. The Marlbank prototype implements a short Shorer field mission; the other two professions and the full Three.js campaign remain design work.


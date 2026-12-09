# Alasia: Lost Isles

*A maritime dark-fantasy action RPG.*

## Play Orren — The long board

**Publishing status:** the playable build and GitHub Pages workflow are implemented. GitHub currently requires a plan upgrade or a public repository to publish this private repository. The deployment URL will be added once publication is enabled.

Walk the low shore as a **Shorer** in a short, complete field mission. Speak to Siv, read the displaced gauge, recover three iron fittings, break the load at South Cut, and bring the ferry crew a shore that will hold. The harbor, characters, work tools and props are built from original voxel geometry, with a muted slate, chalk, moss and rust palette.

This is a single-player browser prototype of Orren, with exploration, conversations, telegraphed combat, bracing and load release, a keeper encounter, a field journal, a shore chart and local progress saves. It includes one playable profession and one mission. The wider campaign, other islands and the Sounder and Linewright professions remain design work.

![The playable Orren harbor, with detailed voxel characters, weathered masonry, workboats and a muted interface](docs/04-presentation/orren-prototype-play.jpg)

*Actual in-game capture. [View the title scene](docs/04-presentation/orren-prototype-title.jpg).*

### Controls

| Action | Keyboard / mouse |
| --- | --- |
| Move | **W A S D** or **arrow keys** |
| Strike | **J** or **left mouse** |
| Brace | Hold **Q** or **right mouse** |
| Release accumulated load | **R**, with at least 40 load |
| Dodge | **Space** |
| Use a restorative | **F** |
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

Across the Sound a grain ship is unloading in Verran. Its harbor stays level because the great jacks at Selwick drive the strain through the rock into Orren. Every sling the crew takes ashore costs the island beneath your feet. You have six high waters before the repair at South Cut gives way.

The last time a shore went under, Ada Sen was the girl at the ferry rail. People had started uphill. She called them back. A boat was coming, and she had a brass tally to prove it. On one exceptional ebb you can go down with her to the ruined Market Steps and put your hand in the socket where she left it.

Read [The Fourth Bell, the complete three-act campaign](docs/02-narrative/campaign-spine.md). The [scene scripts](docs/02-narrative/writing-and-quest-standards.md) and [principal cast](docs/02-narrative/cast-and-arcs.md) accompany the manuscript. The broader campaign remains in narrative preproduction; the Orren prototype above gives its opening shore a playable form. An earlier short browser study follows Ada's crossing to Sere.

## Explore the Inner Sound

Open the [playable world atlas](docs/01-world/playable-world-atlas.md) for the basin chart, six illustrated shore plans and close-ups of Gauge Steps, South Cut and the Outer Sill. Each district follows the ground players can cross and what changes on their way back.

## Play Market Steps

On GitHub, choose **Code → Download ZIP**, extract it and open [studies/market-steps.html](studies/market-steps.html) in a browser. It runs offline. You arrive at an exceptional ebb with Ada Sen, who worked the landing when there was still a town here. Pick where the pilot should put the skiff, get Ada across the old market, and bring home one half of a passage tally. In Verran you can find out where the missing ferry went and what became of a family who rented a room behind the oven. Use the action buttons with a pointer or Tab and Enter.

For the opening on Orren, read [The long board](docs/03-gameplay/orren-field-sequence.md). For the working settlements across the Sound, read [Three landings in the Inner Sound](docs/01-world/island-life.md).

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

The first playable area is **Orren**: Low Quay, Gauge Steps, Reedward and South Cut. It provides a concrete place to express the world and test the combat, without treating the rest of the narrative as a bureaucratic dependency.

The existing repository [LICENSE](LICENSE) is AGPL-3.0; music, art, fonts, commissioned work and other assets will need appropriate rights. No third-party game assets or UI designs are to be copied.

The Sere study uses an illustrated, turn-based chart. The Orren prototype implements a short Shorer field mission; the other two professions and the full Three.js campaign remain design work.


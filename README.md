<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEmat: the EDGEmodders material editor for Cyberpunk 2077. Edit Cyberpunk 2077 materials and see the result. Edits .mi, .mt and .mlsetup files, engine REDbridge, MIT." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEmat/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: 0.6.0 preview">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <img src="docs/assets/brand/badges/files.svg" alt="edits: .mi .mt .mlsetup">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

The EDGEmodders material editor for Cyberpunk 2077, a VS Code extension in the EDGE family. Pick a garment, click a layer, choose a color and see it on the model. Or skip the UI: EDGEmat's MCP server lets REDagent or Claude do it when you say "make this jacket red".

It edits multilayered materials (`.mlsetup`, `.mltemplate`, `.mlmask`) first, then material instances and templates (`.mi`, `.mt`). Game files are read and written through [REDbridge](https://github.com/Edgemodders/REDbridge), the same engine [REDcode](https://github.com/Edgemodders/REDcode) uses. The material library is built from your own game, so it is always current.

**[Read the docs](https://edgemodders.github.io/EDGEmat/)** &middot; [Design](docs/design.md) &middot; [Dev setup](docs/dev-setup.md)

> [!NOTE]
> **Status: 0.6.0 preview released on 2027-01-02** on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=edgemodders.edgemat) and [Open VSX](https://open-vsx.org/extension/edgemodders/edgemat), with its MCP server on npm (`@edgemodders/edgemat-mcp`), the core for other tools (`@edgemodders/edgemat-core`), and a page on [Nexus Mods](https://www.nexusmods.com/cyberpunk2077/mods/35422). New in 0.6.0: **Match a Picture**, game surfaces in layers that look like a picture of a texture, such as a generated model's; **Make a Surface from a Picture**, for a material the game does not have; the **Looks editor**, a mesh's looks part by part; **View in Shadow Box**, a material as your running game draws it; Find is now **Game Items**, with a filter in every view; and **Connect an Assistant** for seven assistants. New in 0.5.0: **New Color**, a color a surface does not offer, such as beige on painted metal; **Compose a Material**, a whole worn material from a base and layers of rust, dirt or scratches, with no mask to paint; and fixes in View in 3D. New in 0.4.0: **View in 3D looks far more like the game** (with REDcode 0.10.19): shine, bumps, glass and glow, car paint's clear coat, decals, hair, skin tones and eyes, and layered materials drawn live, so setup editor edits show as you make them; game surfaces and materials on a game mesh on the Desk; the **Project** view; layers on a prop's part as a new look, and decal materials, for EDGEfab; a wiki button on every view. New in 0.3.4: **your AI keys are shared by every EDGE tool**, set once in REDcode's Keys view; View in 3D shows a glowing material's glow color and a material's tint, and follows a prop's part as you change it; the Desk's **Remove**. New in 0.3.3: **game materials on a prop's parts** (a game surface in a color, a game material such as glass or a glow, or back to the model's own texture), for EDGEfab's props and any mesh in your project; the setup editor's map **zooms and moves**; View in 3D shows each layer's own surface and grain; and New Material's **bumps** now show on clothing and come out raised. New in 0.3.2: **the Desk**, where meshes and setups wait, with your edits and variations, until they go into a project; **which item to try it on**, with the REDnode Console command that gives V the item; colors closer to the game (a microblend cuts its mask); **Open in EDGEmat** and **Open Material in EDGEmat** on a right-click; the **Game Materials** view (called Library up to 0.3.1), with a filter; and for assistants `mat_desk`, `mat_restyle` (with patterns), `mat_reshape` and `mat_from_model`. Before it: a list of every surface and microblend in your game, built from the game (M1); surface pages, the setup editor, Find and View in 3D (M2); editing and Save to Project, and New Material from words or a photo (M3), each seen in the game. The Wardrobe Designer, a REDnode app for players, has its own release. Next: light closer to the game's (M5), and a game item's plain materials (M6). The manual, with two tutorials: [edgemodders.ai/wiki/edgemat](https://edgemodders.ai/wiki/edgemat/).

## Repository layout

| Path | Contents |
|---|---|
| `extensions/edgemat` | The VS Code extension. `src/core` is everything that is not UI, with no VS Code imports |
| `packages/edgemat-mcp` | The MCP server, bundling the extension's core (`@edgemodders/edgemat-mcp` on npm) |
| `packages/edgemat-core` | The core as a package for other tools (`@edgemodders/edgemat-core` on npm) |
| `apps/wardrobe-designer` | Wardrobe Designer, a REDnode app for players, released on its own ([its page](docs/wardrobe-designer.md)) |
| `docs/` | Documentation site: the progress log, the changelog, the tests, the design, the behavior spec, dev setup |
| `nexus/` | The Nexus Mods page source ([mod 35422](https://www.nexusmods.com/cyberpunk2077/mods/35422)) |
| `tools/` | Release steps (`release/`) and the banner, icon and badges (`brand/`) |

## For other tools

| Use | How |
|---|---|
| From a VS Code extension | `vscode.extensions.getExtension("edgemodders.edgemat")`, activated, exports `EDGEmatApi` ([`src/api.ts`](extensions/edgemat/src/api.ts); `apiVersion` 1): `renderMaterials` for a 3D view, `onDidChangeMaterials`, `materialsFromModel`, and a prop's parts (`parts`, `usePartSurface`, `usePartMaterial`, `partBackToModel`). REDcode's 3D view and EDGEfab use it. The old type name `EdgematApi` is a deprecated alias |
| From Node, without VS Code | `@edgemodders/edgemat-core`: the same core the extension runs, on a REDbridge it starts (`BridgeClient`) or one your tool already has (`bridgeOver`, which forwards each call). Before 1.0, a change to an export's request or result is at least a minor version, named in the changelog |
| From an assistant | `@edgemodders/edgemat-mcp`, the MCP server; the extension's **Connect an Assistant (MCP)...** sets it up |

## Prior art

EDGEmat learns from [MlsetupBuilder](https://github.com/Neurolinked/MlsetupBuilder) by Neurolinked, the multilayered material editor modders know, and from [WolvenKit](https://github.com/WolvenKit/WolvenKit) and the [modding wiki](https://wiki.redmodding.org/). It is a new editor, written from scratch, with none of their code or data. See [the design](docs/design.md#prior-art-and-how-edgemat-uses-it).

## Legal

EDGEmat is MIT. Like REDcode, it talks to REDbridge (GPL-3.0, because it links WolvenKit) only as a separate process and never links it. This repository contains no game files and no data extracted from them. Single-player modding only. EDGEmat is not affiliated with CD Projekt RED.

## License

[MIT](LICENSE)

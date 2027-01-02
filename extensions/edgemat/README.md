# EDGEmat

The EDGE material editor for Cyberpunk 2077. Part of the EDGE modding platform by [EDGEmodders](https://github.com/Edgemodders).

**Version 0.6, a preview: read, recolor, compose and make materials, and save them into your mod project.** Each was tested in the game. EDGEmat adds its own place in the activity bar:

| Part | What it does |
|---|---|
| **Game Materials** | Every surface (multilayered material template) in your game with its colors, and every microblend, each with a thumbnail, searchable by plain words such as *leather*, *denim* or *dirt*. Built from your own game on first use, in well under a minute, and rebuilt after a game update. Nothing from the game ships with EDGEmat |
| **The Desk** | Meshes and setups you are trying out, kept with your edits until you add them to a project. On a part of a mesh: a game surface, a game material, or **Compose a Material...**, a base with layers of rust, dirt or scratches over it, with no mask to paint; **Match a Picture...**, or **Make a Surface from a Picture...** |
| **Match a Picture** | Give it a picture of a texture, such as a generated model's. It names the picture's colors and the game surfaces that look most like each, and builds them in layers on a part, where the picture has them |
| **Make a Surface** | For a material the game does not have, such as old planks: a photo or texture becomes a surface like the game's own |
| **Looks editor** | A mesh's looks in one tab: make a new one, change a part in one look or in all, or hide a part. **Edit Looks** on a mesh |
| **View in Shadow Box** | A surface, a mesh or your unsaved edits as your running game draws them, with REDnode and the Shadow Box (from EDGEfab 0.2.2) |
| **Surface page** | Click a surface: a larger image tinted with the color you pick, every color as a swatch with a plain name ("dark muted blue"), the closest color to one you type or pick, and roughness, metal and bumps in plain words |
| **Setup editor** | Open any `.mlsetup` from the game, a file, a project, a mod archive, or REDcode's Game Assets: each layer in plain words, a map of where each layer goes on the garment, and warnings for what looks wrong. Click a layer to change its surface, color, finish, tiling, opacity and microblend, with undo. **New Color...** gives a surface a color the game does not offer. **Open Setup** is in the Game Materials title bar |
| **Save to Project** | Saves a setup into your WolvenKit project (REDcode's open one): as a new setup, with the garment's meshes for both bodies pointed at it, so it shows in the game with no other mod. Then REDcode's Pack and Play |
| **New Material** | A material from words, through Google Gemini or OpenAI with your own key, or from a photo of your own: made seamless, with bumps and shine, and put on a garment, which keeps its own folds. The sparkle in the Game Materials title bar, or on a material in Game Items. Nothing is sent until you press Generate |
| **Game Items** | Called Find before 0.6. Type a garment's in-game name ("punk jeans") or part of a mesh path: its record id, its looks per body, its meshes and materials. Click a layered material to open its setup with the right masks |
| **View in 3D** | The eye on a mesh opens it in [REDcode](https://github.com/Edgemodders/REDcode)'s 3D view, with its materials from EDGEmat: colors, shine, bumps, glass, glow, decals, hair and eyes, close to the game. Your edits show there as you make them. Best with REDcode 0.10.19 or later |

Next: light closer to the game's (M5), and a game item's plain materials (M6). The manual, with two tutorials: [edgemodders.ai/wiki/edgemat](https://edgemodders.ai/wiki/edgemat/).

### For AI assistants

The same features are in EDGEmat's MCP server, which comes with the extension, so Claude or another assistant can find a garment's materials, describe and recolor its layers, and make new materials, saving into your project.

| Assistant | How |
|---|---|
| Claude Code, Codex, Claude Desktop, Gemini CLI, Cursor, Windsurf, OpenCode | **EDGEmat: Connect an Assistant (MCP)...** (the **...** menu of the Desk or Game Materials, or the command palette) lists the ones on your PC, says which are connected, and connects the one you pick. Then start a new session in it |
| Agents inside VS Code 1.101 or later | Nothing to do: they see EDGEmat's tools |
| Other MCP clients | The same command copies a JSON entry. Without VS Code: `@edgemodders/edgemat-mcp` on npm |

The server finds the game and REDbridge as the extension does, and shares its Game Materials.

## Setup

EDGEmat runs on Windows and reads the game through REDbridge 0.8.0 or later, the engine [REDcode](https://github.com/Edgemodders/REDcode) uses. With REDcode set up, EDGEmat needs no configuration: it uses REDcode's game folder and bridge. Otherwise set:

| Setting | What |
|---|---|
| `edgemat.gamePath` | The Cyberpunk 2077 folder |
| `edgemat.bridgePath` | REDbridge.exe, or its folder |
| `edgemat.dotnetRoot` | DOTNET_ROOT, when .NET 10 is installed per user |

## Links

[Docs](https://edgemodders.github.io/EDGEmat/) · [Design](https://edgemodders.github.io/EDGEmat/design.html) · [Source](https://github.com/Edgemodders/EDGEmat)

EDGEmat is MIT. It talks to REDbridge (GPL-3.0) only as a separate process. Single-player modding only. Not affiliated with CD Projekt RED.

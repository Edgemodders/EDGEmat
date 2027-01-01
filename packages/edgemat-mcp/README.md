# @edgemodders/edgemat-mcp

EDGEmat for AI assistants, over MCP. [EDGEmat](https://github.com/Edgemodders/EDGEmat) is the EDGE material editor for Cyberpunk 2077. This server lets Claude Code, or any other MCP client, do what EDGEmat's buttons do: find a garment's materials by its in-game name, describe its layers in plain words, recolor them, and make new materials from words or an image, saving into your WolvenKit project.

**Have the EDGEmat extension?** You don't need this package. The extension carries the same server: run **EDGEmat: Connect an Assistant (MCP)...** in VS Code. This package is for clients that run without VS Code, such as EDGEchat or REDagent.

## Use

```powershell
claude mcp add --scope user edgemat -- cmd /c npx -y @edgemodders/edgemat-mcp
```

On Windows, Claude Code runs `npx` through `cmd /c`. Other clients: the command is `npx`, the arguments `-y @edgemodders/edgemat-mcp`.

To make materials from words (`mat_generate`), give it your own image service key: add `-e GEMINI_API_KEY=<key>` or `-e OPENAI_API_KEY=<key>` before `--`. `mat_reshape` also needs `-e TRIPO_API_KEY=<key>`. It reads keys from its environment only. In VS Code, the EDGEmat extension's **Connect an Assistant (MCP)...** can include the key the extension holds.

## What it needs

| Need | Notes |
|---|---|
| Windows, Node.js 20 or later | |
| Cyberpunk 2077 | `--game` or `EDGEMAT_GAME_PATH`; else found as the extension finds it, from VS Code's `edgemat.gamePath` or `redcode.gamePath` setting |
| REDbridge 0.8.0 or later | `--bridge` or `REDBRIDGE_EXE` (the exe or its folder); else from `edgemat.bridgePath` or `redcode.bridgePath`. [REDcode](https://github.com/Edgemodders/REDcode)'s Install REDbridge sets it up |

An option or variable you pass wins over VS Code's settings; an empty one counts as unset. So a client with its own settings form, such as EDGEchat, passes the four variables and needs nothing else:

| Variable | For |
|---|---|
| `EDGEMAT_GAME_PATH` | The Cyberpunk 2077 folder |
| `REDBRIDGE_EXE` | REDbridge |
| `GEMINI_API_KEY`, `OPENAI_API_KEY` | `mat_generate`, and `mat_restyle`'s patterns |
| `TRIPO_API_KEY` | `mat_reshape`'s step make |

Game Materials, the extension's list of every surface and microblend, is built from your own game the first time, and kept in `%LOCALAPPDATA%\EDGEmat` (`--cache` or `EDGEMAT_CACHE` to move it), shared with the extension.

## Tools

| Tool | Does |
|---|---|
| `mat_library` | Whether Game Materials is built and current; builds it |
| `mat_templates`, `mat_microblends` | Search the game's surfaces and detail textures |
| `mat_colors` | A surface's colors in plain words, and the closest to one you name |
| `mat_find` | A garment or mesh, down to its looks per body, meshes and materials; for a mesh, the items that wear each look, with the REDnode Console command that gives V one |
| `mat_describe` | A setup's layers in plain words |
| `mat_edit` | Recolor a setup's layers in words, and save it into a project |
| `mat_restyle` | Restyle a clothing item in one call: its look's layers to plan on, then a recipe of layer changes saved into a project with its meshes |
| `mat_from_model` | Game materials from a textured model (a .glb, or texture files per material): textures and a .mi per material on metal_base, glow included, put on the mesh's entries of the same name |
| `mat_reshape` | Change a clothing item's shape by words, a step at a time: its four views, a change by an image service (GPT Image by default), back, then a Tripo model fitted into the project (one-bone garments such as hats so far) |
| `mat_generate` | A material from words, through Google Gemini or OpenAI with your key |
| `mat_from_image` | A material from an image file, no key |
| `mat_apply` | Put a material on a garment's mesh materials |
| `mat_parts`, `mat_materials` | What each part of a prop wears; the game's materials that are not layered |
| `mat_compose`, `mat_layer_part` | Layers on a part: a material composed from surfaces and wear, or painted through your own mask |
| `mat_mesh_decal` | A game decal, or a picture with see-through, on a mesh |
| `mat_match`, `mat_match_build` | The closest game surfaces to a picture of a texture, color by color; a layered material built from it on a part |
| `mat_surface` | A new surface from a picture, when the game has none like it |
| `mat_looks` | A mesh's looks: add, rename, change or hide parts |
| `mat_preview` | A surface or a mesh in the running game's Shadow Box |
| `mat_desk` | EDGEmat's Desk: meshes and edited setups kept outside a project until you add them to one; each entry has its own edits, so one mesh can be there as variations |

It sends no telemetry. Its only network calls are `mat_generate`'s, to the image service whose key you gave it.

Docs: the [EDGEmat manual](https://edgemodders.ai/wiki/edgemat/assistants.html). MIT. Not affiliated with CD PROJEKT RED.

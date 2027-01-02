# Change<span class="y">log</span>

What changed in each EDGEmat release, for modders. Each release takes its notes from its section here: the GitHub release (written by the release workflow), the Changelog tab of the extension in VS Code (written when the extension is packaged), and the version's changelog on the Nexus Mods page (the section's short Nexus summary, posted by the release workflow).

How to keep it (the same way as [REDnode's](https://edgemodders.github.io/REDnode/changelog.html)):

- With each change a modder would notice, add a line under **Unreleased**, in its group: **New**, **Changed**, **Fixed** or **Other**. One change per line. Leave out what only the tests see.
- Before a release, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it. The release workflow stops if the version has no section.
- With the rename, write the section's **Nexus summary** under its heading: an HTML comment that starts `<!-- nexus` and ends `-->`, with one short plain line per change a modder would notice, each starting `New:`, `Changed:`, `Fixed:`, `Removed:`, `Other:` or `Needs:`, at most 120 characters and 12 lines, no markdown. Nexus shows each line as one entry in a small text field and cannot edit it once posted, so write them for someone skimming, not the section's lines cut down. The comment hides it on GitHub, in VS Code and on this site; the release workflow posts it with a "Full changelog" link, and stops if it is missing or breaks a rule (EDGErepo's Nexus tool checks it again).
- Links are full URLs, since the same text goes to GitHub and VS Code.
- `npm run release:notes` prints the GitHub notes of the extension's current version (or `-- <version>`); `npm run release:notes -- --nexus` prints the Nexus summary, or says what is wrong with it. `node ../EDGErepo/tools/nexus/nexus.mjs notes --notes <file>` checks a summary written to a file (`--out <file>`). The steps of a release are in [Dev setup](https://edgemodders.github.io/EDGEmat/dev-setup.html#releasing).

## Unreleased

## 0.6.0 (2027-01-02)

<!-- nexus
New: Match a Picture: game surfaces that look like a picture of a texture, built in layers on a part
New: Make a Surface from a Picture, for a material the game does not have, such as old planks
New: The Looks editor: make, change and hide a mesh's looks part by part
New: View in Shadow Box: see a material as your running game draws it (needs REDnode, EDGEfab 0.2.2)
New: Right-click a part in REDcode's 3D view to change it (needs REDcode's next release)
Changed: Find is now called Game Items, and every view has a search or a filter
Changed: Connect an Assistant finds the assistants on your PC and says which are connected
Fixed: Color swatches show a game color as the game draws it; many were too dark
Fixed: A color picked while a setup is being saved is kept
Fixed: New Material works on a prop's part, and asks before it replaces another
Other: EDGEmat gives back about 1 GB of memory when you are not using it
-->

**New**

- **Change a part from the 3D view.** In REDcode's 3D view of a mesh on the Desk or in your project, right-click a part: **Use a Game Surface...**, **Use a Game Material...**, **Compose a Material...**, **Edit Looks...** and **More for This Part...** act on that part, as its row on the Desk does. Needs REDcode with its menu on a clicked part (REDcode #57, after 0.10.20); an older REDcode's 3D view works as before.
- **The Looks editor.** A mesh's looks in one tab: which materials each look wears, part by part. Make a new look from another, change a part in one look only or in every look that wears it, put another of the mesh's materials on it, or hide it, with Undo. **Edit Looks** on a mesh or a look on the Desk, or on a mesh in the Project view; `mat_looks` for assistants.
- **Match a Picture.** Give EDGEmat a picture of a texture (a PNG, JPG, TGA or DDS, such as a generated model's) and it splits it into its main colors and lists, for each, the game surfaces that fit best by color and look, each with a small picture of it in that color. Words such as "metal painted" narrow it. In Game Materials' **...** menu, on a picture's right-click in the Explorer, and `mat_match` for assistants. On a part (the Desk, Find, or a right-click in REDcode's 3D view), **Match a Picture...** also builds it: the part gets game surfaces in layers, laid out where the picture's colors are (a texture made for that part, such as a generated model's own), a new color where no preset is the same, and a picture of the result beside the original. A flat part stays flat: its own normal map says how bumpy it is, and each surface's bumps are set to it. Assistants, and EDGEfab, can also say where the rust or grime on a picture is: the clean paint is matched on its own, and the rust becomes one of the game's, in a layer over it. Say what each of the picture's colors is made of, such as rust for the brown in painted metal. Thin lettering, as on a sign, gets a color and a layer of its own, and the empty part of a model's texture is left out. Surfaces with a print, such as camouflage or plaid, come first only when they fit much better or you name them. `mat_match_build` for assistants.
- **Make a Surface from a Picture.** For a material the game does not have, such as old planks, a weave or a printed cloth: give EDGEmat a photo or a texture, say how it shines and how deep its bumps are, and it becomes a surface like the game's own, repeated over the part. Its colors, shine and bumps can be changed in the setup editor afterwards. On a part's right-click on the Desk, at the top of **Use a Game Surface...**, and in the setup editor's **Change...** list; `mat_surface` for assistants. On a generated model, a pattern with a direction (planks, brick) can break up where the model's texture is cut into small pieces; even ones (rust, plaster, leather) do not.
- **Match a Picture can make the surface too.** When no game surface has a color's pattern, it says so, and **Make a surface from this part of the picture** makes one. A picture of a pattern that repeats can be used as it is.
- **View in Shadow Box.** See it as your running game draws it, in a black room with one lamp. On a surface's page: the surface in the color you chose, on a cube, so you see how the light meets its sides. On a mesh or a look on the Desk (the half-dark circle), in Find or in the Project view: the mesh in its materials. On a setup's tab: its mesh with your unsaved changes; edit, press again, and it changes in place. Needs the game running with REDnode and the Shadow Box, a REDnode app that EDGEfab puts into your game (from EDGEfab 0.2.2). `mat_preview` for assistants.
- **A material another EDGE tool opens says whose it is.** When a tool such as EDGEfab opens a part's material in the setup editor, the page names the part, says what saving does and has a **Save** button, with no path of a working file and no **Save to Project**. For tools: a `<name>.mlsetup.edgemat.json` beside the setup, or `writeSetupWords` in edgemat-core.
- **A book at the top of EDGEmat's side bar** opens EDGEmat's wiki front page, in EDGEkit from its next release.

**Changed**

- **The Find view is now called Game Items**, beside Game Materials: it holds the game's items and meshes your search found. It works as before.
- **Connect an Assistant (MCP)...** lists the assistants found on your PC, Claude Code and now Codex, each with a **Connect** line that says whether EDGEmat is connected already. If the EDGE plugin for Claude Code brings EDGEmat's tools, it says so and adds nothing, since a second registration would run every tool twice; if both are there, it gives you the line that removes EDGEmat's own.
- **Connect an Assistant (MCP)...** also connects Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode, when they are on your PC. EDGEmat adds its entry to the app's own settings file, only when you pick that app, and first keeps a copy of the file beside it. Everything else in the file stays. A settings file with comments in it is left alone, and you get the entry to paste. An image service key goes into the file only if you say yes.
- The wiki's book buttons open in the editor's own browser tab, which has a button to open the page outside; an older editor uses its Simple Browser tab as before.
- **Search and Filter**, as in every EDGE tool: the magnifier searches (**Search...** in Game Items, which was **Find...** in Find), and the funnel filters what a view shows, in place. Every view has **Filter...** now: the Desk, Project, Game Materials and Game Items, where it narrows the search's hits. A filter matches what you typed in a line's name or path, every word, in any order, and stays on until **Clear the Filter**. The funnel is filled while a filter is on. A filter opens the lines it finds something inside; one you fold stays folded, also when you change the words or clear the filter, until a new filter finds something inside it. A line above the rows names the search and the filter in force, one Clear button takes them off (the filter first, then the search), and a list a filter empties says so. **Clear the Desk...** now wears a trash can.
- In Game Items the magnifier is filled while a search is on, as the funnel is while a filter is, and pressing it brings back your words to change.

**Fixed**

- **New Material works on a prop's part.** A new material on a part of a prop EDGEfab made keeps the model's own bumps under the material's, also when the part wears another material or a game surface already. Before, it stopped with a message that the part's normal map is not in the loaded archives (#37). A mesh from elsewhere, with a normal map of its own in the project, now keeps it through a second new material as well.
- **A second new material no longer replaces the first without asking.** After **Add to Project**, the next picture brings its own name; and when a name is taken by a material made from another picture, EDGEmat asks: **Keep Both** or **Replace**. Replace makes every part that wears the first one again, each with its own bumps and repeat. Assistants get the next free name, unless they ask to replace.
- **A change made while a setup is being saved is kept.** Before, a color picked in the moment a save took was shown but never written, and the tab said it was saved. Now it stays, the tab stays unsaved, and closing it asks (#35).
- After a save, a setup's page stays where you had scrolled it, instead of jumping to its top.
- On a setup's page, a layer's list of colors keeps its place after you pick a color or save, and opens at the layer's color. Before, it jumped to its top each time.
- **View in 3D keeps every material when you change the look while it is still drawing.** Before, parts of a mesh could stay flat pink until you picked another look and came back.
- **Bumps that run across show on a surface's page.** For a surface whose bumps tilt only up and down, such as level boards, the page said "One flat tone" in place of the Bumps picture.
- **Narrow tabs.** On a surface's page the colors no longer slide over the preview, and on a setup's tab a layer's settings no longer run past the edge.
- **Color swatches show a game color as the game draws it.** Before, a surface's swatches (and their plain names, and "closest to" a color) were much darker than the color in the game, often by half: checked in the game on 2026-12-22. The 3D view was right all along. Colors chosen by words or "closest to" now land where you expect in the game.
- A game surface put on a part is the right size when only some of the mesh's looks wear that part. Before, it could be stretched over the whole part (seven times too large on a dumpster).
- A game decal put on a mesh through `mat_mesh_decal` (or `meshDecal`) shows in full: made from one of the game's world decals, it was written with a strength of 0. A decal whose picture is a mask, such as a white Tyger Claws tag or a megabuilding number, shows as the drawing in its color, not as a grey rectangle (#33), and View in 3D draws such a decal's color.
- **Dark reds are called red.** Brick, maroon and wine colors were named "brown", so a filter for `red` missed them. Rust and leather stay brown.
- A line put on the Desk stays folded once you fold it, also after a filter hid it.
- Opening two setups at once no longer sometimes says "No mask images came back".
- Game Materials shows the day it was built by your clock.
- Game Materials' filter finds a path as you type it, such as `car_paint_metallic` or `s1_055`; before, a word with an underscore found nothing.

**Other**

- **Open In... finds EDGEmat.** REDcode's Game Assets (from its next release) and EDGEdb list EDGEmat for a layered setup, a surface or a mesh (#39).
- **EDGEmat gives memory back.** A REDbridge of EDGEmat's own, about 1 GB, ends when it has not been used for a while (30 minutes in an editor window, 15 for an assistant) and starts again by itself when you need it. REDcode's **Stop REDbridge** ends it at once when it is not in use (#38).
- For other tools, in edgemat-core: `partUsed` and `partFit` give what a part shows of its texture and how often a surface repeats there. `buildFromPicture` uses them by itself, so its color regions can be numbered otherwise than `matchPicture`'s on the same picture: give `matchPicture` the `used` and `tile` from `partFit`, or `mat_match` the mesh and the part, before naming regions in `choices`. New: `writeSurface`, `make` in `choices`, `ownPattern` on a region, and `bringSurface` and `ownSurfaceFiles`, which carry a made surface's textures along.
- For other tools: `renderMaterials` takes a `size` (1024 as before, 2048 or 4096), for sharp pictures of a part as large as a building's wall (#34).

## 0.5.0 (2026-12-20)

<!-- nexus
New: New Color: give a surface a color the game does not offer, such as beige on painted metal
New: Compose a Material: a worn material from a base and layers of rust, dirt or scratches, with no mask to paint
New: Connect an Assistant (MCP) is in the Desk's menu too
Changed: Buttons on EDGEmat's pages light up when pointed at and flash on a click
Changed: Remove on the Desk asks first when parts of a mesh were given other materials there
Fixed: View in 3D shows your edits when one setup is open in two tabs
Fixed: View in 3D shows every layer, such as rust, on all parts of a mesh, and graffiti has smooth edges
Fixed: New materials and textures are written however long their folder's path is
Needs: REDcode 0.10.19 or later for everything in View in 3D
-->

**New**

- **New colors.** A layer can wear a color its surface does not offer, such as beige on painted metal: **New Color...** beside a layer's swatches in the setup editor (or the MCP server's `mat_edit` with `newColor: true`) copies the surface into your project or Desk entry (`<surface folder>\edgemat\`, a folder the game does not have) with your color added, and points the layer at the copy. The surface keeps its grain, finish and wear, and no image service is needed. Adding the Desk to a project, and Save to Project, bring the copies along. **Use a Game Surface...** on a part has **New Color...** too (`mat_apply` with `newColor: true`). Seen in the game: a beige dumpster beside the game's green one.
- **Compose a Material.** A whole layered material for a prop's part from plain choices, on the part itself or as a new look: a base surface and color, then layers such as rust, dirt, dust or worn paint, each with how much it covers ("light wear", "patches", "scratches"...). No mask to paint: each layer is placed by a microblend, at the share you asked. Right-click a part on the Desk › **Compose a Material...**; the MCP server's new `mat_compose` lets an assistant plan one from your words or a picture. Seen in the game: beige paint with rust specks and dirt on an air conditioner (the dirt lighter than in View in 3D, still to measure).
- **First steps toward Linux** (#27): EDGEmat finds REDbridge as `REDbridge` and the game in a Flatpak or native Steam library, and writes game files into real folders on any system. Not released for Linux yet; nothing changes on Windows.

**Changed**

- **Connect an Assistant (MCP)...** is also in the Desk's **...** menu, the first view, as in the other EDGE tools. It stays in Game Materials' menu.
- Buttons on EDGEmat's pages answer as EDGEfx's do: yellow when pointed at, and a short flash on each click.

**Other**

- For other tools: `composeMaterial` writes nothing into `source\raw` any more (its `raw` argument is kept and not used), so every file it leaves is in `written`.
- For other tools: `useSurface` takes `newColor` (the exact color on a copy of the surface, when the surface has nothing close) and, last, EDGEmat's cache folder. `composeMaterial` and `layerPart` take `onPart` in place of `appearance`: the layers go on the part's own material entry, as `useSurface`'s do, and a second call replaces them. Their results' `appearance` is then left out, so its type is now optional: a minor bump in `@edgemodders/edgemat-core`. `composeMaterial`, `addSurfaceColor`, `colorOrNew` and `layeredFileName` are exported.

**Fixed**

- Recolored graffiti in View in 3D has smooth edges up close, as in the game, not steps along the texture's pixels (#29).
- Layered materials drawn live in View in 3D show every layer on the parts of a mesh whose texture repeats, as in the game. Before, those parts showed only the base layer: two of a dumpster's three brass hinges, and its scratches and rust there, were plain paint (#29).
- View in 3D shows your edits when a mesh's looks share one setup and it is open in two tabs, as after **Add to Desk** and a click on another look. Before, it could show the tab without edits. A save on the Desk also reaches the other tab.
- New materials and textures are written however long their folder's path is. Past 259 characters the import failed with "contains invalid data or has an invalid color space".
- **Remove** on the Desk asks first when parts of the mesh were given other materials there, since those go with it.

## 0.4.0 (2026-12-18)

<!-- nexus
New: View in 3D looks far more like the game: shine, bumps, glass, glow, car paint, decals, hair, skin and eyes
New: Layered materials drawn live in View in 3D: edits in the setup editor show as you make them
New: Game surfaces and game materials on a game mesh on the Desk, carried into a project by Add to Project
New: The Project view lists your project's meshes, setups, materials and mask sets
New: Layers on a prop's part as a new look, and decal materials for a mesh (for EDGEfab)
New: A wiki button on each view and editor tab
Changed: A click on a part with a plain texture opens a menu of what can go on it
Changed: Open in EDGEmat in Game Assets shows only on meshes, setups and surfaces
Fixed: A layer painted whole shows solid, and layer edges are smooth
Needs: REDcode 0.10.19 or later for everything in View in 3D
-->

**New**

- **Game materials on a game mesh on the Desk.** Right-click a material of a game mesh on the Desk (one you put there with **Open in EDGEmat** or Find's **+**): **Use a Game Surface...** and **Use a Game Material...** work there as on a project's mesh, in the Desk entry's own copy of the mesh, and **Back to the Game's Material** undoes one. A surface's files go in `<mesh folder>\edgemat\<mesh name>`, a folder the game does not have, so they never replace a game file. **+** (Add to Project) carries the changed mesh and those files into the project; if the project already has its own copy with other materials there, it asks to replace or keep it. The MCP server's `mat_apply` and `mat_parts` take `desk_id` in place of `project` (`mat_apply` `game: true` puts the game's material back), and `mat_desk list` shows each entry's changed materials.
- **Shine in View in 3D.** Materials now show their roughness and metal in REDcode's 3D view, not only their colors: car paint and metal trim reflect the light, leather is glossier than canvas, rubber stays matte. A layered material's shine follows each layer's **Roughness** and **Metal** presets, edits not saved yet included; a textured material uses its own roughness and metal maps. Needs REDcode 0.10.15 or later, whose 3D view has the light for it. Still approximate.
- **Bumps in View in 3D.** Folds, seams, stitching and a fabric's weave show as relief in REDcode's 3D view. A layered material's bumps follow each layer's **Bumps** preset over the garment's own folds, with its microblend's wrinkles, wear and dust at their own strength; a textured material uses its own normal map.
- **Glass and glow in View in 3D.** Glowing parts (signs, screens, lights) glow in REDcode's 3D view in their own color, brighter than anything lit, and keep glowing when you turn the light down. The view cannot show how much brighter one strong glow is than another (it has no bloom), so strong glows look alike there. Glass is see-through, with its tint. Needs REDcode 0.10.18 or later; an older REDcode shows the glow's color painted on and no glass, as before. Still approximate: how see-through glass is in the game is not measured yet.
- **Layered materials drawn live in View in 3D.** EDGEmat sends a layered material as its own shader, which REDcode's 3D view runs per pixel: each layer's surface is drawn at the screen's own sharpness, so fine grain stays sharp up close, and a change to a layer's tiling, offset, opacity, color or roughness, metal or bumps preset shows in the 3D view as you make it, with no wait for a new render. A new surface or microblend still renders again. Needs a REDcode with REDcode #43 (its next release); an older REDcode draws the baked maps as before.

- **The Project view.** EDGEmat's side bar has a **Project** view, after the Desk, that lists what the open project holds for EDGEmat: its meshes, setups, materials and mask sets, grouped, each with its folder, kept up to date as files come and go. A click opens a mesh on the Desk, a setup in the setup editor, a material as a file; every row has **Reveal in File Explorer** and **Copy Path**. The same view as EDGEwave's and other EDGE tools'.
- **Car paint's clear coat in View in 3D.** A car body's paint gets its lacquer in REDcode's 3D view: a sharp highlight over the paint where the game coats it, none on the trims, rubber and chrome beside it. Needs REDcode 0.10.19 or later; an older REDcode draws the paint as before. Still approximate: the lacquer's finish is not measured against the game yet.
- **Decals in View in 3D.** Graffiti, stickers and signs on a mesh show as their shapes over the surface in REDcode's 3D view, in their colors, with the surface showing round them, instead of solid rectangles. Patches a look hides (on `chunk_invisible.mi`) are hidden. Needs REDcode with REDcode #48 (its next release); an older REDcode draws them as before.
- **Decal materials for a mesh.** EDGEmat writes a mesh decal material into the project, for a decal patch on a prop: from any of the game's decals (graffiti, signs, stains and letters projected in the world get the matching mesh decal shader, with their textures and colors, and one letter or frame of an atlas), or from your own picture, a PNG with see-through (a sticker, a logo), imported as a texture. For EDGEfab's decals; the MCP server's new `mat_mesh_decal` makes one (EDGEmat #23). Road markings and effects have no mesh decal and are refused.
- **Layers on a prop's part, as a new look.** A part of a prop can wear several game surfaces in layers, each cut by a mask (rust and dirt over paint), as a new appearance of the mesh, its other looks untouched: for EDGEfab's weathering, which makes the mask from the part's shape. The new look shows on the Desk and in REDcode's 3D view, and its setup opens in the setup editor. The MCP server's new `mat_layer_part` makes one; `mat_parts` lists what each look uses (EDGEmat #22).
- **Hair in View in 3D.** Hair shows as strands in REDcode's 3D view, in its hair color from the game's hair profile, with gaps between the strands, instead of plain cards; the hair cap on the scalp shows too. The color comes from the profile's root-to-tip gradient alone, as test hair in the game showed (its per-strand colors do not tint the hair there). Dark hair still looks lighter and glossier in REDcode's view than in the game, and follows its Light setting: REDcode does not yet draw hair's own shading (REDcode #56, ongoing).
- **Skin tones in View in 3D.** A head or body's skin-tone looks (pale to dark, and the NPC variants) each show their own tone in REDcode's 3D view, keeping the skin's detail; before, every tone was drawn as the pale texture. Skin looks a little waxy, since the game's soft light through it is not drawn.
- **Eyes in View in 3D.** Eyes show their iris color (brown, green, blue... from the game's eye gradients) instead of the texture's grey-blue, and the wet shell over each eye no longer covers it in a plain color: it is a faint shadow at the corners. Lashes show as strands. The pupil and iris have the size the game gives them, so cyberware eyes such as Takemura's show their ring. The eye's wetness is not drawn.

- **The wiki from every view.** A book button on each EDGEmat view (Desk, Project, Game Materials, Find) and on EDGEmat's editor tabs (the setup editor, surface pages, New Material) opens that part's page of the EDGE wiki in an editor tab; **EDGEmat: Open the Wiki** in the Command Palette opens EDGEmat's front page (#26).

**Changed**

- **A click on a part with a plain texture** (on the Desk, or in Find) opens a small menu of what can go on it: a game surface, a game material or a new material. It has no layers, so there is no setup to open; before, the click did nothing.
- The MCP server's tools say which only read and which change files (MCP tool annotations), so an assistant such as Codex runs a read (`mat_find`, `mat_describe` and the other five) without asking each time. It still asks before `mat_desk` (its remove and clear delete Desk work) and before the three that call an AI service on your key (`mat_generate`, `mat_reshape`, `mat_restyle`) (#24).

- **Open in EDGEmat** in REDcode's Game Assets view shows only on a mesh (`.mesh`), a setup (`.mlsetup`) or a surface (`.mltemplate`), not on every file (REDcode 0.10.5 or later).
- **View in 3D** on a look row opens REDcode's 3D view on that look, and switches an open view to it, instead of the mesh's first look (with REDcode's `openMesh`, REDcode #38, after REDcode 0.10.16). An older REDcode still opens the first look, and the status bar names the look to pick.
- The setup editor's color filter, when no color's name fits: words that read as a color (`red`, `dark blue`, `#a03030`) show the surface's closest colors first; other words get a note naming the colors the surface has. A layer takes only its surface's own colors, and many world surfaces (asphalt, concrete, most metals) have greys only. `gray` now finds `grey` (#20).
- The setup editor's Roughness, Metal and Bumps lists: presets that share a plain label now show their range, such as "satin to rough (0.39 to 1)" and "satin to rough (0.52 to 1)".
- Every EDGEmat message starts with **EDGEmat:**, so it is not taken for another tool's (EDGEfab has a Desk and an Add to Project too). After **Add to Project**, **Use a Game Surface...** or **Use a Game Material...** on a project's mesh, the message has **Reveal in REDcode**, which selects the mesh or the new `.mi` in REDcode's Project view (REDcode 0.10.10 or later).
- **Connect an Assistant**'s **Reveal the server file** is now **Reveal in File Explorer**, the name every EDGE tool uses, with the open-folder icon. Pickers that choose a folder or file (**Set Game Folder**, **Browse...**, a project, a `.mlmask` on disk) show a plain folder icon, so the open-folder icon always means File Explorer (#21).

**Other**

- For other tools: `layerPart` (core and the extension's API) writes a part's layered material through a mask as a new appearance: a setup, its `.mi` on `multilayered.mt` naming the setup and the mask, a new external material entry, and an appearance copied from `from` (EDGEmat #22). `partsOf` (API `parts`) gives each part its `appearances`, and a new wear kind, `layers`, with the surfaces over the base and the mask: a change to an export's result, so a minor bump in `@edgemodders/edgemat-core`. `PartLayer`, `LayerPartRequest`, `LayerPartResult`, `layeredEntryName` and `MostLayers` are exported. `npm run layer-check` checks it on a copy of a project.
- For other tools: `materialsFromModel` takes `keep`, the texture slots per material whose source did not change, and keeps their `.xbm` files, so a new glow strength writes only the `.mi` (EDGEmat #13; `mat_from_model` `keep`); each material lists the textures `written` and `kept`. `generateImage` takes a `size` (1024, 1536 or 2048; OpenAI asks once more at 1024 when the model refuses it, Gemini 1K or 2K) and returns the service's `usage` (EDGEmat #9).
- For other tools: `renderMaterials` fills `roughness` and, where something is metal, `metalness` (grey PNGs: white is rough, white is metal). Its optional `live` callback now returns the setup as edited (an `OpenedSetup`), not a color map's file, so the bake makes both color and shine from it: a change to an export's request, so a minor bump in `@edgemodders/edgemat-core`. `bakeShine` is exported beside `bakeColor`. `loadMaskSet` enlarges masks stored small smoothly (`smoothBlocks`, `blockSide` exported), so `coverage` and the bakes see smooth edges. `renderMaterials` fills `normal` too, green up as three.js and glTF read it (the game's are green down); `bakeNormal`, `isFlatNormal` and `viewerNormal` are exported.
- For other tools: `renderMaterials` sends a glow as `emissive` (PNG) and `emissiveIntensity`, no longer painted into `baseColor`, and glass with `opacity` (REDcode #42's fields), a change to an export's result, so a minor bump in `@edgemodders/edgemat-core`. Its new last argument, `RenderOptions` `{ basic: true }`, keeps the old result for a viewer without those fields and for pictures. `MaterialUse` has `glass`; `isGlass`, `glowColor`, `glowIntensity`, `viewerGlow` and `ViewerGlowMost` are exported; `emissiveIntensity` is the game's strength capped so the glow's brightest channel stays at 1 (`viewerGlow`). `npm run shine-check` reports glow and glass.
- For other tools: `renderMaterials` fills `live` for a layered material (REDcode #43's `LiveMaterial`, contract version 1: GLSL ES 3.0 with `edgematSurface`, its array textures, a texture and numbers), unless `RenderOptions` `basic`. `RenderOptions` `onLive` tells of each live shader sent for a setup open in an editor. `liveMaterial`, `liveUniforms` (the numbers alone and the shader's shape, for an edit that keeps it) and `LiveVersion` are exported. The extension's `onDidChangeMaterials` carries `uniforms` (by material, then uniform name) when only a live shader's numbers changed. `EDGEMAT_LIVE=off` or `broken` in the environment sends no shader or a broken one, for tests. `npm run live-check` draws the shader in headless Chrome against the bake.
- For other tools: `layerPart` takes `keep`: a part that is already layered (most game props' bodies) keeps every one of its own layers as they are, the new ones on top, and the mask holds its own masks first; the result says `kept` and `keptMask` (its own `.mlmask`). Refused with `base`, and for a part with no layered material. `mat_layer_part` takes `keep` too (EDGEmat #25, for EDGEfab's weathering of a game prop). A new optional field in the request and the result, so a minor bump in `@edgemodders/edgemat-core`.
- For other tools: `MaterialUse` has `hair` (the strand textures, `AlphaCutoff`, the hair profile and its two gradients' stops, `HairStop`); `isHair`, `bakeHair` and `hairGradientAt` are exported. `renderMaterials` fills `baseColor`, `alphaMap` and `roughness` for hair strands. `npm run hair-view-check` checks it on Takemura's hair. `MaterialUse` has `skinTone` (TintColor, TintScale, TintColorMask) for skin; `isSkin` and `skinTone` are exported, and `renderMaterials` tones a skin's color map by it (`npm run skin-view-check`). `MaterialUse` has `iris` (eye_gradient.mt's mask and gradient stops) and `eyeShadow` (eye_shadow.mt's mask, color, intensity and exponent); `isIrisGradient`, `isEyeShadow`, `irisColor` and `eyeShadowAlpha` are exported; `renderMaterials` colors an iris and sends an eye shadow shell as a decal (`npm run eye-view-check`). `MaterialUse` has `irisZoom` (IrisSize, IrisCoordFactor, IrisCoordMargin) for `eye.mt` and `eye_gradient.mt`; `isEye`, `IrisSizeAdd`, `zoomIris` and `strandPosition` are exported.

**Fixed**

- A layer painted over a whole area is solid in View in 3D and on the setup editor's map. Before, a microblend with black specks cut holes in it, such as pale spots on a car's dark fender ([#28](https://github.com/Edgemodders/EDGEmat/issues/28)).
- Find and View in 3D read a material a mesh keeps inside itself (its own embedded `.mi`, listed only in `preloadExternalMaterials`), as hair caps do; before, it showed with no shader and was not drawn.
- A material that sets a glow's strength and color but no glow mask no longer glows over the whole part in View in 3D, when its shader's own mask is black (as `metal_base.remt`'s is): parked cars in REDcode's sector view were drawn glowing white. Materials whose shader has no glow mask at all, such as neon signs, still glow.
- **Reveal in File Explorer** (New Material, Connect an Assistant) always shows its own file. Before, with a list such as the Explorer or Open Editors focused, it could open the folder of the file selected there.
- The setup editor keeps the focus in the field you are editing: press the arrow keys in **Tiling** or **Offset** again and again, or keep typing in the color filter. Before, each change drew the page again and the field lost the focus after one press.
- In a narrow setup editor (the map above the layers), the layer details no longer scroll over the map and its caption.
- A setup opened from REDcode's Game Assets (**Open in EDGEmat** on a `.mlsetup`, which puts it on the Desk on its own) shows its edits in REDcode's 3D views of the game's meshes that use it. Before, those views drew again on each edit but kept the game's look.
- **Neon signs glow in their own color** in View in 3D. Signs, tubes and other device lights on the game's `device_diode.mt` name their glow color `EmissiveColor1`, which EDGEmat did not read, so they glowed white in every look; a cyan sign is now cyan, its orange look orange (EDGEweb's run of REDcode #42's steps, 2026-12-03).
- **Connect an Assistant (MCP)...** › **Connect Claude Code** finds Claude Code's `claude` where its installer put it (`%USERPROFILE%\.local\bin`, or npm's folder) when that folder is not on the Windows PATH, as with Claude Code's own installer. Before, it said `claude` was not on the PATH.
- **Use a Game Material...** finds a material by every word you type, in its name, its path, "glow" for one that glows and "glass" for glass, as the assistants' `mat_materials` does. Before, `glow blue` found nothing, since VS Code's list wanted the words together. After a search, the materials found come first and **A game path...** last, so Enter takes the first material found. When nothing is found, **A game path...** stays first, above **Nothing found**.
- The setup editor draws the map of a setup whose mesh names a mask set your project made itself (a mod's own mask, or a weathered prop's), when you open it from the Desk. Before, it looked for that mask in the game, said it "is not in the loaded archives" and drew no map.
- **Back to the Game's Material** on the Desk says the part is as the game made it again. Before, its message said the part had changed on the Desk.
- **Layer edges are smooth** in View in 3D and on the setup map. A mask set keeps some masks small, and they came out in blocks, so a layer's edge had stair steps (the s1_055 sneakers' `white` look had blocky dark patches). EDGEmat now enlarges them smoothly, as the game does; mask sets are read again once.
- **Remove** on the Desk asks first when a setup opened from that entry has edits not saved yet, and closes its tab. Before, it asked nothing and left the tab open and unsaved, with nowhere to save to. **Add to Project** with **Clear the Desk** closes those tabs too.

## 0.3.4 (2026-11-22)

<!-- nexus
Changed: Your AI keys are shared by every EDGE tool: set each once in REDcode's Keys view (REDcode 0.10.16)
Changed: The Desk's Take Off the Desk is now Remove
Changed: New Material's Show Files is now Reveal in File Explorer
Fixed: View in 3D drew glowing and tinted materials plain white; they show their glow's color now
Fixed: View in 3D now follows a prop's part as you change it, without reopening
Other: For other tools: the core draws world layered materials, and the Desk's version shows in REDcode's views
-->

**Changed**

- **Your AI keys are shared by every EDGE tool** (EDGEmat #18): EDGEmat reads its Google Gemini, OpenAI and Tripo keys from REDcode's **Keys** view, which keeps them for all the EDGE tools, so you set each one once. REDcode asks once whether EDGEmat may read a key, and for the key itself when none is set. A key EDGEmat kept itself moves there the first time, and EDGEmat says so. **EDGEmat: Set Image Service Key...** opens REDcode's box; **Clear Image Service Key...** points to Remove Key in REDcode's Keys. The MCP server reads the keys there too, at each call, so **Connect an Assistant** no longer puts a key in Claude Code's settings. Needs a REDcode with Keys (0.10.16) and REDbridge 0.18.0; with an older REDcode, EDGEmat keeps its own keys as before. An environment variable (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `TRIPO_API_KEY`) still wins. If you press **Don't Allow** when REDcode asks, EDGEmat says how to allow it later instead of asking you for the key.
- New Material's **Show Files** button is now **Reveal in File Explorer**, as every other EDGE tool calls it.
- On the Desk, **Take Off the Desk** is now **Remove**, and its question "Remove ... from the Desk?" with a **Remove** button. Add to Project's **Add and Take It Off the Desk** is now **Add and Remove from the Desk**.

**Fixed**

- View in 3D shows a glowing material in its glow's color, and a material's tint, instead of plain white: **z emissive blue** on a part is blue, and the sneakers' light strips are amber. It shows the glow's color, not its light, until the 3D view draws glow.
- View in 3D now follows a prop's part as you change it (**Use a Game Surface...**, **Use a Game Material...**, **Back to the Model's Texture**, and **New Material Here...**'s **Add to Project**), instead of needing to be closed and opened again. The Desk shows the part's new material at once too.

**Other**

- For other tools (EDGEmat #17, REDcode's sector view): `@edgemodders/edgemat-core`'s `renderMaterials` without EDGEmat's library now draws a layered material's colors and surfaces, reading the surfaces it needs from the game, instead of a flat grey. A change to one Desk entry now names that entry's copy of its mesh in `onDidChangeMaterials`, and **Open in EDGEmat** (`edgemat.openMesh`) answers with it, so a viewer can draw the Desk's version.
- For other tools (EDGEmat #19): the API's type is now `EDGEmatApi`, named as the other EDGE tools' are (`REDcodeApi`, `EDGEdeckApi`). The old name `EdgematApi` stays for a while as a deprecated alias; nothing changes at run time and `apiVersion` stays 1.

## 0.3.3 (2026-11-18)

<!-- nexus
New: Game materials on a prop's parts: a game surface in a color, a game material (glass, glows), or back to the model
New: The setup editor's map zooms and moves: scroll, drag, or its +, - and Fit buttons
Changed: View in 3D shows each layer's own surface and grain, as light as the game shows it
Changed: Pack and Try is now Pack and Play, as REDcode 0.10.5 calls it
Changed: For AI assistants: mat_reshape keeps the game's own materials on a new shape
Fixed: New Material's Bumps did nothing on clothing; the bumps now lie over the garment's folds
Fixed: Bumps from words or a photo came out as dents instead of raised
Fixed: View in 3D showed flat colors for a project's mesh opened on the Desk
-->

**New**

- **Game materials on a prop's parts** (for EDGEfab's props, and any mesh in your project): right-click a material on the Desk › **Use a Game Surface...** (pick a surface, such as car paint or concrete, and a color: EDGEmat writes a one-layer setup the setup editor opens), **Use a Game Material...** (the game's materials that suit any shape: glass, glows, tiling metals and woods; read from your game once, about ten seconds; any other by path, with a warning when it may not fit) and, on a prop EDGEfab made, **Back to the Model's Texture**. A prop's parts show on the Desk with what each wears. Assistants get the same: `mat_apply` takes `surface` (with `color` and `tile`), `mi` or `model: true`; `mat_parts` lists a prop's parts; `mat_materials` finds game materials that suit any shape.

- The setup editor's map zooms and moves, to look at its details: scroll over it, drag it, or its **+**, **−** and **Fit** buttons. A click still selects the layer there.

**Changed**

- `mat_reshape`'s **make** keeps the game's own materials on the new shape by default: the item's UVs are carried over, so every look of it keeps its colors and it can still be restyled; small parts lying over it (a hat's band and buckle) stay the game's own, bent onto the new shape. `wears: "tripo"` puts Tripo's painted texture on it instead, as before. Reshape's pictures are drawn under a brighter soft light, on dark grey behind a light garment and white behind a dark one.

- View in 3D shows a layered material much closer to the game: each layer's own surface (felt, leather, plastic) with its grain, under its color, and as light as the game shows it. Before, each layer was one flat color and many came out far too dark (a light grey felt hat looked mid-grey). Still approximate: no shine or bumps yet. This is the first part of the material preview planned for later (M5).

- REDcode's **Pack and Try** is now **Pack and Play** (REDcode 0.10.5), and EDGEmat's buttons and messages say so. EDGEmat calls it by its new name and still works with older REDcode.

**Fixed**

- New Material's **Bumps** did nothing on a garment: EDGEmat kept the garment's own normal map, for its folds and seams, and left the material's bumps out. The bumps are now laid over the folds in one normal map, repeated as the color is; **Bumps** Flat keeps the folds alone. Wardrobe Designer's patterns stay flat, as a print is.
- Bumps on the materials EDGEmat makes from your words or a photo (New Material, `mat_generate`, `mat_from_image`) came out backwards: raised details looked like dents under light from above. The game reads a normal map's green the other way (found in the game with rows of test dots). New materials are right; make an older one again to fix its bumps.
- View in 3D on a project's mesh opened on the Desk showed only flat colors and "...is not in the loaded archives" when a material was one of the project's own (a part's game surface, a material made with New Material): it read the Desk's copy of the mesh but looked for those files in the game only. It now reads them from the project.
- `mat_from_model` (and `materialsFromModel` for EDGEfab) now flips a model's normal maps to the game's way by default, since a model's (glTF's) are the other way round; `flip_normal_green: false` keeps a map that is right already.

**Other**

- `@edgemodders/edgemat-core`'s source map names its files inside the package (`../src/core/...`, with their text in the map), so a tool that bundles it can tell its code apart. In 0.3.2 the paths led out of the package.

## 0.3.2 (2026-11-13)

<!-- nexus
New: The Desk: meshes and setups you work on, kept across restarts, each put into a project in one click
New: Open in EDGEmat on a mesh, Open Material in EDGEmat on a setup, from REDcode's views and the Explorer
New: Which game items wear a look, each with the REDnode Console command that gives it to V
New: For AI assistants: mat_restyle (with patterns), mat_reshape and mat_from_model
Changed: The Library view is now Game Materials, with Filter Game Materials
Changed: A live preview in REDcode's 3D view while you edit; colors closer to the game (microblends)
Changed: The Desk opens a mesh on the look most items wear, and marks the looks no item wears
Changed: Image service keys are checked before saving; they stay in VS Code's secret storage
Fixed: Unsaved edits in the setup editor vanished from view after switching tabs
Fixed: Your project's own copy of a setup was passed over for the game's
Fixed: New Material faded the edges of a picture that already tiled (ghost dots)
Fixed: Gemini always picked its Lite model, and stopped on IMAGE_RECITATION
-->

**New**

- `mat_from_model` (for assistants, and `materialsFromModel` in EDGEmat's API for EDGEfab): game materials from a textured 3D model. Give it a .glb (or texture files per material) and a project: each of the model's materials becomes game textures and a material, put on the mesh's material of the same name. Its color, roughness, metal and bump maps come along, and so does **glow**: parts that light up, by the model's glow map or all over, in a color and a strength. What the game's material cannot take (see-through parts, ambient occlusion) is named. Strength 1 is a soft glow for small lit details and 8 is white-hot, set per material.
- `mat_reshape` (for assistants, a first version): changes a clothing item's shape by words, a step at a time into your project. It draws the item from four sides, an image service changes the picture ("make the brim twice as wide"; OpenAI's GPT Image by default, your own key), and each change can build on the last or be taken back. Then Tripo makes a 3D model from it (your own Tripo key, about 60 credits), and it is fitted onto the garment and put in your project with Tripo's texture. Only garments that move with one bone (hats, helmets, glasses) can be fitted so far; others say so before anything is paid.
- **`mat_restyle`**, for assistants: restyle a clothing item in one call, as Wardrobe Designer does in the game. Name the item (`Items.Q001_Pants`, or "V's Pants") and it returns its look: the meshes, and each layered material's layers in plain words. Give it the layer changes in words ("red", "denim", "glossy") and a project, and it saves each changed setup under a new name with the item's meshes copied in and pointed at it; a change that cannot be made is skipped and named. Run it again and it starts from the restyled copy. Pack and install the project to see it in the game.
- `mat_restyle` takes `patterns`: a print such as "yellow with large black polka dots" or "woodland camo", made by your image service (Gemini or OpenAI, your own key) and put over the whole material, the garment's folds kept, as Wardrobe Designer does in the game.
- **The Desk**, a new view above Game Materials: the meshes and setups you are working on before they go into a project. It keeps them, and your edits, across restarts. Put a mesh on it with **Open in EDGEmat** in REDcode, or **Add to Desk** on a mesh in EDGEmat's Find view (the **+** beside it, or its right-click; so an item found by its in-game name, such as "comfy rocker", goes there in two clicks). Each line on it keeps its own edits: open a mesh again once you have edited it and it comes in fresh as **variation 2**, so you can try versions side by side; **Rename...** names one. A setup opened from the Desk saves on that line with Ctrl+S, and **View in 3D** on the line shows it; the game's own mesh keeps the game's look. The new-file icon (**Add to Project...**) on a line puts that one into a project, the **+** in the Desk's title bar all of them (asking which variation, when a mesh is there twice): each edited setup as a new setup with the mesh copied in and pointed at it. When your project already has its own copy of the mesh with other materials, it asks first: replace it with the Desk's, or keep it. **Add and Clear** takes off only what went in. An × takes one line off; **Clear the Desk** empties it. Assistants get `mat_desk`, and `mat_edit` can save on the Desk.
- **Which item to try it on:** a setup opened from a mesh on the Desk or in Find has an **In the game** section (folded; click to open): the game's items that wear that mesh look, each with its REDnode Console command (`addItem("Items....")`, typed in the game in REDnode's Console: F10 › the launcher › Console) and a **Copy** button, so you can give V the item once your project is installed. Hover a look on the Desk or in Find for the same list; right-click a look, a material or an item › **Copy REDnode Command**. The first time reads every clothing item, about ten seconds, once per game version. Assistants get it from `mat_find` with a mesh (`worn_by`, each item's `rednode` command).
- **Open Material in EDGEmat...** on a right-click: on a `.mlsetup`, `.mlsetup.json` or `.mltemplate` in the Explorer or on its editor tab, and on a `.mlsetup` in REDcode's Project view (with REDcode 0.10.3 or later). A setup opens in EDGEmat's setup editor, a surface on its page.
- **Open in EDGEmat** on a right-click on a `.mesh` in REDcode's Game Assets and Project views, in the Explorer and on its editor tab, and from REDcode's 3D view once REDcode adds its button: the mesh goes on the Desk with a look open, and each material opens its setup or offers **New Material Here**. A mesh in your project shows the project's copy. On a game `.mlsetup` in Game Assets it puts the setup on the Desk and opens it; on a `.mltemplate`, its surface page. Until REDcode marks file kinds in Game Assets, the entry shows on every game file there except textures, and says what it takes.

**Changed**

- **Open in EDGEmat** on a mesh (and **Add to Desk** in Find) also opens the look's layered material in the setup editor, or brings its tab forward, so you see where it went. A look with several layered materials asks you, in the status bar, to click one on the Desk.
- The Desk's **Add to Project** into a project that is not open in REDcode opens that project afterwards (the window reloads, or a new window opens when this one has a folder open), brings REDcode's Project view forward and says where the mesh went, with **Pack and Try**. Before, the files went in out of sight.
- **Set Image Service Key...** checks a key looks right before saving it (an OpenAI key starts with `sk-`), and **Clear Image Service Key...** asks first. Keys stay in VS Code's secret storage, as in 0.3; a key you set in a development build since 2026-10-30, which went to the EDGE tools' shared key store, is asked for once more.
- The **Library** view is now **Game Materials**, with **Filter Game Materials** (a funnel: it narrows the list, as REDcode's Filter Game Assets does, and **Clear Filter** brings it all back; a filter opens the groups down to what it found) and **Rebuild Game Materials**, because **Library** now means the EDGE Library, the folder of your own work that the EDGE tools share. It holds the same list as before, and assistants still call `mat_library`.
- Inside REDnode, EDGEmat's tools for in-game assistants use REDnode's own REDbridge instead of starting a second one, so less memory goes to it while you play (once REDnode passes it on; REDnode #40). Elsewhere (Claude Code, VS Code) nothing changes.
- Assistants' words go further in `mat_edit` and `mat_restyle`: colors such as "medium blue", "deep red" or "neon green" are read; a finish the surface has no preset named for ("glossy" on denim) takes the closest one it has, and the notes say which; and a material word that fits several surfaces ("denim", "leather") takes the game's plain version (`denim_clean_01_30`) instead of failing.
- Colors in the setup editor and in REDcode's 3D view come closer to the game: a layer's microblend now cuts its mask, as in the game, so a layer painted to show only through its microblend (such as lint or dirt specks) no longer tints the whole garment. On the Comfy rocker slim-fits' leather look, a dark denim layer had turned the whole pair maroon; now the leather's own color shows, with solid black piping. A layer's share of the texture in the setup editor follows. Still flat colors: no grain, shine or game lighting yet.
- The Desk opens a mesh on the look the most items in the game wear (the slim-fits open on **leather**, not **default**), and marks each look **worn by 1 item**, or **no item** for a look only NPCs wear, so an edit goes on a look you can give V. The look you found it under in Find still opens first.
- REDcode's 3D view draws the materials again after you save a setup or put a new material on a mesh, so the change shows without reopening it.
- A live preview in REDcode's 3D view: while a setup is open in EDGEmat's setup editor, the 3D view shows it as edited, before you save, and follows each edit, undo and redo. Close the editor without saving and the 3D view goes back to the saved setup. It shows on meshes from the same place as the setup: opened from the Desk, on the Desk's meshes; a project's file, on that project's; a game file, on the game's.
- **View in 3D** on a mesh in your project opens the project's copy.
- Hovering a microblend in **Game Materials** shows its picture, name and game path, as a surface does; before, only its path.

**Fixed**

- Long game paths in the tooltips of Find, the Desk and Game Materials (a material's setup and mask, a surface's or microblend's path) were cut off at the tooltip's right edge. They now wrap.
- **Clear the Desk...** could stop with an error (ENOTEMPTY, "Directory not empty") when Windows still held one of the Desk's files, such as a setup or 3D view still open, and leave the Desk half cleared. The Desk now empties first and retries the files; any Windows still holds are deleted when EDGEmat next starts, and a note says so. The same for taking a line off and Add and Clear.
- **Connect an Assistant (MCP)...** › **Copy the Claude Code command** left out your image service key's `-e`, though its message said to put your key in place of `<key>`. The copied line now has `-e OPENAI_API_KEY=<key>` (or Gemini's) for each key you set, never the key itself.
- A material of a mesh in your project opened the game's setup even when your project held its own copy, such as one saved with Save to Project. It now opens your project's copy.
- The setup editor lost its unsaved edits from view when you switched to another tab and back (the edits were kept, and the tab still showed them as unsaved).
- **Save to Project** › **As a new setup** looked for the meshes that use the setup only in the setup's own folder. A garment that uses a setup kept with another garment (V's slim-fits use the citizen jeans' setup) had the other garment's game meshes copied into the project instead of its own. It now looks at every mesh in your project too, and ticks only your project's meshes when any of them use the setup. The MCP server's `mat_edit` does the same.
- **New Material** blended the edges of every picture so it would tile, which showed faded copies of sharp shapes near the edges (ghost dots on a polka-dot print). A picture that already tiles, as the image services are asked to make, is now used as it is, and one that tiles only one way is blended only the other way. The seamless preview shows the same.
- When Google Gemini sent no image because its answer came too close to a picture it knows (`IMAGE_RECITATION`), Generate stopped. It now asks once more with slightly changed words before saying why.
- With Google Gemini, Generate's first choice of model was always the "Lite" one, because the check for small models also matched the "mini" in "Gemini". It now picks the newest full model the key can use (Nano Banana 2 today), which follows the words better and costs a little more; the model list still offers the others.

**Other**

- EDGEmat's core is on npm as `@edgemodders/edgemat-core`, for other tools: EDGEfab uses it to give a new item its materials from a model. The same version as EDGEmat. Modders don't need it.

## 0.3.1 (2026-10-21)

EDGEmat's MCP server now comes with the extension, so an assistant needs no separate download.

**New**

- **Connect an Assistant (MCP)...** in the Library's **...** menu: registers EDGEmat with Claude Code in one step, with your image service key if you say so, or copies the command or a JSON entry for other clients. The server lives at `%LOCALAPPDATA%\EDGEmat\mcp\edgemat-mcp.cjs`, the same path for every version, and each update of the extension refreshes it, so the registration keeps working.
- In VS Code 1.101 or later, agents inside VS Code see EDGEmat's tools with no setup, with your image service keys from EDGEmat. Where the editor has no MCP support, nothing changes.
- The MCP server on npm, for clients that run without VS Code: `@edgemodders/edgemat-mcp` (https://www.npmjs.com/package/@edgemodders/edgemat-mcp).

## 0.3.0 (2026-10-20)

The first preview: EDGEmat reads a garment's materials, shows them in plain words and in 3D, recolors them into your mod project, and makes new materials from words or a photo, in the editor or by asking an assistant.

**New**

- The surface page: click a surface or microblend in the Library to open it in an editor tab. One tab is reused as you click around; **Keep Open** detaches it. A larger image tinted with the color you pick; every color as a swatch with a plain name ("dark muted blue"); a filter by words, and the closest color to one you type or pick; roughness, metal and bumps in plain words; the textures; raw values one click away.
- The setup editor, read-only: open any `.mlsetup` or `.mlsetup.json` (from the game, a file, a project, a mod archive, or REDcode's Game Assets) and see each layer in plain words, a color map of where each layer goes on the garment, and what looks wrong. **Open Setup** in the Library's title bar finds a game setup by name, or takes a file or a mod archive.
- The Find view: a garment by its in-game name ("punk jeans") or a mesh by part of its path, down to its looks per body, meshes and materials. A layered material opens its setup with the exact mask set it names.
- **View in 3D**: the eye on a mesh in Find opens it in [REDcode](https://github.com/Edgemodders/REDcode)'s 3D view, with its colors from EDGEmat: a layered material's color map, or a textured material's own color texture. Colors only for now, marked approximate. Needs REDcode.
- MCP tools for assistants: `mat_colors` (a surface's colors, and the closest to a color you name), `mat_describe` (a setup's layers in plain words) and `mat_find` (a garment's or mesh's materials).
- Editing in the setup editor: click a layer and change its surface, its color (from the surface's own, filtered by words such as "blue"), roughness, metal, bumps, tiling, offset, opacity and microblend. Each change shows at once; Ctrl+Z and Ctrl+Y undo and redo. A new surface resets the layer's color and finish to that surface's defaults, and says so.
- **Save to Project**: saves a setup into your WolvenKit project (REDcode's open project, or one you pick). **As a new setup** writes it beside the original under a new name and copies the meshes that use it into the project, pointed at it: it shows in the game with no other mod. Or in place of the game's setup (needs the Material Texture Override mod), or at a path you choose. Then REDcode's Pack and Try is one click away. Ctrl+S on a game file, or on a file outside a project, opens Save to Project; a project's own file saves in place.
- MCP `mat_edit`: an assistant recolors a setup in words ("dark red", "glossy", "leather standard clean") and saves it into a project the same way, or only previews the result.
- **New Material**: a new material from words, through Google Gemini (Nano Banana) or OpenAI (GPT Image) with your own key and credits, or from your own photo with no service. Each Generate adds a take, shown tiled 3 × 3 so seams show; the one you pick is made seamless, gets bumps and shine from its light and dark, and is written into your project as textures and a material. Open it from the Library's title bar, or from a material in Find (**New Material Here**) to put it on that material for both bodies; on a garment the garment keeps its own folds. Your key stays in VS Code's secret storage, and nothing is sent until you press Generate. How each material was made (service, model, words) is kept beside it.
- MCP `mat_generate`, `mat_from_image` and `mat_apply`: an assistant makes a material from words (with a key in the server's environment) or from an image file, and puts it on a garment's materials.

**Fixed**

- Find showed no looks for jackets and other outer wear, whose appearances also name first and third person. It now walks them (third person when both exist).
- A setup opened from a project, or one whose masks sit in another folder (such as the feminine punk jeans), showed no color map: "The color map needs the mask set". EDGEmat now takes the mask set the meshes' materials name, and only then looks beside the setup.
- Saving a game setup into a project a second time (As a new setup) found no mesh that uses it, because the project's meshes already pointed at the first save. They now count, and only the setup is written again. When no mesh is found, the message says why.
- The game folder: EDGEmat looked for REDdeck, EDGEdeck's old name, so it never used EDGEdeck's folder. It now asks EDGEdeck, and the `edgemat.gamePath` setting says so.

**Changed**

- Open Setup › From the game finds setups as you type, in place of a box that searched only after Enter.
- The MCP server treats an empty option or environment variable as unset, as a Claude Code plugin passes an unset setting, so the VS Code settings behind it still apply.

**Other**

- The log names REDcode's bridge when EDGEmat uses it.
- The extension, the release and the Nexus zip carry the licenses of the open-source packages EDGEmat bundles (`THIRD-PARTY-NOTICES.txt`).
- On the VS Code Marketplace and Open VSX: search for EDGEmat in VS Code's Extensions view. The MCP server is a file on the GitHub release.
- A user manual on the EDGEmodders wiki, with two tutorials (worn leather pants from words, snakeskin pants by asking Claude): https://edgemodders.ai/wiki/edgemat/

## 0.1.0 (2026-10-16), M1 Library

Not released; built and tested from source.

**New**

- The EDGEmat activity bar container and its Library view: surfaces by category and microblends, with thumbnails from the game, searchable by plain words.
- The library is built from your own game through REDbridge (REDcode's bridge when REDcode runs the same game) and cached; rebuilt when the game's archives change.
- Settings: `edgemat.gamePath`, `edgemat.bridgePath`, `edgemat.dotnetRoot`; empty means REDcode's.
- MCP tools for assistants: `mat_library`, `mat_templates`, `mat_microblends`.

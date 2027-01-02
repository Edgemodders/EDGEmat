# <span class="y">Tests</span>

Every test run on EDGEmat so far: how to run it again, what to expect, and what it showed. Each phase ends with a test on the dev PC ([design, "Phases"](design.html#phases)); new tests are added here when they are first run.

Last updated 2027-01-01.

The view called **Find** in the older steps and results below is **Game Items** since 2026-12-26.

## At a glance

| Test | Kind | Phase | Last run | Result |
|---|---|---|---|---|
| [Type check and build](#type-check-and-build) | Automated | M1 | 2026-10-16 | Pass |
| [Core package](#core-package) | Automated by hand, a scratch folder | After 0.3.1 (#7) | 2026-11-12 | **Pass** (Claude): packed and installed in a scratch project; `require` gives 144 exports, `import` works, EDGEfab's imports type-check against its types, no `powershell` or `SecureString` in it |
| [Smoke test](#smoke-test-the-library-against-the-game) | Automated, needs the game | M1 to M3 | 2026-10-26 | Pass, with the Desk's six checks (entries, variations, the move from the old Desk), and the items that wear a mesh look (2026-10-26: the slim-fits' leather look, `Items.Pants_01_basic_01`; index in 11 s), and microblends in the color map (the slim-fits' leather: base 87.1%, denim with lint 0.5%, piping 6.7%) |
| [MCP server](#mcp-server) | By hand, over stdio | M1 to M3 | 2026-10-20 | Pass. 2026-10-25: 11 tools listed; `mat_desk` adds, refuses a `.ent`, lists and clears, in a scratch cache. 2026-10-26: `mat_desk` add twice reuses the unedited entry (same id); remove of an unknown id is refused. `mat_find` with the slim-fits mesh and look `leather`: `worn_by` `Items.Pants_01_basic_01` (feminine) with its `cet` command; with item `Items.Pants_01_basic_01`, `cet` |
| [Game Materials view](#game-materials-view-in-vs-code) | By hand, F5 | M1 | 2026-10-17 | Pass (as the Library view) |
| [Game Materials name](#game-materials-name) | By hand, F5 | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop: steps 1 to 9); then the magnifier became **Filter Game Materials**, a funnel (2026-11-13, the owner: search and filter are different actions), and a filter opens the groups down to what it found: steps 2 to 4 and 7 rerun and passed the same day (owner, laptop). On the way: step 6 reworded (each title bar button by its look and tooltip); step 9 added after the owner saw a microblend's tooltip had no picture (fixed the same day) |
| [Surface page](#surface-page) | By hand, F5 | M2 | 2026-10-17 | Pass |
| [Setup editor](#setup-editor) | By hand, F5 | M2 | 2026-10-17 | Pass |
| [Find view](#find-view) | By hand, F5 | M2 | 2026-10-19 | Pass |
| [View in 3D](#view-in-3d) | By hand, F5, with REDcode | M2 | 2026-10-19 | Pass |
| [Setup editor: editing and Save to Project](#setup-editor-editing-and-save-to-project) | By hand, F5, with REDcode | M3 | 2026-10-20 | Pass |
| [New Material](#new-material) | By hand, F5, with an image service key | M3 | 2026-10-20 | Pass |
| [Generate round trip](#generate-round-trip) | In the game, with REDcode and Claude Code | M3 | 2026-10-20 | Pass on the owner's V |
| [Tiling check](#tiling-check) | In the game, from `npm run tiling-check` | M3 | 2026-10-20 | Done: LayerTile repeats the textures |
| [Reshape check](#reshape-check) | From `node scripts/reshape-check.mjs`, with Gemini and Tripo keys; then in the game | W3 | 2026-11-02 | **Passed** (owner, in the game): the cowboy hat with a brim about 1.8 times as wide, from GPT Image 2.5's picture, sits on V's head, one brim, the badge in front. Before it: V's head through the crown (fixed: the crown centred on the game's) and two brims (Gemini's picture) |
| [Materials from a model](#materials-from-a-model) | Automated by hand, with the game's files | M4 (#4, #6) | 2026-11-04 | **Pass** outside the game: EDGEfab's glowing vending machine (one material, four maps, glow strength 3) gave five textures and a .mi that reads back with every value (EV 5.585 under the first rule; 2.585 since 2026-11-05); texture files on a game screen mesh took its `xx_screen` entry only, the other four named as kept; `mat_from_model` over stdio. Smoke: the .mi's glow values |
| [Glow check](#glow-check) | From `npm run glow-check`, then in the game | M4 (#6) | 2026-11-05 | **Passed** (owner, in the game, screenshots). On the way, at strength 1 (EV 4): it glows and follows the map, but very bright in a dark room: the middle washes out to white, with cyan only at the edges and in the halo. Too bright for small lit details (owner); it depends on the use. Strength 0.25 (EV 2) looks the same to the owner, in the installed archive and loaded by the game. Strength 0.0625 (EV 0): EV does act: the halo is much tighter and V's vest loses its tint, but the middle is still white, as a game sign in the same shot looks. EV -4, EV -2 and EV 0 with the color at a sixteenth: all black, which no dimming explains well. The owner's control, strength 1 again: the glow returned, so nothing else interferes and the drop is real. The ladder at EV 0: the whole hat dark. **The ladder at EV 1 (read back from the game folder): all six levels show, in a dark room and in daylight, no wide bloom.** So EV 0 and below is off; the rule is now 1 + log2(strength), never below 1. **The color dimming passed too** (EV 1, the color at a quarter). Passed; the vending machine in the game stays with EDGEmat #6 |
| [Paint check](#paint-check) | From `npm run paint-check`, with a Tripo key; then in the game | W2 | 2026-10-31 | **Passed** (owner, dev PC): Tripo keeps the garment's vertices and UVs, and its paint shows in the game as painted. It paints no repeating pattern |
| [M3 in-game round trip](#m3-in-game-round-trip) | In the game, with REDcode and Claude Code | M3 | 2026-10-20 | Pass on the owner's V; the deploy needed a separate step |
| [M2 phase test](#m2-phase-test) | Against WolvenKit's reading, and by the owner | M2 | 2026-10-19 | Pass |
| [The Desk](#the-desk) | By hand, F5, with REDcode | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop, 2026-11-13: all 24 steps). On the way: clearer wording for steps 2, 6, 10, 11, 14 and 18; step 14's project now opens in REDcode (owner's ask); step 18 first gave no Replace or Keep question because the new material went on another look than the one edited (no clash; the test now uses **leather** throughout); step 23 failed with ENOTEMPTY on `desk\items` (a held file), fixed the same day and passed on the rerun. Earlier: **2026-11-13 (owner, laptop): run up to step 19, with no failure reported before step 18 (results of steps 15 to 17 not yet reported), after clearer wording (steps 2, 6, 10, 11, 14, 18) and a change: step 14's project now opens in REDcode. Step 18 first showed no Replace or Keep question: the new material went on another look than the one edited in step 7, which is no clash (the step now says to use **leather** throughout). Rerun on leather: the question shows.** Replayed the same day on the dev PC with the core (leather edited on the Desk, added, the blue variation added, a material put on leather in the project): the conflict is found. Still to run: 19 to 24. Earlier: **Partly run by the owner after the rework, 2026-10-26: steps 1 to 3, 5 to 11, 13, 14, 16, 17 and the first part of 21 pass.** Still to run: 3b (new: Add to Desk in Find), 4, 12, 15, 18 to 20, the rest of 21, and 22 to 24. Earlier runs: 2026-10-25, two failures. Step 12 said "0 files written" in a project that already had its own slim-fits (pointed at other materials), and the edit stayed on the Desk with only a log line; Add and Clear would have deleted it. After the add, the game's mesh in Game Assets showed the Desk's edit in 3D. Both fixed 2026-10-26. A second run the same day: a second pair of slim-fits from Game Assets showed the first pair's edit (the Desk kept one edit per setup for all entries), and a project file kept reading "the project's copy" after the project was closed. Reworked 2026-10-26 into entries with their own edits, variations and a **+** per entry, with new steps |
| [Microblends and worn looks](#microblends-and-worn-looks) | By hand, F5, with REDcode | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop: steps 1 to 7; step 1 reworded to use Game Assets' Filter, not its Search pick list, which cannot be right-clicked). Earlier: **Steps 2 to 6 passed (owner, 2026-10-27).** Step 1 opened the look **green** (worn by 1 item, and before **leather** in the mesh), not **leather**: the Desk took the first look any item wears. Changed the same day to the look the most items wear, and Find got a **+** (Add to Desk) on each mesh: rerun step 1, and step 7 (new). The smoke test checks the slim-fits' leather shares (base 87%, denim with lint 0.5%, piping 6.7%) |
| [Which item: In the game](#which-item-in-the-game) | By hand, F5, then in the game with REDnode's Console | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop, 2026-11-13: steps 1 to 6, in the game with REDnode's Console: V got the jeans in the Desk's color). On the way: CET gave way to REDnode's Console (Copy REDnode Command, `addItem`); step 1 finds the jeans by name in Find; step 2 says where Copy is. Earlier: Not run yet. Built 2026-10-26; the smoke test checks the lookup on the slim-fits, and `mat_find` over stdio returns `worn_by` |
| [Open Mesh in EDGEmat](#open-mesh-in-edgemat) | By hand, F5, with REDcode | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop, 2026-11-13: every step, 1 to 7 and 4b). On the way: step 2's tooltip paths were cut off, so they wrap now; step 7 seemed to do nothing, so the look's layered material now opens in the setup editor. Earlier: **Partly run by the owner: steps 1 to 3 pass; step 4 failed** (the edit vanished from view after a tab switch, and Save to Project pointed the citizen jeans' meshes, not the project's). Both fixed the same day. Since 2026-10-25 the mesh goes on the Desk: run [The Desk](#the-desk) first, then this test from step 3 |
| [Open Material in EDGEmat](#open-material-in-edgemat) | By hand, F5 | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop, 2026-11-13: steps 1 to 6). Reworded on the way: a click already opens the setup editor (the default editor for `.mlsetup`); step 3 names REDcode CR2W Editor; step 6 expects Open in EDGEmat on a mesh. Earlier: Not run yet. Type check and build pass (2026-10-21) |
| [Keys in VS Code](#keys-in-vs-code) | By hand, F5, then Claude Code | After 0.3.1 | 2026-11-13 | **Pass** (owner, laptop: steps 1 to 7). Step 6 first failed: the copied command had no `-e` for the key (Copy skipped the keys; the same in 0.3.1); fixed the same day and passed on the rerun. Built 2026-11-11 (EDGEmat #10); the packaged VSIX has no PowerShell decryption, and `mat_generate`'s no-key answer over stdio passes. It replaces **Shared keys**, withdrawn unrun when the shared key store was shelved |
| [Wardrobe Designer W0](#wardrobe-designer-w0) | By hand, in the game with REDnode and REDagent | W0 | 2026-10-30 | **Passed** (owner, every step): 6 worn items read in 4.6 s (with the item index of 2,074 clothing items); V's Pants' 12 layers in 2.1 s over REDnode's REDbridge, the window over the inventory screen taking clicks; three plans in 3.0 to 6.2 s for $0.09 in all, with real presets of the right color (checked with `mat_colors`) |
| [Wardrobe Designer W1](#wardrobe-designer-w1) | By hand, in the game with REDnode and REDagent | W1 | 2026-10-30 | **Passed** (owner, every step: step 3 after the preview fix, [REDnode #28](https://github.com/Edgemodders/REDnode/issues/28); step 7 after the Restore fix, [REDnode #29](https://github.com/Edgemodders/REDnode/issues/29)). Built 2026-10-30; checked outside the game: V's Pants restyled into a scratch project twice (the second from the copy), packed (2 files), and `mat_restyle` over stdio |
| [Wardrobe Designer W2 patterns](#wardrobe-designer-w2-patterns) | By hand, in the game with REDnode, REDagent and a Gemini key | W2 | 2026-11-01 | **Passed** (owner, rerun from step 4): yellow dots, bigger dots staying yellow, the world look, `red leather` taking the pattern off, Restore. Faded dots near the tile edges: EDGEmat's seamless blend, not Gemini. Gemini refused one image once (`IMAGE_RECITATION`); pressing again worked |
| [Wardrobe Designer W2 pattern fixes](#wardrobe-designer-w2-pattern-fixes) | By hand, in the game with REDnode, REDagent and a Gemini key | W2 | 2026-11-02 | **Passed** (owner, in the game): the same picture kept at a new size and shine, no Gemini call; a picture that tiled across only shows faded dots in bands where it was blended down. Built 2026-11-01; checked outside the game on V's Pants with two saved Gemini pictures: the same words at a new repeat, then a new shine, made no image call and left only the new repeat's files; a picture that tiles across only was blended down only. Smoke: tiling, and the `IMAGE_RECITATION` retry against a stand-in |
| [Wardrobe Designer Reshape and keys](#wardrobe-designer-reshape-and-keys) | By hand, in the game with REDnode 0.56.1 or later, REDagent, OpenAI and Tripo keys | W3 | 2026-11-03 | **Steps 1 and 2 as expected** (owner): with every key set and allowed already, it opened on the main view. Two fixes the same day, from the log and the owner: Equipment-EX's slots were not read (the app's TweakDB check for them failed with Equipment-EX 1.2.10 installed), and the white pictures clashed with the dark window (now shown on a dark background). Then the owner saw an item Equipment-EX's outfit no longer wore listed as **Outer torso** (still equipped in the base slot, hidden): with the outfit on, the app now reads only its slots. Rerun from step 3 after **Restart**. Since 2026-11-27 the app picks clothing from a **Clothing** dropdown, not buttons: steps 3 and 10 say so. REDnode's log shows Equipment-EX's slots read in every run since 2026-11-11 (6 items in the outfit, 4 of them in Equipment-EX's own slots, on 2026-11-27): [Wardrobe Designer: the Clothing dropdown](#wardrobe-designer-the-clothing-dropdown) checks it |
| [Wardrobe Designer: the Clothing dropdown](#wardrobe-designer-the-clothing-dropdown) | By hand, in the game with REDnode 0.68.0 or later, Equipment-EX and REDagent | W3 | 2026-11-27 | **Passed** (owner: every step works; REDnode 0.76.2, Equipment-EX 1.3.3). Two findings from a Reshape the owner tried after it, both in [Wardrobe Designer: window fixes](#wardrobe-designer-window-fixes): **Back** after **Make it** left the made cap on V (it took the change away from the pictures only; the log, 14:29:11), and the app's own key (F11) showed the closed picture window "As it is" again (REDnode shows a Node mod's closed windows again with its key, as documented; the window fixes show the picture in the main window, so the app has one window) |
| [Wardrobe Designer: window fixes](#wardrobe-designer-window-fixes) | By hand, in the game with REDnode 0.68.0 or later and an OpenAI key | W3 | 2026-12-30 | **Partly run** (EDGEweb by script): steps 2 and 3 passed; step 1 found the log cut off, fixed and seen right the same evening; the rest is in the owner's sitting below. Built 2026-11-27 (owner's ask): the Reshape test's other faults (the window's size, following V's clothes, the larger picture in the window, the see-through lower part), and from the dropdown test's day: **Back** takes a made change off V, one window for the app's key, a progress bar while it works; built into the app 2026-11-27. 2026-11-28: the list follows V's clothes again after the window is closed and shown with F11, and a **Refresh the list** button (owner's finding; steps 10 and 11) |
| [Wardrobe Designer: the owner's sitting](#wardrobe-designer-the-owners-sitting) | By hand, in the game | What is left of the two tests above it, for Wardrobe Designer's first release (EM8) | 2026-12-30 | **Partly run** (left for the owner: six free steps, three paid ones). WS1 passed by EDGEweb's run, 2026-12-30 |
| [Wardrobe Designer patterns with GPT Image](#wardrobe-designer-patterns-with-gpt-image) | By hand, in the game with REDnode, REDagent and an OpenAI key | W2 | 2026-11-02 | **Passed** (owner, in the game): sharp, even dots front and back, none faded ("much better than Gemini"); REDnode asked for the OpenAI key once; the switch works and is saved. Not seen: a restart with Gemini chosen |
| [Parts check](#parts-check) | From `node scripts/parts-check.mjs` | #12 | 2026-11-18 | **Passed** (Claude, outside the game, on a copy of EDGEfab's vending machine): 9 parts listed; red car paint on one (a one-layer setup, nothing embedded, tiling 5.9 from the part's size); 331 of the game's 10,660 materials suit any shape (read in 9 s); bulletproof glass on another; a decal refused; a third back on the model's texture; packed |
| [An unused REDbridge ends](#an-unused-redbridge-ends) | `npm run bridge-rest-check`, then by script in an editor without REDcode | #38, before 0.6.0 | 2027-01-01 | **Passed**: the check, and UR1 to UR3 (passed by EDGEweb's run) |
| [Open In... from other tools](#open-in-from-other-tools) | Unit test, then by script with REDcode's main | #39, before 0.6.0 | 2027-01-01 | **Passed**: the unit test and REDcode's reader, and OE1 to OE3 (passed by EDGEweb's run) |
| [New material on a prop's part](#new-material-on-a-props-part) | From `npm run new-part-check -- <project>`, then by hand, F5 or Ctrl+F5, with REDcode | #37, before 0.6.0 | 2026-12-31 | **Passed**: the check, and NP1 to NP6 (passed by EDGEweb's run) |
| [Game materials on a prop's parts](#game-materials-on-a-props-parts) | By hand, F5, with REDcode; then in the game with EDGEbuilder | #12, before EDGEfab 0.1.0 | 2026-11-18 | **Passed**, all 11 steps (owner) |
| [Desk parts check](#desk-parts-check) | From `npm run desk-parts-check` | Desk part commands; a made surface's textures go along | 2026-12-30 | **Passed** (Claude, outside the game, on the s1_055 sneakers with a scratch Desk and project; step 6 added 2026-12-30) |
| [Keep check](#keep-check) | From `npm run keep-check` | #13 | 2026-11-25 | **Passed** (Claude, outside the game, on EDGEfab's `neon_vending_box2` Tripo model: 70 materials; a new glow with every slot kept in 0.1 s against 60.7 s, no texture written) |
| [Messages name EDGEmat](#messages-name-edgemat) | By hand, F5, with REDcode | #15, before 0.4.0 | 2026-11-27 | **Pass, by script** (the EDGEweb session: steps 2 to 4 on 2026-11-26; steps 1 and 5 again on 2026-11-27, on e5ab604, as expected). #15 closed. Since then (2026-11-28): after a search, the list's first match is chosen, not the path box, so Enter takes it; as expected by script on 8a49d9f (2026-11-29), but with no match the no-match row came above the path box, fixed 2026-11-30 (**Nothing found**) |
| [Game materials on a Desk mesh](#game-materials-on-a-desk-mesh) | By hand, F5, with REDcode; then in the game | Desk part commands, before 0.4.0 | 2026-12-04 | **Passed** (owner, 2026-12-04: steps 1, 2, 4 and 9 in the editor, then 11 and 12 in the game; EM6). Before it, by script: steps 1 to 10 as expected (the EDGEweb session; steps 3, 6 and 7 again on 2026-11-28 on 9eb2f5d with REDcode main 178ca04, as expected, the eye opening the look clicked; steps 11 and 12, in the game, are the owner's). Before (steps 1 to 10, on e5ab604; see the section): steps 2 and 4 to 10 as expected; step 1's text was wrong (three icons; the tooltip goes on after the sentence), reworded; step 3 differed: the eye opens REDcode's 3D view on the mesh's first look, not on `red` (REDcode can't be told the look: [REDcode #38](https://github.com/Edgemodders/REDcode/issues/38)), reworded to pick the look until then. REDcode built `openMesh` on its main (178ca04) on 2026-11-28; EDGEmat uses it the same day, so step 3 opens on `red` with that REDcode. Step 7's notice said "It changed on the Desk" after going back, fixed 2026-11-28. Steps 11 and 12, in the game, are the owner's |
| [Reshape with the game's materials](#reshape-with-the-games-materials) | From `node scripts/reshape-check.mjs` (no credits: the hat made in the Reshape and keys test), then in the game | W3, before Wardrobe Designer 0.1.0 | 2026-11-18 | **Passed** (owner, steps 3 to 5, the three cowboy hats): the textures are the game's own, bright, not Tripo's paint. Finding: the band is a little distorted on the new shape ("not terrible"); it is the game's band bent by EDGEmat's fit (`transfer.ts`), not Tripo, so it can be improved later |
| [The bake: color](#the-bake-color) | By hand, F5, with REDcode; then in the game | M5's first part, before Wardrobe Designer 0.1.0 | 2026-11-18 | **Passed**, all 4 steps (owner). Built 2026-11-16; smoke passes (the slim-fits' leather: median 50 against the flat map's 8, with grain). Claude drew the Cowboy hat's Reshape views with it: median 158 (was 81), light grey felt; black specks and peach patches remain |
| [Zoom on the setup map](#zoom-on-the-setup-map) | By hand, F5 | The setup editor | 2026-11-18 | **Passed** (owner) |
| [Bumps the right way round](#bumps-the-right-way-round) | By hand, F5, with REDcode; then in the game | The bump fix (#11), and bumps on a garment, before 0.3.3 | 2026-11-18 | **Passed** (owner, rerun). The first run failed (white dots, no bumps: on a garment New Material kept the garment's own normal map and dropped Bumps); fixed the same day, the bumps laid over the folds. In the rerun, with photo mode's depth of field off, each stud is raised (a shadow along the edge away from the sun) and the seams still show |
| [View in 3D follows a part's change](#view-in-3d-follows-a-parts-change) | By hand, F5 or Ctrl+F5, with REDcode | The fix after 0.3.3 | 2026-11-22 | **Passed** (owner, all 6 steps; step 6 failed first and was fixed the same day: New Material Here now refreshes the Desk's copy). Built 2026-11-19 |
| [Shared keys](#shared-keys) | By hand, F5 "Run EDGEmat with REDcode main", REDbridge 0.18.0, then Claude Code | #18, before 0.3.4 | 2026-11-22 | **Passed** (owner, all 7 steps; step 7, Don't Allow, added and run the same day). Built 2026-11-22. The key store client was checked against REDbridge 0.18.0 the same day (each service's `keys.info`; `keys.get`; REDbridge 0.12.1 gives the "needs 0.18.0" words; a wrong exe gives words, not a hang) |
| [Glow and tint in the 3D view](#glow-and-tint-in-the-3d-view) | By hand, F5 or Ctrl+F5, with REDcode | After 0.3.3, before 0.3.4 | 2026-11-22 | **Passed** (owner, all 4 steps). Built 2026-11-22. Checked outside the game the same day: z emissive blue on a scratch copy of EDGEmat_PropParts draws (0, 138, 255); the smoke test's sneakers draw `dec_lights` amber (255, 187, 0) |
| [Shine in the 3D view](#shine-in-the-3d-view) | By hand, Ctrl+F5, with REDcode 0.10.15 or later | Before 0.4.0 | 2026-12-04 | **Passed** (owner, 2026-12-04: the look judged, EM9). Before it: run by script, every step as expected (the EDGEweb session, pictures for the owner, EM9): the front reflects with hard-edged white patches (REDcode's room light mirrored by an even metal 1, roughness 0.4: the owner judges); the leather glossier than the canvas, the sole matte; step 4 (reworded 2026-12-02: the canvas has no preset glossier than its texture) turns the red latex matte before a save and back. Repeated preset labels now show their range. Built 2026-11-30: roughness and metal maps sent with the colors. `npm run shine-check` and the smoke test pass |
| [Smooth mask edges](#smooth-mask-edges) | By hand, Ctrl+F5 | Before 0.4.0 | 2026-12-01 (scripted) | **Passed by script** (the EDGEweb session, on 99a1433, all 4 steps): smooth rounded patch edges on the white sneakers, smooth areas on the setup map, Remove's question names the unsaved setup, Cancel keeps it, Remove closes its tabs. Built 2026-12-01 from EDGEweb's run of 2026-11-30. The smooth edges confirmed by the owner's eye 2026-12-04 (REDcode's step M6; RC17 closed) |
| [Open in EDGEmat on meshes only](#open-in-edgemat-on-meshes-only) | By hand, Ctrl+F5, with REDcode 0.10.5 or later | Before 0.4.0 | 2026-12-01 (scripted) | **Passed by script** (the EDGEweb session, on e429550, all 4 steps): on the jacket's `.mesh` and `.mlsetup`, not on its `.ent`, `.mlmask` or `_n01.xbm` |
| [Layer check](#layer-check) | From `npm run layer-check`, on a copy of a project | #22 and #25 (for EDGEfab's FM) | 2026-12-11 | **Passed** (Claude, outside the game, on a copy of EDGEmat_PropParts; all 9 steps, step 8 added after the hand test's step 4, step 9 for #25's `keep`). The MCP server's `mat_layer_part` and `mat_parts` checked over stdio the same day |
| [Decal view check](#decal-view-check) | From `npm run decal-view-check` | M5 step 4 (REDcode #48) | 2026-12-18 | **Passed** (Claude, outside the game, all 6 steps; step 6, smooth graffiti edges, added for #29) |
| [The dumpster beside the game again](#the-dumpster-beside-the-game-again) | By hand, Ctrl+F5, with REDcode main | #29, after 0.4.0 (branch `next`) | 2026-12-20 | **Passed**: DB1 and DB2 as expected (EDGEweb by script); DB3 the owner's, with the rust "very similar and convincing" |
| [Mesh decals in the 3D view](#mesh-decals-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main (4ffac3e or later) | M5 step 4, before 0.4.0 | 2026-12-17 | **Passed**: DC4 the owner's, on one dumpster in both ("the graffiti matches the game"). EDGEweb by script on fad6c3e: DC1 and DC2 as expected; DC3 as expected on a game decal (a picture's decal covered by the decal view check, step 5). Small differences seen with it: #29 |
| [Hair view check](#hair-view-check) | From `npm run hair-view-check` | M5 step 4 (hair) | 2026-12-10 | **Passed** (Claude, outside the game, all 4 steps; Takemura's hair, its strands' color and see-through looked at) |
| [Hair in the 3D view](#hair-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main (4ffac3e or later) | M5 step 4 (hair) | 2026-12-18 | **Passed, with the shading gap noted** (the owner, 2026-12-18: "we can do the release and simply push the hair shader as ongoing work"). HV1 to HV3 as expected by EDGEweb's script (2026-12-10, HV2 again on REDcode 37e5956). HV4: the color rule is the game's, settled by the [hair check](#hair-check) (sets 1 and 2, in the owner's game); beside the game REDcode's view still draws hair glossy and lighter, its brightness following the Light control: REDcode's hair shading, ongoing as [REDcode #56](https://github.com/Edgemodders/REDcode/issues/56), as SK4's waxy skin is |
| [The menu on a plain part](#the-menu-on-a-plain-part) | By hand, Ctrl+F5, with REDcode, no game | Before 0.4.0 (owner's ask) | 2026-12-16 | **Passed, by script** (EDGEweb, on 0f4fabf: all 7 steps). Wording changed after it, from what read oddly: the Find menu says to put the mesh on the Desk first, and the rows' second lines are shorter |
| [Cover check](#cover-check) | From `npm run cover-check` | #28, before 0.4.0 | 2026-12-16 | **Passed** (Claude, outside the game, all 3 steps). The Avenger's look: CC3 |
| [New color check](#new-color-check) | From `npm run new-color-check` | New colors (M6), after 0.4.0 (branch `next`) | 2026-12-20 | **Passed** (Claude, outside the game, all 6 steps). In the game: "New colors in the game" |
| [Two renders at once](#two-renders-at-once) | By script, with REDcode's 3D view | After 0.5.0 | 2026-12-28 | **Passed** (EDGEweb by script, on 08f2a1e; Claude by script before it) |
| [An edit during a save](#an-edit-during-a-save) | By script, in a scratch editor | #35, after 0.5.0 | 2026-12-30 | **Passed**, all 5 steps: 1 to 3 and 5 by EDGEweb's runs, 4 by Claude's script |
| [EDGEmat on Linux](#edgemat-on-linux) | By hand, on the Linux laptop | #27, after 0.4.0, with EDGEkit #11 | | **Not run** (needs REDbridge's Linux artifact and a `linux-x64` VSIX from a build-only run on `main`; L1 to L6 the owner's) |
| [Match check](#match-check) | From `npm run match-check` | Match a picture, T1 (after 0.5.0) | 2027-01-01 | **Passed** (Claude, all 30 checks, with thin lettering; also on 16 generated textures) |
| [Color check](#color-check) | `scripts/color-check.mjs --project`, then in the game's Shadow Box | The swatch question (Match a picture), after 0.5.0 | 2026-12-22 | **Passed** (Claude in the owner's game, Shadow Box: under an overhead lamp A 212, B 214, C 121: the bake's color math is right, the swatches show presets too dark) |
| [Shine in the game](#shine-in-the-game) | `scripts/game-shine-check.mjs --project`, then in the game's Shadow Box | Toward the game's look, after 0.5.0 | 2026-12-22 | **Passed** (Claude in the owner's game, Shadow Box: B shines like A, the bake's reading, and not like C) |
| [Metal and bumps in the game](#metal-and-bumps-in-the-game) | `scripts/game-metal-bumps-check.mjs --project`, then in the game's Shadow Box | Toward the game's look, after 0.5.0 | 2026-12-22 | **Passed** (Claude in the owner's game: B is like A, the bake's reading, in both sets) |
| [Match a picture in the game](#match-a-picture-in-the-game) | `scripts/game-build-check.mjs --project`, then in the game's Shadow Box | Match a picture, T2's last check | 2026-12-22 | **As expected** (Claude in the owner's game, after the relief and fine wear fixes: the same paint, rust, pale wear and dark metal, in the same places) |
| [Match a Picture](#match-a-picture) | By hand, Ctrl+F5, the game folder set | Match a picture, T1 and T2 (after 0.5.0) | 2026-12-26 | **Passed**: MP1 to MP11 (EDGEweb by script; MP7's look is the owner's yes to MO7, 2026-12-23), MP12 by script 2026-12-26 |
| [Match a Picture by the owner](#match-a-picture-by-the-owner) | By hand, F5 or Ctrl+F5 | Match a picture, before 0.6.0 (EM19) | 2026-12-23 | **Passed** (the owner, all 7) |
| [Match a Picture reads a sign](#match-a-picture-reads-a-sign) | By hand, F5 or Ctrl+F5 | Thin lettering, before 0.6.0 | 2026-12-30 | **Passed**, MS1 to MS4 (passed by EDGEweb's run) |
| [Make a surface check](#make-a-surface-check) | From `npm run make-surface-check` | Match a picture, T3, before 0.6.0 | 2027-01-01 | **Passed** (Claude, outside the game, all 9 steps) |
| [Make a Surface from a Picture](#make-a-surface-from-a-picture) | By hand, F5 or Ctrl+F5 | Match a picture, T3, before 0.6.0 | 2027-01-01 | **Passed**, SF1 to SF9 (Claude by script) |
| [A new surface in the game](#a-new-surface-in-the-game) | `scripts/game-surface-check.mjs --project`, then in the game's Shadow Box | Match a picture, T3's first step | 2027-01-01 | **Passed in the game** by EDGEweb's run: the game draws it like the picture |
| [Match service](#match-service) | From `npm run check` in `packages\edgemat-service`, then in the game | Match a picture, T4 (not a gate for 0.6.0) | 2026-12-31 | **Partly run**: passed outside the game; its run in the game is ready: [one sitting](#a-new-surface-and-the-match-service-one-sitting) (EM23) |
| [View in Shadow Box](#view-in-shadow-box) | By hand, F5 or Ctrl+F5, with the game running | The owner's ask, before 0.6.0 (EM20) | 2026-12-23 | **Passed** (the owner, all 5) |
| [Width check](#width-check) | From `npm run width-check`, needs Chrome or Edge | The owner's finding in EM20, before 0.6.0 | 2026-12-23 | **Passed** (Claude, both pages at all 6 widths) |
| [Cube check](#cube-check) | From `npm run cube-check` | View in Shadow Box, before 0.6.0 | 2026-12-23 | **Passed** (Claude, all 7) |
| [Build check](#build-check) | From `node scripts/build-check.mjs` | Match a picture, T2 (after 0.5.0) | 2027-01-01 | **Passed** (Claude, all 11; the dumpster's own material built back from its bake, 0.026 from the picture; a flat part flat, in its exact color) |
| [Actions on a part in the 3D view](#actions-on-a-part-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main (07a504b or later) | REDcode #57 for EDGEmat, after 0.5.0 | 2026-12-24 | **Passed** (EDGEweb by script) |
| [Another tool's setup](#another-tools-setup) | By hand, Ctrl+F5 | #30, after 0.5.0 | 2026-12-24 | **Passed** (EDGEweb by script) |
| [Remove closes REDcode's tab](#remove-closes-redcodes-tab) | By hand, Ctrl+F5 | After 0.5.0 | 2026-12-24 | **Passed** (EDGEweb by script) |
| [Search and Filter](#search-and-filter) | By hand, Ctrl+F5 | The EDGE tools' rule for side bar views (2026-12-20), after 0.5.0 | 2026-12-26 | **Passed**, all 13 steps (by script; SF9's Desk part, SF11, SF12 and SF13 on 2026-12-26) |
| [Looks check](#looks-check) | From `npm run looks-check` | The Looks editor (M4), branch `looks`, after 0.5.0 | 2026-12-20 | **Passed** (Claude, outside the game, all 10 steps) |
| [The Looks editor](#the-looks-editor) | By hand, Ctrl+F5, with REDcode main | The Looks editor (M4), branch `looks`, after 0.5.0 | 2026-12-21 | **Passed** (EDGEweb by script, beside REDcode main: every step over three runs, LK1 whole on main 9b5efca after the merge; the looks of LK6 and LK7 the owner's "Yes" to both, 2026-12-26) |
| [Looks in the game](#looks-in-the-game) | In the game, with REDnode | The Looks editor: added looks, a look's own materials, hidden parts | 2026-12-23 | **Passed** (LG3 the owner: yes to all three) |
| [Compose check](#compose-check) | From `npm run compose-check` | Compose a material (M4), after 0.4.0 | 2026-12-20 | **Passed** (Claude, outside the game, all 10 steps, also in folders past 260 characters with `--long`) |
| [Compose a Material on the Desk](#compose-a-material-on-the-desk) | By hand, Ctrl+F5, with REDcode main | Compose a material (M4), after 0.4.0 | 2026-12-20 | **Passed** (EDGEweb by script: CM1 to CM6 on 801c5d3, CM7 and CM8 on 1d1c218; CM4 found a fault there, fixed the same day) |
| [Composed wear in the game](#composed-wear-in-the-game) | In the game, with REDnode | Compose a material: wear placed by flat masks | 2026-12-18 | **Passed** (CW3 the owner's yes; the dirt lighter in the game than in the bake, to measure) |
| [Buttons and the Desk's menu](#buttons-and-the-desks-menu) | By hand, Ctrl+F5 | The EDGE tools' shared button states and Connect an Assistant in the first view, after 0.4.0 | 2026-12-20 | **Passed** (EDGEweb by script, all 5 steps) |
| [New Color in the setup editor](#new-color-in-the-setup-editor) | By hand, Ctrl+F5, with REDcode main | New colors (M6), after 0.4.0 (branch `next`) | 2026-12-20 | **Passed** (EDGEweb by script, all 7 steps on 801c5d3; NC4 to NC6 found two faults on 1d1c218, fixed the same day) |
| [New colors in the game](#new-colors-in-the-game) | In the game, with REDnode | New colors (M6): the hand check first | 2026-12-18 | **Passed** (NG3 the owner's yes: the game reads a mod's copied surface and its new color) |
| [Hair check](#hair-check) | From `npm run hair-check`, then in the game | HV4's fix, before 0.4.0 | 2026-12-18 | **Settled in the game** (Claude with the owner, set 2): only the root-to-tip gradient colors the hair |
| [Skin view check](#skin-view-check) | From `npm run skin-view-check` | M5 step 4 (skin) | 2026-12-12 | **Passed** (Claude, outside the game, all 3 steps, with the multiply and senna between pale and dark) |
| [Skin in the 3D view](#skin-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main | M5 step 4 (skin) | 2026-12-15 | **Passed**: SK1 to SK3 by EDGEweb's script (SK2 on its rerun after the senna fix, 093232b); SK4 the owner, beside Takemura in the game: "The skin tone matches, but it does look waxy in REDcode" (the waxy look is the game's soft light through skin, not drawn: M5 step 3) |
| [Eye view check](#eye-view-check) | From `npm run eye-view-check` | M5 step 4 (eyes) | 2026-12-11 | **Passed** (Claude, outside the game, all 3 steps; Takemura's eye looked at: a brown iris from its gradient) |
| [Eyes in the 3D view](#eyes-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main | M5 step 4 (eyes) | 2026-12-16 | **Passed**: EV4 the owner's yes on EDGEweb's results page, the game's picture beside REDcode's. Before: EV1 to EV3 as expected (EDGEweb by script on b9514c8; EV1 reworded: the red is the eye texture's outer part, hidden in the game; the lashes thin specks without lids). EV4 first failed (owner, 2026-12-15: a brown iris, where the game shows a large black center in a white ring), fixed the same day (`zoomIris`); EV1 to EV3 as expected again by script that night |
| [Wiki check](#wiki-check) | From `npm run check:wiki` | #26 (the wiki buttons) | 2026-12-11 | **Passed** (Claude: 5 tab cases, 4 views with a page and a button, 7 pages on the live wiki) |
| [Wiki buttons](#wiki-buttons) | By hand, Ctrl+F5 (WB6 with the packaged copy, in an EDGEkit build with `viewContainer/title`) | #26; WB6 EDGEkit's top-header book, after 0.5.0 | 2026-12-26 (scripted) | **Passed:** WB1 to WB5 (EDGEweb by script on b9514c8; WB3's wording fixed since), WB6 in EDGEkit 2026-12-24 and in plain VS Code 2026-12-26 |
| [Annotations check](#annotations-check) | From `npm run annotations-check` in `packages\edgemat-mcp` | #24 (EDGEchat's Codex) | 2026-12-10 | **Passed** (Claude: 18 tools, every one annotated; the seven reads run in Codex without asking) |
| [Coat check](#coat-check) | From `npm run coat-check` | M5 step 4 (REDcode #46) | 2026-12-09 | **Passed** (Claude, outside the game, all 6 steps; steps 5 and 6 added 2026-12-09 with the proxy fix) |
| [Clear coat in the 3D view](#clear-coat-in-the-3d-view) | By hand, Ctrl+F5, with REDcode main (0eeabe7 or later) | M5 step 4, before 0.4.0 | 2026-12-17 | **Passed**: CC3 the owner's, beside the Type-66 Avenger in their game. EDGEweb by script: CC1 sent and drawn on the paint only (55c0714), the owner's yes on the pictures 2026-12-09; CC2 as reworded passed on c727342 (the parked proxy in its own paint, no glow, no coat). CC3 moved to the Type-66 Avenger, a car the owner's V has (REDcode, 2026-12-16): its first side-by-side was a no, for the coat's tint (REDcode's, fixed) and pale patches on the fender (EDGEmat #28, fixed). Then, on 0f4fabf: silver face on, steel blue at a low angle, the fender even |
| [Size check](#size-check) | From `npm run size-check`, in a cache of its own | #34 (for EDGEfab's large parts) | 2026-12-25 | **Passed** (Claude, outside the game, all 6 steps) |
| [Decal check](#decal-check) | From `npm run decal-check`, in a scratch folder | #23 (for EDGEfab's decals, FMb), #33 | 2026-12-25 | **Passed** (Claude, outside the game, all 12 steps; the picture's texture read back keeps its see-through). The MCP server's `mat_mesh_decal` checked over stdio the same day (an atlas letter, a picture, neither refused). In the game: EDGEfab's FMb |
| [Layers on a prop's part](#layers-on-a-props-part) | By hand, Ctrl+F5, with REDcode, no game | #22, before 0.4.0 | 2026-12-12 | **Passed** (EDGEweb by script, step 4 after its fix, c5c3a3c; step 5's look the owner's yes, 2026-12-12, EM11). In the game: EDGEfab's FMa |
| [The Project view](#the-project-view) | By hand, Ctrl+F5, with REDcode, no game | Before 0.4.0 (EDGEweb's convention, 2026-12-07) | 2026-12-07 (scripted) | **Passed by script** (the EDGEweb session, on 69c1045, all 11 steps). Built 2026-12-07; unit tests (`npm run test:unit`) passed |
| [A setup in place, without MTO](#a-setup-in-place-without-mto) | In the game (not a release gate) | After REDcode's finding | 2026-12-16 | **Partly run:** on a world mesh, a replaced game setup shows when swapped into the running game, and not after the game starts again (owner, through REDcode). EDGEmat's warning stands. A garment not run |
| [Calibration pictures](#calibration-pictures) | In the game, by the owner (EDGEweb's Screenshot Dossier app) | M5 step 1 (not a release gate) | | Not run yet. Added 2026-12-07: six pictures, three garments in the inventory and in photo mode (EM12) |
| [Reveal in File Explorer](#reveal-in-file-explorer) | By hand, Ctrl+F5, no game | #21, before 0.4.0 | 2026-12-05 (scripted) | **Passed by script** (the EDGEweb session, all 5 steps): 1, 3, 4 and 5 on 5502d26; step 2, which opened an open tab's folder in a window with tabs open on 5502d26 (VS Code's `revealFileInOS` reveals a focused list's selection), fixed (EDGEmat starts File Explorer itself) and as expected on 5d5b431 in a clean window and one with tabs open. Built 2026-12-04: wording and icons |
| [Bumps in the 3D view](#bumps-in-the-3d-view) | By hand, Ctrl+F5, with REDcode 0.10.15 or later | Before 0.4.0 | 2026-12-04 | **Passed** (owner, 2026-12-04: the look judged, EM9). Before it: run by script, every step as expected (the EDGEweb session; pictures for the owner, EM9): the normal check's blue dots raised and red dented, as in the game; folds, seams, stitching and the jacket's wrinkle creases as relief; nothing inside out. At Light 2.5× the jacket and jeans come out near white: brightness for the owner to judge. Built 2026-12-01 (microblends' own bumps the same day). **Open question** (owner, 2026-12-04): on the jeans' `default` look (step 2), striping on one leg at the upper leg seam, not seen before. The game's own normal map (`l1_012_wa_pants__jeans_tight_n01.xbm`) has the same streaks as EDGEmat's bake (stretched strips at the waistband's islands and along island edges), and the live shader matches the bake there (`npm run live-check` on the jeans: bumps 0.7° apart), so most likely the game's texture; the owner's picture did not come through, so where exactly is still to match |
| [Closest colors in the setup editor](#closest-colors-in-the-setup-editor) | By hand, Ctrl+F5 | #20, before 0.4.0 | 2026-12-02 (scripted) | **Passed by script** (the EDGEweb session, on acf9690, all 6 steps): `red` on a road gives a note and the 24 closest greys; `gray` finds all 72; `zzz` names dark grey, grey, light grey. Built 2026-12-02 |
| [Glass and glow in the 3D view](#glass-and-glow-in-the-3d-view) | By hand, Ctrl+F5, with REDcode 0.10.18 or later | M5 step 4, before 0.4.0 | 2026-12-04 | **Passed** (owner, 2026-12-04: the look judged, EM9). Before it: run by script, every step as expected (the EDGEweb session, rerun on e651ebc; pictures for the owner, EM9): the vending machine's back an even pale cyan, far brighter than the lit parts, dimming a fifth at Light 0.5× (Light is the view's exposure); the glass see-through; the sole strip amber. The first run (2f59e9a) found a strong glow clipped to white: fixed by capping the viewer's glow. Built 2026-12-03; `npm run shine-check` and the smoke test pass. REDcode's own #42 steps then found neon signs (`device_diode.mt`) white: fixed in 13d9f07; the rerun of G1, G2 and G4 by script on 9f2a17c as expected (cyan, orange, yellow and blue tubes). Found by the owner (step 4): the amber strip is brighter but flat; it does not give off light (no glow spreading round it, as light would). Known: REDcode's view has no bloom, and a glow lights nothing near it; that is M5's step 3 (the light) |
| [Live check](#live-check) | Automated, `npm run live-check`, needs Chrome | M5 step 2, before 0.4.0 | 2026-12-18 | **Passed** (Claude): the shader against the bake on the jacket and the sneakers, 2.2 to 3.4 of 255 apart on average, bumps 1 to 3° apart; an edit keeps the shape and draws as a new bake does; a new surface changes the shape; since 2026-12-18 every image sent repeats past the UV square (#29) |
| [Live shader in the 3D view](#live-shader-in-the-3d-view) | By hand, Ctrl+F5 "Run EDGEmat with REDcode main" | M5 step 2 (REDcode #43), before 0.4.0 | 2026-12-04 | **Passed** (owner, 2026-12-04: the look judged, EM9). Before it: run by script, every step as expected (the EDGEweb session, on 9f2a17c with REDcode main): sharp up close, each number edit shown in under half a second with no render, a new surface rendered again, `off` and `broken` fall back. Two faults it found fixed 2026-12-04 (the Tiling box losing focus; the swatches over the map in a narrow editor): retests R1 and R2 as expected by script (64bf5dd). Their run found the first edits after opening rendered fully, and a setup from Game Assets not showing on the game mesh (REDcode's L2): both fixed, and retests R3 and R4 as expected by script (634e09b), with REDcode's L2 and L3's edit half |
| [The Desk's edits in the 3D view](#the-desks-edits-in-the-3d-view) | By hand, F5 or Ctrl+F5, with REDcode | #17, before 0.3.4 | 2026-11-22 | **Passed** (owner, all 8 steps). Built 2026-11-21. The no-library half of #17 is in the smoke test (passed 2026-11-21) |
| [Normal check](#normal-check) | From `npm run normal-check`, then in the game | #11, before Wardrobe Designer 0.1.0 | 2026-11-15 | **Done: the game reads green down (DirectX).** The owner, laptop, midday sun from above: the **blue** rows (green down) look raised and the red rows (green up, EDGEmat until then) dented, clearest where the light falls fullest (the hip); some dots on the curving sides read either way. Claude's enlargement of the knee agrees: blue dots bright on top, red dots bright at the bottom. It matches EDGEfab's evidence. Fixed the same day: `normalMap()` green down by default, `materialsFromModel` flips glTF's by default; smoke checks the direction |
| [Wardrobe Designer install](#wardrobe-designer-install) | By hand, in the game, from the release zip | Each Wardrobe Designer release | | Not run yet. Added 2026-10-30 with the release scaffolding; the draft zip builds (65 KB, the game-folder layout) |
| [Connect an assistant](#connect-an-assistant) | By hand, in a normal VS Code, with Claude Code | Each release | 2026-12-22 | **0.5.0: passed** (owner, 2026-12-22, EM18: "all pass"). **0.4.0: passed** (owner, 2026-12-19, EM16: "EM16 works"). **0.3.4: passed** (owner, 2026-12-04, EM1: steps 1 to 6 in a normal VS Code). **0.3.4, by script: partly run** (the EDGEweb session, 2026-11-24, in EDGEkit 1.143.1 with a scratch profile; see the section): steps 1 and 2 pass; step 3 said `claude` was not on the PATH (it is in `%USERPROFILE%\.local\bin`, not on the Windows PATH), **fixed 2026-11-25** (Connect Claude Code looks there), and **passed by script on e5ab604, 2026-11-27** (claude off the PATH, a scratch `CLAUDE_CONFIG_DIR`: "claude is not on the PATH; using ...\.local\bin\claude.exe", the server added, "EDGEmat is connected to Claude Code, reading your image service and Tripo keys from REDcode's Keys", no key asked; `claude mcp list`: edgemat Connected); step 4 found no server; 5 skipped; 6 EDGEkit has no MCP list. The owner's run in a normal VS Code is open. **0.3.2: pass** (owner, laptop, 2026-11-13: steps 1 to 6, on this release's code: Connect Claude Code's `edgemat` server lists 14 tools). Found: the EDGE plugin's own EDGEmat server (npm 0.3.1, 10 tools) runs beside it, so Claude Code has two. Earlier: Not run yet (0.3.1). The bundled server was checked over stdio under Node and VS Code's binary on 2026-10-21: all 10 tools, `mat_library` reads the library |
| [Install of the release](#install-of-the-release) | By hand, in a normal VS Code | Each release | 2026-12-22 | **0.5.0 from the Marketplace: passed** (owner, 2026-12-22, EM18: "all pass"; released 2026-12-20). **0.4.0 from the Marketplace: passed** (owner, 2026-12-19, EM16: "EM16 works"; released 2026-12-18). **0.3.4 from the Marketplace: passed** (owner, 2026-12-04, EM1: installed from the Marketplace on 2026-11-23, the version, Game Materials, Find and New Material checked; released 2026-11-22; its test build's VSIX was not installed before the run). **0.3.4 by script: pass for what fits** (the EDGEweb session, 2026-11-24, EDGEkit 1.143.1, scratch profile, no game: installed from Open VSX over EDGEkit's built-in 0.3.3, version 0.3.4, Desk, Game Materials (REDbridge not found, as expected), Find and New Material open without an error). **0.3.3 from the Marketplace: not run** (0.3.4 replaces it). **0.3.2's test build: pass** (owner, laptop, 2026-11-13: the VSIX from release run 43449615746, installed over 0.3.1 in a normal VS Code; version 0.3.2, Desk, Game Materials with its filter, Find and New Material open). 0.3.2 is on the Marketplace since 2026-11-13: its install there is open. **0.3.1 from the Marketplace: installs and opens** (owner, laptop, 2026-11-13), with its **Library** view, as 0.3.1 has. The next release: its test build's VSIX before it, then the Marketplace after it. Earlier: 0.3.0 from the Marketplace: not run yet |
| [Spec checks 1 to 10](#spec-checks-against-the-game) | Reading game files | M0 | 2026-10-14/15 | Done |
| [In-game round 1](#in-game-round-1-colors-masks-overrides) | In the game | M0 | 2026-10-15 | Done |
| [In-game round 2](#in-game-round-2-ratio) | In the game | M0 | 2026-10-15 | Done |

## Automated

### Type check and build

```powershell
npm install
npm run typecheck
npm run build
```

Expected: no errors; `extensions/edgemat/dist`, `packages/edgemat-mcp/dist` and `packages/edgemat-core/dist` written.

### Core package

Added 2026-11-12 ([EDGEmat #7](https://github.com/Edgemodders/EDGEmat/issues/7)): `@edgemodders/edgemat-core` works for a tool that installs it from npm, as EDGEfab will. In a terminal at the repository root, with a scratch folder outside it.

| Step | Do | Expect |
|---|---|---|
| 1 | `npm run build --workspace packages/edgemat-core`, copy `LICENSE` into `packages/edgemat-core`, `npm pack --pack-destination <scratch>` there, then delete the copy | `edgemodders-edgemat-core-<version>.tgz`: `dist/index.cjs`, its map, `dist/types/*.d.ts`, README, LICENSE, package.json, about 216 KB |
| 2 | In an empty scratch folder: `npm init -y`, `npm install <the .tgz> typescript @types/node` | `pngjs` and `vscode-jsonrpc` come with it |
| 3 | `node -e "const c=require('@edgemodders/edgemat-core'); console.log(Object.keys(c).length, typeof c.materialsFromModel)"`, and the same with `node --input-type=module -e "import { materialsFromModel } from '@edgemodders/edgemat-core'; ..."` | A count (144 on 2026-11-12) and `function`, both ways |
| 4 | A `.ts` file with EDGEfab's imports (`bridgeOver`, `materialsFromModel`, `projectAt`, `BridgeClient`, `isGameFolder`, `resolveBridge`, `resolveGame`, `vscodeUserSettings`, `readPng`, `writePng` and the types `BridgeCall`, `FromModelMaterial`, `ModelGlow`, `Image`), `tsc --noEmit` with `module` `Node16` and `strict` | No errors |
| 5 | Search `node_modules/@edgemodders/edgemat-core/dist/index.cjs` for `powershell` and `SecureString` | None |
| 6 | Read `dist/index.cjs.map`'s `sources` | Each `../src/core/<file>.ts`, inside the package, with `sourcesContent` for each. Added 2026-11-13 after EDGEfab found 0.3.2's paths led out of the package |

Last run 2026-11-12 by Claude: every step as expected.

### Smoke test: the library against the game

```powershell
npm run smoke
```

Needs the game and REDbridge, found from the VS Code settings as the extension finds them ([dev setup](dev-setup.html), section 4). It builds the library into `%LOCALAPPDATA%\EDGEmat` and checks it.

| Check | Expected on game 2.31 |
|---|---|
| Surfaces read, against the game's listing | 386 of 386 |
| Microblends read, against the game's listing | 131 of 131 |
| Setups and mask sets counted | 17,734 and 5,722 |
| Thumbnails | 343; 4 surfaces have none (`unused`, two flat plastics, one whose texture the game lacks) |
| Files that failed to read | None. One texture the game itself lacks is listed apart, as missing: `graphics_logos_001_d.xbm` |
| Time | About 22 to 25 s; 4 s when thumbnails are cached |
| Surface page data (M2) | Every surface described with a default color and roughness, metal and bump presets; all 155,099 colors with a plain name and swatch; 139 distinct names |
| Typed colors (M2) | "dark red" on `leather_bull_01_30` finds a dark red preset (`c2162c_69039f`, distance 0.032); "banana" is refused; `#a03030` reads back as itself |
| Setup editor data (M2) | On `ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup`: 20 layers, 19 shown, layer 11 hidden (opacity 0); mask set `ml_s1_055_pma_shoe__converse_masksset` (20 masks) found beside it, of 2 in the folder; layer 7 (the sole, in-game test R1-B) is rubber bumper damaged, 11.3% of the texture; every surface found, no warnings; the 0.0.1 and oldest JSON shapes (made from the current one) read the same layers. Read in about 0.3 s with the masks cached |
| Find (M2) | 1,997 clothing items with in-game names (8.5 s the first time, then cached); "sunny ammo high-tops" finds `Items.CasualShoes_01_basic_01` and "Pants_03_basic_01" finds `Items.Pants_03_basic_01`; the sneakers walk to two bodies (`_pwa_` and `_pma_` meshes), each with red_yellow_graphic's setup and the converse mask set; the jeans' feminine body wears `l1_066` pants; the jacket mesh's body and bags share one setup and `no_bags` hides them with `mesh_decal.mt`; a found setup opens with the mask set its material names. Each item walk takes about 0.15 to 0.35 s |
| 3D view colors (M2) | The sneakers' `red_yellow_graphic` as a 512 px color map, in about 0.5 s; `dec_lights` left out (no color texture). The jacket's `default` look: 5 materials, the two layered ones as color maps and three decals as their own textures (`decals_arasaka_d01.xbm`, `garment_decals_d01.xbm`), in about 1 s |
| Edit and save (M3) | On the Arasaka jacket's setup (`ml_t2_078_ma_jacket__samurai.mlsetup`): unedited, it writes back byte for byte; written fresh (as from an older JSON shape) it reads back the same. "dark red" on its biggest layer picks `c2162c_69039f`; "leather standard clean" and "glossy" on the next one pick that surface and a glossy preset, with no warnings. Refused: `None` as a preset, a color the surface lacks, opacity 9. The meshes using the setup are found in about 0.5 s: `t2_078_ma`, `_mb` and `_mm` (the body and bags materials). Saved into a scratch project at a new path in about 2 s: the setup reads back with the edits, and all 3 mesh copies name it and no longer the game's; saving again finds the project's copies |
| A textured material (M3, Generate's first slice) | A 256 px test pattern imported as a texture takes the color settings of the game texture copied first (`TCM_QualityColor`, gamma 1); a `metal_base` .mi at LayerTile 4 names it; the slim-fits' `leather` material, pointed at the .mi, reads `metal_base.remt` with that texture; an unknown material name is refused with the mesh's names. Under 1 s |
| Generate: a material from an image (M3) | A colour ramp (301 px, odd on purpose) made seamless: its wrap seam goes from 255 to about 1 times the step inside. Made into a material and put on the slim-fits' `flames_blue_pink` (a garment): the repeat (3) baked into a 2048 px texture at LayerTile 1, the garment's own normal map kept; the plain material at LayerTile 3 with its own normal (`TEXG_Generic_Normal`) and roughness (`TEXG_Generic_Grayscale`) maps; the image and its record in `source\raw`. About 14 s |
| Generate: image services (M3) | Against a stand-in server, no network or key: Gemini's model list keeps the 2 image models (not text or Imagen), newest first; an image comes back after one retry without a size; a blocked prompt says why. OpenAI lists the `gpt-image` models; quality is sent; a bad key reads "OpenAI refused the key: ..."; no answer within the limit reads "No answer from OpenAI in 0.3 s ..." |
| The Desk (2026-10-25) | In a scratch Desk: the slim-fits mesh put on twice is one entry; its setup (the citizen jeans', `ml_l1_012_wa_pants__jeans_tight.mlsetup`) edited to red and saved on the Desk is the one edit there, and the 3D view's color map changes with it. Added to a scratch project in about 0.1 s: the setup as `..._desk_project.mlsetup` reads back with the edit, and the mesh copied in names it (2 files). Added again: only the setup is written, the mesh still counted. With the mesh taken off, the edit stays on the Desk with a note; Clear empties it |
| Page images (M2) | 3 of 3 for `leather_bull_01_30`: the first in about 1.6 s while the bridge warms up, the rest in well under half a second, then instant from the cache |

The counts change after a game patch. A patch that adds surfaces is fine as long as "read" matches "listing".

## By hand in VS Code

### Game Materials name

Added 2026-11-06 (EDGEmat #8): the Library view is now Game Materials. Step 8 added 2026-11-10: a Desk entry's Add to Project has EDGEfab's new-file icon. Step 9 added 2026-11-13: a microblend's tooltip shows its picture, as a surface's does (the owner saw only a path). Only names changed, and the view's id is the same, so this checks the names and that its buttons still work.

1. Open this repo in VS Code, run `npm run build`, press **F5** and choose **Run EDGEmat**.
2. In the second VS Code window that opens, check:

| # | Do | Expected |
|---|---|---|
| 1 | Click EDGEmat's icon in the activity bar (left edge) | The views are **DESK**, **GAME MATERIALS** and **FIND**, in that order. None is called Library. Your open and folded views are as you left them |
| 2 | Hover the **GAME MATERIALS** header, then hold the pointer over its funnel icon and its refresh icon | Their tooltips say **Filter Game Materials** and **Rebuild Game Materials** |
| 3 | Fold **Surfaces** and **Microblends** first (click their arrows). Then press the funnel, type `leather`, press Enter | The box is titled **Filter Game Materials**; the view shows 7 surfaces, unfolded down to each one: **Surfaces**, the categories that hold a match, and **Microblends** if one matches. Clear the filter: your folding is as before. 2026-11-13: only the folded group showed (the owner); fixed and passed the same day |
| 4 | Press the funnel again, type `zzzz`, press Enter | The view says **Nothing in Game Materials matches your filter**, with a **Clear Filter** button. Press it: the full list returns |
| 5 | Press the refresh icon (**Rebuild Game Materials**), then the view's **...** menu › **Show Log** | The view shows progress. The log (Output › EDGEmat) has a line `Game Materials built in ...` |
| 6 | Hover the **GAME MATERIALS** header again. Its title bar has, from left to right: a sparkle (tooltip **New Material...**), a page with an arrow pointing into it (tooltip **Open Setup...**), the funnel, the refresh icon, and three dots at the right end (tooltip **More Actions...**). (a) Press the sparkle. (b) Go back to EDGEmat's view, press the page with the arrow. (c) Press the three dots | (a) A **New Material** tab opens; close it. (b) A box titled **Open Setup** at the top of the window, with **From the game...** and **A file on disk...**; press Esc. (c) A menu with **Set Game Folder**, **Show Log** and **Connect an Assistant (MCP)...**; press Esc |
| 7 | Press Ctrl+Shift+P and type `EDGEmat: ` | The list has **EDGEmat: Filter Game Materials** and **EDGEmat: Rebuild Game Materials**, and nothing named Library |
| 8 | Put something on the Desk if it is empty (Find › a garment › its mesh line › **+**, Add to Desk), then hover the entry's line on the **DESK** | Its Add to Project button is a page with a corner folded and a small plus (VS Code's new-file icon, as on EDGEfab's Desk), with the tooltip **Add to Project...**. The Desk's title bar keeps its **+** (Add the Desk to Project...) |
| 9 | In **GAME MATERIALS**, unfold **Microblends** (the second group, below **Surfaces**) and hold the pointer over one, such as **dirt stains**. Then unfold **Surfaces**, a category in it, and hold the pointer over a surface, to compare | Both tooltips have the same shape: the picture, the name in bold, a line saying what it is (for a microblend: "a small detail texture that breaks up a layer's mask edge"), and the game path in a box. Before the fix, a microblend showed only its path |

### Game Materials view in VS Code

Run 2026-10-16 and again 2026-10-17 by the owner: **all pass.**

1. Open this repo in VS Code, run `npm run build`, press **F5** and choose **Run EDGEmat**. A second VS Code window opens with EDGEmat loaded from source.
2. In that window, check:

| # | Check | Expected |
|---|---|---|
| 1 | The activity bar | The EDGEmat icon (corner brackets around two layers): yellow when inactive, white when active, in the REDnode HUD theme |
| 2 | Game Materials on first open | "386 surfaces · 131 microblends · built <date>". A first build shows progress in the view and takes under half a minute |
| 3 | Surfaces | Grouped by category (fabric, metal, plastic and so on), each with a thumbnail |
| 4 | Hover a surface | A larger thumbnail, its color count and its game path |
| 5 | Microblends: the second top-level group, below all the surface categories (Collapse All in the view's title bar shows both groups) | Listed with thumbnails when opened |
| 6 | Filter (funnel) for `leather` | 7 surfaces. **Clear Filter** restores the full list |
| 7 | Rebuild (refresh) | Progress in the view; done in a few seconds |
| 8 | Output › EDGEmat | Names the bridge used: "Using REDcode's REDbridge" when REDcode is active with the same game, otherwise "Starting REDbridge from ...". The first line was added after the 2026-10-16 run; before it, only EDGEmat's own bridge was named |

### Surface page

Run 2026-10-17 by the owner: **all pass.** Before that it was rendered in headless Chrome with real library data and a stand-in for VS Code, to catch layout and script errors.

Where things are: the Copy buttons sit after the game path at the top, beside Preset, RGB and Swatch in the color panel under the image, and under each texture image. Below about 760 px wide the page is one column, with the image and color panel above Colors.

1. `npm run build`, then **F5** (**Run EDGEmat**), as for the Game Materials view.
2. In the development host, check:

| # | Check | Expected |
|---|---|---|
| 1 | Click a surface in Game Materials, such as fabric › leather bull 01 30 | An editor tab opens with its title and a small icon. The page shows "Surface · fabric › leather", the game path with Copy path, an image (the thumbnail at once, a sharper one within a second or two), and the default color selected |
| 2 | Click another surface | The same tab shows it; no new tab |
| 3 | Keep open, then click a third surface | The kept tab stays; a new tab opens for the third |
| 4 | Click swatches | The image is tinted with each color; the panel under it shows a plain name, the preset name, RGB and the swatch hex, each with Copy. Untick "Tint with the selected color" to see the detail map alone |
| 5 | Type `red` in Filter | Only reds; "n of 750 colors" |
| 6 | Type `dark red` in Closest to, or pick a color with the color box | The swatches reorder, closest first. A word EDGEmat does not know marks the box red |
| 7 | Copy buttons | The status bar says "Copied ..."; the clipboard holds the value |
| 8 | Raw values | Preset names and scale and bias appear beside roughness, metal and bumps; color mask levels appear under Textures |
| 9 | Roughness, metal, bumps | Plain words such as "glossy to rough", "not metal", "strong bumps", one marked default |
| 10 | Textures | Detail, bumps and roughness images; "Shared default: none of its own" where the surface has no map |
| 11 | Click a microblend | Its mask image, name and path, and a line on what a microblend does |
| 12 | Switch to another tab and back | The page keeps the selected color, filter and raw-values setting |
| 13 | Try another theme (Dark Modern, Light Modern) | Readable; headings and the selection use the theme's link color |

### Setup editor

Run 2026-10-17 by the owner: **all pass**, including opening from REDcode's Game Assets. Before that it was rendered in headless Chrome with real data, and run outside VS Code on a game setup, a project file and a mod archive. During the test the buttons got a clearer outline (the first ones did not read as buttons).

1. `npm run build`, then **F5** (**Run EDGEmat**).
2. In the development host, check:

| # | Check | Expected |
|---|---|---|
| 1 | **Open Setup** (in the Game Materials title bar, hover the header: the page with an arrow pointing into it, second from the left) › From the game › `s1_055 red yellow` › `ml_s1_055_pma_shoe__red_yellow_graphic` | A tab "ml_s1_055_pma_shoe__red_yellow_graphic", "Setup · game file", "19 of 20 layers show · ratio 1". A color map of the sneaker's texture (yellow canvas, red panels, black sole) and 20 layers |
| 2 | The layers | Each with its index, color swatch, surface thumbnail, "Surface · color", finish words, and its share of the texture with a bar. Layer 11 is dimmed: "not shown: opacity 0" |
| 3 | Click layer 7 | Its details open: surface (rubber bumper damaged, with Open), color, roughness, metal, bumps, tiling ×10.1, opacity, microblend, "Shows on 11% of the texture". The map switches to Selected layer, with the sole and rubber band lit in yellow |
| 4 | Click spots on the map: a red panel, the yellow canvas, the sole | The layer that shows there is selected and scrolled into view |
| 5 | Under the map, the two-part switch **All layers** / **Selected layer** | All layers shows the whole color map; Selected layer dims it and lights the selected layer's area |
| 6 | Click layer 10 (cotton shirt clean 02 30, red) to open its details. In the details table, press the small **Open** after the surface name in the Surface row, then the **Open** after "graphics logos 004" in the Microblend row | The surface page, then the microblend page, in the reused tab |
| 7 | Tick **Raw values** (top right, beside Hide unused slots), with a layer's details open | The game's names and values in light blue beside the plain words: the surface's path, the color's preset name and RGB, each preset's name with its scale and bias, matTile, opacity, the microblend's path and offsets. The header adds useNormal and the WolvenKit JSON version. The layer list itself does not change |
| 8 | Under the map, the line "Mask set: ml_s1_055_pma_shoe__converse_masksset (found beside the setup)" has a **Change** button. Press it | A list with `ml_s1_055_pma_shoe__converse_masksset` (in use) and `ml_songbird_masksset`, plus Search and a file on disk. Picking songbird redraws the map with other shapes; pick converse again to go back |
| 9 | Open Setup › A file on disk › `Projects\EDGEmat_M0\source\archive\...\ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup` | "Setup · project file", 18 of 20 show. Layer 4 has ⚠: its color "edgemat_unknown" shows white. Layer 9: "not shown: all presets set to None". Layer 7 is dark red: the M0 round 1 edits |
| 10 | Open Setup › A file on disk › `Projects\EDGEmat_M0\tests\round2\archive\pc\mod\EDGEmat_M0_round2_ratio.archive` › a setup | "Setup · from the mod EDGEmat_M0_round2_ratio.archive", ratio 4 |
| 11 | In REDcode's activity bar view, open Game Assets and go to a garment's `textures` folder (for example `base\characters\garment\player_equipment\feet\s1_055_shoe__converse\textures`). Open any `.mlsetup` there | VS Code asks which editor to use, or opens REDcode's. To switch: right-click the editor tab (or press Ctrl+Shift+P) › **Reopen Editor With...** › **EDGEmat Setup Editor**. The setup shows as in step 1 |
| 12 | Open a setup with unused slots: Open Setup › From the game › type `t2_078 samurai`, pick any. Then untick and tick **Hide unused slots** (top right, beside Raw values) | The header counts the unused slots. Unticked, they appear in the list as dimmed "unused" layers; ticked, they disappear |
| 13 | Another theme | Readable; the lit mask uses the theme's link color |

### Setup editor: editing and Save to Project

Built 2026-10-20 (M3). **Run 2026-10-20 by the owner on the laptop: all 14 pass**, after four fixes found during it: mask sets named by meshes (`3336eb7`), the dialog saying why no mesh was found (`adea83d`), a second save keeping the meshes (`a948baf`) and Open Setup searching as you type (`2dacd66`). Before that: the smoke test's "edit and save" checks pass (the jacket's setup edited, saved at a new path, three meshes repointed, all read back), and `mat_edit` was run over stdio.

**Before you start**, in your normal VS Code with REDcode: **REDcode: New Project** (Ctrl+Shift+P), named `EDGEmat_M3`, in `E:\Modding\Cyberpunk 2077\Projects`. Leave it open in REDcode: Save to Project uses REDcode's open project, and offers REDcode's Pack and Play after saving. Then in this repo: `npm run build` and **F5** (**Run EDGEmat**). In the development host, open the same project folder (File › Open Folder) so REDcode has it open there too. **Every step below happens in the development host** (the window F5 opened, titled "[Extension Development Host]"), not the window you pressed F5 in. After `git pull` and `npm run build`, restart it (Shift+F5, then F5): it keeps the code it started with.

| # | Do | Expected |
|---|---|---|
| 1 | EDGEmat's activity bar icon › the **Find** header (below Game Materials) › its magnifier › type `rocker's heart` › open the item › your V's body (Feminine or Masculine) › `t2_084_pw?__short_sleeves.mesh` › click the material **black_red_glossy** | The setup editor opens `ml_t2_084_pma_jacket__short_sleeves_black_red_glossy`. Under the title: "Select a layer to change it." and a line saying Ctrl+S saves it into a project. Top right: Hide unused slots, Raw values, and a filled **Save to Project** button. The editor's title bar (top right of the tab) has a Save to Project icon |
| 2 | Click the layer with the biggest share (the top of the bars on the right) | Its details open with controls: **Change...** in the Surface row; a filter box and a grid of swatches under Color, the current one outlined; drop-downs for Roughness, Roughness contrast, Metal, Metal contrast, Bumps; number boxes for Tiling, Offset U and V, Opacity; **Change...** and three number boxes in the Microblend row |
| 3 | In the Color row's filter box type `blue`, then click a strong blue swatch | The grid narrows to blues. The layer turns blue in the list and on the map. The tab shows the unsaved dot, and the header says "Edited, not saved yet." |
| 4 | Click an empty part of the page (not a box), then Ctrl+Z, then Ctrl+Y | Ctrl+Z puts the old color back; Ctrl+Y makes it blue again. Keep it blue: it is what you look for in the game |
| 5 | Roughness drop-down: pick a different finish, such as one with "glossy" | The layer's line in the list changes its finish words |
| 6 | Pick a second visible layer. Surface row › **Change...** › type `leather standard` › pick **leather standard clean 01 30** | A list at the top of the window, searchable. After picking: a line under the header, "New surface, leather standard clean 01 30: its ... were set to the surface's defaults", and the layer's thumbnail and color change |
| 7 | Opacity box of that layer: type `0`, press Enter. Then Ctrl+Z | At 0 the layer dims ("not shown: opacity 0") and leaves the map; Ctrl+Z brings it back |
| 8 | Tick **Raw values** | The drop-downs also show the presets' game names |
| 9 | **Save to Project** (the button top right) | A list titled "Save to Project: EDGEmat_M3" with **As a new setup** (recommended), **In place of the game's setup** (it says that needs Material Texture Override), and **At a game path you choose...**. Pick **As a new setup** |
| 10 | The path box shows `...\ml_t2_084_pma_jacket__short_sleeves_black_red_glossy_edgemat_m3.mlsetup`. Press Enter | "Finding the meshes that use this setup", then a list with `t2_084_pma__short_sleeves.mesh` and `t2_084_pwa__short_sleeves.mesh`, both ticked, each naming black_red_glossy. Press OK (or Enter) |
| 11 | Wait for the save | A message "Saved into EDGEmat_M3: the setup and 2 meshes pointed at it." with **Pack and Play** and **Open the Saved Setup**. The unsaved dot goes; a line under the header says where it was saved. In the project: `source\archive\base\characters\garment\player_equipment\torso\t2_084_jacket__short_sleeves\` has the two meshes, and its `textures` folder the new setup. Do not pack yet |
| 12 | **Open the Saved Setup** (in that message; or open the new `.mlsetup` from the project with EDGEmat). Change one more thing, then press Ctrl+S | "Setup · project file", with your edits. Ctrl+S saves straight into that file: no list, no question, and the unsaved dot goes |
| 13 | Open any game setup: **Open Setup** (the Game Materials title bar) › **From the game...** › type `s1_055 red yellow` (results appear as you type) › pick `ml_s1_055_pma_shoe__red_yellow_graphic`. Change a color, press Ctrl+S, then Esc in the list | Ctrl+S on a game file opens the Save to Project list (game files are never written). After Esc the tab stays unsaved, with no error message. Close it with Don't Save |
| 14 | Another color theme: with a layer's details open, press Ctrl+K then Ctrl+T, and arrow through the list (VS Code previews each). Try at least **Light Modern** and **Dark Modern**; Esc goes back to yours | In each: the swatches show and the current one is outlined; the filter box, drop-downs and number boxes are readable; Save to Project stands out; the share bars and map show |

### Two renders at once

Added 2026-12-28 (EDGEweb found it in REDcode's 3D view: the look changed while the first was still being drawn). By script, with the game's files and an empty image cache: the sneakers `s1_055_pwa_shoe__converse.mesh` rendered three times at once (`red_yellow_graphic`, `default`, `red_yellow_graphic` again), then `default` alone. `npm run test:unit` covers the same with a stand-in for REDbridge (`scripts/in-flight.test.mjs`).

| Expect |
|---|
| No problem in the log; both materials in every answer; the look asked for twice comes out the same both times, and `default` the same as when it is drawn alone; no temp file left in the cache |

| Run | Result |
|---|---|
| 2026-12-28, EDGEweb by script in REDcode's 3D view, `edgemat-main-08f2a1e.vsix` | **Passed**, the image, bake and mask caches emptied before each run. The look changed to `appearance_4` while `default` was drawing, then `default`, `appearance_4` and `appearance_5` drawing at once: 3 of 3, 6 of 6 and 5 of 5 materials, no flat pink, no `ENOENT`, no temp file left. `appearance_4` came out pixel for pixel as when drawn alone |
| 2026-12-28, Claude by script, dev PC | **Passed.** The build before (`947edb3`): two of the three answers had one material of two, and one had lost its folds, with `ENOENT ... .png.tmp-` in the log |

REDcode asks EDGEmat again only when it has no materials at all, so before the fix a part left out stayed flat until the look was changed.

### An edit during a save

Added 2026-12-28 (#35, from EDGEfab): an edit made while a setup's file is being written. In a scratch editor with REDbridge's answer to a save held back 2 seconds (a wait put into the installed copy only), so the edit falls inside the save every time.

| # | Do | Expect |
|---|---|---|
| 1 | Open a project's `.mlsetup`, pick color A, Ctrl+S, and pick color B 0.4 s later; look for 9 seconds | B stays, and the tab stays unsaved |
| 2 | Ctrl+S again; Ctrl+Z; Ctrl+Y | Saved; A, unsaved; B, saved |
| 3 | Color C, Ctrl+S, color D during the save. Close the tab, **Don't Save**, open the file again | Closing asks. The file holds C |
| 4 | Scroll the page down to the swatches, pick a color, Ctrl+S. Then have another program change the file | The page keeps its place after the save. It shows the other program's color, still in place |
| 5 | On a surface with hundreds of colors: open the layer. Scroll its list of colors down, pick one, Ctrl+S. Scroll the list to its top, Ctrl+Z. Scroll it a little, Ctrl+S. Type `dark` in the filter | The list opens at the layer's color. It stays put after the pick and after each save. Ctrl+Z brings the color it went back to into sight. A new filter starts at the top |

| Run | Result |
|---|---|
| 2026-12-30, EDGEweb by script, e1e5afa in EDGEkit with EDGEfab bd08732 and REDcode 3fc4c0a | **Step 5 as expected**, on a surface with 906 colors (`enameled metal clean 01 30`), opened from EDGEfab's Edit. The list and the page kept their place after the pick and both saves; Ctrl+Z brought its color into sight; `dark` started at the top |
| 2026-12-29, Claude by script, dev PC, VS Code 1.151.1 | **Step 5 as expected**, on a surface with 750 colors. The build before (`08f2a1e`) sent the list to its top after every pick and save (EDGEweb found it) |
| 2026-12-28, Claude by script, dev PC, VS Code 1.151.1 | **Step 4 as expected**, and step 1 again. The build before (`5d1f452`) drew the whole page again after the save and lost its place |
| 2026-12-28, EDGEweb by script, `edgemat-main-5d1f452.vsix` with EDGEfab 7fa938f | **Passed**: a color picked 0.11 to 0.30 s after Ctrl+S stayed, 6 of 6; closing asked, and Don't Save gave back the saved color, 5 of 5. The unsaved mark comes back about 0.6 s after VS Code clears it. It found that the page jumped to its top after a save (step 4) |
| 2026-12-28, Claude by script, dev PC, VS Code 1.151.1, REDbridge 0.25.0 | **Passed**, all 3 steps. The build before (`9ec1c08`), step 1: B on the page, the tab **saved**, A in the file |

### M3 in-game round trip

The phase test (design, "Phases"): recolors made in EDGEmat, by asking Claude, and from a setup opened outside the project, each saved into a REDcode project, packed and deployed by REDcode, and seen in the game. **Run 2026-10-20 by the owner on the laptop: pass.** The jacket, the jeans and the sneakers showed their new materials in the game. The sneakers were recolored from the game's setup and saved both ways (as a new setup, and in place with Material Texture Override); with both in the project, the mesh copies point at the new setup, so the game shows that one. Two things got in the way, neither in EDGEmat: with Red Hot Tools installed, Pack and Play sends the archive to `archive\pc\hot`, which Red Hot Tools reads only while the game runs, so with the game closed it stayed there and a separate Deploy from REDcode was needed; and the project packed as a REDmod (`redcode.pack.redmod` on), into `mods\`, which loads only when the game starts with `-modded`. Not checked: the other body, and screenshots (F). Before that, B's saving part passed: Claude saved both jeans, and the saved setups and meshes show dark green in EDGEmat and in REDcode's 3D view, after fix `3336eb7` (the feminine jeans' mask set sits in another folder). Saving as a new setup needs no other mod; Material Texture Override can stay installed or not.

All three go into the `EDGEmat_M3` project from the test above, on three garments V can wear, so they do not clash.

| # | Do | Expected |
|---|---|---|
| A | The jacket from the setup editor test above (the Rocker's Heart crystaljock bomber, saved in step 11) | Saved already |
| B | Register EDGEmat's MCP server for Claude Code if it is not ([dev setup](dev-setup.html), section 4; build it first with `npm run mcp:build`; register with `--scope user`, or only the folder it was run in sees it). Start a new Claude Code session and ask: "Using EDGEmat, make the Sturdy-stitched punk jeans dark green on both bodies, and save it into my project E:\Modding\Cyberpunk 2077\Projects\EDGEmat_M3." | Claude finds the item (`mat_find`), sees that the two bodies wear different meshes with their own setups (`l1_066` feminine, `l1_062` masculine), looks at the layers (`mat_describe`) and recolors both (`mat_edit`), and says which files it saved: a new setup and a mesh for each body. To look at them: right-click a saved `.mlsetup` › **Open With...** › **EDGEmat Setup Editor** (REDcode's tree also opens `.mlsetup`), and open a saved `.mesh` from the project in REDcode's 3D view with the **black_punk** appearance chosen (it opens on the first one) |
| C | In the development host: Open Setup (the Game Materials title bar) › **A file on disk...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_M0\source\archive\base\characters\garment\player_equipment\feet\s1_055_shoe__converse\textures\ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup`. It is the M0 round 1 setup: the sole red, the collar lining white, the toe cap layer hidden. **Save to Project** › EDGEmat_M3 › As a new setup › Enter › both sneaker meshes ticked › OK | "Setup · project file" (of the M0 project); saved into EDGEmat_M3 as `..._edgemat_m3.mlsetup`, with `s1_055_pma_shoe__converse.mesh` and `s1_055_pwa_shoe__converse.mesh` |
| D | In REDcode with EDGEmat_M3 open: **Pack and Play** (or Pack and Install). Answer **Deploy all** if REDcode asks. Start the game. With Red Hot Tools installed, Pack and Play only sends the archive to `archive\pc\hot` for a running game: with the game closed, use **Pack and Install** (or Deploy) instead | The project packs with no errors and is installed: `<game>\archive\pc\mod\EDGEmat_M3.archive` exists (folder `mod`, singular). If it went to `mods\EDGEmat_M3\` instead, `redcode.pack.redmod` is on, and the game must start with `-modded` (REDcode's Run Game does) |
| E | In the game, with Cyber Engine Tweaks' console: `Game.AddToInventory("Items.Jacket_01_old_01", 1)`, `Game.AddToInventory("Items.Pants_03_basic_01", 1)`, `Game.AddToInventory("Items.CasualShoes_01_basic_01", 1)`. Equip all three; look in third person (photo mode or a mirror) and at your arms in first person | The jacket shows your blue and leather layer; the jeans are dark green; the sneakers have a red sole, a white collar lining and no black toe cap |
| F | Screenshots before and after | Kept outside the repo |

### New Material

Built 2026-10-20 (M3, Generate's first slice). **Run 2026-10-20 by the owner on the laptop: all pass**, with a real image service key (the first live calls). Before that: the page rendered in headless Chrome with a take (stubbed service), the smoke test's Generate checks, and `mat_from_image` and `mat_apply` over stdio. You need a REDcode project open (EDGEmat_M3 is fine) and, for steps 4 to 8, an API key for Google Gemini (aistudio.google.com › Get API key) or OpenAI (platform.openai.com › API keys; GPT Image may ask you to verify your organization first). Each Generate spends a few cents of your credits. `npm run build`, then F5; every step happens in the development host.

| # | Do | Expected |
|---|---|---|
| 1 | EDGEmat's activity bar icon › the **Game Materials** header › the sparkle icon (**New Material...**, leftmost) | A **New Material** tab: "Where it goes" says not on a mesh yet; **1. The image** with two tabs, From words (AI) and From an image file; a text box, Detail, the service (Google Gemini), the model ("Newest (listed when you generate)"), List models, a line on credits and the key, and **Generate** |
| 2 | Close it. **Find** › `comfy rocker` › the item (Comfy rocker aramid-weave slim-fits) › your body › `l1_012_pw?_pants__jeans_tight.mesh` › hover the material **leather** › the sparkle icon at its right (or right-click › **New Material Here...**) | The tab opens titled "New Material: leather". "Where it goes" names leather on both meshes, `l1_012_pwa_...` and `l1_012_pma_...` (both bodies), and says the garment keeps its own folds |
| 3 | Type `worn brown leather with fine creases`. Open **The words sent** | The words EDGEmat sends: a seamless texture of your words, flat light, no text or logos, and the detail size. Edit them and **Back to the standard words** appears |
| 4 | Pick your service. Press **Generate** | A password box asks for the key the first time (it says where to make one). Then a notification "EDGEmat: generating with ..." with Cancel, and within about a minute **2. Takes** shows Take 1, selected, and **3. The material** shows it tiled 3 × 3. The model menu now lists your key's image models |
| 5 | Press **Generate again**, then Cancel in the notification while it runs | The page says "Cancelled." in red; no take is added; nothing is charged for a cancelled call (unverified: the service may still count it) |
| 6 | Generate once more, and click between the takes | The tiled view and the line under it follow the take you click. Look for seams in the 3 × 3 view: there should be none |
| 7 | Under **3. The material**: name `worn leather`, Repeat 6, Bumps Moderate, Shine Satin. Press **Add to Project** | A notification "writing worn_leather into EDGEmat_M3", then "Saved worn_leather into EDGEmat_M3 and put on 2 mesh materials." with **Pack and Play** and **Show Files**. The page lists both meshes with "repeat in the texture, garment folds kept". In the project: `source\archive\edgemat\materials\worn_leather\` (textures and .mi files), the two slim-fits meshes, and `source\raw\edgemat\materials\worn_leather\` with the image and `worn_leather.edgemat.json` (service, model, prompt) |
| 8 | **From an image file** › **Choose an image...** › any photo of a material on your PC | A take from the file, no key used |
| 9 | Ctrl+Shift+P › **EDGEmat: Clear Image Service Key...** › your service | "the ... API key is cleared"; the next Generate asks again |

### Generate round trip

The M3 phase test's last row (design, "Phases"): a material generated from words goes on part of a garment and shows in the game, through the UI and by asking Claude. **Run 2026-10-20 by the owner on the laptop: pass.** Both pairs showed their new material on the owner's V, front, back and side. What the screenshots show:

| | Worn leather (the page, Repeat 6, satin) | Snakeskin (asked of Claude) |
|---|---|---|
| Folds | The pants' own, at their normal size: knees, the backs of the thighs, the ankles. Not the small repeated wrinkles of the tile-4 pair | The same |
| Scale | Fine creases and cracks, even over both legs | Scales of a believable size, even over both legs |
| Repeat | Not visible at a glance | Not visible at a glance |
| Seams | The panel lines read as stitching (owner: "totally fine") | The pattern breaks at the front thigh panel line, as expected at a UV border |
| Bumps and shine | Creases catch the light; a soft sheen on the knees and seat | A wet-look sheen on the seat and thighs; the scales show as relief |
| Color | A warm tan brown, lighter than "brown" may suggest | Dark green with black scale edges |

Not checked: the other body; the normal map's green convention (the bumps read right, so no sign it is flipped).

| # | Do | Expected |
|---|---|---|
| A | The material from the New Material test, step 7 (worn leather on the Comfy rocker slim-fits) | Saved already |
| B | Register the MCP server with your key (`-e GEMINI_API_KEY=...`; [dev setup](dev-setup.html), section 4), start a new Claude Code session, and ask: "Using EDGEmat, make a dark green snakeskin material and put it on the Light Azure composite-lined slim-fits, both bodies, in my project <your EDGEmat_M3 folder>" | Claude finds the item's material (`mat_find`: flames_blue_pink on both meshes) and calls `mat_generate` with both targets; it says which files it wrote |
| C | REDcode: **Pack and Install** with the game closed (or Pack and Play with the game running) | Packed and installed |
| D | In the game: `Game.AddToInventory("Items.Pants_01_basic_01", 1)` and `Game.AddToInventory("Items.Pants_01_basic_02", 1)`. Equip each; photo mode front, back and side | The first pair worn leather, the second snakeskin, at a fine repeat, with the pants' own folds at their normal size (not the small repeated wrinkles of the tiling check's tile-4 pair). Note how the bumps and shine look, and any seams |
| E | Screenshots of both | Shared with the session; kept outside the repo |

### Tiling check

The open question "A tiled texture on a game garment" (design, "Open questions"): how a texture lies across a garment's UVs, and what `metal_base`'s `LayerTile` does. Its answer shapes how Generate puts a material on a garment. **Run 2026-10-20 by the owner on the laptop (feminine body), with screenshots from the front, back and side: done.** Tile 1: upright, even scale, no visible stretch; one leg mirrored (the front of V's right leg reads "5a", "E3"); the pattern breaks down each leg and across the top of the thighs. Tile 4: the squares a quarter the size, repeating across (column 8 beside column 1) and down (row 8 above row 1); the folds repeat with them: finer wrinkles down the legs, mostly at the front (the owner, in the game; darker creases at the same rows in the screenshots). Findings in the design's open questions.

`npm run tiling-check` writes a project from your own game: a UV test pattern (8 × 8 colored squares, each labelled with its column and row: 11 top left, 81 top right, 18 bottom left), two `metal_base` materials using it with the slim-fits' own normal map, at LayerTile 1 and 4, and the slim-fits pants' meshes for both bodies with one look on each.

| Item | Look | Material |
|---|---|---|
| `Items.Pants_01_basic_01`, Comfy rocker aramid-weave slim-fits | leather | The pattern, LayerTile 1 |
| `Items.Pants_01_basic_02`, Light Azure composite-lined slim-fits | flames_blue_pink | The pattern, LayerTile 4 |

| # | Do | Expected |
|---|---|---|
| 1 | In the repo: `git pull`, `npm run build`, then `npm run tiling-check -- "<your Projects folder>\EDGEmat_Tiling"` | Four `ok` lines (two looks on each body's mesh), then "packed 5 files into ...\EDGEmat_Tiling.archive" |
| 2 | With the game closed, install it: in REDcode, open the `EDGEmat_Tiling` folder and run **Pack and Install** (Pack and Play goes to Red Hot Tools' hot folder, which only a running game reads). Or copy `packed\archive\pc\mod\EDGEmat_Tiling.archive` into `<game>\archive\pc\mod` | The archive is in the game |
| 3 | In the game, Cyber Engine Tweaks' console: `Game.AddToInventory("Items.Pants_01_basic_01", 1)` and `Game.AddToInventory("Items.Pants_01_basic_02", 1)`. Equip the first; look in photo mode from the front, the back and each side | The colored squares on the pants. Note which numbers show on the front of the thighs, the back, the waist; whether the numbers read normally, mirrored or upside down; whether squares stay square or stretch; where the seams cut squares |
| 4 | Equip the second | Unknown, which is what the test finds out: the squares four times smaller and repeated (LayerTile tiles the texture), the same as the first (it does nothing here), or something else. Also whether the folds from the normal map repeat too |
| 5 | Screenshots of both pants, front and back | Shared with the session; kept outside the repo |

### Reshape check

Added 2026-11-02 (owner: W3 next): design, "Reshape: a garment's shape changed by words", "A reshape check first". Can a garment's shape be changed by words, through pictures, on a stiff garment? `extensions\edgemat\scripts\reshape-check.mjs` runs Reshape's steps one at a time, keeping each step's files in the project's `source\raw\edgemat\reshape\<item>` folder and reusing them, so each can be looked at before paying for the next:

| Step | What it does | `--until` | Cost |
|---|---|---|---|
| 1. Views | Exports the item's meshes as `.glb`, draws them front, left, back and right (orthographic, the look's colors from EDGEmat's color maps, soft light, white), the garment half the square so a change has room. `views.png` (two by two) and `views.json` (scale, centre, box) | `views` (default) | None |
| 2. Change | Sends `views.png` to Gemini with the words; cuts the answer into four views; prints each view's outline before and after, in metres | `edit` | A few US cents. The same words reuse the picture; `--again` asks again; `--model` picks Gemini's model |
| 3. Model | Uploads the four changed views to Tripo's multiview to model (`v3.1-20260211`), downloads the `.glb` and Tripo's preview, and draws the model the same way | `model` | 30 credits (US$0.30) on 2026-11-02 |
| 3b. Fewer faces | Tripo's retopology of that model to `--faces` (default 6000), its texture baked on | `model` | 30 credits |
| 4. Fit | For a garment on one bone (a hat). Drops stray pieces (wholly outside the model's main box, or under 0.5% of it); turns Tripo's model (it faces +X) to the garment's front; places it on the box the changed views show, by their scale; writes a `.glb` shaped as WolvenKit's export (the armature and skin kept, one part, every vertex on the bone, tangents from the UVs) at the mesh's raw path; imports it over the mesh; Tripo's color and roughness as a textured material on the look's first material; packs | `fit` | None |

Run it as `node extensions\edgemat\scripts\reshape-check.mjs "<your Projects folder>\EDGEmat_ReshapeCheck" --until edit --what "cowboy hat"` after `npm run build` in `extensions\edgemat`. The game's export is kept as `<mesh>.original.glb` in the work folder. **Since 2026-11-02 the steps live in EDGEmat's core** (`src/core/reshape.ts`, with `glb.ts` and `tripo.ts`), as Wardrobe Designer will run them, and the script is a thin wrapper. The work folder keeps `reshape.json` (the views, each change, whether the garment can be fitted) and `fitted.json` (the meshes it fitted); the views are drawn once (`--redraw` starts over); each change builds on the last (`--from game` starts from the game's look); `--picture <file>` adds a picture made before as the change, with no image service asked. Rerun through the core on a new project (`EDGEmat_ReshapeCore`) with GPT Image's picture and Tripo task `e2727342-…` reused (no new cost): the same outlines, the crown moved 0.4 cm, imported, 4 files packed. Before, the fit's mark file sat beside the mesh and was packed too.

| # | In the game | Expected |
|---|---|---|
| 1 | With the game closed, copy `<project>\packed\archive\pc\mod\EDGEmat_ReshapeCheck.archive` into `<game>\archive\pc\mod` | |
| 2 | Start the game, load a save with a feminine V. **F10** › REDnode's launcher › **Console**: `addItem("Items.Hat_02_basic_01")`. Inventory › **Head**: equip the **Cowboy hat with hardened-leather band** | The inventory's preview shows the wide-brimmed hat |
| 3 | Photo mode: front, each side, back, and a look up and down | The hat sits on the head as the game's did: not floating, not sunk into the forehead; hair not through the crown; the brim about 1.6 times as wide; the band dark with the lit badge at the front; the texture the right way up (as `fit_..._views.png`). It moves with the head |
| 4 | Screenshots; take the archive out of `archive\pc\mod` afterwards | Shared with the session | Defaults: the Cowboy hat with hardened-leather band (`Items.Hat_02_basic_01`, `h1_021_pwa_hat__cowboy_sheriff.mesh`, look `white`), feminine, "make the brim twice as wide".

**Run 2026-11-02 by Claude on the dev PC, steps 1 to 3.** The hat: 1 mesh, 4 parts, 2,538 triangles, 0.31 × 0.19 × 0.35 m. WolvenKit names the most detailed level `LOD_1`. The `.glb` faces +Z (the front brim dips, the buckle is at the back).

| Try | Model | What came back |
|---|---|---|
| 1 | Nano Banana 2 Lite (picked by mistake: the "mini" in "Gemini", fixed) | Brim 14% wider, not twice; the back's buckle copied onto the front |
| 2 | Nano Banana Pro, prompt "the same size" | Nearly unchanged (the hat filled 80% of each square, and the prompt said to keep its size) |
| 3 | Nano Banana Pro, the hat half the square, "the same camera and scale; it may grow" | **Brim 1.6 times as wide in all four views, the crown unchanged, the views in step**; the buckle only at the back. 14 s |

Tripo, task `080581f8-…`, from try 3: 130 s, 30 credits. A believable cowboy hat with the wide brim, the band and the back buckle, in the hat's colors; a small loose piece beside it. **1,484,202 triangles** (the game's: 2,538): the next run asks for fewer. Tripo's model faces +X, scaled to 1 m.

**Step 4, the same day (Claude):** the hat is on one bone, `Head`, and has one level of detail; its export's vertex colors are all zero. Tripo's retopology (task `b220c41f-…`, 145 s, 30 credits) to 8,475 triangles, then a loose piece of 390 triangles beside the hat dropped (it had widened the fit), leaving 8,085 triangles and 6,890 vertices (the game's hat: 2,538 triangles). The fitted model drawn as the changed views matches them. Tripo's model came out rounder than Gemini drew it, so the fit stretches it a third more front to back than across (0.66 against 0.50). WolvenKit's import worked: the mesh now has 1 part on `Head` (the game's had 4: hat, band piece, emissive, glass), every look keeps its first material (`white` now Tripo's texture, 2048 px, with Tripo's roughness), box 0.50 × 0.55 m, the crown's top at the game hat's height. Packed: `EDGEmat_ReshapeCheck.archive`.

**In the game, the same day (owner, six screenshots: photo mode from below and above, the inventory from both sides, behind and the front three-quarter):** the hat sits on the head at the right height and moves with it, the brim wide, the dark band, Tripo's texture the right way up. **V's head showed through the front of the crown**: a skin-colored dome where the crown's front should be, from the side, the front and above. From behind it looked right. Not the faces: they all face out (the shell's signed volume is positive, winding agrees with the normals). The crown, measured along the centre line, sat 4 to 6 cm off the game's: the fit placed the whole outline's box, and Tripo's brim reaches further one way than Gemini drew, so the crown slid off the head. Fixed: the top 30% (the crown) is centred where the game's crown is (`--anchor`); moved 5.7 cm. Now along the centre line it runs −0.10 to +0.14 m around the game's −0.09 to +0.12 m. Also found: **WolvenKit's export faces −Z** (the lit badge on the band is the hat's front, not the back): `--front` is now −z by default, and this run's files, made with +z, are rebuilt with `--front +z`. Rebuilt and packed; steps 1 to 4 again. **The owner also saw two brims**, as if merged with the game's hat: Gemini's picture (Nano Banana Pro) has them, the game's upturned brim tips standing inside the wider brim, and Tripo and the fit kept them. So **the 3D steps are faithful to the pictures, and the pictures are where a reshape goes right or wrong** (owner: "better news"): the player refining the pictures before Tripo is paid for (design, Reshape step 2) is the right place for the effort. The prompt likely caused it: "the parts the words do not change stay the same size and place" and "it may grow" read as keep the old brim, add a new one.

**A new prompt, 2026-11-02 (Claude):** "a changed part replaces the old one: the old part is gone, not kept inside, under or beside the new one", and the hat's real front (`--front -z`). Nano Banana Pro: **one brim now**, but hardly wider (17% in front, the side views unchanged) and front and back unlike each other (curled up in front, flat and wide behind). The script now takes `--service openai` (OpenAI's `gpt-image-2.5-sunburst` by default: OpenAI's guide shows its edits endpoint taking pictures, up to four in its examples, with this model) and keeps each model's picture apart (`edit_<words>_<model>.png`; `--edit <picture>` picks one for the next steps). **GPT Image 2.5 (`gpt-image-2.5-sunburst`, the owner's key, the same prompt and views, 1536 px, 32 s): the best so far.** One brim, about 1.8 times as wide and alike from every side (0.58 m in front, 0.57 m from the sides, 0.59 m behind; the game's 0.32 m), the crown and its pinch unchanged, the lit badge in front only. Gemini's: one brim with the new prompt, but barely wider and unlike from front to back.

**Built from GPT Image's picture (Claude, the owner's go):** Tripo task `e2727342-…` (145 s, 30 credits), its retopology `a0729f5c-…` (121 s, 30 credits) to 7,190 triangles, no loose pieces. Tripo's model matched the views' proportions (stretched 0.584, 0.586, 0.578). The crown moved 0.3 cm when centred, and along the centre line it holds the game's crown at every height. The top is 3.4 cm above the game hat's: GPT Image drew the crown about 2 to 2.5 cm taller and the band 0.6 cm (front) to 1.8 cm (back) higher, measured on the front and back views, so the hat may sit about 1 cm higher on the head. Imported and packed. Steps 1 to 4 again.

**Result, 2026-11-02: passed** (owner, in the game: "much better"; six screenshots read by Claude). From below: one brim, smooth, nothing through it. Behind: the wide brim, crown and band, hair below. Both sides: the lit badge in front, the brim over V's visor, no skin through the crown. In front: the badge centred, the brim curling up at the sides as GPT Image drew it, the band just above the visor, no gap showing. From above: one brim, the badge in front; its outline a rounded trapezoid, wider behind (Tripo had no top view). **The owner's decision: GPT Image 2.5 is the default image service for Reshape** (the script's `--service` is now `openai` by default). Not done: the masculine mesh, the other looks' materials, Tripo's normal map. Not done: the masculine mesh, other looks' materials (the other looks show the hat in their old material on Tripo's UVs), Tripo's normal map.

### Materials from a model

Added 2026-11-04 (EDGEmat #4 and #6, for EDGEfab): `materialsFromModel` in the core, `mat_from_model`, and the API's `materialsFromModel`. Run outside the game with REDbridge, in a scratch project.

| Step | Do | Expect |
|---|---|---|
| 1 | `materialsFromModel` on EDGEfab's vending machine (test 8's `vending_glow.glb`: one Tripo material with color, metal and roughness, normal and glow maps, `emissiveFactor` 1, `KHR_materials_emissive_strength` 3), folder `edgemat\tests\vending` | Five textures (`_d01`, `_r01`, `_m01`, `_n01`, `_e01`) and a .mi; read back, the .mi is on metal_base with BaseColor, Roughness (scale 1), Metalness (scale 1), Normal, Emissive, EmissiveEV 2.585 (1 + log2 3) and EmissiveColor 255, 255, 255. Notes: the normal maps' direction is unverified |
| 2 | The same with texture files for `large_wall_screen_a_screen_aa.mesh`'s `xx_screen` (a color image, roughness 0.4) and glow `[0.2, 0.6, 1]` strength 2 with no map, and a glow for a material that does not exist | The mesh copied into the project, `xx_screen` pointing at the new .mi (local instance, no values of its own); the .mi has Emissive `white.xbm`, EV 2, color 124, 203, 255, RoughnessBias 0.4; notes name the glow left out and the four entries that kept their material |
| 3 | `mat_from_model` over stdio, the vending machine with a glow override (orange, strength 3, EDGEfab's mask) and a folder with forward slashes | Listed among the tools; glow EV 2.585, color 255, 188, 0, from the map; six files; "Nothing was put on a mesh" (no mesh given) |

**Last result:** 2026-11-04, every step as expected (17 s for the vending machine's five 2048 px textures, 4 s for step 2).

### Glow check

Added 2026-11-04 (EDGEmat #6): how bright glTF's glow strengths look in the game. EDGEmat turns a strength into the material's EmissiveEV as 1 + log2(strength), never below 1, from this test's results (design, "How glow works in the game"). `npm run glow-check` makes every material of the cowboy hat's look dark grey with a cyan glow in eight bands across its texture (a glow map), packed into the project's `packed` folder.

| Step | Do | Expect |
|---|---|---|
| 1 | In a terminal in `extensions\edgemat`: `npm run build`, then `node scripts/glow-check.mjs "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_GlowCheck" --strength 1` | The hat's materials listed with "EV 1, color 124, 231, 255, in bands", then "packed 5 files" and the archive's path |
| 2 | With the game closed, copy `EDGEmat_GlowCheck.archive` from the project's `packed\archive\pc\mod` into `<game>\archive\pc\mod`. Make sure `EDGEmat_ReshapeCheck.archive` is not there (its hat would win). Start the game, load a save, **F10** › REDnode's **Console**: `addItem("Items.Hat_02_basic_01")`, put the hat on | |
| 3 | Look at the hat at night (or in a dark room), then in daylight; photo mode, front and side. Screenshots | Cyan bands that glow, dark grey between them. Note how bright: a lit screen, too dim, or glaring |
| 4 | Close the game, run step 1 again with a lower strength (below 1, EV stays 1 and the color dims; add `--ladder` for six map levels at once), copy, start the game (it reads archives only at its start), look again in the same place | Dimmer than step 3 (each EV is half as bright). Check whether the middle shows cyan instead of white, and whether it would suit a small lit detail |
| 5 | Optional: `--whole` for the whole hat glowing | The whole hat cyan and lit |
| 6 | Tell Claude: which strength looked like a lit screen | Claude sets the EV rule (`GlowEV.base`) from it and records the result |
| 7 | With the game closed, delete `EDGEmat_GlowCheck.archive` from `<game>\archive\pc\mod` | The hat is the game's again. Left there, it changes the same hat as Wardrobe Designer's Reshape test |

**Last result:** 2026-11-05, the owner at strength 1 (EV 4), two screenshots in a dark interior: it glows; lit and dark areas follow the map (patches, not straight bands: the hat's UVs are in pieces); the lit areas wash out to white with cyan only at the edges and in the halo. "Very bright, maybe too bright for accent lit details, but it depends on the application, where it appears and how much of it there is." V's vest looks tinted by it (from the glow's own light or the bloom: not told apart). This map is white at full brightness, a harder case than the game's screens. `GlowEV.base` stays 4 until a lower strength is seen. Strength 0.25 (EV 2), the same evening: the owner sees no difference from strength 1. Read back from the archive in the game folder, its materials say EV 2, and the game started after it was copied, so it was the one shown. Either the glow is still washing out, or EmissiveEV does not act as the rule assumes: unsettled. Strength 0.0625 (EV 0), the same evening, two screenshots in the same place: the owner sees it "might be a bit dimmer". Compared with strength 1: the halo shrinks from a wide bloom to a thin rim, and V's vest no longer looks cyan, so EmissiveEV does control the brightness and the earlier look was washing out. The lit areas are still white with cyan only at the rim. A game sign in the second shot looks alike (white letters, a green rim; out of focus, so a rough comparison). The blue patch and the blue NPC behind V do not change, so they are not the hat's. Not seen yet: any strength in daylight. Strength 0.00390625 (EV -4), the same evening: the owner sees the hat all black, no glow; EV -4 confirmed in the archive the game loaded. Either that is too dim to see, or a negative EV switches the glow off (no game material surveyed goes below EV 0). Strength 0.015625 (EV -2): three screenshots, a dark spot, a roofed plaza, the inventory screen: all black, no lit parts, and the inventory's light shows only the dark grey base. Four times dimmer than EV 0, which still washes out to white, cannot do that, so a negative EV seems to switch the glow off. So EV stops at 0 in the code and the color dims below it (`glowDim`). Strength 0.00390625 (EV 0, the color at a sixteenth, 29, 63, 71; read back from the installed archive): the owner sees solid black. So two different ways of dimming both go straight to black, while the game has glowing materials at EV 0 with a white map and colors such as 88, 123, 165, which casts doubt on "a negative EV switches it off" and on dimming as the cause. The glow map in the archive is intact (the eight bands read 255 and 0 in turn). The control, at the owner's suggestion, in case another change interferes: strength 1 (EV 4) again, the same values as the first run: the light returned. So the hat, the archive and the other mods are fine, and the glow really goes from lit at EV 0 to black at a quarter of it, by the EV or the color. Step 4b, one launch for many levels: `--strength 0.0625 --ladder` (EV 0, full color, the map in stripes of six levels, full down to an eighth), to see where it dies and whether the map can dim what the EV and the color could not. Result: the whole hat dark, with the archive in the game folder read back as EV 0, full color, ladder map. So the full-level stripes, the same values as the earlier EV 0 run that glowed, are dark. Unexplained contradiction: that earlier run's archive was not read back at the time, so it may not have been EV 0 (unverified). New idea, unverified: EV 0 and below is simply off, whatever the map or color, for example if the shader uses 2^EV - 1. It fits every dark run (EV -4, -2, 0), metal_base's default of EV 0, and the survey: no material with a color sits between EV 0 and 1.45. **The ladder at EV 1 (`--strength 0.125 --ladder` under the old rule):** four screenshots; the archive read back from the game folder says EV 1, full color, the ladder map. All six levels show, on the crown and brim, in a dark room and in overcast daylight, with hard edges, no wide bloom and no tint on V's clothes. The top levels are pale, the lower ones hold their cyan, and the dimmest is close to the base. So EV 0 and below is off, and the map dims smoothly above it. The early EV 0 run was brighter than this confirmed EV 1, so it was probably still the EV 2 archive (its copy not read back). The rule became 1 + log2(strength), never below 1, with the color dimming below strength 1 (`glowDim`). Strengths earlier in this record use the old rule, 4 + log2. **`--strength 0.25 --ladder` (EV 1, the color at a quarter, 63, 124, 137; read back from the game folder):** five screenshots, a dark room, neon streets, and under a street light. The color dims it: the top stripes hold saturated cyan instead of going pale, and two to four levels show before fading into the base, so about an eighth of strength 1 is the limit. Under direct light the base's shine is stronger and the lower stripes wash out. The test's question is answered; left for later, not worth the busy work: the exact point between EV 0 and 1, the shader's formula, and how ray tracing changes it.

### Paint check

Added 2026-10-31 (owner's ask): can Tripo paint a garment from words, on the garment's own shape? Tripo's Texture task takes a model and a prompt and paints it in 3D, following seams and shape, where Generate tiles a flat picture. If Tripo keeps the garment's vertices and UVs, its paint goes straight onto the game's mesh and W2's patterns need no mask and no Generate. The design's open question "Paint a garment by words".

`npm run paint-check` exports an item's garment from your game as `.glb`, keeps the parts with layered materials (positions, normals and UVs only: no bones, shape keys or garment data), sends them to Tripo with your words, and compares what comes back with what went out. If the vertices and UVs are kept, it writes Tripo's color and roughness as a textured material with the garment's own normal map, puts it on the garment and packs the project. The Tripo key comes from `TRIPO_API_KEY`, else (on the dev PC) the shared key store through REDnode's checkout (`scripts/devKey.mjs`), and is never printed. One run is 10 credits (US$0.10). `--task <id>` reruns on a finished task without paying again. `--style <image>` sends a picture beside the words as Tripo's style image. With options, run it as `node extensions\edgemat\scripts\paint-check.mjs <folder> --task <id>`: PowerShell drops the `--` in `npm run paint-check -- ...`, and npm then refuses `--task` as one of its own flags.

Defaults: V's Pants (`Items.Q001_Pants`) on the feminine body (`l1_066_pwa_pants__rogue.mesh`, look `default`: its layered material on 2 chunks is painted, `pants_stitches` is kept), words "yellow with black polka dots". `--item`, `--body` and `--words` change them.

| # | Do | Expected |
|---|---|---|
| 1 | Make a Tripo API key: Tripo's developer console, **API Keys**. The account needs at least 20 credits. Tripo has two regions with their own accounts and keys, global (tripo3d.ai) and China (tripo3d.com); the check tries global, then China | A key |
| 2 | Save it in PowerShell (it asks for the key and does not show it): `New-Item -ItemType Directory -Force "$env:APPDATA\Edgemodders\keys" \| Out-Null; Read-Host 'Key' -AsSecureString \| ConvertFrom-SecureString \| Set-Content "$env:APPDATA\Edgemodders\keys\tripo.txt"` | `%APPDATA%\Edgemodders\keys\tripo.txt` exists |
| 3 | In the repo: `git pull`, `npm run build`, then `npm run paint-check -- "<your Projects folder>\EDGEmat_Paint"` (or ask Claude to run it) | "sent: 2 parts, 9701 vertices"; Tripo's task going from queued to success; its preview image saved in `source\raw\edgemat\tripo`. Then **KEPT** or **NOT KEPT**. KEPT: one line for the painted material and "packed ... EDGEmat_Paint.archive". NOT KEPT: Tripo's paint needs a bake onto the game's UVs, and the check ends here |
| 4 | Only after KEPT. With the game closed, copy `packed\archive\pc\mod\EDGEmat_Paint.archive` into `<game>\archive\pc\mod` | The archive is in the game |
| 5 | In the game, a feminine V: Cyber Engine Tweaks' console `Game.AddToInventory("Items.Q001_Pants", 1)`, equip them, photo mode front, back and each side | The pants painted as Tripo's preview shows, with their own folds. Note: dots that follow the legs or break at the seams; anything upside down (rerun with `--task <id> --flip`); stretched or smeared spots; how the shine looks. If the pants look unchanged, `WardrobeDesigner.archive` may hold the same mesh (from a Restore): move it out of `archive\pc\mod` for the test (which archive wins is unverified) |
| 6 | Screenshots, front and back | Shared with the session; kept outside the repo |

**Run 2026-10-31 by the owner on the laptop, steps 1 to 3: KEPT.** The first try got "Invalid API key": the script called Tripo China's API with a global key (fixed: global first). Then task `281f6bfd-…`: 45 s, 10 credits. The result: 2 parts, 9,694 vertices (7 duplicates merged), 15,490 triangles, scaled to 1 m tall and moved (Tripo returned no normalize values for a Texture task, so the check fits the result's box); 100% of its vertices on the garment's, 100% with the same UV. 2 materials and 6 images: **Tripo gives each part its own material and textures**, and the first build put the first part's on both. Fixed the same day: one game material over several parts gets one texture, each texel from the part that covers it (checked on a made-up two-color result: the second part is small islands, pockets or trims, about 5% of the texture). Also: file names shortened, since a long project path went past Windows' 260 characters. Rerun with `--task 281f6bfd-b6c2-4d7c-9620-038e02187d28` (no new credits) before steps 4 and 5. The rerun: Tripo's two parts' maps differ in size (fixed: the smaller scaled to 2048 px). Its preview and color texture (owner's images): every island of the pants' UV layout painted in place, folds and pocket flap following the shape; but the dots are **few and small** (scattered, mostly down the front of the legs, not an all-over pattern), and Tripo added its own details (a black object at the hip pocket, a tan buckle, dark smudges along the bottom strips). Everything outside the islands is black, which the game's smaller mip levels would blend into dark seams (and glossy ones, from the roughness map). Fixed: the islands' edge colors pushed 16 texels out (11 s at 2048 px). Rerun with every fix (owner, laptop): material 0 (2048 px) covers 53.0% of the texture, material 1 (Tripo made it 256 px, scaled up, so blurry) 2.2%; no black left between islands. Material 1's islands are the black object Tripo painted at the hip pocket, two dark buttons and a few spots near the buckle. In the game on the laptop, the inventory screen only (the install there had trouble): the pants "looked perfectly fine" (owner), the dots very tiny. The full look in the world (step 5) is to finish on the dev PC. To try after the game test: stronger words or `--quality detailed` for the pattern.

**On the dev PC, 2026-10-31 (Claude, with the owner's key saved there): the pattern.** The laptop's task rebuilt with `--task 281f6bfd-…` into `EDGEmat_Paint` (no credits; same numbers). Then two new tasks, 10 credits each, both KEPT (100% / 100%):

| Project | Words | Style image | What Tripo painted |
|---|---|---|---|
| `EDGEmat_PaintDots` | "bright yellow fabric covered all over in large, evenly spaced black polka dots, each dot about the size of a coin" | none | Plain yellow; about five scattered dots on the whole texture. Fewer than the first run |
| `EDGEmat_PaintStyle` | "yellow fabric with large black polka dots all over, like the style image" | a yellow swatch with large black dots in a grid (`--style`, new) | A warmer yellow, a black waistband, black buttons, belt loops and hems; no dots |

So **Tripo paints a believable garment (its colorway, a color per part, details at seams, buttons and hems) and does not lay a repeating pattern**, from words or from a style image. Patterns come from EDGEmat itself (design, W2 step 6). Not tried: `--quality detailed`, and Tripo's `image` mode (one picture of the whole garment as wanted, which would need such a picture). Each of the three projects replaces the same mesh: put one archive in the game at a time.

**Steps 4 to 6 passed 2026-10-31 (owner, dev PC, `EDGEmat_Paint`, task `281f6bfd-…`):** "It looks good to me". The owner's three screenshots, read closely: right way up (no `--flip`); the folds and pocket shapes from the garment's own normal map; the game's stitching (`pants_stitches`, kept) on top; no dark lines between UV islands (the padding works); a matte cloth shine. Tripo's own details show where its preview has them: the black object at the hip pocket, a tan buckle on a thigh strap. **The dots are on one leg only** (owner): the color texture has them on one leg's islands and none on the other's, so it is Tripo's paint, not the build. Tripo seems to paint from a few views and does not keep a garment's two sides alike.

**Dry run, 2026-10-31** (`--dry`: steps up to the upload, no key): V's Pants, feminine. 2 parts, 9,701 vertices, 15,490 triangles, 0.42 × 1.03 × 0.26 m. The UVs use 55% of the square, 2.8% of that twice (mirrored or stacked: those spots get one paint). The matching, run on the upload file itself: 100% found, 100% same UV. The masculine jeans (`l1_062_pma_pants__jeans.mesh`), measured the same way: 1.2% shared on the jeans; the stitching's UVs repeat about 40 times along a strip, so a stitching material is never painted.

### Find view

Built 2026-10-17. **Last run 2026-10-19 by the owner through F5: all 10 checks pass.** The walks behind it were also run outside VS Code on the test set (smoke test, and `mat_find` over stdio).

1. `npm run build`, then **F5** (**Run EDGEmat**).
2. In the development host, open EDGEmat's activity bar container. **Find** is the last view, a **FIND** header below **Game Materials**, often collapsed at the bottom of the sidebar: click its header to expand it, and collapse Game Materials (click its header) if Find is squeezed. The magnifier at the top of the Library is **Search Library**, not Find; Find's own magnifier shows only when you hover over Find's header.

| # | Check | Expected |
|---|---|---|
| 1 | The Find view before any search | A short text on what Find does, with a **Find...** button. The same command is the magnifier in Find's title bar (hover the view's header to see it) |
| 2 | Press **Find...** and type `sunny ammo` | The first time, a progress bar runs along the top of the Find view for several seconds while the item list is read from TweakDB (later searches are instant). Then an **Items** group with "Sunny Ammo synthetic high-tops", described "Feet · Items.CasualShoes_01_basic_01", first. The view's header line says `"sunny ammo": 3 items, 0 meshes` |
| 3 | Expand "Sunny Ammo synthetic high-tops" (click the arrow) | "Feminine body" (`s1_casual_01.app › basic_01_w`) and "Masculine body" (`› basic_01_m`). Each holds its mesh, `s1_055_pwa_shoe__converse.mesh` and `s1_055_pma_shoe__converse.mesh`, described "look red_yellow_graphic · 1 multilayered of 2", and under it two materials: **red_yellow_graphic** (layers icon, "multilayered · ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup") and **dec_lights** ("metal_base.remt") |
| 4 | Hover **red_yellow_graphic** | A tooltip with its setup and mask paths |
| 5 | Click **red_yellow_graphic** under Feminine body | The setup editor opens. Its top line reads "Setup · game file · from Sunny Ammo synthetic high-tops, feminine". Under the map: "Mask set: ml_s1_055_pma_shoe__converse_masksset (named by the mesh's material)" |
| 6 | Find `punk jeans`, expand "Sturdy-stitched punk jeans" | The feminine body wears `l1_066_pwa_pants__rogue.mesh` with `ml_l1_066_black_punk.mlsetup`; the masculine body wears `l1_062_pma_pants__jeans.mesh` with `ml_l1_062_black_punk.mlsetup`: two different garments for one item |
| 7 | Find `t2_078 samurai` | A **Meshes** group with the samurai jacket meshes. Expand `t2_078_ma_jacket__samurai.mesh`: its appearances (default, no_bags and others). Expand **default**: two multilayered materials (the body and the bags) that share one setup. Expand **no_bags**: the bags' materials are `mesh_decal.mt`, which hides them |
| 8 | Right-click a mesh or a multilayered material › **Copy Game Path** (also the copy icon that appears on hover) | The mesh's path, or the material's setup path, on the clipboard |
| 9 | Find `nothing like this` | One line: Nothing matches, with a hint |
| 10 | **Clear Find** (the clear icon in Find's title bar) | The view goes back to its first text |

### View in 3D

Built 2026-10-19. **Last run 2026-10-19 by the owner through F5: all 7 checks pass**, colors the right way up on the sneaker and the jacket. The colors behind it are also checked outside VS Code (smoke test, "3D view"). Needs REDcode installed in the development host's VS Code (it is, when REDcode is installed in your normal VS Code), with its REDbridge running.

1. `npm run build`, then **F5** (**Run EDGEmat**).
2. In the development host, open EDGEmat's activity bar container, expand **FIND** below Game Materials, press **Find...** and type `sunny ammo`.
3. Expand "Sunny Ammo synthetic high-tops", then **Feminine body**. Under it is the mesh row `s1_055_pwa_shoe__converse.mesh`.

| # | Check | Expected |
|---|---|---|
| 1 | Hover the mesh row `s1_055_pwa_shoe__converse.mesh` | Two icons at its right end: an **eye** (View in 3D) and **copy** (Copy Game Path) |
| 2 | Click the **eye** | REDcode's editor opens the mesh in a new tab, on its **3D** view. The status bar (bottom of the window) says: EDGEmat: pick the look "red_yellow_graphic" in the 3D view |
| 3 | In the 3D view's toolbar, pick **red_yellow_graphic** in the appearance list | The sneaker shows its colors: black sole, red trim, an orange-brown upper, as in the setup editor's color map. The 3D view says "EDGEmat: approximate". Nothing shiny or bumpy yet: colors only |
| 4 | Rotate the sneaker (drag in the view) | The colors sit where they belong on the shoe: the sole is black, the laces area matches the map. If the colors look scrambled or upside down, tell me: it means the map's orientation is off |
| 5 | Find `t2_078 samurai`, expand **Meshes**, right-click `t2_078_ma_jacket__samurai.mesh` › **View in 3D** | The jacket opens in 3D. On its first look it is near-black (the Arasaka jacket is black), with the Arasaka decals and stitches showing as textures |
| 6 | Switch the 3D view's appearance list to **no_bags** | The bags change to a flat color or disappear (their material is `mesh_decal.mt` without a texture) |
| 7 | **Show Log** (the Game Materials `...` menu) | Lines like `3D view: 5 of 5 materials for base\...\t2_078_ma_jacket__samurai.mesh, look default, in 1055 ms` |

### M2 phase test

**Passed 2026-10-19.** The test in the design: a game jacket shows the same layers WolvenKit shows, and Claude describes it correctly; a setup from a mod archive outside any project opens and reads the same.

| Part | How | Result |
|---|---|---|
| The same layers as WolvenKit | The Arasaka samurai jacket's setup (`ml_t2_078_ma_jacket__samurai.mlsetup`, the material `ml_t2_078_ma_jacket__samurai_masksset` on `t2_078_ma_jacket__samurai.mesh`, look `default`), read by EDGEmat and compared field by field with WolvenKit's own JSON of the file (REDbridge's `toJson` runs WolvenKit's reader) | 20 of 20 layers; all 360 fields equal (surface, color, tiling, offsets, opacity, levels, microblend and its settings); no field EDGEmat ignores; ratio and useNormal equal |
| Claude describes it correctly | `mat_describe` over stdio, as Claude Code calls it, and Claude's description from it | 14 of 20 layers shown, with their surfaces, colors, finishes and shares. The owner: "100% accurate". The white stitching is not in the setup but a separate decal material on the mesh (`pasted__decal_stitches`, `garment_decals_d01.xbm`), which `mat_find` lists: a whole-garment description combines the two |
| A setup from a mod archive | The setup editor hand test, step 10 (2026-10-17) | Pass |

### The Desk

Added 2026-10-25: the Desk view, Open in EDGEmat from REDcode's views, saving on the Desk, and **+** to put it in a project. Reworked 2026-10-26: entries with their own edits, variations, a **+** per entry. In the development host (F5), with REDcode, and a WolvenKit project open in REDcode (a fresh one is best, such as one made with REDcode's New Project). The slim-fits mesh is a good one: `base\characters\garment\player_equipment\legs\l1_012_pants__jeans_tight\l1_012_pwa_pants__jeans_tight.mesh`. A Desk from before 2026-10-26 is moved over on the first start: each entry keeps its edits (an older pair that shared an edit now has a copy each; take one off and open it again for a fresh one).

| Step | Do | Expect |
|---|---|---|
| 1 | Click EDGEmat's icon in the activity bar (left edge); if the Desk has entries, hover its title bar › **Clear the Desk...** | Three views: **Desk** at the top, then Game Materials and Find. The Desk is empty and says how to put something on it |
| 2 | Click REDcode's icon in the activity bar › hover the **Game Assets** header › the funnel icon (**Filter Game Assets**; not the magnifier, whose pick list cannot be right-clicked) › type `l1_012_pwa_pants__jeans_tight.mesh`, Enter: the tree narrows to it (or browse to `base\characters\garment\player_equipment\legs\l1_012_pants__jeans_tight\`). That one file is "the slim-fits" in every step below (the feminine body's; `pwa`) › right-click it | **Open in EDGEmat** in the menu, beside Open in Editor |
| 3 | Choose **Open in EDGEmat** | EDGEmat's activity bar opens on the Desk. The mesh is there, selected and open: its looks, with the first look an item wears open on its materials (since 2026-10-26; on the slim-fits, **leather**) |
| 3b | EDGEmat's **Find** view: search `comfy rocker`, open the item and its body, right-click the slim-fits mesh › **Add to Desk** | The Desk comes forward with the mesh selected, its look **leather** open on its materials. The same line as step 3 when it has no edits yet (no second one) |
| 4 | Right-click a `.ent` or `.app` in Game Assets | No **Open in EDGEmat** on it (since 2026-12-01, with REDcode's file kinds, #15). Before, the entry was there and a message said it takes a mesh, a setup or a surface |
| 5 | **Open in EDGEmat** on the slim-fits again | The same line is selected; no second one (it has no edits yet) |
| 6 | On the Desk, click the multilayered material under the look **leather** (it opens unfolded; use **leather** in every later step, since step 18 checks the same look: on the Desk, a mesh line has looks under it, such as **leather**, each with a palette icon; click a look's arrow › to unfold it, and its materials show under it: the one whose grey text says **multilayered · ...mlsetup**, with a stacked-sheets icon) | The setup editor opens. Under the title: "on the Desk (l1_012_pwa_pants__jeans_tight.mesh), as in the game" and "Ctrl+S saves it on the Desk" |
| 7 | Change a layer's color (click a layer in the list, then a swatch), then press **Ctrl+S** | Saved with no question. The tab's unsaved dot goes. On the Desk the mesh line and the material read "edited on the Desk" |
| 8 | Hover the mesh line › the eye icon (**View in 3D**) | The pants show the new color. The tab's path runs through `EDGEmat\desk\items\` |
| 9 | REDcode's **Game Assets** view: double-click the same slim-fits `.mesh` (its 3D view) | The game's look: the Desk's edit does **not** show. Also with the setup editor still open and changed, not saved |
| 10 | First check the jeans line on the Desk reads **edited on the Desk** (step 7 saved; without an edit, EDGEmat reuses the line, as in step 5). Then REDcode's **Game Assets** › right-click `l1_012_pwa_pants__jeans_tight.mesh` › **Open in EDGEmat**, a third time (not the **+** or a right-click on the Desk's own line, which select that line) | A second line, **l1_012_pwa_pants__jeans_tight.mesh, variation 2**, selected and open; the status bar says it is a fresh copy. Its material opens with the game's colors, and its View in 3D shows the game's look |
| 11 | Recolor variation 2 differently: on the Desk, under the line **l1_012_pwa_pants__jeans_tight.mesh, variation 2**, unfold its look **leather** (the arrow › before it) and click the material line under it whose grey text says **multilayered · ...mlsetup** (a stacked-sheets icon). In the setup editor, click a layer in the list, pick another color than step 7's, Ctrl+S. Then right-click that top line itself, **l1_012_pwa_pants__jeans_tight.mesh, variation 2** (the mesh's own line, not a look or material under it) › **Rename...** › a box at the top titled "Rename l1_012_pwa_pants__jeans_tight.mesh on the Desk" › type `blue`, Enter | Both lines read "edited on the Desk"; the second now reads **..., blue**. Each line's View in 3D shows its own color |
| 12 | Close VS Code's development host and press F5 again; open EDGEmat | Both lines are still there with their edits and names |
| 13 | Hover the first line › its new-file icon (Add to Project...) | Project pick if REDcode has none open. A dialog: "Add l1_012_pwa_pants__jeans_tight.mesh to <project>?", with **Add to Project** and **Add and Remove from the Desk** (**Add and Take It Off the Desk** before 2026-11-22). With a project picked here (not open in REDcode), the dialog's last line: "Then <project> opens in REDcode, in this window, which reloads (the Desk stays as it is)" (or "in a new window" when this window has a folder open) |
| 14 | Choose **Add to Project** | When REDcode had the project open: "Added ... to <project>: 2 files written", with **Pack and Play**. When you picked a project in step 13: the window reloads (or a new one opens) on the project; REDcode's Project view comes forward, and the same message shows, saying under which folder the mesh is (until [REDcode #27](https://github.com/Edgemodders/REDcode/issues/27) lets EDGEmat select it), with **Pack and Play**. The Desk is as before. 2026-11-13: the project did not open (the owner), so EDGEmat now opens it. In REDcode's Project view: the setup beside the game's as `..._<project>.mlsetup` (under `citizen_casual\legs\...\textures`), and the slim-fits `.mesh` under `player_equipment\legs` |
| 15 | **Pack and Play** (or Pack and Install), then look at V in the slim-fits in the game | The pants in the first line's color, with no other mod |
| 16 | Hover the Desk's title bar (the word DESK) › the **+** (Add the Desk to Project...) | A pick first: "The Desk has 2 variations of l1_012_pwa_pants__jeans_tight.mesh", listing both and **Skip this one** |
| 17 | Pick **..., blue** › **Add to Project** | "1 file written" (the setup, now blue; the mesh already points at it). The project's slim-fits shows blue in its 3D view |
| 18 | Give the project's own jeans another material, so they differ from the Desk's. The project must be open in REDcode (it is since step 14). (a) In EDGEmat, the **FIND** view (below Game Materials) › hover its header › the magnifier (**Find...**) › type `comfy rocker`, Enter. (b) Unfold the item **Comfy rocker aramid-weave slim-fits** whose grey text ends `Items.Pants_01_basic_01` (arrow ›), then **Feminine body**, then the mesh line `l1_012_pwa_pants__jeans_tight.mesh` ("look leather"). Find shows the game's lines here, not the project's; the new material still goes onto the project's copy, since the project has one. (c) Hover the material line under it, **leather** (grey text **multilayered · leather.mlsetup**, a stacked-sheets icon): a sparkle icon shows at its right end (**New Material Here...**; or right-click the line › **New Material Here...**). Click it. (d) A **New Material** tab opens; its "Where it goes" names the project's jeans. Under **1. The image**, the tab **From an image file** › **Choose an image...** › any photo on your PC (no key needed). (e) Under **3. The material**, a name such as `test photo`, then **Add to Project**: "Saved ... and put on ... mesh materials". (f) Back on the **DESK**: hover the first jeans line (not **..., blue**) › its new-file icon (**Add to Project...**). The question comes only when the look you gave a new material is the one edited on the Desk in step 7 (**leather**); a material on another look is no clash | Before the confirm, a question: "<project> already has its own l1_012_pwa_pants__jeans_tight.mesh from the Desk, with other materials", with **Replace with the Desk's** and **Keep the Project's** |
| 19 | Choose **Keep the Project's**, then **Add and Remove from the Desk** | "nothing new to write ... 1 mesh stayed on the Desk with its edits". The line is still on the Desk, still "edited on the Desk"; the project's slim-fits still wears the new material |
| 20 | Its new-file icon (Add to Project...) again › **Replace with the Desk's** › **Add to Project** | The mesh is written again and the log says the project's copy was replaced. The project's slim-fits wears the first line's color in its 3D view |
| 21 | REDcode's Project view: right-click the project's `.mesh` › **Open in EDGEmat** | It goes on the Desk as a new line marked **from <project>**. Close the project in REDcode and open another: the line still reads "from <project>" (it is still that project's file); rename or delete that project's folder and it reads "from <project>, not found" |
| 22 | Hover a line › the × icon (**Remove**; **Take Off the Desk** before 2026-11-22) | If the line has edits, it asks first: "Remove ... from the Desk?" with **Remove**. Then the line is removed; the other lines stay |
| 23 | Hover the Desk's title bar › **Clear the Desk...** › **Clear the Desk** | The Desk is empty. The project keeps its files. If a setup tab or 3D view of a Desk file is still open, Windows may keep that file a moment: then a note says EDGEmat deletes it when it next starts, and the Desk is empty all the same. 2026-11-13 (owner): an error, ENOTEMPTY on `desk\items`; fixed the same day, rerun |
| 24 | Optional, with Claude Code connected: ask "put the slim-fits on EDGEmat's Desk, then list the Desk" | `mat_desk` adds it with an id, and the Desk view shows it within a second or two |

### Microblends and worn looks

Added 2026-10-26, after the owner's in-game check of a leather recolor on the slim-fits: the color map drew the leather maroon (a denim layer the game hides through its lint microblend), and the Desk opened the **default** look, which no item wears. In the development host (F5), with REDcode. Take the slim-fits off the Desk first (hover its line › ×), so it comes on fresh.

| Step | Do | Expect |
|---|---|---|
| 1 | REDcode's icon in the activity bar › hover the **Game Assets** header › the funnel icon (**Filter Game Assets**; not the magnifier, whose pick list cannot be right-clicked) › type `l1_012_pwa`, Enter. In the tree, unfold down to `l1_012_pwa_pants__jeans_tight.mesh` and right-click it › **Open in EDGEmat** | The Desk opens with the mesh. The first time builds the item index (about ten seconds): the looks show at once, then again with marks. Its look **leather** is open (the one most items wear, 2), not **default** or **green** (1 item) |
| 2 | Read the looks' descriptions on the Desk | **leather**: "worn by 2 items" (the Comfy rocker and a test item). **default**, **disco**, **npc_mama_welles**: "no item". Close and open the Desk's mesh line again: the marks show at once |
| 3 | Under **leather**, click its material **leather** | The setup editor: the color map at the right is mostly the leather's red, with solid black piping and waistband; no maroon cast. Layer 5 (denim clean, "cool dark grey") shows under 1% of the texture |
| 4 | Hover the mesh line › the eye (**View in 3D**) | The pants mostly the leather's red with black piping, close to the game's color under its lighting. With REDcode 0.10.4 or later (REDcode #16), no seam on the lower left leg; with 0.10.3 or earlier, the seam is still there |
| 5 | In the setup editor, click layer 5 › **Microblend** › pick `default` | Within a second or two its share stays near 0 (its mask is under the default's threshold). Ctrl+Z puts lint back |
| 6 | EDGEmat's **Find** view: search `comfy rocker`, open the item and its body, right-click the slim-fits › **Add to Desk** | It opens on **leather** (the look it was found under), as before |
| 7 | Take the slim-fits off the Desk (×). In **Find**, the same search: hover the slim-fits mesh line | A **+** beside the eye and the copy button; its tooltip says **Add to Desk**. Click it: the same as step 6 |

### Which item: In the game

Added 2026-10-26 (owner's ask): after changing a mesh's material, which game item to give V to see it, with REDnode's Console (CET until 2026-11-13, when the owner dropped it). In the development host (F5), with REDcode and a project open. The slim-fits mesh again: its **leather** look is the Comfy rocker aramid-weave slim-fits, `Items.Pants_01_basic_01`, worn on the feminine body.

| Step | Do | Expect |
|---|---|---|
| 1 | Put the jeans on the Desk: EDGEmat's **FIND** view › the magnifier (**Find...**) › `comfy rocker` › unfold the item ending `Items.Pants_01_basic_01` › **Feminine body** › hover `l1_012_pwa_pants__jeans_tight.mesh` › its **+** (**Add to Desk**). (Or REDcode's **Game Assets** › the funnel (**Filter Game Assets**) › `l1_012_pwa` › right-click the `.mesh` › **Open in EDGEmat**: Game Assets knows file paths, not in-game names.) On the Desk, open the look **leather** and click its multilayered material | The setup editor opens. Under the header, **In the game**, folded (▸). Click it: first "Finding the items that wear ... (about ten seconds)" the first time, then **In the game (1)** and "Comfy rocker aramid-weave slim-fits", `addItem("Items.Pants_01_basic_01")`, "feminine body", and **Copy**. The note above them says REDnode's Console (F10 › the launcher › Console) |
| 2 | In the setup editor tab, near the top: below the title and the line "Select a layer to change it.", the heading **In the game (1)** (unfold it with its ▸ if it is folded). Its row reads the item's name, the command `addItem("Items.Pants_01_basic_01")`, "feminine body", and a **Copy** button at the row's right end. Click **Copy**, and paste in any text box (Notepad, or VS Code's search box). Then change a layer's color, and close and reopen the setup | The command, exactly as shown. The section stays open after the edit; a setup opened later starts folded again |
| 3 | On the Desk, hover the look **leather** | The tooltip ends with "Worn in the game by:" and the item with its id. Hover **default**: "No clothing item in the game wears this look" |
| 4 | Right-click the look **leather** › **Copy REDnode Command** (there is no Copy CET Command any more) | Copied straight away (one item); the status bar says so. On the mesh line itself: a pick of the items for every look |
| 5 | In Find, search `slim-fits`, right-click an item › **Copy REDnode Command** | That item's command, such as `addItem("Items.Pants_01_basic_01")` |
| 6 | Edit the leather look's color on the Desk, put it in the project (+), **Pack and Play**. In the game, press **F10**, open REDnode's launcher › **Console**, paste the command, Enter, and put the pants on V (a feminine V) | V gets the slim-fits, in the Desk's color |

### Open Mesh in EDGEmat

Added 2026-10-23: from a mesh in 3D to its materials in EDGEmat, and the 3D view drawing them again after a save. In the development host (F5), with REDcode, and a WolvenKit project holding a game `.mesh` under `source\archive` (REDcode's Asset Browser › right-click a mesh › Add to Project). The Comfy rocker slim-fits' `l1_012_pwa_pants__jeans_tight.mesh` is a good one: its leather material is multilayered.

| Step | Do | Expect |
|---|---|---|
| 1 | VS Code's Explorer: right-click the project's `.mesh` › **Open in EDGEmat** | Since 2026-10-25: EDGEmat's Desk opens with the mesh on it, "from <project>" (since 2026-10-26), its looks listed under it (was: the Find view). Since 2026-11-13: the open look's layered material also opens in the setup editor (on the jeans, **leather**), or its tab comes forward if already open; a look with several layered materials says in the status bar to click one on the Desk |
| 2 | Open a look (its arrow ›) › hover the material whose grey text says **multilayered · ...mlsetup** (a stacked-sheets icon) | Its setup and mask in the tooltip, each path whole, wrapping onto a second line where it is long (none cut off at the right edge); a click opens the setup editor. 2026-11-13: the paths were cut off (the owner); fixed and passed the same day |
| 3 | Open the mesh in REDcode (click it in REDcode's Project view), switch to its 3D view, keep the tab open | The mesh in 3D with EDGEmat's colors |
| 4 | In the setup editor from step 2, change a layer's color, then **Save to Project** › **As a new setup** (recommended) › accept the game path › keep the project's mesh ticked › Enter | Saved, and the project's mesh pointed at the new setup. Within a few seconds the 3D view from step 3 draws its materials again with the new color. Unverified: how REDcode's open tab takes its mesh file changing on disk (redraws, asks to reload, or keeps its copy). *In place of the game's setup* needs the Material Texture Override mod in the game; *At a game path you choose* changes no mesh, so the 3D view would not change |
| 5 | In Find, right-click a look's material › **New Material Here...**, make a material (or From an image file), **Add to Project** | Saved and put on the mesh; the 3D view draws again with the new material's color |
| 6 | In Find, right-click the mesh › **View in 3D** | REDcode's 3D view opens the project's copy, not the game's |
| 4b | With the 3D view and the setup editor both open: change a color without saving, then Ctrl+Z, then Ctrl+Y | The 3D view follows each within about a second: the new color, back, and again. Close the editor tab, **Don't Save**: the 3D view goes back to the saved setup |
| 7 | When REDcode has the button: in the 3D view of a mesh, pick a look, press **Open in EDGEmat** | As step 1, with the look on screen open, and its layered material's setup tab in front. 2026-11-13: the mesh went on the Desk, but no tab came forward, so it looked as if nothing happened (the owner); changed and passed the same day |

### Open Material in EDGEmat

Added 2026-10-21, when REDcode marked `.mlsetup` files in its Project view for EDGEmat (REDcode `docs/api.md`, "Menus in the Project view"). In the development host (F5), with a WolvenKit project open that holds a `.mlsetup` under `source\archive`:

| Step | Do | Expect |
|---|---|---|
| 1 | VS Code's Explorer (`Ctrl+Shift+E`): click the `.mlsetup` once | It opens straight in EDGEmat's setup editor, since EDGEmat is VS Code's default editor for `.mlsetup` files: layers in plain words, the Save to Project button in the tab's title bar |
| 2 | Right-click the same `.mlsetup` in the Explorer | **Open Material in EDGEmat...**, the menu's first item. Choose it: the setup editor's tab comes forward. The entry is for bringing a file back into EDGEmat after another editor opened it (step 3) |
| 3 | Open the same file in REDcode's editor: in the Explorer, right-click the `.mlsetup` › **Open With...** › in the list at the top of the window, **REDcode CR2W Editor**. A second tab opens with the file's raw fields. Right-click that tab's name in the tab bar | **Open Material in EDGEmat...** in the tab's menu. Choose it: EDGEmat's setup editor tab comes forward |
| 4 | With REDcode 0.10.3 or later: REDcode's Project view, right-click the `.mlsetup` | **Open Material in EDGEmat...**; it opens the setup editor |
| 5 | Right-click a `.mltemplate` under `source\archive` (in the Explorer) › **Open Material in EDGEmat...** | Its surface page, when the surface is in the library; else "not in the library" |
| 6 | Right-click a `.mesh`, then an `.xbm` (in the Explorer or REDcode's Project view) | The `.mesh`: **Open in EDGEmat** (it goes on the Desk), and no **Open Material in EDGEmat...**. The `.xbm`: no EDGEmat entry at all. 2026-11-13: reworded; the step predated Open in EDGEmat for meshes (2026-10-24) |

### Wardrobe Designer W0

Added 2026-10-30: the first build of Wardrobe Designer, a REDnode app in `apps/wardrobe-designer` (design, "Wardrobe Designer"). It reads and plans, and changes nothing. It checks W0's open rows: its window over the inventory screen, EDGEmat's core on REDnode's REDbridge, and REDagent's plan. Needs REDnode 0.45.0 or later, REDbridge, and REDagent with its key. Build it first: `npm run wardrobe:build` in the EDGEmat folder (Claude does this).

| Step | Do | Expect |
|---|---|---|
| 1 | In the game, **F10** › the **REDNODE** tab at the lower left › the gear at the right of the Theme row. With **Developer mode** on, under **Development folders**, paste `E:\Modding\Cyberpunk 2077\EDGEmat\apps` and press **Enter** | **Wardrobe Designer** starts. The Mod Manager asks for its two permissions, REDbridge (`bridge`) and REDagent (`agent`): allow both |
| 2 | Look at its window, at the left of the screen | The status line says to pick a piece of clothing. The slot buttons name what V wears, such as **Legs: V's Pants**; empty slots say "none" and can't be pressed. The log says "V (feminine body) wears N item(s)" and lists them |
| 3 | Open the inventory (**I**), with V in view. Press **F10** until the window takes input, and press the **Legs** button | The window shows over the inventory screen and takes the click. Within about 10 s the log lists the pants' mesh and its layers (black leather first), and **Plan** turns on |
| 4 | Click **How should it look?**, type `red leather`, press **Plan** | "Asking REDagent for a plan...", then the recipe in the log: the setup, the layers to change with their new colors, and notes, with the time and cost. The status says the plan is ready and not applied |
| 5 | Plan again with `yellow denim`, then `yellow with black polka dots` | Denim: a new surface on the leather layers, in yellow. Polka dots: the notes say patterns are not supported yet |
| 6 | Tell Claude it's done | Claude reads the app's log through REDnode and records the times and recipes |

**Last result, 2026-10-30: passed** (the owner, every step; the log read from `red4ext\logs\rednode-mods.log`, since the game was closed by then).

| Step | Result |
|---|---|
| 1 | Started before the permissions were allowed: "Allow Wardrobe Designer to use REDbridge in the Mod Manager first". Once allowed, REDnode restarted it and it read. The log said "REDbridge  from REDnode" with a blank where a version goes (REDnode's `kernel.bridge()` gives none); fixed in the next build |
| 2 | 6 items, read in 4.6 s with the item index (2,074 clothing items): the PTFE helmet, the Blouie Blue infovisor, the chest holster, the netrunning suit, V's Pants, V's Sneakers. Feminine body |
| 3 | V's Pants, look `_q001__start_w`: `l1_066_pwa_pants__rogue.mesh`, look default; its setup's 12 shown layers (black leather standard 60.5% first), in 2.1 s. `pants_stitches` is textured, not layered |
| 4 | `red leather`: 6.2 s, $0.059. Layer 0 `1a5c5f_null` (red, #cf3030, distance 0.017 on that leather) with roughness "glossy to satin" (a real preset of it); layer 1 (the holed leather) "red" in words |
| 5 | `yellow denim`: 4.4 s, $0.021. Layer 0 to `denim_clean_01_30` with `6c74fa_null` (light yellow on denim, #d5d53d); layer 4 (the small denim layer) the same. The holed leather (layer 1, 12.7%) stayed black leather. `yellow with black polka dots`: 3.0 s, $0.011. Layer 0 "yellow" in words; the notes say patterns are not supported yet |

Findings for W1: REDagent reached EDGEmat's tools in the game (both preset names are real and right, and the context had only the black ones). Recipes mix preset names and words, which is what `mat_edit`'s word form (`layerFromWords`) takes, so W1 can apply them as they come. The brief should say that a material word ("denim") means every layer of the old material (the holed leather was left), and the recipe should name the surface whenever it uses a preset name, since preset names belong to one surface.

### Wardrobe Designer W1

Added 2026-10-30: Wardrobe Designer 0.1.0 restyles what V wears (design, "Wardrobe Designer", W1). **Restyle** asks REDagent for a recipe, applies it with `mat_edit`'s checks into the app's work project, packs it as `WardrobeDesigner.archive` and swaps it into the game. **Restore** puts the game's look back. Same setup as W0: the development folder is in place and REDagent has its key. Claude builds it (`npm run wardrobe:build`); a running app restarts with the new build.

| Step | Do | Expect |
|---|---|---|
| 1 | Load a save, **F10**. If Wardrobe Designer did not restart by itself: the **REDNODE** tab › **Mod Manager** › Wardrobe Designer › **Restart** | The Mod Manager asks for its new permission, **archives** (swap archives into the game): allow it. The window shows **Restyle**, **Restore** and **Refresh**; there is no **Plan** button now |
| 2 | Open the inventory (**I**), with V in view. Press **F10** until the window takes input, then press **Legs: V's Pants** | The pants' layers in the log, as in W0 (black leather 60.5% first). **Restyle** turns on; **Restore** stays off |
| 3 | Click **How should it look?**, type `red leather`, press **Restyle** | In the log: the plan, "Saved 2 file(s)", "Packed 2 file(s)", then "Swapped in", and (with the inventory open and no Equipment-EX) "Refreshed it on the inventory's preview (Legs)". The pants turn red on the inventory's preview of V, about 20 s after pressing. The status says "Restyled in N s" with REDagent's notes. The **Legs** button now ends in \*, and **Restore** turns on |
| 4 | Type `make the leather glossier`, press **Restyle** | The log lists the layers as "(restyled)": the second restyle starts from the red one. The pants stay red, with more shine. "Saved 1 file(s)" (the mesh already points at the copy) |
| 5 | Type `yellow denim`, press **Restyle** | Both leather layers become yellow denim: layer 0 and layer 1 (the holed leather, which W0's plan left). The pants turn yellow in the preview |
| 6 | Close the inventory and look down at V's legs (or use Photo mode) | The same yellow denim pants on V in the world |
| 7 | Open the inventory again, press **Legs**, press **Restore** | "Restore V's Pants: removed 2 file(s)", "the archive holds the game's own 1 mesh(es)", then swapped in. The pants are black leather again on the preview; the \* is gone and **Restore** turns off |
| 8 | Restyle them `red leather` again. Quit to the desktop, start the game and load the save | The pants are still red (the archive stays in `archive\pc\mod`). The **Legs** button ends in \*, and **Restore** works as in step 7 |
| 9 | Tell Claude it's done | Claude reads the app's log and records the times, the recipes and what was swapped |

**First run, 2026-10-30: stopped at step 3** (the owner). Steps 1 and 2 passed. Step 3: the plan (3.5 s, $0.050: both leather layers red, `1a5c5f_null`, glossy), the save (2 files, 0.8 s), the pack (0.1 s) and the swap (0.5 s) all worked, but the pants stayed black on the preview until the owner took them off and put them back on; then they were red. The cause, read through REDnode's MCP tools: with the inventory open, V's own base-slot items read `empty_appearance_default`, so REDnode 0.48.1 refreshed nothing on V and, since it refreshes the preview only in those slots, nothing on the preview (`refreshed 0 worn items`, `refreshed 0 items`). Earlier swap tests ran with Equipment-EX's `OutfitSlots.*`, which keep their appearance. Filed as [REDnode #28](https://github.com/Edgemodders/REDnode/issues/28). The next build resets the restyled item on the preview itself when REDnode did not. Rerun from step 4.

**Second run, 2026-10-30: steps 4 to 6 passed** (the owner). With the inventory open, the app refreshed the preview itself ("Refreshed it on the inventory's preview (Legs)") for `darker red leather`, `blue leather` and `yellow denim` (both leather layers, as the brief now asks), 3 s plans at $0.01 to $0.05; then `red denim` after a restart, where REDnode 0.49.1's own refresh did V and the preview. The owner went on to the chest holster (`dark red chrome`, `glossy yellow plastic`: 3 materials, 6 files) and the sneakers (`blue denim`, `blue leather`, `blue cotton`, `blue`), each swapped and refreshed in 0.4 s. REDagent's daily limit for the app ($0.25) ran out at the holster; the owner raised it to $2.00 (REDagent › **Chats** › **Mods**). Found, and fixed in the next build: the app read too early after a load ("The game gave no equipment data for V"; it now tries again for up to 30 s), and three kinds of words skipped a layer change: "medium blue" (now read, with deep, soft, rich, neon and others), a finish a surface has no preset named for ("glossy" on denim or brushed steel: now the closest finish, said in notes) and a material word that fits several surfaces ("denim": now the game's plain one, `denim_clean_01_30`).

**Step 7, 2026-10-30: failed** (the owner). Restore took V's Pants' 2 files out and swapped the archive (6 files, "6 dropped"), with V and the preview refreshed, but the pants kept the restyled look; the sneakers' Restore the same. REDswap 1.0.0 clears the game's cached copies only of the files the new archive holds, so the pants' mesh, left out, stayed cached as the restyled one (`native/redswap/swap.cpp`, step 6; suspected in REDnode's H2a). Filed as [REDnode #29](https://github.com/Edgemodders/REDnode/issues/29). The app's Restore now always puts the game's own meshes, unchanged, into the archive in their place, so REDswap clears them. A game restart shows the game's look too. Rerun: restyle the pants, then step 7.

**Steps 7 and 8, 2026-10-30: passed** (the owner). Restyled and restored again with the fix: the pants and the sneakers went back to the game's look on the preview with no restart. After quitting to the desktop and loading the save, the restyles were still there and Restore worked. **Wardrobe Designer W1 passed.**

### Wardrobe Designer W2 patterns

Added 2026-10-31: W2's first slice (design, "Wardrobe Designer", step 6 (a)). Words that ask for a print or pattern get a `patterns` entry in REDagent's plan; the app gets the player's Gemini key through REDnode's shared keys, Gemini makes the pattern as a seamless texture, and it goes over the whole material REDagent picked, with the garment's own folds. Same setup as W1. Claude builds it (`npm run wardrobe:build`). Gemini's image models may need billing turned on for the key's Google project: an error from Gemini in the log says so.

| Step | Do | Expect |
|---|---|---|
| 1 | With the game closed, take `EDGEmat_Paint.archive` and `EDGEmat_PaintStyle.archive` out of `<game>\archive\pc\mod` (the paint check's pants replace the same mesh) | Only `WardrobeDesigner.archive` of these is left, if you restyled before |
| 2 | Make a Gemini key if you have none: aistudio.google.com › **Get API key** › **Create API key**. Keep it at hand; don't paste it in chat | A key starting `AIza` |
| 3 | Start the game, load a save, **F10**. If Wardrobe Designer did not restart with the new build: the **REDNODE** tab › **Mod Manager** › Wardrobe Designer › **Restart** | The window as in W1 |
| 4 | Open the inventory (**I**). Press **F10** until the window takes input, press **Legs: V's Pants**. If it has a \*, press **Restore** first | The pants' layers in the log |
| 5 | In **How should it look?**, type `yellow with large black polka dots`, press **Restyle** | The log shows the plan with a line `...: the pattern "...", repeat N`. The first time, **REDnode's Key request window** opens over the game, naming Wardrobe Designer and Google Gemini: paste the key and press **Allow** (with a key already saved in REDnode's Keys, only **Allow**). Then "Gemini (...) made ... in N s", "Saved 8 file(s)", "Packed", "Swapped in"; the pants on the inventory's preview turn yellow with black dots on **both** legs, folds and stitching kept. About 20 to 40 s in all |
| 6 | Type `make the dots bigger`, press **Restyle** | A new pattern with a smaller repeat; the log says "the pattern before it was removed". Bigger dots on the preview |
| 7 | Close the inventory, look at V's legs in the world (photo mode: front, back and each side). Screenshots | The dots follow the pants; they break at seams (expected: a tiled texture breaks at UV island borders). Note anything stretched, smeared or upside down |
| 8 | Open the inventory, **Legs**, type `red leather`, press **Restyle** | The log says "the pattern came off ... its layers show again"; the pants are red leather |
| 9 | Press **Restore** | The game's look, as in W1 step 7 |
| 10 | Tell Claude it's done | Claude reads the app's log: Gemini's model and times, the repeats REDagent chose |

**First run, 2026-10-31** (the owner, dev PC; read from the app's log): "It worked great". Step 5: REDagent planned the pattern "bright yellow with large black polka dots", repeat 3, satin (4.4 s, $0.051); REDnode's Key request window took the Gemini key; Gemini (`gemini-3.1-flash-lite-image`, the newest the key lists) made it in 2.9 s; 8 files saved in 22 s (the texture imports), packed (13 files, 8.5 MB), swapped in 0.6 s with V and the preview refreshed. Step 6, `make the dots bigger`: bigger dots (repeat 2), but **the pants turned red**. REDagent had been told the pants wore *a* pattern, not which: it saw the layers under it (red leather, from an earlier W1 restyle the owner had not restored) and guessed "red leather with large black polka dots" (its note: "I guessed the red and black colors"). **Fixed:** the look now carries the pattern as it was made (`wears`: words, repeat and shine, from the record beside it), the log shows it, and the brief says the listed layers are hidden under it and a change starts from its words, changing only what is asked. Checked outside the game: after a pattern, the look reads `wears {"words":"yellow with large black polka dots","repeat":4,"shine":"matte"}`. Then Restore (16 files out, the game's mesh back). Steps 7 (the world look) and 8 (`red leather` taking the pattern off) not run yet. Rerun from step 4.

**Rerun from step 4, 2026-11-01** (the owner, dev PC, the development folder; read from the app's log): **passed**, "It all worked". Step 5: REDagent planned "bright yellow with large black polka dots", repeat 3, satin (3.0 s, $0.050); Gemini made it in 3.1 s; 8 files saved in 14.4 s. Step 6, `make the dots bigger`: the same words, repeat 2, "with the same yellow and black colors" (2.9 s, $0.012): the fix holds. Gemini's first answer had no image (it stopped with `IMAGE_RECITATION`, its check against reciting a known picture) and the app skipped the pattern with that reason; pressing Restyle again made it in 2.7 s, saved in 9.6 s, packed (15 files, 9.1 MB), swapped in 0.4 s. Step 7, two photo-mode shots, front and back: the dots follow the pants, right way up, with the garment's folds; dots cut at seams as expected. **Faded dots** near the tile edges (upper thighs, seat): EDGEmat's `makeSeamless` cross-fades each edge with a copy shifted by half, so where both copies show, dots from each show at part strength. A picture with sharp shapes shows it; a texture like leather hides it. Step 8, `red leather`: "the pattern came off ... its layers show again", six layers red (3.1 s, $0.013). Step 9, Restore: 12 files out, the game's mesh back.

**Outside the game, 2026-10-31** (Claude, no Gemini key on the dev PC, so a stand-in image for Gemini's; the rest as the app runs it): V's Pants, feminine, into a scratch project. The plan's pattern and a layer change on the same material: the layer change skipped ("the pattern replaces its layers"). A swatch of dots at repeat 4: 8 files (the textures, two `.mi`, the mesh), 6.5 s; the mesh's material on metal_base with the pants' own normal map (`l1_001_wa_pants__rogue_n01.xbm`). A tartan over it at repeat 3: the dots' files removed, the folds still the pants' own, 5.4 s. Then plain `red` on layer 0: the pattern came off, the mesh back on `multilayered.mt` with the restyled setup, red leather, the tartan's files removed: 2 files packed. Typecheck of every workspace clean.

### Wardrobe Designer W2 pattern fixes

Added 2026-11-01, from the W2 run's findings. Three changes: a picture that already tiles is used as it is (its edges were always blended, which faded copies of the dots into each other near the edges); "make the dots bigger" keeps the picture and changes only the repeat, with no new image; and Gemini is asked once more when it sends no image (`IMAGE_RECITATION`). The same setup as W2: the development folder, REDagent's key and the Gemini key. Claude builds it (`npm run wardrobe:build`).

| Step | Do | Expect |
|---|---|---|
| 1 | Start the game, load a save, **F10**. If Wardrobe Designer did not restart with the new build: the **REDNODE** tab › **Mod Manager** › Wardrobe Designer › **Restart** | The window as in W1 |
| 2 | Open the inventory (**I**). Press **F10** until the window takes input, press **Legs**. If it has a \*, press **Restore** first | The pants' layers in the log |
| 3 | Type `yellow with large black polka dots`, press **Restyle** | Yellow pants with black dots, as in W2. The log has "Gemini (...) made" and, only when Gemini's picture did not tile, "the picture did not tile across (or down), so its edges were blended that way" |
| 4 | Type `make the dots bigger`, press **Restyle** | Bigger dots in the same arrangement, still yellow, within a few seconds. The log says "the same picture as before, now repeat N; the image service was not asked", with no "Gemini (...) made" line |
| 5 | Type `make it glossy`, press **Restyle** | The same dots, shinier. The log: "the same picture as before, now glossy" |
| 6 | Close the inventory, look at V's legs in photo mode (front and back). Screenshots | Without the "did not tile" line in step 3: no faded dots. With it: faded dots only near the edges in that direction |
| 7 | Press **Restore** in the inventory, and tell Claude | The game's look. Claude reads the log |

**Result, 2026-11-02: passed** (owner, in the game; Claude read the log and the photo-mode shots). V's Pants, feminine. Step 3: REDagent's pattern "bright yellow with large black polka dots", repeat 3, satin; one Gemini picture (gemini-3.1-flash-lite-image, 5.7 s), "did not tile down, so its edges were blended that way". Step 4: repeat 2, "the same picture as before, now repeat 2; the image service was not asked". Step 5: glossy, the same line. Step 7: Restore put the game's mesh back. The shots: glossy yellow, sharp black dots, and a few faded dots in horizontal bands on both legs, where the tile's top and bottom edges meet: the blend down, as expected for this picture.

### Wardrobe Designer patterns with GPT Image

Added 2026-11-02 (owner): patterns and Reshape's pictures use one image service, OpenAI's GPT Image, so a player needs fewer keys; a button switches patterns to Gemini. The app's manifest now lists `keys:openai` beside `keys:gemini`. The development folder, as in W2; Claude builds it (`npm run wardrobe:build`).

| Step | Do | Expect |
|---|---|---|
| 1 | Start the game, load a save, **F10**. **REDNODE** tab › **Mod Manager** › Wardrobe Designer: allow its new permission (your OpenAI key) if it shows one, then **Restart** | The window has a new button under Restyle: **Patterns: GPT Image** |
| 2 | Open the inventory (**I**), **F10** until the window takes input, press **Legs**; if it has a \*, press **Restore** first | |
| 3 | Type `yellow with large black polka dots`, press **Restyle** | If the app is not allowed your OpenAI key yet, REDnode's **Key request** window asks: **Allow** (the key is saved already). Then yellow pants with large, sharp black dots. The log says "GPT Image (gpt-image-2.5-...) made ..." |
| 4 | Press **Patterns: GPT Image** | It reads **Patterns: Gemini**; the log says patterns are now made with Gemini |
| 5 | Close the window and **Restart** the app (Mod Manager) | The button still reads **Patterns: Gemini** (kept in `settings.json` in the app's data folder) |
| 6 | Press it again | **Patterns: GPT Image** |
| 7 | Photo mode, front and back; then **Restore**, and tell Claude | Screenshots; Claude reads the log |

**Result, 2026-11-02: passed** (owner, in the game; Claude read the log and two photo-mode shots). Step 3: REDnode's Key request window asked for the OpenAI key and the owner allowed it; GPT Image (`gpt-image-2.5-sunburst-2026-09-08`) made the pattern in 10 s; it tiled both ways, so nothing was blended, and the shots show sharp, even dots front and back with no faded ones (owner: "much better than Gemini"). Step 4: the button switched to Gemini and back. Step 5: the app was restarted with GPT Image chosen (the default too), so reading a saved Gemini choice after a restart was not seen; `settings.json` in the app's data folder (`%APPDATA%\@rednode\overlay\packages\wardrobe-designer`) holds the last choice. Step 7: Restore put the game's pants back. Saving the 8 files took 30.7 s.

### Wardrobe Designer Reshape and keys

Added 2026-11-02: W3's first version in the app, with the keys (owner: the missing keys asked for first, as the window's first view, not a separate window), and what V wears read from the slots on V's body, Equipment-EX's included (owner: with Equipment-EX the base slots are hidden). Reshape runs EDGEmat's core (`reshape.ts`) in the app; the manifest asks `keys:tripo` too (now `keys:openai`, `keys:tripo`, `keys:gemini`). The pictures show in the window with REDnode 0.55.0 or later (`ui.image`, [REDnode #37](https://github.com/Edgemodders/REDnode/issues/37); the dev PC has 0.55.1): as it is on the left, changed on the right, a click opens one larger. With an older REDnode the Reshape line gives each picture's path instead. The development folder; Claude builds it (`npm run wardrobe:build`). Costs: one GPT Image change (a few tens of US cents) and one Make it (about 60 Tripo credits).

| Step | Do | Expect |
|---|---|---|
| 1 | With the game closed, make sure `EDGEmat_ReshapeCheck.archive` and `EDGEmat_GlowCheck.archive` are not in `<game>\archive\pc\mod` (their hats would win over the app's). Start the game, load a save, **F10** › **REDNODE** tab › **Mod Manager** › Wardrobe Designer: allow its new permission (your Tripo key), then **Restart** | While the app is not allowed a key yet, its window opens on **Wardrobe Designer: your keys** (in the window's usual place at the left): OpenAI and Tripo, each **Ready** or **Needed**, with **Set...** on a needed one and **Continue without them** at the bottom |
| 2 | Only if the window opened on **your keys**: on each **Needed** line press **Set...**: REDnode's Key request window asks; **Allow** (the keys are saved already). If both keys were allowed before (as after this step once), there are no Needed lines: the window opens on the main view, so check the main view and go on to step 3 | The line turns **Ready**. When both are, the window changes to the main view by itself, in the same place: **Patterns: GPT Image**, the refresh and key icons in the title bar, and a **Reshape** part with **Change its shape** and **Reshape**, **Change**, **Back**, **Make it** |
| 3 | Wait for "V (... body) wears N item(s)" in the app's log (the scrolling list at the bottom of the window, under the Reshape buttons), followed by one line per item. The line's end depends on Equipment-EX's outfit: **outfit off** (or Equipment-EX not installed), nothing more, and the items are the base slots'; **outfit on**, "in Equipment-EX's outfit (the base slots it hides left out)", and the items are the outfit's only (take one off in Equipment-EX's wardrobe, and within a few seconds its entry goes). Either way: the **Clothing** dropdown, under the status line, has one entry for each piece V visibly wears, named by its slot (**Head: ...**, **Outer torso: ...**). Put on the **Cowboy hat with hardened-leather band** (REDnode's Console: `addItem("Items.Hat_02_basic_01")` if it is gone; through Equipment-EX with the outfit on, else in the inventory), open the inventory (**I**), **F10** until the window takes input, open **Clothing** and pick the hat. If it has a \*, press **Restore** first | The dropdown's entries match the log's item lines. The hat's entry appears within a few seconds of putting it on; the log lists the hat's materials |
| 4 | Press **Reshape** | In a few seconds: "Cowboy hat with hardened-leather band, as it is ... Make it puts it on V (about 60 Tripo credits)". Both pictures show the hat from four sides (front and left above, back and right below), on a dark background like the window's |
| 5 | Type `make the brim twice as wide` in **Change its shape**, press **Change** | About half a minute; the line says "changed: "make the brim twice as wide"" and the right picture shows the wider brim, one brim only. Click it: the window shows it larger, with **Back**; press **Back** |
| 6 | Press **Make it** | It turns red: "Sure? About 60 Tripo credits", and the status line says to press again. Wait 10 s without pressing: it goes back to **Make it** |
| 7 | Press **Make it** twice | The status counts Tripo's progress ("making the model: 40%...", then "bringing it to the game's size"), then "Fitting it on V", "Packing and swapping it in", "Made and put on V in ...". About 4 to 5 minutes. V and the inventory's preview wear the wide-brimmed hat; **Head** has a \* |
| 8 | Close the inventory, photo mode: front, side, back. Screenshots | The hat as in the Reshape check: one wide brim, on the head, the badge in front |
| 9 | Inventory, **Head**, **Restore** | The game's hat again |
| 10 | In **Clothing**, pick the pants (**Legs ...: ...**), then press **Reshape** | The pants drawn; the line says it can be changed in pictures but not made yet ("it moves with 31 bones..."); **Make it** stays off |
| 11 | Press the key icon in the title bar | The window changes to **your keys**, both **Ready**, and **Continue** goes back to the main view, in the same place |
| 12 | Close the window with its close button, then load a save (the app reads V again after a load) | It stays closed. Open it again from REDnode's launcher (**Wardrobe Designer**): it shows the main view. Then tell Claude, who reads the log |

### Wardrobe Designer: the Clothing dropdown

Added 2026-11-27 (owner): with Equipment-EX, V can wear a dozen pieces or more, so the window's item buttons (three to a row) became one **Clothing** dropdown (REDnode 0.68.0's `ui.select`), and the app needs REDnode 0.68.0 or later. Each entry is a piece V visibly wears, "<slot>: <item>", with \* for one restyled; a piece not in EDGEmat's item index is listed greyed. After **Refresh**, the piece picked stays picked while V still wears it in the same slot; if not, nothing is picked. Equipment-EX: the app asks the base slots and its 54 outfit slots (the same names as Equipment-EX 1.3.3's `OutfitSlots()`, checked 2026-11-27) and, with its outfit on, only the outfit's. REDnode's log already shows them read (2026-11-27, 6 items, Glasses, Torso middle, Legs middle and Body under among them); this test checks it in the window. The dev PC: REDnode 0.76.2, Equipment-EX 1.3.3, the development folder `E:\Modding\Cyberpunk 2077\EDGEmat\apps` (Claude built it). Cost: one REDagent plan (a few US cents) in step 6.

| Step | Do | Expect |
|---|---|---|
| 1 | Start the game and load a save (or, with the game running: **F10** › **REDNODE** tab › **Mod Manager** › **Wardrobe Designer** › **Restart**). Equipment-EX's outfit on, with V wearing several pieces | The window opens on its main view. Under the status line, a **Clothing** dropdown where the item buttons were, saying "Pick a piece of clothing V wears (N)". The log (at the bottom) says "V (... body) wears N item(s), in Equipment-EX's outfit (the base slots it hides left out)" and one line per piece |
| 2 | Open the inventory (**I**), **F10** until the window takes input, click **Clothing** | The list opens below it: one entry per log line, in the same order, such as **Head: Cowboy hat with hardened-leather band \***, **Glasses: ...**, **Torso middle: ... \***, **Legs middle: Comfy rocker aramid-weave slim-fits**, **Feet: V's Sneakers**, **Body under: ...**. Equipment-EX's own slot names show (Glasses, Torso middle...) |
| 3 | Pick **Legs middle: Comfy rocker aramid-weave slim-fits** (or the pants V wears) | The dropdown shows it. The line under it says the item; the log lists its materials. **Restyle** turns on once you type, **Reshape** is on |
| 4 | In Equipment-EX's wardrobe, put two more pieces on V in slots it has free (such as a jacket over the netrunning suit, and a necklace or gloves). Back in the inventory, press **Refresh** | The log says N+2 item(s); **Clothing** lists the two new pieces in their Equipment-EX slots (such as **Torso outer**, **Necklace short**, **Hands**). The pants stay picked |
| 5 | In Equipment-EX's wardrobe, take the pants off. Press **Refresh** | The pants' entry is gone. **Clothing** says "Pick a piece of clothing V wears (N)" again, the line under it says "Pick a piece of clothing V wears.", and **Restyle**, **Restore** and **Reshape** are off |
| 6 | Pick **Feet: V's Sneakers** (or another piece without \*). Type `red` in **How should it look?** and press **Restyle**. While it runs, try to open **Clothing** | While it runs, **Clothing** is greyed and does not open. Then "Restyled in N s"; V's sneakers turn red, and their entry ends in \* |
| 7 | Press **Restore** | The sneakers are the game's again, and the \* is gone from their entry |
| 8 | Switch Equipment-EX's outfit off (V in the game's own equipment). Press **Refresh** | The log line ends without Equipment-EX's words; **Clothing** lists the base slots' pieces (**Head**, **Outer torso**, **Inner torso**, **Legs**, **Feet**...) |
| 9 | Tell Claude; Claude reads the log | |

### Wardrobe Designer: window fixes

Added 2026-11-27 (owner: fix the Reshape test's other faults). The faults the Reshape test of 2026-11-16 found, and what changed:

| Fault | Change |
|---|---|
| The window runs off the bottom of the screen | 820 px tall, was 900, so it starts at its anchor again (a saved place is kept only for the same size). **Refresh** and **Keys** moved to the title bar as icons, and the log fills what is left of the window, at least 160 px |
| The item list does not follow V's clothes until Refresh | Every 4 s, while the main view shows and nothing runs, the app reads V's slots quietly and reads what V wears again when an item came, went or moved; the log says "V's clothes changed" |
| After a Refresh the picked item stays the old one | The Clothing dropdown's change: the pick stays only while V still wears it in the same slot |
| Clicking a picture opened no larger window | Cause not found. A click now shows the picture larger in the main window itself (its content swapped in place, REDnode 0.57.0), with **Back** |
| Equipment-EX's outfit panel shows through the window | Most likely the window's empty lower part: a window's unused space is see-through in REDnode. The log now fills the window to its bottom edge. REDnode's windows are 90 % opaque in every theme, so something bright right behind can still show faintly; if that is what shows, it is REDnode's to change |
| The pictures are dark | The bake (M5), passed 2026-11-18, draws them; the app has had it since its build on 2026-11-27 |
| **Back** after **Make it** leaves the made piece on V (owner, 2026-11-27, the Arasaka cap) | Each **Make it** keeps copies of the files it writes over (in the reshape's work folder, `before-make-<time>`) and is recorded in `restyles.json` (`made`). **Back** on the change Make it put on V takes it off V too: the files as they were before, the game's own mesh where there was none, packed and swapped in. A restyle or **Restore** of the item forgets them (a restyle builds on the made shape) |
| Nothing shows the app is still working during a long Restyle or Reshape (owner, 2026-11-27) | A progress bar under the status line while the app works (REDnode's `ui.progress`): it slides while a step's length is not known, fills with Tripo's percentage, and its label counts the time each second and says what the step usually takes (measured from the log: REDagent's plan a few seconds, a pattern about 15 s, GPT Image's change about half a minute, each Tripo task about 2 minutes) |
| The app's key (F11) showed the closed picture window again (owner, 2026-11-27) | REDnode's documented behavior: an app's key shows the Node mod's windows the player closed. The picture now shows in the main window, so the app has one window |
| After the window was closed and shown again with F11, **Clothing** kept a hat and a chest holster V no longer wore and missed the bomber V put on (owner, 2026-11-28; Claude found the game's slots right, the Rocker's Heart crystaljock bomber in Torso outer) | The app forgot its window when the player closed it, so its watch of V's clothes stopped for good; F11 shows the same window again without telling the app. It now keeps the window, and the watch goes on once the window shows again. A **Refresh the list** button under **Clothing** too (the owner did not find the title bar's icon). Checked after a restart of the app the same day: the list read the bomber, no hat, no holster |

Built 2026-11-27 after "Wardrobe Designer: the Clothing dropdown", so as not to change the app during that test; built into the app the same day, at 14:36, once that test had passed. Needs a hat or helmet V wears for steps 5 and 6 (one GPT Image change, a few tens of US cents) and for step 8 (one **Make it**, about 60 Tripo credits).

**Who runs what** (2026-12-30, corrected the same evening): REDnode refuses every script press in a window whose app may use API keys ("only the player may change it, in any test session"), so a script can only look: steps 1 to 3. The rest is the owner's, made shorter in [Wardrobe Designer: the owner's sitting](#wardrobe-designer-the-owners-sitting).

| Run | Result |
|---|---|
| 2026-12-30, EDGEweb by script, REDnode 0.107.0, the app's build of 2026-11-28 | **Step 1: one fault.** The window is whole on the screen, with its icons and the three buttons in one row, but the log was cut off: about four lines, and the window had a scroll bar, since **Refresh the list** had made its content taller than the window. Fixed the same evening (no empty picture boxes, smaller pictures, no line that repeats another); to look at again. Restart leaves a window the player had closed closed: press F11. **Step 2 passed**: the lower part is solid; faintly through the whole window shows REDnode's 90 % opacity. **Step 3 passed**: the hat off through Equipment-EX at 20:29:10, the log at 20:29:11, 5 pieces; on again at 20:29:19, 6 pieces at 20:29:20 (the log read by Claude). Nothing saved, nothing spent |

| Step | Do | Expect |
|---|---|---|
| 1 | **F10** › **REDNODE** tab › **Mod Manager** › **Wardrobe Designer** › **Restart**. Open the inventory (**I**) | The window opens at the left, all of it on the screen: its title bar with a refresh icon and a key icon at the right, **Clothing**, **How should it look?**, **Restyle**, **Restore**, **Patterns: GPT Image** in one row, the **Reshape** part, and the log down to the window's bottom edge |
| 2 | Look at the window over Equipment-EX's outfit panel (drag the window over it if they do not overlap) | Nothing of the panel shows through the window's lower part. If something still shows faintly through the whole window, say where |
| 3 | Take a piece off in Equipment-EX's wardrobe (or the inventory), then wait about 5 s without pressing anything | The log says "V's clothes changed: reading what V wears again", and **Clothing** loses that piece. Put it back on: it comes back within about 5 s |
| 4 | Press the refresh icon in the title bar | The log says "V (... body) wears N item(s)" at once |
| 5 | Pick the hat in **Clothing**, press **Reshape**, then click the left picture | The pictures are light, the hat in its own colors. The window shows the picture larger, "As it is. Front and left side above...", with **Back**; the title bar has no icons. Press **Back**: the main view again, as it was |
| 6 | Type `make the brim twice as wide` in **Change its shape**, press **Change**, and watch the window while it works. Then click the right picture | While it works: a bar under the status line slides back and forth, and its label counts up each second, "Working: 12 s so far; this step usually takes about half a minute". It goes when the change is done, and the typed words stay in their box. Then the window shows the changed picture larger, "Changed: "make the brim twice as wide"". Click it: the main view again |
| 7 | Press the key icon in the title bar, then **Continue** | **your keys**, then the main view again, in the same place |
| 8 | With the brim change from step 6 on the right picture, press **Make it** twice. When it says "Made and put on V", look at V in the inventory's preview, then press **Back** (the one in the Reshape row) | While Make it works, the bar fills with Tripo's percentage (the number at its right), twice: making the model, then bringing it to the game's size; the label keeps counting, past 4 minutes in all. After **Make it**: V wears the wide brim, and the status says "Back takes this change off V again". After **Back**: "Taking "make the brim twice as wide" off V...", then "taken off V in N s"; V and the preview wear the hat as it was before Make it, the right picture is the hat as it is, and the hat's **Clothing** entry has no \* (unless it was restyled before) |
| 9 | Press the app's own key (F11) twice: once to hide the app, once to show it | Only the main window comes back, no other window |
| 10 | Close the window with the **✕** at the right of its title bar. In the inventory, take the hat off V (or put another jacket on). Press **F11** to show the window again, then wait about 5 s without pressing anything | The window shows again, and within about 5 s the log says "V's clothes changed: reading what V wears again" and **Clothing** follows: the hat gone (or the new jacket listed) |
| 11 | Press **Refresh the list**, the button under **Clothing** | The log says "V (... body) wears N item(s)" at once |
| 12 | Tell Claude; Claude reads the log | |

### Normal check

Added 2026-11-15 ([EDGEmat #11](https://github.com/Edgemodders/EDGEmat/issues/11), from EDGEfab): which way the game reads a normal map's green (its bumps), settled in the game before EDGEmat changes its defaults. EDGEmat's `normalMap()` (the bumps of every material made from words or a photo, Wardrobe Designer's patterns included) makes green point up the image; EDGEfab found evidence the game reads it pointing down (DirectX), and flips `materialsFromModel`'s maps itself. `npm run normal-check` puts one test material on the **Comfy rocker aramid-weave slim-fits**' **leather** look, both bodies: rows of round raised dots. **Red rows** are encoded as EDGEmat does today (green up), **blue rows** the other way (green down), both through EDGEmat's own import. A white arrow in each repeat's corner points "up the image". Under a light, the dots of the right encoding look **raised**: bright on the side toward the light, shadowed on the far side. The wrong ones look like **dents**. No key or credits needed. Run it with the game closed, before or after the Reshape test; it changes only these jeans.

| Step | Do | Expect |
|---|---|---|
| 1 | Claude ran it on the dev PC on 2026-11-15 (to run it again: in a terminal in `extensions\edgemat`, `npm run build`, then `npm run normal-check -- "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_NormalCheck"`) | "ok" for both meshes' **leather**, then "packed 5 files" and the archive's path |
| 2 | With the game closed, copy `EDGEmat_NormalCheck.archive` from `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_NormalCheck\packed\archive\pc\mod` into `<game>\archive\pc\mod` | |
| 3 | Start the game, load a save. **F10** › REDnode's launcher › **Console**: `addItem("Items.Pants_01_basic_01")`. Close the Console (**F10** until the game takes input again), open the inventory (**I**), and put the **Comfy rocker aramid-weave slim-fits** on V | V wears red-and-blue striped pants with rows of dots, and a white arrow here and there |
| 4 | Find light from straight above: outside around midday (skip time to 12:00 if needed), or under a ceiling lamp indoors. Stand V so the front of the legs faces you | |
| 5 | Find a white arrow on the pants and note which way it points on V: up toward the waist, down toward the feet, or sideways | |
| 6 | Look closely at the dots in a red row and in a blue row next to it. Photo mode, close up on the legs, front and side. Screenshots, with an arrow in the shot if you can | In one color the dots look **raised**: lit on the side toward the light (the top, with light from above), shadowed on the other. In the other color they look like **dents**: lit on the far side. If both colors look the same, the arrows point sideways: move so the light comes from the side the arrows point to, and look again |
| 7 | Tell Claude: which color's dots look raised, which way the arrows point, and where the light came from; share the screenshots. Judge by the dots in the fullest light: on the curving sides some can read either way | Claude reads them, settles the convention, and fixes the defaults (`normalMap`'s `greenUp`, `materialsFromModel`'s `flipNormalGreen`) if the blue rows are the raised ones |
| 8 | With the game closed, delete `EDGEmat_NormalCheck.archive` from `<game>\archive\pc\mod` | The jeans are the game's again |

### The bake: color

Added 2026-11-16: the first part of the bake (M5, started early; design, "Phases"), core `bake.ts`. A layered material's color as the game draws it: each layer's surface texture, tiled, under its color preset, mixed through the masks and microblends in linear light. Presets are read as linear and a surface texture as detail around a neutral middle (color = preset × 2 × texture): hypotheses, which this test checks against the game. View in 3D, the setup editor's live 3D view and Reshape's pictures all use it; the setup editor's own color map stays flat (it shows where each layer goes). Smoke checks it outside VS Code ("the bake's color"). Needs REDcode, as [View in 3D](#view-in-3d).

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**).
2. In the development host, open EDGEmat's activity bar container, expand **FIND** below Game Materials, press **Find...** (the magnifier at the top of the Find view) and type `cowboy hat`.
3. Expand **Cowboy hat with hardened-leather band**, then **Feminine body**. Under it is the mesh row `h1_021_pwa_hat__cowboy_sheriff.mesh`.

| # | Do | Expect |
|---|---|---|
| 1 | Hover the mesh row, click its **eye** (View in 3D). In the 3D view's toolbar pick the look named in the status bar (**white**) | A light grey felt hat, close to near-white, with a black band: as on V in your screenshot from the Reshape test (2026-11-16), not the mid-grey of before. The felt shows a fine grain. Note anything that differs: specks, patches, the band's color |
| 2 | Compare closely with the game: put the hat on V (REDnode's Console: `addItem("Items.Hat_02_basic_01")`), inventory (**I**), a screenshot of the preview | Tell Claude which parts match and which do not. Known open: black specks and peach patches on the felt (microblend contrast, not yet used), a blurry tan patch at the front left of the brim |
| 3 | Find `comfy rocker`, expand **Comfy rocker aramid-weave slim-fits**, **Feminine body**, the eye on its mesh row, look **leather** | Black leather, dark grey in the 3D view (no shine yet, so it reads lighter than glossy black in the game). Before, near pure black and flat |
| 4 | Find `sunny ammo`, the eye on `s1_055_pwa_shoe__converse.mesh`, look **red_yellow_graphic** | The sneaker's colors as before (black sole, red trim, orange-brown upper) but lighter and with fabric grain. Compare with the game if you have it on hand |

### Zoom on the setup map

Added 2026-11-18 (owner: a modder should be able to look closely at the map). The setup editor's map zooms and moves: scroll over it, drag it, or the small **+**, **−** and **Fit** buttons at its top right. A click without a drag still selects the layer there. The map is 512 pixels square, so past 4× its pixels show (drawn sharp-edged from 4×).

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**).
2. In the development host, EDGEmat's activity bar container, **FIND**, press **Find...** (the magnifier at the top of the Find view), type `cowboy hat`. Expand **Cowboy hat with hardened-leather band**, **Feminine body**, `h1_021_pwa_hat__cowboy_sheriff.mesh` and its look, then click its material line with the layers icon. The setup editor opens, with the map on the left.

| # | Do | Expect |
|---|---|---|
| 1 | Hover the map | **+**, **−**, **Fit** and **1×** at its top right |
| 2 | Scroll up over the band (the dark area) | The map zooms in on the point under the pointer, not on its middle; the label counts up (1.3×, 1.6×...). At 4× and over, the pixels show as sharp squares. It stops at 16× |
| 3 | Drag the map | It moves with the pointer (a hand cursor); it stops at the map's edges, so no empty space shows |
| 4 | Click a spot without dragging | The layer there is selected in the list, as at 1×, and the map shows **Selected layer** lit, still zoomed |
| 5 | **All layers** below the map, then **Selected layer** again | The zoom stays |
| 6 | **−** twice, then **+**, then **Fit** | Out by half, in by twice, then the whole map at 1× |
| 7 | Scroll down over the map | Zooms out; it stops at 1× |

### Bumps the right way round

Added 2026-11-18: the fix to New Material's bumps (Unreleased, Fixed; EDGEmat #11), end to end, as a modder makes one. The Normal check settled which way the game reads green; this checks that a material made in EDGEmat now comes out raised. No AI key: it uses a test image Claude made, `E:\Modding\Cyberpunk 2077\Projects\bump-studs.png` (grey with a 4 × 4 grid of soft round studs; bright is read as raised). The studs are lighter than the grey, so judge by their rims, not their middles.

It checks a second thing since its first run: bumps on a garment. A garment's material has its own normal map, which draws its folds and seams; New Material kept it and dropped Bumps, so the first run showed white dots and no bumps. Since 2026-11-18 the bumps, repeated as the color is, are laid over the folds in one normal map (`bump_studs_x6_l1_012_wa_pants__jeans_tight_n01.xbm`).

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**). In the development host: **REDcode: New Project** (Ctrl+Shift+P), named `EDGEmat_Bumps`, in `E:\Modding\Cyberpunk 2077\Projects` (or open the one made before: step 3 writes over it).

| # | Do | Expect |
|---|---|---|
| 1 | EDGEmat's activity bar container › **FIND** › **Find...** (the magnifier) › `comfy rocker`. Expand **Comfy rocker aramid-weave slim-fits**, **Feminine body**, `l1_012_pwa_pants__jeans_tight.mesh` and its look. Right-click the material **leather** › **New Material Here...** | The New Material tab, titled "New Material: leather", naming leather on both bodies' meshes |
| 2 | **1. The image** › **From an image file** › **Choose an image...** › `E:\Modding\Cyberpunk 2077\Projects\bump-studs.png` | A take: the grey with the studs |
| 3 | **3. The material**: name `bump studs`, **Repeat** 6, **Bumps** Strong, **Shine** any. **Add to Project** | "Saved bump_studs into EDGEmat_Bumps and put on 2 mesh materials." |
| 4 | Close the game if it runs. REDcode's Project view: **Pack and Install** | Installed: `EDGEmat_Bumps.archive` in the game's `archive\pc\mod` |
| 5 | Start the game by day, outdoors. V wears the Comfy rocker slim-fits (if not: REDnode's Console, `addItem("Items.Pants_01_basic_01")`, then the inventory's **Legs** slot). Photo mode, close on a thigh, the sun above | Each stud looks **raised**: lit along its top rim, a shadow along its bottom rim, like a rivet. Backwards (dents) would be the other way: dark on top, lit at the bottom. The pants' folds and seams still show. Screenshots. Turn photo mode's **Depth of Field** off (Camera tab) first: its blur hides the studs' edges (it did in the rerun's first shot) |
| 6 | Afterwards: close the game and delete `EDGEmat_Bumps.archive` from `archive\pc\mod` | |

### Parts check

Added 2026-11-18 (EDGEmat #12): the core of game materials on a prop's parts (`parts.ts`), outside VS Code, as mat_apply runs it. `npm run build` in `extensions\edgemat`, then `node scripts/parts-check.mjs <a copy of a project with an EDGEfab prop>`: it lists the parts, puts a game surface on the first (car paint, red), reads the game's materials that suit any shape and searches them, puts glass on the second, refuses a decal, puts the third back on the model's texture, and packs. It changes the project: use a copy.

| Run | Result |
|---|---|
| 2026-11-18, Claude, on `Projects\EDGEmat_PartsCheck` (a copy of EDGEfab's `EDGEfab_PartMaterials`) | **Passed.** 9 parts. `..._wit_front`: car paint metallic 01, red (`1a5c5f_null`), tiling 5.9 (the part spans about 5.9 m of its UV square), its `.mi` naming its own setup with nothing embedded. 331 of 10,660 game materials suit any shape, read in 8.9 s ("glass" 112, "glow blue" 4, "wood" 6, "concrete" 1). `..._wit_body`: `glass_bulletproof_tileable_a.mi`. A decal (`asphalt_pothole_02_a.mi`, `decal_parallax.mt`) refused. `..._wit_back`: back on the model's texture. 53 files packed |

### An unused REDbridge ends

Added 2027-01-01 (EDGEmat #38, from REDcode, the owner's ask: 54 REDbridge processes held 59 GB on the owner's PC, most unused). EDGEmat's own REDbridge ends after 30 minutes without a call in an editor window, 15 in the MCP server, and the next call starts it again. It also answers REDcode's **Stop REDbridge** (REDcode's API page). REDcode's own REDbridge, which EDGEmat uses when REDcode is there, is REDcode's to end; REDnode's is REDnode's.

The check: `npm run build` in `extensions\edgemat`, then `npm run bridge-rest-check` (about a minute). It runs the real REDbridge with a temporary `%LOCALAPPDATA%`, so no other tool's REDbridge is asked.

In the editor (a script can run it; it costs nothing; the game is not needed). Before: a test copy of VS Code with EDGEmat and **without REDcode**, its own `%LOCALAPPDATA%` in which the folder `REDcode` exists before VS Code starts, and the settings `edgemat.gamePath` and `edgemat.bridgePath`. Open any folder.

| # | Do | Expect |
|---|---|---|
| UR1 | Open EDGEmat's side bar and wait until **Game Materials** is built | The output **EDGEmat** says **Starting REDbridge from ...** once, and the editor has one `REDbridge.exe` |
| UR2 | Ten seconds later make the folder `free\ur-1` in that `REDcode` folder, then write `free-request.json` there: `{ "id": "ur-1", "at": "<now>", "pid": 1 }` | Within a second `free\ur-1\<process id>.json` says `"tool":"EDGEmat"`, the open folder's name in `where`, and `"result":"freed"`. That `REDbridge.exe` is gone |
| UR3 | In **Game Items** search `medium_dumpster_a` and open a setup of it | It opens as always, a few seconds later. The output says **Starting REDbridge again.** |

| Run | Result |
|---|---|
| 2027-01-01, Claude, the check, REDbridge 0.25.0 | **Passed.** Idle: the process ended, and the next call started it again and read a game file in 6.7 s. Stop REDbridge: busy right after a call, documents with one open, an old or odd request left alone, freed when unused. The process that reads the shared keys ends after its last read. The MCP server: two calls at once start one REDbridge, a request frees it, and its next call works. Smoke and unit tests pass |
| 2027-01-01, EDGEweb by script, `edgemat-main-556e681.vsix` | **UR1 to UR3 passed.** One REDbridge started, Game Materials built in 32.3 s. Asked while it built: busy; asked when unused: freed in 0.3 s, the process gone. A setup then opened with its picture, REDbridge started again. Seen: after drawing that setup the process held 3.3 GB, 1.2 to 1.7 GB before |

### Open In... from other tools

Added 2027-01-01 (EDGEmat #39, from EDGEmods with the owner's yes). EDGEmat's `package.json` says which game files it opens, in the shape REDcode settled (REDcode #70): first choice for `.mlsetup` and `.mltemplate`, and `.mesh` after REDcode's 3D view. REDcode's Game Assets and EDGEdb read it. `npm run test:unit` checks the entry.

In the editor (a script can run it; the game is not needed). Before: EDGEmat's build beside REDcode's main 6efd63b or newer.

| # | Do | Expect |
|---|---|---|
| OE1 | In REDcode's **Game Assets** search `medium_dumpster`, right-click an `.mlsetup` of the hits › **Open In...** | The list has **Open in EDGEmat** first and **Open in REDcode** last |
| OE2 | Pick **Open in EDGEmat** | The setup is on the **Desk** and opens in the setup editor |
| OE3 | The same with `medium_dumpster_a.mesh`, then with the `.mltemplate` of any surface (search `iron_cast_painted`) | The mesh goes to the **Desk** with its looks; the surface's page opens |

| Run | Result |
|---|---|
| 2027-01-01, Claude, outside the editor | **Passed.** The unit test; REDcode's own reader (`opens.ts` at 6efd63b) takes the entry with nothing skipped, its label "Open in EDGEmat", a setup and a surface as first choice and a mesh after |
| 2027-01-01, EDGEweb by script, `edgemat-main-556e681.vsix` beside REDcode's main | **OE1 to OE3 passed.** A setup lists **Open in EDGEmat**, then **Open in REDcode**, and opens on the Desk and in the setup editor; the mesh is on the Desk with its looks; the surface's page opens |

### New material on a prop's part

Added 2026-12-30 (EDGEmat #37, from EDGEfactory). A part of a prop EDGEfab made has its own normal map in the project, not in the game. The check: `npm run build` in `extensions\edgemat`, then `npm run new-part-check -- "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts"`. It only reads the project: the prop is copied to a temporary folder. It makes a material from a picture and puts it on a part on the model's own texture, again over that material, and over a game surface; each time the part's bumps must be the model's, with the picture's over them. A part whose map is missing must stop before anything is written.

In the editor (a script can run it; it costs nothing; the game is not needed). Before: a copy of `EDGEmat_PropParts`, since the steps change it, open in VS Code with REDcode; `vending_parts.mesh` opened from REDcode's **Project** view with **Open in EDGEmat**.

| # | Do | Expect |
|---|---|---|
| NP1 | On the **Desk**, right-click the part `a_battered_cyberpunk_vending_machine_wit_front` › **Back to the Model's Texture**, then right-click it again › **New Material Here...** › **From an image file** › **Choose an image...**, any picture. Leave **Bumps** as it is and add it to the project | A message that it is made, no message about the loaded archives. The part's line names the new material |
| NP2 | The same part again › **New Material Here...** with another picture and another name | As NP1. `source\archive\edgemat\materials\<the second name>` holds an `.xbm` whose name ends in `a_battered_cyberpunk_vending_machine_wit_n01` |
| NP3 | **View in 3D** on the mesh | The front in the second picture, repeated, with the model's own relief still on it |
| NP4 | **New Material Here...** on the part once more: an image, **Add to Project**. On the same page **Choose an image...** again, with another picture | The line under the button says **its own bumps kept**, and how many files it wrote in the folder it names. The **Name** box takes the second picture's name |
| NP5 | Type the first material's name in **Name**, then **Add to Project**. Press **Keep Both** | A question first: the project has a material of that name, made from another picture, with **Keep Both** and **Replace**. After Keep Both, the new one is `<name>_2`, and the first one's folder is as it was |
| NP6 | In a fresh copy, first **Back to the Model's Texture** on the part `..._wit_front`, as in NP1 (it wears a layered car paint there). Put one material on two parts: **New Material Here...** on the part `..._wit_front` with a picture and **Repeat** 4, then on the part `..._wit_middle` with the same picture and name, **Repeat** 2. Then on `..._wit_front` again: a third picture, the same name, **Add to Project** › **Replace** | A message that the material is saved and put on 1 mesh material, "and changed 1 other part that wears it". In the material's folder both parts' own maps (`<name>_x4_..._n01.xbm`, `<name>_x2_..._n01.xbm`) and both color textures (`<name>_x4_d01.xbm`, `<name>_x2_d01.xbm`) are new: in **View in 3D** both parts show the third picture, the middle one still at its own repeat, with no trace of the first in its relief |

| Run | Result |
|---|---|
| 2026-12-30, Claude, the check on `EDGEmat_PropParts` | **Passed.** The part's bumps 1.4 of 255 from the model's with a plain picture (a flat map is 4.3 away), the same after a second and a third material; 1.8 over a game surface (flat: 9.8); striped bumps over them with a striped picture. Without its map: stopped, nothing written |
| 2026-12-31, EDGEweb by script, `edgemat-main-c17a81d.vsix`, REDbridge 0.25.0, on a copy of the project | **NP1 to NP3 passed.** The new normal map follows the model's own (correlation 0.82 over the whole map, 0.94 where its bumps are strong); in the 3D view the relief is soft, hard to tell from the mesh's own shape. Three small things found, mended the same night: the line said "garment folds kept" on a prop, it counted the mesh among the folder's files, and a second picture kept the first one's name, which would have overwritten the first material |
| 2026-12-31, Claude, the check again, with step 5 (names) | **Passed.** The same picture keeps its name; another picture under it gets `check_plain_2`; a long name keeps its number |
| 2026-12-31, EDGEweb by script, `edgemat-main-9f0201c.vsix` | **NP4 and NP5 passed.** Keep Both wrote 16 new files, all the second material's; the first one's were as before, byte for byte; Cancel changed nothing. One fault beside the steps: with two parts on one material, **Replace** gave the other part the new color but left its bumps the first picture's. Mended the same night (NP6) |
| 2026-12-31, Claude, the check with steps 6 and 7 | **Passed.** Replacing on the front, at repeat 4, made the body again too, at its own repeat 2: its bumps 5.0 of 255 from the model's before, 1.8 after, its color the new picture's. The same picture again changes only the part it is put on. A mesh with no EDGEfab record keeps its own bumps through a second material |
| 2026-12-31, EDGEweb by script, `edgemat-main-953cafe.vsix`, a fresh copy | **NP6 passed.** After Replace only files inside the material's folder changed, both parts' own maps among them, and the middle kept its repeat of 2. The first picture's dots are gone from both maps (correlation 0.61 and 0.56 before, 0.03 after), the third's rings are in them (0.72 and 0.67), and each part's own relief is kept (0.91 and 0.94). In the 3D view both parts wear the rings, larger on the middle; the relief is faint there, so the bumps rest on the maps |

### Game materials on a prop's parts

Added 2026-11-18 (EDGEmat #12; EDGEfab 0.1.0 waits on it). On a material of a mesh in a project (each part of a prop EDGEfab made is one), a right-click offers **Use a Game Surface...**, **Use a Game Material...**, **New Material Here...** and, on EDGEfab's props, **Back to the Model's Texture**. The test project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` is a fresh copy of EDGEfab's vending machine project (9 parts; three already changed by EDGEfab's check: `body` red paint, `back` blue glow, `front_2` glass). Needs REDcode with that project open.

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**). In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`.
2. In REDcode's **Project** view, open `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**. EDGEmat's activity bar container opens on **THE DESK** with `vending_parts.mesh` (from EDGEmat_PropParts) and its look expanded: one row per part, `a_battered_cyberpunk_vending_machine_wit_front` and eight more.

| # | Do | Expect |
|---|---|---|
| 1 | Look at the part rows on the Desk | Six say **the model's own texture** with a picture icon; `..._wit_body` names `body_red_paint.mi`, `..._wit_back` `z_emissive_blue.mi`, `..._wit_front_2` `shop_vending_machine_c_v2_glass.mi`. Hover one: the tooltip ends "Right-click to put a game surface or a game material on it, or back the model's own texture" |
| 2 | Hover `..._wit_front`: two icons appear at its right. Click the colors icon (**Use a Game Surface...**) | A list of the game's surfaces at the top of the window. Type `car paint` (it narrows the list), choose **car paint metallic 01** |
| 3 | The color list: type `red`, choose **red** | A notification "…wit_front now wears car paint metallic 01, red. Tiling 5.9…" with **Open Setup**. The row now has the layers icon and says multilayered · `a_battered_cyberpunk_vending_machine_wit_front.mlsetup` |
| 4 | Press **Open Setup**: a button on step 3's notification, at the bottom right of the window. Once the notification has hidden, it is under the bell at the right end of the status bar; or click the `..._wit_front` row on the Desk, which does the same | The setup editor with one layer: car paint metallic 01, red, tiling 5.9. Change the color there and **Ctrl+S**: it saves in the project |
| 5 | On the look row (`default` or the look's name, above the parts), click the eye (**View in 3D**) | REDcode's 3D view: the front in red car paint; the other parts as before |
| 6 | Right-click `..._wit_details` › **Use a Game Material...** | The first time, a notification "finding the game's materials that suit any shape" (about 10 seconds). Then a list titled "...(331 suit any shape)". Type `glow blue`, choose **z emissive blue** |
| 7 | Right-click `..._wit_details` › **Use a Game Material...** › the first line, **A game path...** › type `base\surfaces\textures\decals\blood\blood_b.mi`, Enter | A warning: "blood_b.mi may not suit this part: made for another kind of mesh or effect (decal.remt). Use it anyway?" Press **Cancel**: nothing changes |
| 8 | Right-click `..._wit_back` › **Back to the Model's Texture** | The row says **the model's own texture** again (no more blue glow there) |
| 9 | REDcode's Project view: **Pack** the project (or **Pack and Play**) | It packs with no warnings |
| 10 | Close the game. In the game's `archive\pc\mod` folder (`E:\SteamLibrary\steamapps\common\Cyberpunk 2077\archive\pc\mod`), remove `edgefab_partmaterials_test.archive` (EDGEfab's check: the same files). Then REDcode's Project view: **Pack and Install** (or copy the packed `EDGEmat_PropParts.archive` in, or install with EDGEdeck). Start the game; by day, place `edgefab_partmaterials\props\vending_parts\vending_parts.ent` with EDGEbuilder (its **Mods** tab) | The front in glossy red car paint, the details glowing blue, the back on Tripo's texture again, the body still red, the drinks glass. Note the car paint's size: a grain far too big or too small means the default tiling (one repeat a metre) is off. Walk round it, by night too, and 25 m away and back |
| 11 | Afterwards: remove `EDGEmat_PropParts.archive`; put `edgefab_partmaterials_test.archive` back if EDGEfab's session still needs it | |

| Run | Result |
|---|---|
| 2026-11-18, owner, dev PC | **Passed**, all 11 steps as written. In the game the front is glossy metallic car paint with fine flakes, the right size (so the default tiling, one repeat a metre, holds here), the bottom row of drinks clear glass, the keypad glowing blue. The upper two rows of drinks and their shelves are car paint too: they are part of `..._wit_front` (submesh 0; the outer shell is `..._wit_body`), as the model's parts were split, not a fault. Found on the way: step 5's View in 3D showed every part flat with "...is not in the loaded archives" (it read the Desk's copy of the mesh and looked for the part's new `.mi` only beside it and in the game; fixed, `0966f83`); and the 3D view shows color only, so car paint looked flat there and glass showed REDcode's swatch (shine next, owner) |

### Desk parts check

Added 2026-11-25: game surfaces and game materials on a game mesh's materials on the Desk, through the core (`desk.ts`, `parts.ts`), as the Desk view's commands and `mat_apply` `desk_id` run them. A Desk and a project of its own in a scratch folder, so the modder's Desk is not touched. `npm run build` in `extensions\edgemat`, then `npm run desk-parts-check` (`-- --mesh <game path>`, `--surface <words>`, `--keep` to keep the scratch folder).

| Run | Result |
|---|---|
| 2026-11-25, Claude, `s1_055_pma_shoe__converse.mesh` | **Passed.** The entry's copy of the mesh in its folder; 18 materials. Concrete on `ml_s1_001_pma_shoe__converse_masksset`: its setup and `.mi` in `...\s1_055_shoe__converse\edgemat\s1_055_pma_shoe__converse`, not counted as an edited setup, the game's mesh unchanged. A metal grate on `white`, then back on the game's. Add to Project: the mesh and the surface's two files went in, the project's material wearing the surface. The surface's files deleted when a game material replaced it. Bulletproof glass on the same material on the Desk: a conflict with the project's copy (`parts` names it); without replace the project kept its copy, with replace it took the glass |
| 2026-12-30, Claude, the same mesh, with step 6 (a surface made from a picture, T3) | **Passed.** Steps 1 to 5 as before. The made surface on a material: Add to Project brought its `.mltemplate`, its three textures, and its pictures and record in `source\raw`; added again, they were left as they are; Save to Project into another project brought them too |

### Keep check

Added 2026-11-25 (EDGEmat #13, from EDGEfab): `materialsFromModel` with `keep`. A textured model's materials into a scratch project; again with every slot kept and a new glow (no texture written, the same textures named, the glow's EV right, much faster); again without the color slot (only the color textures written); and with one kept texture deleted (that one written again). `npm run build` in `extensions\edgemat`, then `npm run keep-check -- <model.glb>`.

| Run | Result |
|---|---|
| 2026-11-25, Claude, `neon_vending_box2\original.glb` (from EDGEfab's Desk, read only) | **Passed.** 1. All written: 280 textures for 70 materials in 60.7 s. 2. Every slot kept and a new glow on `tripo_part_0_material`: 0.1 s, nothing written, 280 kept, each material naming the same textures, the glow at EV 2. 3. The color slot not kept: 19.2 s, only the 70 color textures written. 4. One kept texture deleted: 3.9 s, that one written again |

### Messages name EDGEmat

Added 2026-11-25 (EDGEmat #15, from EDGEfab): the owner took EDGEmat's Add to Project message for EDGEfab's. Every EDGEmat message now starts with **EDGEmat:**, and after a file lands in a project the message has **Reveal in REDcode**. Uses the test project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` (from "Game materials on a prop's parts"). Needs REDcode 0.10.10 or later with that project open.

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**). In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`.
2. In REDcode's **Project** view, right-click `source\archive\edgefab_partmaterials\props\vending_parts\vending_parts.mesh` › **Open in EDGEmat**.

| # | Do | Expect |
|---|---|---|
| 1 | On the Desk, right-click `..._wit_details` › **Use a Game Material...**, type `glow blue`, choose **z emissive blue** | A notification that starts "EDGEmat: ..._wit_details now wears z_emissive_blue.mi." with **Reveal in REDcode** |
| 2 | Press **Reveal in REDcode** (on the notification at the bottom right, or under the bell in the status bar) | REDcode's **Project** view opens and selects `vending_parts.mesh` (a game material has no new `.mi` in the project) |
| 3 | Right-click `..._wit_front` › **Use a Game Surface...** › **car paint metallic 01**, any color. Press **Reveal in REDcode** on its notification | The Project view selects `a_battered_cyberpunk_vending_machine_wit_front.mi` in `vending_parts\materials` |
| 4 | Click **+** on the Desk line `vending_parts.mesh` (**Add to Project**), pick **EDGEmat_PropParts** | The answer starts "EDGEmat: Added vending_parts.mesh to EDGEmat_PropParts" (nothing new to write: the mesh is the project's own), with **Reveal in REDcode** |
| 5 | Any other EDGEmat message you see on the way, progress notices included ("EDGEmat: adding vending_parts.mesh to EDGEmat_PropParts") | It starts with **EDGEmat:** |

**Scripted run, 2026-11-26** (the EDGEweb session, trial EDGEkit, EDGEmat at 5f8bd18, REDcode main 986d45b, REDbridge 0.19.0, a copy of the project at `S:\matwork27`; it already had car paint on `wit_front` and a generated `.mi` on `wit_details`, and the scratch Desk held two older entries):

| Step | Result |
|---|---|
| 1 | **Different:** `glow blue` left only "A game path..."; **z emissive blue** was found by `emissive blue` or `z_emissive`. Then the notice "EDGEmat: a_battered_cyberpunk_vending_machine_wit_details now wears z_emissive_blue.mi. Pack the project to see it in the game." with Reveal in REDcode. The cause: the quick pick's own filter wants the words together in one field ("glow" was in the description, "blue" in the name). Fixed 2026-11-27: the list is searched by every word, as `mat_materials` does (`glow blue`: 4 found, z emissive blue among them, on the dev PC's list) |
| 2 | As expected: REDcode's Project view selected `vending_parts.mesh` |
| 3 | As expected: "EDGEmat: ..._wit_front now wears car paint metallic 01, grey. Tiling 5.9. ..." with Open Setup and Reveal in REDcode, which selected `vending_parts\materials\a_battered_cyberpunk_vending_machine_wit_front.mi` (with REDcode's Project filter off: a filter on `vending_parts.mesh` hid it) |
| 4 | As expected: no project asked (one open), "EDGEmat: Add vending_parts.mesh to EDGEmat_PropParts?", then "EDGEmat: Added vending_parts.mesh to EDGEmat_PropParts: nothing new to write: the project has it all already. ..." with Reveal in REDcode, which selected the mesh. Pressed on the first of two `vending_parts.mesh` lines, perhaps an older entry |
| 5 | **Different:** the progress notice "Adding vending_parts.mesh to EDGEmat_PropParts" had no **EDGEmat:**. Fixed 2026-11-27: the four progress notices (adding, comparing, saving into a project, finding a setup's meshes) start with it |

**Scripted run, 2026-11-27, steps 1 and 5 again** (the EDGEweb session, trial EDGEkit 1.143.2, `dist\edgemat-main-e5ab604.vsix`, REDcode main d21b9a6, REDbridge 0.19.0, a fresh copy of the project and a fresh scratch Desk):

| Step | Result |
|---|---|
| 1 | As expected: `glow blue` listed "A game path...", mi notell emissive blue, z emissive blue, blue, light blue saturated dim. Chose z emissive blue: "EDGEmat: a_battered_cyberpunk_vending_machine_wit_details now wears z_emissive_blue.mi. Pack the project to see it in the game." with Reveal in REDcode. A mouse click on a row took the script to "A game material's path"; the arrow keys and Enter worked (perhaps the script's click). Seen in the code: new items made "A game path..." the active row, so Enter right after typing took it. Fixed 2026-11-28: after a search the first match is the active row |
| 5 | As expected: every notice started with "EDGEmat:" ("EDGEmat: finding the game's materials that suit any shape...", "EDGEmat: comparing vending_parts.mesh with EDGEmat_PropParts", "EDGEmat: adding vending_parts.mesh to EDGEmat_PropParts", "EDGEmat: Added ...") |

**Scripted run, 2026-11-28, step 1 with Enter at once** (the EDGEweb session, `dist\edgemat-main-9eb2f5d.vsix`, REDcode 0.10.17): `glow blue` typed at 40 ms a key and Enter with no pause; the notice "EDGEmat: a_battered_cyberpunk_vending_machine_wit_details now wears mi_notell_emissive_blue.mi. Pack the project to see it in the game." with **Reveal in REDcode**, so Enter took the first match. EDGEweb logged the active row while typing: after each key the path box was active again for about 15 to 30 ms before the first match, so an Enter in that gap would still take the path box. Fixed 2026-11-29: while a search has matches, the path box is the list's last row, so the first match is active from the start (no gap to fall into); with no search, it is first as before.

**Scripted run, 2026-11-29, step 1 with Enter at once, and two extra checks** (the EDGEweb session, trial EDGEkit, scratch profile, `dist\edgemat-main-8a49d9f.vsix`, REDcode 0.10.17, no key, no game):

| Check | Result |
|---|---|
| Step 1: `glow blue` at 40 ms a key, Enter at once | As expected. On opening the path box was first and active. After the first key it was never active again: the active row went glass, glass 2 opaque, glass opaque, int kts staircase a emissive old a, mb elevator chainlink a, then mi notell emissive blue. Enter put on mi notell emissive blue ("EDGEmat: ..._wit_details now wears mi_notell_emissive_blue.mi. ..." with Reveal in REDcode). With `glow blue` left: 5 rows, the first match active, the path box last |
| Clear the text | As expected: 332 rows, the path box first and active |
| Type `zzqq` | **Different:** two rows, `No game material matches "zzqq"` first and active, the path box under it. The quick pick puts rows whose label matches the typed text first, and that row's label held the text. Fixed 2026-11-30: the row is **Nothing found**, with the words in its description, so the path box stays first |

### Game materials on a Desk mesh

Added 2026-11-25 (owner, 2026-11-22: part commands for game meshes on the Desk, Add to Project carrying the changed mesh). Uses the sneakers `s1_055_pwa_shoe__converse.mesh` (the feminine body's; for a masculine V use `s1_055_pma_shoe__converse.mesh` the same way) and the empty test project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_DeskParts`. Needs REDcode and REDnode.

1. `npm run build` in `extensions\edgemat`, then **F5** (**Run EDGEmat**). In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_DeskParts`.
2. In REDcode's **Game Assets** view, search `s1_055_pwa_shoe__converse`, right-click `s1_055_pwa_shoe__converse.mesh` › **Open in EDGEmat**. EDGEmat's **THE DESK** shows `s1_055_pwa_shoe__converse.mesh` with one look open. If that look is not `red`, close it and open `red` (worn by 3 items) instead.

| # | Do | Expect |
|---|---|---|
| 1 | Hover the material row `red` under the look `red` | Three icons at its right: Copy Game Path, New Material Here..., Use a Game Surface.... The tooltip has "Right-click to put a game surface or a game material on it. It changes on this Desk entry: + puts the changed mesh in a project.", then the material's base (`base\engine\materials\multilayered.mt`) |
| 2 | Click the colors icon on `red` (**Use a Game Surface...**). Type `car paint`, choose **car paint metallic 01**; in the color list type `blue`, choose the first | A notification "red now wears car paint metallic 01, ... It changed on the Desk: + on the Desk line puts the mesh in a project." with **Open Setup**. The `red` row says "changed on the Desk · one surface · red.mlsetup" ("a game surface" before 2027-01-01). The mesh line says "edited on the Desk" |
| 3 | On the look row `red`, click the eye (**View in 3D**). With a REDcode older than [REDcode #38](https://github.com/Edgemodders/REDcode/issues/38)'s `openMesh` (REDcode main 178ca04, 2026-11-28, not released yet), the status bar says to pick the look `red`: pick it in the 3D view's own list of looks. Then click the eye on the look row `default` | With REDcode's `openMesh`: the 3D view opens on `red`, the sneakers in blue (color only: car paint's shine comes later), and the eye on `default` switches the same tab to `default` (dark sneakers). With an older REDcode: it opens on the first look (`default`), and picking `red` shows them blue |
| 4 | Click the `red` row. In the setup editor, pick another color for its layer and press **Ctrl+S** | The setup editor opens with one layer, car paint metallic 01, in blue. Ctrl+S saves on the Desk without asking for a project |
| 5 | Look at the 3D view from step 3 | It redraws in the new color without reopening |
| 6 | Right-click `dec_lights` › **Use a Game Material...**. Type `glow blue`, choose **z emissive blue** | The row says "changed on the Desk · z_emissive_blue.mi"; in the 3D view the lights turn blue |
| 7 | Right-click `dec_lights` › **Back to the Game's Material** | A notification "dec_lights now wears the game's material (metal_base.remt)"; the row loses "changed on the Desk"; the 3D view's lights are as before. **Back to the Game's Material** is on changed rows only: right-click a row you did not change, it is not there |
| 8 | Hover the mesh line `s1_055_pwa_shoe__converse.mesh` | The tooltip ends "Changed on this Desk entry: red. + puts the changed mesh in a project." |
| 9 | Click **+** on the mesh line (**Add to Project**), pick **EDGEmat_DeskParts** | The dialog says "The mesh whose materials you changed on the Desk goes in changed, with its new material files." Press **Add to Project**. A message "EDGEmat: Added s1_055_pwa_shoe__converse.mesh to EDGEmat_DeskParts: 3 files written" with **Reveal in REDcode**: press it, and REDcode's **Project** view selects the mesh. There: `base\characters\garment\player_equipment\feet\s1_055_shoe__converse\s1_055_pwa_shoe__converse.mesh`, and in its `edgemat\s1_055_pwa_shoe__converse` folder `red.mi` and `red.mlsetup` |
| 10 | On the Desk, right-click `red` › **Use a Game Material...**, type `glass`, choose **glass bulletproof tileable a**. Then **+** on the mesh line again, **EDGEmat_DeskParts** | A warning "EDGEmat_DeskParts already has its own s1_055_pwa_shoe__converse.mesh from the Desk, with other materials", its detail "...has other materials on red, which you changed on the Desk." Press **Keep the Project's**, then **Add to Project**: the message says 1 mesh stayed on the Desk. The project's `red` still wears the car paint |
| 11 | REDcode's Project view: **Pack and Install** (or Pack and Play). Start the game. REDnode's Console: `addItem("Items.CasualShoes_01_basic_05")`, then wear **Street tactical-fiber high-tops** | The sneakers in car paint, in the color from step 4, the lights as the game has them. By day and by night |
| 12 | Afterwards: uninstall `EDGEmat_DeskParts.archive`; on the Desk, **Remove** the sneakers | |

**Scripted run, 2026-11-27, steps 1 to 10** (the EDGEweb session, trial EDGEkit 1.143.2, `dist\edgemat-main-e5ab604.vsix`, REDcode main d21b9a6 (0.10.17), REDbridge 0.19.0, a fresh scratch Desk, a fresh copy of `EDGEmat_DeskParts`):

| Step | Result |
|---|---|
| 1 | The step's text was wrong: three icons (Copy Game Path, New Material Here..., Use a Game Surface...), and the tooltip goes on after the sentence with the base `base\engine\materials\multilayered.mt`. Reworded |
| 2 | As expected: "EDGEmat: red now wears car paint metallic 01, blue. Tiling 1. It changed on the Desk: + on the Desk line puts the mesh in a project." with Open Setup. Row "red changed on the Desk · a game surface · red.mlsetup"; mesh line "edited on the Desk" |
| 3 | **Different:** the eye opened REDcode's 3D view on the look `default` (dark sneakers), three times out of three. Picking `red` in the view's list showed the sneakers in blue. EDGEmat can't tell REDcode's view which look to open (only a status-bar hint): asked as [REDcode #38](https://github.com/Edgemodders/REDcode/issues/38); the step reworded |
| 4 | As expected: one layer, "Car Paint Metallic 01 · Blue"; the swatch red; Ctrl+S saved `red.mlsetup` on the Desk with no question |
| 5 | As expected: the view (on `red`) was red without reopening |
| 6 | As expected: "dec_lights changed on the Desk · z_emissive_blue.mi"; the light strip went from yellow to blue |
| 7 | As expected: "EDGEmat: dec_lights now wears the game's material (metal_base.remt). It changed on the Desk: ..."; the row "dec_lights metal_base.remt" again, the strip yellow; no Back to the Game's Material on it (on `red`'s menu, yes). The notice's second sentence said it changed on the Desk when it had just gone back: fixed 2026-11-28 ("On this Desk entry it is as the game made it again.") |
| 8 | As expected: "...Changed on this Desk entry: red. + puts the changed mesh in a project." |
| 9 | As expected: no project asked (one open); the dialog's sentence; "EDGEmat: Added s1_055_pwa_shoe__converse.mesh to EDGEmat_DeskParts: 3 files written." with Reveal in REDcode (selected the mesh) and Pack and Play. Written: the mesh, `edgemat\s1_055_pwa_shoe__converse\red.mi` and `red.mlsetup` |
| 10 | As expected: the warning, its detail, Keep the Project's, then "...nothing new to write: the project has it all already. 1 mesh stayed on the Desk with its edits, since the project keeps its own." The project's three files unchanged (same hashes). `glass` alone did not show glass bulletproof tileable a among the rows seen (9 of the glass materials; the list scrolls); `glass bulletproof` did |

**The owner's run, 2026-12-04 (EM6): passed.** Steps 1, 2, 4 and 9 in the editor on this PC's `EDGEmat_DeskParts` (empty until then), then Pack and Install and steps 11 and 12 in the game: everything as expected.

**Scripted run, 2026-11-28, steps 3, 6 and 7 again** (the EDGEweb session, trial EDGEkit 1.143.2, `dist\edgemat-main-9eb2f5d.vsix`, REDcode main 178ca04 built from a scratch clone, REDbridge 0.19.0, a fresh scratch Desk and fresh copies of the projects; step 2 done first, as expected):

| Step | Result |
|---|---|
| 3 | As expected, with REDcode's `openMesh`: the eye on `red` opened one tab, `s1_055_pwa_shoe__converse.mesh`, its look list on `red`, the sneakers blue ("EDGEmat: approximate"), no status-bar hint. The eye on `default` switched the same tab to `default`, dark sneakers. Not run with a released REDcode (0.10.17 has no `openMesh`) |
| 6 | As expected: `glow blue` listed the path box, mi notell emissive blue, **z emissive blue**, blue, light blue saturated dim; z emissive blue chosen with the arrow keys. "EDGEmat: dec_lights now wears z_emissive_blue.mi. It changed on the Desk: + on the Desk line puts the mesh in a project."; the row "dec_lights changed on the Desk · z_emissive_blue.mi"; the 3D view (on `red`) turned the strip round the sole from yellow to blue without reopening |
| 7 | As expected: "EDGEmat: dec_lights now wears the game's material (metal_base.remt). On this Desk entry it is as the game made it again."; the row "dec_lights metal_base.remt", the strip yellow again; **Back to the Game's Material** gone from `dec_lights`' menu and still on `red`'s |

Seen on the way: after Use a Game Surface, `red`'s setup names the vending machine's mask set (`ml_shop_vending_machine_c_v2_masksset.mlmask`, "the last 9 masks are unused"), not the sneakers'. By design: a one-layer setup's layer covers the whole part and reads no mask, so any game mask set does (core `parts.ts`, `AnyMask`, checked in the game 2026-11-17).

### View in 3D follows a part's change

Added 2026-11-19. The owner found that after **Use a Game Surface...** on a prop's part, REDcode's 3D view kept the old look until its tab was closed and opened again. Two causes, both fixed: EDGEmat named the changed mesh by its game path, while the 3D view had the project's mesh open by its file on disk, so REDcode ignored the change; and the 3D view opened from the Desk reads the Desk's copy of the project's mesh, made when View in 3D was pressed, which a part change did not touch. Now every change tells every 3D view to draw again (as a saved setup already did), and a part change copies the project's mesh over the Desk's copy first. The API calls EDGEfab uses (`usePartSurface`, `usePartMaterial`, `partBackToModel`, `materialsFromModel`) do the same. Uses the test project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` from "Game materials on a prop's parts" (after it: the front red car paint, the details blue glow, the body red paint, the back on the model's texture).

1. `npm run build` in `extensions\edgemat`, then **Ctrl+F5** (Run Without Debugging; F5 works too but its host can crash, `docs/dev-setup.md`). In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`.
2. In REDcode's **Project** view, open `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**. THE DESK shows `vending_parts.mesh` (from EDGEmat_PropParts) with its look and parts.

| # | Do | Expect |
|---|---|---|
| 1 | On the Desk, the look row (above the parts), click the eye (**View in 3D**) | REDcode's 3D view opens in the editor area: the front red. Keep it open; the Desk stays in the side bar beside it |
| 2 | Hover `a_battered_cyberpunk_vending_machine_wit_front`, click the colors icon (**Use a Game Surface...**), type `car paint`, choose **car paint metallic 01**, then type `blue` and choose a blue | A few seconds after the notification "...wit_front now wears car paint metallic 01, ..." the front turns blue in the 3D view, without closing it |
| 3 | Right-click `..._wit_body` › **Back to the Model's Texture** | The body changes from red paint to the model's own texture in the 3D view |
| 4 | Right-click `..._wit_back` › **Use a Game Material...**, type `glow blue`, choose **z emissive blue** | The back changes in the 3D view (color only for now: shine and glow come with the full preview) |
| 5 | Optional, to leave the project as the earlier test had it: the front back to red car paint (step 2 with `red`), the body to `body_red_paint.mi` and the back to the model's texture | |
| 6 | The button renamed 2026-11-21: right-click `..._wit_details` › **New Material Here...**, on the page that opens, the tab **From an image file** › **Choose an image...** › any `.png` or `.jpg` (no key needed), then **Add to Project** | The message says the material was saved into EDGEmat_PropParts and put on 1 mesh material, with **Reveal in File Explorer** (no more **Show Files**); pressing it opens File Explorer on the new `.mi`. The details part on the Desk now shows the new material, and the 3D view draws it (both fixed 2026-11-22: the first run wrote the material onto the part, but the Desk and its 3D view kept their old copy) |

| Run | Result |
|---|---|
| 2026-11-22, owner, dev PC | Step 6: **failed**, fixed the same day. **Add to Project** wrote `openai_playground_2026_09.mi` and put it on `..._wit_details` in the project's `vending_parts.mesh` (the log says so), but the Desk and its 3D view still showed the old material: the material page told the 3D views to draw again without copying the project's mesh over the Desk's copy, or refreshing Find and the Desk, as the part commands do. Now it does all three. Step 6 to run again; steps 1 to 5 not reported yet |
| 2026-11-22, owner, dev PC | Step 6 again, after the fix: **passed**. The part's new material shows on the Desk and in the 3D view. (On the way: a part wearing **z emissive blue** draws flat white, since that material's color texture is the game's white and its blue is a glow the 3D view does not draw yet.) Steps 1 to 5 not reported yet |
| 2026-11-22, owner, dev PC | Steps 1 to 5: **passed**. With step 6 above, the whole test has passed |

### Glow and tint in the 3D view

Added 2026-11-22 (owner's ask, after **z emissive blue** on a part drew flat white). REDcode's 3D view takes one color image per material and draws no glow yet ([REDcode #31](https://github.com/Edgemodders/REDcode/issues/31)), so EDGEmat puts both into that image: a textured material's color texture is multiplied by its `BaseColorScale` (the tint metal_base.remt materials use), and where its `Emissive` mask is on and `EmissiveEV` is above 0 (0 or below is off in the game), its `EmissiveColor` is laid over it. It shows the glow's color, not its light. **z emissive blue** is the game's plain white texture tinted blue, with a blue glow over the whole part. Layered materials are as before.

1. `npm run build` in `extensions\edgemat`, then **Ctrl+F5**. In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`.
2. In REDcode's **Project** view, `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**. On the Desk, the look row › the eye (**View in 3D**). Keep the 3D view open.

| # | Do | Expect |
|---|---|---|
| 1 | On the Desk, right-click `a_battered_cyberpunk_vending_machine_wit_back` › **Use a Game Material...**, type `glow blue`, choose **z emissive blue** | The back turns a bright blue in the 3D view (it was flat white before this fix) |
| 2 | Right-click the same part › **Use a Game Material...**, type `emissive`, and choose another glowing one in a different color (a red or a green, say) | The back takes that glow's color |
| 3 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line (`s1_055_p?a_shoe__converse.mesh`), **+** (Add to Desk). On the Desk, the look row › its eye (**View in 3D**) | The sneakers' light strips (`dec_lights`) are amber; before, they were the viewer's flat color |
| 4 | Afterwards: the back as you want it (**Back to the Model's Texture**, or a material of your choice); the sneakers' line › **Remove** | |

| Run | Result |
|---|---|
| 2026-11-22 (owner) | **Pass**, all 4 steps: z emissive blue draws blue on the back, another glowing material its own color, the sneakers' light strips amber, and **Remove** has its new name |

### Shine in the 3D view

Added 2026-11-30 (the owner's ask of 2026-11-18: the 3D view resembles the game's material). View in 3D now sends REDcode a roughness map and, where something is metal, a metal map with each material's colors. REDcode's 3D view has had the light for them since 0.10.15 ([REDcode #31](https://github.com/Edgemodders/REDcode/issues/31)). A layered material's shine is baked like its color: each layer's surface roughness and metal maps through the layer's **Roughness** and **Metal** presets, mixed by the masks. A textured material uses its own `Roughness` and `Metalness` maps under their scale and bias. Glass and bumps are not drawn yet. Checked outside VS Code: `npm run shine-check` writes the maps (sneakers: metal on the eyelets and a strip along the sole, the red leather panels glossier than the canvas; the vending machine's car paint front: metal 1, roughness 0.4); the smoke test checks the sneakers' maps.

Needs REDcode 0.10.15 or later (its 3D view's **Light** control). Uses `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`, whose front wears car paint from "Game materials on a prop's parts".

1. `npm run build` in `extensions\edgemat`, then **Ctrl+F5**. In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`.

| # | Do | Expect |
|---|---|---|
| 1 | In REDcode's **Project** view, `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**. On the Desk, the look row › the eye (**View in 3D**). Turn the model with the mouse | The front (`..._wit_front`, car paint) looks like painted metal: it reflects the room's light and has a highlight that moves as you turn it. Before, it was flat. Parts with no shine of their own (the model's texture) stay matte |
| 2 | In the 3D view's toolbar, set **Light** to 2.5×, tick **Fixed light**, and turn the model | The highlight slides over the front as it turns; nothing goes black (a metal with nothing to reflect would) |
| 3 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line (`s1_055_p?a_shoe__converse.mesh`), **+** (Add to Desk). On the Desk, its look row › the eye. Pick the look `red_yellow_graphic` in the 3D view's look list if it is not shown | The eyelets shine like metal; the red leather panels round the laces are glossier than the yellow canvas; the black rubber sole is matte |
| 4 | On the Desk, under the sneakers' look, click the layered material `red_yellow_graphic` (it opens in the setup editor; Add to Desk may have opened it already). Click a red panel round the laces on the setup map (a click picks its layer: layer 2, `latex 01 30`, Roughness "glossy to shiny"). In its **Roughness** list choose **mostly rough** (only one has that label, so it shows no range). Do not save. Then choose **glossy to shiny (0 to 0.24)** again (two carry that label; each shows its range) | Within a few seconds the red panels in the 3D view go matte, before any save; back on glossy to shiny they shine again |
| 5 | Afterwards: close the setup editor › **Don't Save**; the sneakers' Desk line › **Remove** | |

**Scripted run, 2026-11-30** (the EDGEweb session, on `dist\edgemat-main-683705e.vsix` as a development extension, REDcode main 8be7500, REDbridge 0.21.0, a scratch copy of the project and a scratch Desk; pictures for the owner's judgment, dashboard EM9). Nothing is marked passed by script: whether it looks like the game is the owner's call.

| # | Result |
|---|---|
| 1, 2 | The front (`..._wit_front`, one layer of car paint metallic 01, metal 1, roughness 0.4 all over, read back with `npm run shine-check`) reflects the light; nothing went black. Its highlights are hard-edged white patches, like torn paper, not one smooth highlight. The bake is even, so these are REDcode's room light (bright panels) mirrored by a dark metal through the front's dents, at roughness 0.4. The game's car paint has a clear coat and flakes that a plain metal does not; the owner judges whether it reads right. The back (`arasaka_lobby_emissive_2.mi`) draws flat pale cyan and blows out at 2.5×: its glow is painted into the color until REDcode draws glow ([REDcode #42](https://github.com/Edgemodders/REDcode/issues/42)). The model's own textured parts look metal with soft reflections |
| 3 | The red leather panels clearly glossier than the yellow canvas, the sole matte; the eyelets too small in the pictures to judge |
| 4, 5 | Not run (see 2026-12-02) |
| Extra | The sneakers on the `white` look: dark grey patches with stair-stepped edges on the sides and heel (REDcode's RC17). EDGEmat's: see "Smooth mask edges" below |

**Scripted run, 2026-12-02** (the EDGEweb session, on `dist\edgemat-main-acf9690.vsix`, REDcode main 6d030cd, REDbridge 0.21.0, a scratch copy of the project): step 3 as expected; step 5 as expected; step 4 redrew before a save but showed hardly any change.

| # | Result |
|---|---|
| 4 (old wording) | The click picked layer 0 (`canvas clean 01 30`, light yellow). Its Roughness list: as the texture (default), matte to rough, satin to rough twice, mostly rough. The first "satin to rough" was chosen as the lowest. The 3D view redrew between 1 and 3 s, before any save, and again on each change back and forth, but the canvas changed by under 1 of 255 on average (largest 26) and did not read as glossy. **The step's fault, not the bake's:** the canvas has no glossy preset. Each of its presets maps the texture's roughness into a higher range (satin to rough: 0.39 + 0.61 × the map), so "as the texture" is already its glossiest. Step 4 now uses the red latex panels, which are glossy, and turns them matte. Also found: two presets with the same label; 349 of the 386 surfaces have such pairs. Fixed: a repeated label now shows its range ("satin to rough (0.39 to 1)", "(0.52 to 1)") |
| 5 | "Do you want to save the changes you made to ml_s1_055_pma_shoe__red_yellow_graphic.mlsetup?" with Save, Don't Save and Cancel; Don't Save closed it; Remove took the entry off the Desk with no question. REDcode's 3D view tab stayed open |
| Extra | Add to Desk from Find opened the look's setup editor by itself: by design (the Desk opens the look asked for on its materials) |

**Scripted rerun of steps 4 and 5, 2026-12-02** (the EDGEweb session, on `dist\edgemat-main-ac48fa8.vsix`, the same set-up): both as expected.

| # | Result |
|---|---|
| 4 | The click picked layer 2, "latex 01 30 · red", Roughness "glossy to shiny (0 to 0.24)". Ranges showed only on the three repeated labels. On "mostly rough", no save: unchanged at 1 s, changed by 3 s, stable at 6 s; the red panels went flat and a deeper red, the sheen gone (clear, not dramatic; on the big shoe's panel a mean difference of 6 of 255 in green and blue, up to 124). Back on "glossy to shiny (0 to 0.24)" they shone again by 3 s, pixel for pixel as the first glossy picture |
| 5 | The save question though the value was back where it started (VS Code counts edits, not values); Don't Save closed it; Remove took the entry off with no question |
| Extra | At this start the editor restored the first run's `white` setup tab as unsaved, its `zzz` filter still in the box, though Don't Save had closed it before the trial was stopped. EDGEmat's backup is deleted by Don't Save; this looks like VS Code restoring the window's earlier state after a stopped window, not an EDGEmat fault. Watch for it in a normal close |

### Smooth mask edges

Added 2026-12-01 from EDGEweb's run of 2026-11-30. A `.mlmask` keeps some layers' masks small (on the s1_055 sneakers' mask set, masks 1 and 4 at 128 px, 17 and 19 at 256 px), and WolvenKit's export enlarges them to 512 by repeating pixels, so every layer edge had stairs: on the `white` look, dark patches with blocky edges in View in 3D and on the setup map. The game filters a mask smoothly, so EDGEmat now enlarges such a mask smoothly (core `smoothBlocks`); masks already cached are made again. The smoke test checks it. Also from that run: removing a Desk entry while a setup opened from it had unsaved edits asked nothing and left the tab open and unsaved.

Same start as "Shine in the 3D view" (Ctrl+F5, the PropParts folder).

| # | Do | Expect |
|---|---|---|
| 1 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line (`s1_055_p?a_shoe__converse.mesh`), **+** (Add to Desk). On the Desk, its look row › the eye; pick the look `white` in the 3D view's look list. Look at the sides and the heel | The dark grey patches have smooth, rounded edges, no stair steps. Whether the patches belong on the white look is the owner's call (REDcode's RC17) |
| 2 | On the Desk, under the sneakers' look `white`, click the layered material `white` (the setup editor opens). Look at the setup map | The layers' areas have smooth edges, no 4 px blocks |
| 3 | In the setup editor, change any layer's color (do not save). On the Desk, the sneakers' line › **Remove** | A question: Remove from the Desk?, naming the setup with edits not saved yet, which are dropped and its tab closed. **Cancel**: nothing changes, the tab stays unsaved |
| 4 | **Remove** again › **Remove** | The entry leaves the Desk and the setup's tab closes, with no save question |

**Scripted run, 2026-12-01** (the EDGEweb session, on `dist\edgemat-main-99a1433.vsix` in a trial EDGEkit, REDcode main 8be7500, REDbridge 0.21.0, a scratch Desk): all four steps as expected.

| # | Result |
|---|---|
| 1 | The white look's dark grey patches on the sides and heel have smooth, rounded edges, no stair steps |
| 2 | The setup map of `ml_s1_055_pma_shoe__white` shows smooth-edged areas at Fit (not zoomed in) |
| 3 | "EDGEmat: Remove s1_055_pwa_shoe__converse.mesh from the Desk?" / "ml_s1_055_pma_shoe__white has edits not saved yet, which are dropped and its tab closed. Your projects keep what you added to them.", with Remove and Cancel. Cancel changed nothing; the tab stayed unsaved |
| 4 | The entry left the Desk and both of its setup tabs closed, with no save question |

**The owner's eye, 2026-12-04** (REDcode's session, REDcode #38's step M6 in REDcode's 3D view with EDGEmat shading, EDGEmat 7ca8001): the dark patches on the `white` look have smooth edges. The patches are taken as the look's own design: no item or NPC in the game wears `white` (REDcode's `mesh_items`), so there is nothing to compare them with. REDcode's RC17 is closed.

### Bumps in the 3D view

Added 2026-12-01 (the owner's ask of 2026-11-18: the 3D view resembles the game's material; next after shine). View in 3D now sends REDcode a normal map with each material's colors and shine. A layered material's bumps are baked: each layer's surface normal map, tiled as its color, at the layer's **Bumps** preset, mixed by the masks, laid over the material's global normal (a garment's folds and seams). A textured material sends its own `Normal` map. The game's normal maps point green down; REDcode's 3D view reads glTF's way, green up (WolvenKit's exported meshes carry tangents), so EDGEmat turns green over before sending. A layer's microblend adds its own bumps at the layer's microblend bump strength (added the same day: on the Arasaka jacket, `wrinkles_01h` at −0.71, `edgewear_01` at 1.49, `dust_fine` at 0.97; its panels gain the wrinkles' creases). Checked outside VS Code: `npm run shine-check` writes the normal maps (the jacket: its folds with the fabric's weave over them); on the normal check's jeans, the blue rows' dots come out raised and the red rows' dented, as in the game on 2026-11-15; the smoke test checks the sneakers' map.

Needs REDcode 0.10.15 or later. Uses `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_NormalCheck` (from the test "Normal check") and `EDGEmat_PropParts`.

1. `npm run build` in `extensions\edgemat`, then **Ctrl+F5**. In the development host: **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_NormalCheck`.

| # | Do | Expect |
|---|---|---|
| 1 | In REDcode's **Project** view, `source\archive\base\characters\garment\player_equipment\legs\l1_012_pants__jeans_tight`, right-click `l1_012_pwa_pants__jeans_tight.mesh` › **Open in EDGEmat**. On the Desk, under the mesh, the look row `leather` › the eye (**View in 3D**). In the 3D view's toolbar set **Light** to 2.5× and tick **Fixed light**. Turn the model so the front of the legs faces you, then slowly back and forth | Red and blue stripes with rows of dots. In the **blue** rows the dots look **raised**: each dot's bright side stays on the light's side as you turn. In the **red** rows they look like **dents**: bright on the far side. The same as on V in the game (2026-11-15). If it is the other way round, tell Claude: REDcode's view reads green the other way |
| 2 | On the Desk, the same mesh's look row `default` › the eye (or pick `default` in the 3D view's look list) | The jeans show their folds, creases and seams as relief that catches the light, with a fine denim weave; before, the surface was smooth |
| 3 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line (`s1_055_p?a_shoe__converse.mesh`), **+** (Add to Desk). On the Desk, its look row › the eye; pick `red_yellow_graphic` in the 3D view's look list if it is not shown | The canvas shows a fine weave, the sole its ridges, the seams their stitching, as relief. Nothing looks inside out (dents where the game has bumps) |
| 4 | **File › Open Folder...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts`. Project view, `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**; on the Desk, the eye. Turn the model | The model's own textured parts (body, back) show their dents and panel lines as relief. The car paint front stays smooth (its car paint has no bumps of its own) |
| 5 | Afterwards: on the Desk, each line from this test › **Remove** | |

**Scripted run, 2026-12-01** (the EDGEweb session, trial EDGEkit, scratch copies of the projects; steps 1 and 2 on b43ec86 with REDcode main 8be7500, step 3 on 99a1433, step 4 and the jacket on e429550 with REDcode main 6d030cd; pictures for the owner, EM9). Every step as expected; Claude read the pictures and agrees. The owner judges the look.

| # | Result |
|---|---|
| 1 | The blue rows' dots read as raised domes, the red rows' as dents with a lit far rim: the same way round as on V in the game (2026-11-15) |
| 2 | Folds, creases and seams show as relief that catches the light. The fine denim weave is not visible at that distance. At Light 2.5× the jeans come out near white (the bake's light grey, brightened); the owner judges the brightness |
| 3 | The canvas shows its weave, the seams their stitching, the eyelets a rim; nothing looks inside out |
| 4 | The textured parts show their dents, grille and panel lines as relief; the car paint front stays smooth (its mirrored white patches as on 2026-11-30); the back is the flat pale glow |
| 5 | The entries were removed |
| Extra | The Arasaka jacket on e429550: the panels show the wrinkle microblend's creases and the weave over the folds. At 2.5× it too is near white with a grey hex camo |

### Closest colors in the setup editor

Added 2026-12-02 ([EDGEmat #20](https://github.com/Edgemodders/EDGEmat/issues/20), the owner's finding in REDcode's sector test M2-3). A layer can only take its surface's own colors, and world surfaces such as asphalt have greys only, so the color filter found nothing for `red`. Now, when no color's name fits and the words read as a color, the surface's closest colors show first with a note; `gray` finds `grey`; other words get a note naming the surface's colors.

Same start as "Shine in the 3D view" (Ctrl+F5, the PropParts folder).

| # | Do | Expect |
|---|---|---|
| 1 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line (`s1_055_p?a_shoe__converse.mesh`), **+** (Add to Desk). On the Desk, under its look `white`, click the layered material `white` | The setup editor opens on `ml_s1_055_pma_shoe__white` |
| 2 | Click the sole on the setup map (it picks its layer). In the layer's **Surface** row › **Change...** › type `asphalt road` › pick `asphalt_road_01_300` | The layer's surface is the road's; under **Color**, "72 colors on this surface", all dark grey, grey or light grey swatches |
| 3 | In the **Color** row's filter box (placeholder "Filter: red, dark blue, grey..."), type `red` | A note "None is red; the closest of this surface's colors first. Use Change... for a surface with more colors.", then up to 24 grey swatches. Click the first: the layer's **Color** row shows it |
| 4 | Clear the box and type `gray` | The grey swatches, as `grey` gives, with no note |
| 5 | Type `zzz` | "This surface has no color that fits "zzz". Its colors: dark grey, grey, light grey. Clear the filter to see all 72, or use Change... to pick a surface with more colors." |
| 6 | Afterwards: close the setup editor › **Don't Save**; the sneakers' Desk line › **Remove** | |

**Scripted run, 2026-12-02** (the EDGEweb session, on `dist\edgemat-main-acf9690.vsix`, REDcode main 6d030cd, REDbridge 0.21.0, a scratch copy of the project): all six steps as expected.

| # | Result |
|---|---|
| 1 | The setup editor on `ml_s1_055_pma_shoe__white` |
| 2 | The sole is layer 7; `asphalt_road_01_300` gave "72 colors on this surface": 48 dark grey, 18 grey (one the surface's default), 6 light grey |
| 3 | `red`: the note as expected and 24 swatches (18 grey, 6 dark grey); the first set the Color row to grey `ba4aa4_48e702` |
| 4 | `gray`: all 72, no note |
| 5 | `zzz`: the note as expected, naming dark grey, grey, light grey |
| 6 | Don't Save, Remove: no further question, the entry gone |

### Glass and glow in the 3D view

Added 2026-12-03 (M5's plan, step 4; [REDcode #42](https://github.com/Edgemodders/REDcode/issues/42), released in REDcode 0.10.18). View in 3D now sends a textured material's glow as a glow of its own (`emissive`: the Emissive mask times EmissiveColor, as bright as EmissiveEV says: EV itself under 1, 2^(EV − 1) from 1 up), so it keeps glowing when the light is turned down; the color under it goes dark where it glows. Glass (`glass.mt`, `glass_onesided.mt`, `vehicle_glass.mt`, `frosted_glass.mt` and their kin) is sent see-through: its tint (GlassTint times TintColor) at opacity 0.3, smooth; frosted glass 0.7 and satin. **Unverified:** how see-through the game's glass is; checked against in-game pictures in M5's step 1. With a REDcode older than 0.10.18 the glow is painted into the color as before and glass is left out. Checked outside VS Code (`npm run shine-check` on the vending machine): the back's glow at intensity 8.9 (EV about 4.2), the glass part `..._wit_front_2` see-through at 0.3; the smoke test checks the sneakers' amber `dec_lights` both ways.

**Changed 2026-12-03 after the first run:** REDcode's view has no bloom or exposure of its own, so a strong glow clipped to flat white and lost its color (the back's cyan at 8.9 came out 248, 253, 253). The viewer's glow is now capped (`ViewerGlowMost`, 1): its brightest channel at 1, so a glow shows its own color, still far brighter than the lit parts. Glows stronger than that look alike in the view; the game's own strength stays in the `.mi`. Through three.js's ACES curve at Light 1× the back's cyan should come out about 175, 218, 218.

Needs REDcode 0.10.18 or later. Same start as "Shine in the 3D view" (Ctrl+F5, the PropParts folder).

| # | Do | Expect |
|---|---|---|
| 1 | In REDcode's **Project** view, `source\archive\edgefab_partmaterials\props\vending_parts`, right-click `vending_parts.mesh` › **Open in EDGEmat**. On the Desk, the look row › the eye (**View in 3D**). Turn the model to see its back | The back (`..._wit_back`) glows an even pale cyan (about 175, 218, 218), far brighter than any lit part. Even, since the part has no glow mask: it glows all over |
| 2 | In the 3D view's toolbar, set **Light** to its lowest (0.5×) | The lit parts halve; the back stays by far the brightest part, cyan, dimmed about a fifth (about 118, 183, 183): **Light** is the view's exposure, as a camera's, so it dims a glow a little too |
| 3 | **Light** back to 1×. Turn to the front and look into the lower compartment, below the cans: the glass part (`..._wit_front_2`) is a shape there, not a pane over the window. Untick submesh 15 in the list to see which | It is see-through: the blue behind shows through, slightly grey, with soft highlights. Before, it was a solid flat swatch |
| 4 | EDGEmat's activity bar icon › **Find** › its magnifier › `sunny ammo high-tops` › the item › a body › on its mesh line, **+** (Add to Desk). In the 3D view's look list, `red_yellow_graphic`. Look at the yellow strip along the sole (`dec_lights`), then set **Light** to 0.5× | The strip glows amber-yellow. At 0.5× it dims less than the canvas: its glow mask covers it only in part, so some of its lit color shows through, as in the game |
| 5 | Afterwards: both entries' Desk lines › **Remove** | |

**Scripted run, 2026-12-03** (the EDGEweb session, on `dist\edgemat-main-2f59e9a.vsix`, REDcode 0.10.18, REDbridge 0.21.0, a scratch copy of the project): steps 2, 3 and 5 as expected; 1 and 4 differed in part. Pictures for the owner in this session's scratchpad (`d02`: `glow-*`, `glass-*`).

| # | Result |
|---|---|
| 1 | The back by far the brightest part, unshaded, but flat white (248, 253, 253 at Light 1×, pure white at 2.5×), not pale cyan; the lit parts 33 to 40 of 255. **EDGEmat's fault:** the glow's cyan (147, 254, 255) at strength 8.9 clips every channel. Fixed the same day: the viewer's glow capped at 1 (above) |
| 2 | Light's lowest is 0.5× (0.5, 1, 1.5, 2.5). The lit parts halved (33 to 16); the back stayed (brightness 252 to 247, 2% less) |
| 3 | A pale grey see-through shape with soft highlights in the lower compartment, the blue behind showing through; gone with submesh 15 unticked (largest pixel difference 166). Not a pane over the whole window: the step's guess was wrong, reworded |
| 4 | `dec_lights` is the yellow strip along the sole, not lights at the heel (the step's guess, reworded). Amber-yellow, 210, 178, 63 at 1× and 178, 138, 22 at 0.5×: it dims about 22% while the canvas dims 28%. Its glow mask covers it in part, so its lit color shows through where the mask is below full, as in the game: the expectation was wrong, not the glow |
| 5 | Both entries removed with no question; the open 3D view tabs stayed open |
| Extra | The trial again restored the previous run's tabs as unsaved at start (see "Shine in the 3D view") |

**Scripted rerun, 2026-12-03** (the EDGEweb session, on `dist\edgemat-main-e651ebc.vsix`, REDcode 0.10.18, the same set-up): every step as expected; the look is the owner's (dashboard EM9). Pictures in this session's scratchpad (`d02`: `glow2-*`).

| # | Result |
|---|---|
| 1 | The back an even pale cyan, every pixel 176 to 178, 219, 218 to 219 at Light 1× (brightness 210); the lit parts 33 and 40 |
| 2 | The lit parts halved (33 to 16, 40 to 21); the back to 118 to 122, 183 to 184, 183 to 184 (19% less), still by far the brightest and cyan. It matches three.js's ACES curve at half exposure (118, 183, 183): REDcode's **Light** is `toneMappingExposure` (0.8 × Light), which dims a glow too; before the cap the glow was clipped so far above white that it hid this. The step's wording said "keeps its glow"; reworded |
| 3 | The glass a pale grey see-through shape in the lower compartment: 142, 142, 157 shown, 49, 50, 146 with submesh 15 unticked, so the blue behind shows through; soft highlights |
| 4 | The sole strip amber-yellow: its brightest fifth 224, 186, 52 at 1× (the curve gives 223, 185, 47 for full glow) and 184, 137, 12 at 0.5× (25% less); the canvas beside it 30% less. It dims less than the canvas, by a small margin |
| 5 | Both entries removed with no question |

**A finding from REDcode's own #42 steps (G1 to G6, the EDGEweb session by script, 2026-12-03, REDcode cdfd22e, EDGEmat e651ebc's code):** glass right, but every neon tube on `device_diode.mt` glowed white in all five looks of `neon_24_open_arrow_a.mesh`. EDGEmat's fault: that shader names its glow color `EmissiveColor1` (and `EmissiveColor2`, a color it can switch to), which EDGEmat did not read, so it fell back to white. Fixed 2026-12-03 (13d9f07): the default look cyan (0, 249, 255), orange 255, 114, 24, Yellow 255, 200, 0, stadium_blue 75, 120, 255; the smoke test checks two. Not a fault: the dim look (EV 3) as bright as the default (EV 6), since the viewer's cap holds every glow from EV 1 up at the same strength (above); telling strong glows apart is M5's step 3 (the light). Open with REDcode: at Light 0.5× white tubes went from 219 to 144, where the ACES curve at half exposure gives 184 (144 fits an exposure near 0.22); EDGEmat sends the same glow at any Light.

### Live check

Added 2026-12-03 (M5's step 2; [REDcode #43](https://github.com/Edgemodders/REDcode/issues/43)). `npm run live-check` (in `extensions/edgemat`, after `npm run build`; the game, REDbridge, the library in the cache and Chrome or Edge): for each layered material of the Arasaka jacket (t2_078, `default`) and the sneakers (s1_055, `red_yellow_graphic`), EDGEmat's live shader is drawn in headless Chrome over WebGL2, hosted as REDcode's `renderedMaterial.ts` hosts it (array textures with mipmaps, sRGB for colour, the first layer's size), on a flat UV square at the bake's size, and each pixel compared with the baked color, roughness, metal and bumps. Then an edit as the setup editor makes it (the layer that shows most: a new tile, offset, opacity and color) must keep the shader's shape, so it goes to the view as uniforms alone; the old shader with the new numbers must draw what a new bake of the edit shows; and a new surface must change the shape. It fails when a shader does not compile, a color is more than 4 of 255 off on average, or an edit does not show. Pictures (`shader.*.png`, `baked.*.png`, a color difference four times brighter) in `%TEMP%\edgemat-live-check` or `--out`.

**Passed 2026-12-03** (Claude, on the dev PC's Chrome):

| Material | Color (of 255) | Roughness | Bumps | Images |
|---|---|---|---|---|
| The jacket's layered material (13 layers; `bags` the same) | mean 3.4 apart, 87% within 8, 97.5% within 24 | mean 2.8, 91% within 8 | 1.3° apart, 98% within 5° | 12.8 MB in 6 samplers |
| The sneakers' `red_yellow_graphic` (19 layers) | mean 2.2, 90% within 8, 96% within 24 | mean 3.3, 91% within 8 | 3.0°, 77% within 5° | 10.9 MB |
| The jacket's layer 0 edited (tile × 1.5, offset, opacity, the next color): 54% of the picture changes | the old shader with the new numbers against the new bake: mean 3.3, 82% within 8 | mean 3.0 | 1.0° | the same shape: uniforms alone |
| The same layer on a new surface | | | | a new shape: drawn again |

The differences are along mask edges: the shader cuts each mask by its microblend per pixel, the bake on the 512 px mask grid and then smooths, so the shader's edges are sharper. The first run differed everywhere: the check's own page bound its samplers wrongly (making a texture rebinds the active unit), fixed in the page before this run.

**Since 2026-12-18 (#29):** every image the shader is sent must repeat past the UV square, as the game's do; the check fails a material when one does not (the flat square it draws on never leaves 0 to 1, so it is checked on what is sent). Until then the masks and the global normal were sent clamped: where a mesh's UVs run past 1 (half the dumpster's triangles, 1,064 of 2,062), every layer but the base read 0, so two of the dumpster's three brass hinges and its paint, scratches and rust there were plain green.

| Run | Result |
|---|---|
| 2026-12-18, Claude, dev PC, branch `next` | **Passed** on the default set (the jacket and the sneakers, as before: sneakers mean 2.2). The code before the fix fails the new step on the dumpster ("not repeated past the UV square: edgematMasks"). The dumpster (`medium_dumpster_a`, `appearance_4`), not in the default set, is 4.9 of 255 apart on average against the bake (limit 4); most likely the per-pixel microblend cuts on its seven microblended layers, as on the jacket, unverified |

### Live shader in the 3D view

Added 2026-12-03 (M5's step 2; [REDcode #43](https://github.com/Edgemodders/REDcode/issues/43), on REDcode's main from c0374f6, in the next REDcode release). View in 3D sends a layered material as EDGEmat's own shader (`live`) beside the baked maps: REDcode runs it per pixel, so each surface is sampled at the screen's resolution, not through one 1024 map, and an edit that changes only numbers (Tiling, Offset, Opacity, Color, Roughness, Metal and Bumps presets) reaches the view as new numbers, with no new render. A new surface or microblend, or a layer shown or hidden, renders again as before. A REDcode without #43 ignores the shader and draws the baked maps; EDGEmat sends number-only changes only to a REDcode after 0.10.18 or one run from its checkout. For tests, `EDGEMAT_LIVE=off` in EDGEmat's environment sends no shader and `EDGEMAT_LIVE=broken` one that does not compile. REDcode's own steps for its side are L1 to L5 in REDcode's `docs/testing.md`; this test is EDGEmat's.

Start: Ctrl+F5 with the launch configuration **Run EDGEmat with REDcode main** (REDcode main at c0374f6 or later). REDcode's output channel is **Output › REDcode**, EDGEmat's **Output › EDGEmat**.

| # | Do | Expect |
|---|---|---|
| 1 | Click REDcode's icon in the activity bar › hover the **Game Assets** header › the funnel icon (**Filter Game Assets**) › type `t2_078_ma_jacket__samurai`, Enter. Right-click `t2_078_ma_jacket__samurai.mesh` › **Open in EDGEmat**. On the Desk, the `default` look row › the eye (**View in 3D**) | The jacket in REDcode's 3D view with its usual colors, shine and bumps. **Output › REDcode** has no "EDGEmat's live material did not compile". **Output › EDGEmat** has one "3D view: ... materials" line |
| 2 | Zoom in close on the jacket's chest and back | The fabric's fine grain stays sharp up close; with the baked map (step 8) it blurs at the same distance |
| 3 | On the Desk, under the jacket's `default` look, click its layered material `ml_t2_078_ma_jacket__samurai_masksset`: the setup editor opens beside the 3D view. In the editor's layer list, click layer 0 to open its details. In the **Tiling** box, click the up arrow five times quickly | The jacket's pattern in the 3D view gets finer with each click, at once, not after a pause. **Output › EDGEmat** gets no new "3D view:" line for these clicks |
| 4 | Layer 0's **Color**: click three other swatches one after another | The jacket's main color follows each click at once; still no new "3D view:" line |
| 5 | Layer 0's **Roughness** list: pick another preset; then **Opacity** down to 0.3 | The shine changes, then the layer fades, each at once, with no new "3D view:" line |
| 6 | Layer 0's **Surface** › **Change...** › any other surface | After a moment the jacket redraws with the new surface, and **Output › EDGEmat** gets a new "3D view:" line: new images need a new render |
| 7 | **Ctrl+Z** until the surface is back, then close the setup editor's tab › **Don't Save** | The view goes back to the jacket as saved |
| 8 | Close VS Code. In a terminal set `EDGEMAT_LIVE=off`, start VS Code from it and do step 1 and 2 again; then close it, set `EDGEMAT_LIVE=broken` and do step 1 | `off`: the jacket as before, from the baked maps; up close its grain blurs. `broken`: the jacket from the baked maps, and **Output › REDcode** shows "EDGEmat's live material did not compile" with the GLSL error (about the line `this is not GLSL`, such as "'this' : Illegal use of reserved word") |
| 9 | Afterwards: the jacket's Desk line › **Remove** | |

**Scripted run, 2026-12-03** (the EDGEweb session, on `dist\edgemat-main-9f2a17c.vsix` unpacked, REDcode main cdfd22e as the development host, REDbridge 0.21.0, a scratch Desk and library): every step as expected (step 6 on a second try); the look is the owner's.

| # | Result |
|---|---|
| 1 | The jacket on the Desk (through the mesh view's **Open in EDGEmat** button); the look's eye opened a 3D tab on the Desk's copy. One "3D view: 5 of 5 materials" line, no compile error |
| 2 | Sharp up close: the difference between neighbouring pixels 5.5 and 7.0 at two distances, against 3.2 and 3.0 from the bake (step 8's `off`) |
| 3 | Tiling 5.4 to 5.9 in five presses; the view changed 0.40 to 0.47 s after each (the script's polling and picture included); five `materialsChanged` with `uniforms`, no new "3D view:" line |
| 4 | Three swatches, each followed in 0.42 to 0.44 s, no new line |
| 5 | Roughness to "matte to rough" (0.46 s), Opacity to 0.3 (0.42 s), no new line |
| 6 | A new surface ("leather standard clean 01 30"): a new "3D view:" line and a full render, redrawn about 5.2 s after the pick. The first try (denim clean 02) was unclear: the surface picker covered the view, and a "3D view:" line came later that the script could not tie to the pick or the close |
| 7 | One Ctrl+Z brought Oxford back; closing with Don't Save put the view back, the same pixels as the first picture |
| 8 | `off`: no shader, the grain blurred (3.2 and 3.0). `broken`: the baked maps, and the compile message once. Its error reads "'this' : Illegal use of reserved word", not the line itself: the step's wording fixed |
| 9 | The Desk line removed |
| Extra | (a) After one arrow-key press the **Tiling** box no longer took the next press: it lost the focus, so it had to be clicked again each time. **EDGEmat's fault:** the page is drawn anew on each update. Fixed 2026-12-04: the field being edited keeps the focus (and a text field its caret). (b) In a narrow editor group (one column) the color swatches drew over the map's caption. **EDGEmat's fault:** the map column stays pinned (`position: sticky`) as the layers scroll, which suits two columns only. Fixed 2026-12-04: pinned in two columns only. (c) REDcode's L2: edits reach the Desk's 3D tab, but not REDcode's own tab on the game file. As designed: a setup opened from a Desk entry edits that entry's copy, so only views of the copy follow it (EDGEmat #17); the game file's view keeps the game's look |

**Retests for the fixes (open):**

| # | Do | Expect |
|---|---|---|
| R1 | As step 3: click into layer 0's **Tiling** box once, then press the up arrow key five times without clicking again | Each press raises Tiling by 0.1 and the 3D view follows each; the box keeps the focus throughout |
| R2 | Make the setup editor's group narrow (under 800 px wide: drag the divider), so the map sits above the layers. Open layer 0's details and scroll down to its color swatches | The swatches stay below the map's caption ("Flat colors laid out..."); the map scrolls away with the page, nothing draws over it |

**Scripted run of R1 and R2, 2026-12-04** (the EDGEweb session, on 64bf5dd): both as expected. R1: the box kept the focus, +0.1 a press (5.31 to 5.8, then 5.8 to 6.3 with the view following in 0.38 to 0.48 s, five uniform-only events, no new "3D view:" line). R2: in a 781 px group the swatches sat at 369 to 541 px, below the caption (126 to 158 px), the map scrolled off the top, nothing pinned. **A finding on R1's first run, right after the setup opened:** press 1 sent a plain event and the view did not change within 4 s; presses 2 to 5 sent uniforms but each was followed by a full render (1 to 2.9 s, five new "3D view:" lines). EDGEmat's: it learns which views draw a setup live only from a render made while the editor is open, so the first edit rendered fully, and the uniform events that followed reached the view before that render's shader was in place. Fixed 2026-12-04: once a setup opens, the views showing it draw it again through the editor, so the first edit already goes as numbers (R3).

**REDcode's L2 on the game file's own tab (the same run):** with the setup opened from Game Assets (**Open in EDGEmat** on the jacket's `.mlsetup`, which puts it on the Desk as a setup alone), REDcode's view of the game jacket got a plain event for each edit, rendered again (seven "3D view:" lines) and showed the same pixels; the same on the sector sign (`neon_24_open_arrow.mlsetup`). EDGEmat's: a setup alone on the Desk has no mesh of its own, so its edits matched no view; its events told every view, which drew the game's unedited setup. Fixed 2026-12-04: a setup alone on the Desk shows as edited on the game's meshes that use it, as a game file opened directly does (R4). A setup opened under a Desk **mesh** still shows on that entry's copy only (#17).

| # | Do | Expect |
|---|---|---|
| R3 | Close the setup editor. With the jacket's 3D view open, open the setup again (click the material under the `default` look on the Desk), wait 3 s, then at once click into **Tiling** and press the up arrow five times | One "3D view:" line within a few seconds of opening (the views drawing it through the editor), then none for the five presses; the view follows the first press as quickly as the fifth |
| R4 | REDcode's **Game Assets**, filter `t2_078_ma_jacket__samurai`, right-click `ml_t2_078_ma_jacket__samurai.mlsetup` › **Open in EDGEmat**. Open the game's `t2_078_ma_jacket__samurai.mesh` in REDcode's own 3D view (EDGEmat shading). In the setup editor, layer 0's **Tiling** up five times, then a color swatch | REDcode's view of the game jacket follows each edit, the first ones included; after the first render, by numbers (no new "3D view:" line). Afterwards **Don't Save** and remove the Desk line: the view goes back to the game's look |

**Scripted run of R3 and R4, 2026-12-04** (the EDGEweb session, on 634e09b): both as expected, and REDcode's L2 and L3's edit half now hold. R3: one "3D view:" line on opening, none for the presses; presses 1 to 5 followed in 376 to 465 ms, each by uniforms (the presses began about 8 s after opening, not 3). R4: REDcode's own view of the game jacket followed presses in 370 to 480 ms and a swatch in 438 ms, all by uniforms, the first included, no new "3D view:" line; the same pixels as at the start after Don't Save and again after removing the Desk line; the box kept the focus. L3 on the sector sign (`neon_24_open_arrow.mlsetup` from Game Assets): each press shown in 245 to 317 ms by uniforms, back to the same pixels after. Seen: opening a setup made every open 3D view draw again once (a hidden tab of the game jacket too), since the open-time draw of a setup with no mesh of its own tells every view; one render per view per opening, accepted.

### Open in EDGEmat on meshes only

Added 2026-12-01 (EDGEmat's to-do since REDcode #15 shipped file kinds in REDcode 0.10.5): in REDcode's **Game Assets** view, **Open in EDGEmat** shows only on a `.mesh`, `.mlsetup` or `.mltemplate`, not on every file. Needs REDcode 0.10.5 or later (an older one shows it on no game file).

| # | Do | Expect |
|---|---|---|
| 1 | REDcode's activity bar icon › **Game Assets** › its funnel (**Filter Game Assets**) › `t2_078_ma_jacket__samurai`: five files show. Right-click `t2_078_ma_jacket__samurai.mesh` (in `torso\t2_078_jacket__samurai`) | **Open in EDGEmat** is in the menu; choosing it puts the jacket on the Desk |
| 2 | Right-click `t2_078_ma_jacket__samurai.ent` (in `torso`), then `ml_t2_078_ma_jacket__samurai_masksset.mlmask` and `t2_078_ma_jacket__samurai_n01.xbm` (both in `textures`) | No **Open in EDGEmat** on any of them (the texture keeps REDcode's own entries) |
| 3 | Right-click `ml_t2_078_ma_jacket__samurai.mlsetup` (in `textures`) | **Open in EDGEmat** is there; it puts the setup on the Desk |
| 4 | Afterwards: on the Desk, both lines › **Remove** | |

**Scripted run, 2026-12-01** (the EDGEweb session, on e429550 in a trial EDGEkit, REDcode main 6d030cd): **passed**, all four steps. The `.mesh` and `.mlsetup` menus hold **Open in EDGEmat** (between Open as JSON and Copy Game Path); the `.ent`, `.mlmask` and `_n01.xbm` menus do not. The mesh put the jacket on the Desk; the `.mlsetup` put a setup line on the Desk and opened it; both lines removed.

### Hair view check

Added 2026-12-10 (M5 step 4, hair first of skin, hair and eyes): hair as `renderMaterials` sends it. Hair strands (`hair.mt`, `hair_blendable.mt`, `hair_hideable.mt`) are colored from their hair profile (`.hp`, the nearest `HairProfile` in the chain, else the template's): each texel's color is the profile's ID gradient at `Strand_ID` times its root-to-tip gradient at `Strand_Gradient`, its see-through `Strand_Alpha`, cut under `AlphaCutoff`; the shine flat from `RoughnessScale` plus `RoughnessBias`. **Unverified against the game:** the multiply, which end of `Strand_Gradient` is the root, and the shine. A hair cap is a gradient-recolor mesh decal whose `.mi` the mesh keeps in its own embedded files (`preloadExternalMaterials`), which Find did not read before. `npm run build` in `extensions\edgemat`, then `npm run hair-view-check` (`--save <folder>` writes the maps).

1. Takemura's hair (`base\characters\common\hair\hh_085_ma__takemura\hh_085_ma__takemura.mesh`): its two strand materials on `hair.mt`, each with its profile's stops, a color map and an `alphaMap` more than 30% clear; the main hair's strands darker than the sides' (since 2026-12-18: the root-to-tip gradient alone; the main one darkens from 0.6, the sides' from 0.75); the cap (`hair_cap`) on `mesh_decal_gradientmap_recolor.mt` with `decal` and an `alphaMap`.
2. The same strands under `red_merlot.hp`: the strands' mean color (weighed by the alpha) red over green and blue.
3. With `RenderOptions.basic` (pictures): a color map, no `alphaMap`.
4. `hairGradientAt` between and beyond its stops; `bakeHair`'s gradient and its cutoff, on two-pixel images; since 2026-12-18, a red ID gradient changes nothing.

**Since 2026-12-18** the rule is the game's, from the hair check's set 2: each texel's color is the root-to-tip gradient at `Strand_Gradient` over the whole lookup; the ID gradient does not color hair, and the sample count does not shorten the gradient.

| Run | Result |
|---|---|
| 2026-12-18, Claude, dev PC, game 2.51, `main`, with `strandPosition` | **Passed**, all 4 steps: the strand position read through the sRGB curve (fitted to the hair check: read raw, a gradient's root quarter would cover 29% of the shown strands, the game shows it as a thin edge at the base; through the curve 1%). Step 1: main 89, sides 110 |
| 2026-12-18, Claude, dev PC, game 2.51, `main` | **Passed**, all 4 steps with the new rule. Step 1: the main hair's strands 129, the sides' 148 (texture means; in the game the strands that show sit mostly in the upper range, so both look darker). Step 4: a red ID gradient gives 128,128,128 as without it. Smoke and unit tests pass |
| 2026-12-10, Claude, dev PC, game 2.5 | **Passed**, all 4 steps. Step 1: `takemura_custom_cards` (hb_001_ma_a__takemura.hp, 4 ID and 3 root-to-tip stops) mean 71,70,70, 63% clear; `takemura_custom_cards_2` (the `_sides` profile) mean 113,112,112, 63% clear; the cap a decal. Step 2: 88,37,40. Looked at: grey strands darkening toward one end, clear between the cards' strands |

### Hair in the 3D view

Added 2026-12-10 (M5 step 4), for EDGEweb's script. Set-up: EDGEmat main from 2026-12-10 (the hair commit or later), REDcode main (4ffac3e or later, which draws `alphaMap`), launch config **Run EDGEmat with REDcode main**. Until now EDGEmat sent nothing for hair, so REDcode drew it in its own plain color: EDGEweb's baseline pictures of 2026-12-10, on a459464, are the "before".

1. **HV1.** REDcode's **Game Assets** › **Filter Game Assets** › `hh_085_ma__takemura` › click the row `hh_085_ma__takemura.mesh`: it opens in REDcode's 3D view, with **EDGEmat** in the shading list in its top bar. Expected: the material line names no hair material as not rendered; the strands show with gaps between them, not as solid cards or rectangles, the main hair near black and the hair over the temples grey (since a7c9ee2, 2026-12-15; until then all grey); the cap on the scalp dark, with see-through edges.
2. **HV2.** Turn the view round the hair, and close on its lower edge. Expected: no strand card flickers or turns solid. Note any card that shows only from one side (a card seen edge-on or from behind may vanish: REDcode draws one side; to be asked of REDcode if so).
3. **HV3.** EDGEmat's **Find** view › the magnifier › `hh_085` › the mesh row's eye (**View in 3D**). Expected: the same as HV1.
4. **HV4, a look for the owner, later, beside the game** (Takemura spawned as in "Skin in the 3D view", SK4; he wears `takemura_custom`)**:** does the hair's color read as in the game: near black, with grey at the temples? (Until 2026-12-15 also meant to settle which end of `Strand_Gradient` is the root.)

| Run | Result |
|---|---|
| 2026-12-18, the owner, game 2.51, Ctrl+F5 "Run EDGEmat with REDcode main" on `main` (ea0133b, then `strandPosition`), Takemura spawned beside V | **HV4: not as in the game yet.** On ea0133b (the root-to-tip gradient alone) REDcode's 3D view drew the hair light grey all over where the game shows near black with a grey patch at the temple; with `strandPosition` "slightly darker", mid grey. The color rule is the game's (the hair check); what is left is shading: Takemura's strand material (`_master__long.mi`) sets `ShadowStrength` 0.9 and `ShadowMin` −0.4, the game's self-shadowing inside hair, which REDcode's view does not draw. Then the owner tuned it with **EDGEmat: Tune Hair Colors (test)** (cb873f7): a match needed curve 2.5, shift 0.5 (the maximum), per-strand mix 0.6 and darken 0.32 at Light 1×, and the same values read grey at Light 2.5×; in the game the hair is matte and dark in any light, with a grey band at the temple, where REDcode's view is glossy, its brightness follows the Light control, and the band barely shows. So the gap is REDcode's shading of hair (no strand highlight along `Flow`, no self-shadow; EDGEmat sends a flat roughness 0.3), asked as [REDcode #56](https://github.com/Edgemodders/REDcode/issues/56) with a base-color-only view; the tuned values are not adopted. **HV4 passed with the gap noted** (the owner, the same day: "we can do the release and simply push the hair shader as ongoing work and it will resolve when it resolves"), so the test passed |
| 2026-12-15 night, EDGEweb by script, `edgemat-main-a7c9ee2.vsix`, REDcode b87cbd9, REDbridge 0.24.0 | **HV1 to HV3: as expected** (the main hair near black, the temples grey, no flicker, no solid card). **But not as in the game**, beside the owner's picture: the grey is a wide band from the temple back toward the bun, where the game's is a small patch at the hairline; bright white streaks of shine where the game has a soft sheen. Measured on the owner's picture, the game's grey is gone by about halfway along the strands. HV4 is held until the hair check has been measured in the game |
| 2026-12-15, the owner, game 2.51, on 093232b | **HV4: failed.** "The hair model you mentioned is also all grey compared to the in-game hair". `hairGradientEnd` the same day (a7c9ee2) |
| 2026-12-11, EDGEweb by script, `edgemat-main-5642c8f.vsix`, REDcode main 37e5956 (#50's fix) | **HV2 again: as expected.** Hair all round from the back and the sides (the bun, hair all over); from the front the hair's arch and fringe, open below where the head would be; from below the scalp's dark inside with a rim of hair, a few small pale flecks. The bare disc is gone; cards facing away show. No solid cards; no flicker (0 pixels between two stills 2 s apart). The 0.5 cut: strands harder-edged, like cut ribbons, a little thinner at the tips, the soft wispy halo round the outline gone, the body denser and darker. A large black opening under the fringe from the hairline side: the cap's inside, the face opening of a hair mesh seen without a head (REDcode asked to judge). Read from the view: both strand materials `alphaMap`, no `opacity`; the cap `alphaMap` and `decal`. Left: HV4 |
| 2026-12-10 night, EDGEweb by script, `edgemat-main-5642c8f.vsix`, REDcode main 4ffac3e, a trial EDGEkit | **HV1 to HV3: as expected**, with notes. Before (fad6c3e): no material line, `data-materials` `{}`, the strands solid pale green-grey cards, the cap a solid beige shell. After: "EDGEmat: approximate"; the tooltip "takemura_custom_cards: cut out / takemura_custom_cards_2: cut out / hair_cap: decal", none not rendered; both strand materials with `alphaMap`, the cap with `alphaMap` and `decal`. HV1: fine separate strands with gaps, no solid cards; they read mid-grey with bright highlights, lighter than "dark grey" (the shine is unverified); the cap dark. HV2: no card solid in five views, no flicker (three frames 2 s apart, 0 pixels differ); **cards facing away are not drawn** (from the front and below the cap shows as a large dark disc with hair round its rim; a hollow at the left close up): asked of REDcode as [REDcode #50](https://github.com/Edgemodders/REDcode/issues/50); REDcode found the cause on its side (a cut-out drawn blended without depth, so the scalp covered the hair), fixed on its main 37e5956, nothing to change in EDGEmat: HV2 to rerun on it. HV3: the same through Find (`hh_085`, 9 meshes). Route: Game Assets has **Open in Editor**, not View in 3D (HV1 reworded). Before and after pictures were taken at different canvas widths (764 and 992 px), so not a true side-by-side. HV4 left (the owner's, beside the game) |

### Skin view check

Added 2026-12-11 (M5 step 4, skin): skin as `renderMaterials` sends it. Skin (`skin.mt` and its kin) already came through as a textured material (its `Albedo`, `Normal` and `Roughness`). What was missing is a look's skin tone: every head and body look (`01_ca_pale` to `06_bl_dark`, the NPC variants) points at the same color texture and sets its tone as `TintColor` at `TintScale` through `TintColorMask`, so every tone drew pale. Now the color texture moves toward itself times `TintColor` (a multiply), by `TintScale` times the mask's red; that keeps the six tones in their names' order, pale to dark (a first reading, toward the tint over the texture's mean, drew the light tints of senna and almond lighter than pale: EDGEweb's SK2, fixed 2026-12-12). **Unverified against the game:** the blend, and what the mask's green and blue mean (the face's mask has red near full over the skin, green low on the chest, blue high there). Subsurface scattering (the skin profile, `.sp`) is not drawn: perhaps a REDcode request after the owner's look. `npm run build` in `extensions\edgemat`, then `npm run skin-view-check` (`--save <folder>` writes each look's color map).

1. Takemura's head (`base\characters\main_npc\takemura\h0_001_ma_a__takemura\h0_001_ma_a__takemura.mesh`), looks `01_ca_pale`, `03_ca_senna` and `06_bl_dark`: the skin material sends color, normal and roughness.
2. `01_ca_pale` (TintScale 0) has no tone; `06_bl_dark` has TintColor 63,51,39 at 0.845 through the face's mask, and its color map's red is under 65% of the pale one's on the forehead, the neck and the chest; `03_ca_senna` (202,177,153 at 0.7) lies between them on the forehead. Senna added 2026-12-12.
3. `skinTone` on two-pixel images: scale 0 and a black mask change nothing; at full strength each texel is multiplied by the tint color.

| Run | Result |
|---|---|
| 2026-12-12, Claude, dev PC, game 2.5, the multiply, with senna | **Passed**, all 3 steps. Step 2: forehead 181,144,123 to 66,47,35, neck 184,147,120 to 67,48,34, chest 172,135,105 to 62,44,30; senna's forehead 155,113,89 |
| 2026-12-11, Claude, dev PC, game 2.5 (the first blend, over the texture's mean) | **Passed**, all 3 steps. Step 2: forehead 181,144,123 to 88,74,62; neck 184,147,120 to 89,76,60; chest 172,135,105 to 83,70,53. Looked at: the dark look evenly darker and browner, its detail kept |

### Skin in the 3D view

Added 2026-12-11 (M5 step 4), for EDGEweb's script. Set-up: EDGEmat main from 2026-12-11 (the skin commit or later), REDcode main, launch config **Run EDGEmat with REDcode main**.

1. **SK1.** REDcode's **Game Assets** › **Filter Game Assets** › `h0_001_ma_a__takemura` › click the row `h0_001_ma_a__takemura.mesh`: it opens in REDcode's 3D view on its first look, with **EDGEmat** in the shading list in its top bar (the looks are in the appearance list beside it). Expected: the face drawn in its texture (pale skin, the stubble, the scar on the right cheek), lit, with relief; the material line names nothing as not rendered.
2. **SK2.** Switch the look to `06_bl_dark`, then to `03_ca_senna`. Expected: `06_bl_dark` clearly darker and browner than the first look, with the same detail (stubble, scar, pores); `03_ca_senna` between them, a little darker than the first look and well lighter than `06_bl_dark`. Nothing else changes.
3. **SK3.** EDGEmat's **Find** view › the magnifier › `h0_001_ma_a__takemura` › the look row `06_bl_dark` › its eye (**View in 3D**). Expected: as SK2's `06_bl_dark`.
4. **SK4, a look for the owner, beside the game:** Takemura in the game (Claude spawns `Character.Takemura`, appearance `goro_takemura_ronin_shirt`, through REDnode's `world_spawn`) beside the same head in REDcode's view on `03_ca_senna`, the look he wears in the game (`goro_takemura.app`; since 2026-12-15, before it any dark-skinned face): does the tone read the same (how dark, how warm)? Then, if the game draws a head mesh spawned alone (not tried yet), the same for `06_bl_dark`. And does the skin look waxy without the game's soft light through it (subsurface scattering)?

| Run | Result |
|---|---|
| 2026-12-11 night, EDGEweb by script, `edgemat-main-b9514c8.vsix`, REDcode f102b6a, a trial EDGEkit | **SK1, SK3: as expected. SK2: failed on senna.** SK1: the face textured, lit, with relief (stubble, pores, the scar line on the jaw); "EDGEmat: approximate", nothing not rendered; the eye sockets empty (the head mesh alone). SK2: `06_bl_dark` clearly darker, a grey-brown, the same detail; **`03_ca_senna` paler and pinker than the first look**, not between. SK3: Find's look row `06_bl_dark` opens the 3D view on that look. **Fixed 2026-12-12**: the blend divided by the texture's mean, which lifted senna's and almond's light tints past pale; now a multiply (skin view check rerun, senna between). SK2 to rerun; SK4 left |
| 2026-12-12 night, EDGEweb by script, `edgemat-main-093232b.vsix`, REDcode 957102f | **SK2: as expected.** `03_ca_senna` lies between the first look and `06_bl_dark`. Mean colour of one forehead patch, same window size and angle: first look 182, 162, 145 (luminance 165); `01_ca_pale` the same; `03_ca_senna` 159, 128, 103 (133); `06_bl_dark` 62, 49, 42 (51). "EDGEmat: approximate"; pores, wrinkles and stubble the same in every look; back on the first look the picture matches the first to the pixel. Seen, not EDGEmat's: the 3D view opens on the back of the head; Game Assets draws only five rows at the trial's window size. SK4 left |
| 2026-12-15, the owner, game 2.51, Takemura spawned through REDnode 0.98.1 | **SK4: the tone matches** (`03_ca_senna` in REDcode beside the Takemura who wears it). "It does look waxy in REDcode": noted for M5 step 3 (the light through skin is not drawn). `06_bl_dark` was not compared in the game. **The test passed** |

### The menu on a plain part

Added 2026-12-16, the owner's ask ("Left clicking ... did nothing"): a click on a material with no layers opens a menu of what can go on it, since it has no setup to open. Editor only, no game, no key.

Set-up: copy `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` to a scratch folder and open the copy; EDGEmat and REDcode running.

| # | Do | Expect |
|---|---|---|
| PM1 | REDcode's **Project** view › `vending_parts.mesh` › right-click › **Open in EDGEmat**. On **THE DESK**, open its look (a layered part's setup may open by itself: leave it) and click a part whose line says "the model's own texture" | A menu titled with the part's name and its texture. Its box says "It has no layers, so there is no setup to open. What should go on it?" Under "Changes the project <the copy's folder>": **Use a Game Surface...** and **Use a Game Material...**; under "With an image service, or from a picture": **New Material Here...**. No **Back to the Model's Texture**, since the part wears it |
| PM2 | Escape | The menu closes; nothing changed on the Desk or in the project |
| PM3 | Click the part again › **Use a Game Surface...** › `car_paint` (one surface fits) › a color | As from the right-click menu: the message says what the part wears now, with **Open Setup**; the part's line has the layers icon and "multilayered" |
| PM4 | Click the same part again | No menu: its setup opens in the setup editor |
| PM5 | Right-click the part › **Use a Game Material...** › any, then click the part | The menu again (if that material has no layers), now with **Back to the Model's Texture**. Pick it: the line says "the model's own texture" |
| PM6 | REDcode's **Game Assets** › filter `he_001_ma_a__takemura` › the `.mesh` row › right-click › **Open in EDGEmat**. On the Desk, click `eye` | The menu, under "Changes this Desk entry". Escape |
| PM7 | EDGEmat's **Find** view › the magnifier › `he_001_ma_a__takemura` › the mesh › a look › click `eye` | The menu with **New Material Here...** only: a game mesh that is not on the Desk has no copy to change. Its box says to put the mesh on the Desk first for a game surface or material |

| Run | Result |
|---|---|
| 2026-12-17 night, EDGEweb by script, `edgemat-main-7f7a06d.vsix`, REDcode b68046b, REDbridge 0.24.0 | **PM6 and PM7 again, for the new wording: as written.** The Desk's menu: "In a color you pick. Then a click opens its setup."; Find's box: "No layers, so no setup to open. For a game surface or material, put the mesh on the Desk first.", with New Material Here alone |
| 2026-12-16 night, EDGEweb by script, `edgemat-main-0f4fabf.vsix`, REDcode b68046b, REDbridge 0.24.0 | **All 7 as expected.** The original project untouched. Read oddly, changed since: PM7's box did not say why two rows were missing; a second line was cut off in a 600 px menu; **Back to the Model's Texture** had no second line. Left as they are: the project keeps the part's `.mi` and `.mlsetup` after Back to the Model's Texture (its setup's tab stays open too), and Escape does not stop the first search for the game's materials (under 15 s, once per game version) |

### New color check

Added 2026-12-18 (design, "New colors"; M6's first step, on branch `next`): a color no surface has, as one more row in a copy of the surface. `npm run build` in `extensions\edgemat`, then `npm run new-color-check` (`--keep` leaves its scratch project and prints where).

1. `presetFor`: mid grey on a mid-grey surface gives 0.214 (mid grey in linear light over 2 × 0.5); white on a very dark surface is not reached and is clamped to 2.
2. `addSurfaceColor` on the dumpster's painted iron (`iron_cast_painted_01_300.mltemplate`, nearest to beige a grey at 0.163) with "beige": the copy at `...\iron_cast_painted\edgemat\iron_cast_painted_01_300.mltemplate` holds the game's colors and one more, `edgemat_d8c8a0`; asked again, nothing is written.
3. The dumpster's setup with layer 0 (its green paint) on the copy and the new color, saved into the scratch project with the mesh pointed at it, opened again: the color is known (no "draws it white" warning), named from the picked color, and layer 0's finish and bumps are as before.
4. View in 3D's bake of that mesh: where layer 0 shows alone, the mean color is within 0.08 of the beige picked.
5. A second copy (another project, "tan") merged into the first (`mergeOwnSurface`, as adding the Desk to a project does): both colors there.
6. The dumpster on a scratch Desk, its setup saved there on a new color, put into a project (`toProject`): the surface copy is among the files written, and no note says it is missing.

| Run | Result |
|---|---|
| 2026-12-20, Claude, dev PC, `main` | **Passed**, all 6 steps. Step 6: 3 files written, the surface copy with them, no note that it is missing |
| 2026-12-18, Claude, dev PC, game 2.51, branch `next` | **Passed**, all 5 steps. Step 2: 905 colors (the game's 904), `edgemat_d8c8a0` = 0.688 0.586 0.349. Step 4: 44,950 mask pixels, mean #d8c8a0, 0 apart. Step 5: 906 colors. Smoke, unit tests, the live check and the MCP annotations check pass |

### EDGEmat on Linux

Added 2026-12-18 ([#27](https://github.com/Edgemodders/EDGEmat/issues/27), for EDGEkit's Linux test, [EDGEkit #11](https://github.com/Edgemodders/EDGEkit/issues/11); built on the branch `next`, merged into `main` 2026-12-18). The first stage, as REDcode's ([REDcode #54](https://github.com/Edgemodders/REDcode/issues/54)): reading and editing game files through REDbridge on Linux. Built: REDbridge found as `REDbridge` (not `REDbridge.exe`), the game found in a Flatpak or native Steam library, game paths turned into real folders on disk (`onDisk`, `asGamePath`), and a `linux-x64` VSIX in the release workflow's artifact (never published until the owner says so). Not built (the second stage): files shared with REDnode inside the game's Proton prefix (Wardrobe Designer's data, the keys). Nothing here has run on Linux yet.

Before: the owner's Linux laptop (Pop!_OS 22.04, Flatpak Steam, game 2.51 under Proton); VS Code; REDbridge's Linux build (the `REDbridge-zip-linux` artifact from a build-only run on REDbridge's `linux-native` branch), unpacked, with `chmod +x REDbridge`; EDGEmat's `edgemat-<version>-linux-x64.vsix` from a build-only run of EDGEmat's Release workflow (`gh workflow run release.yml --ref main`, without the release box, its artifact **EDGEmat-build**).

| # | Do | Expect |
|---|---|---|
| L1 | `code --install-extension edgemat-<version>-linux-x64.vsix`. In VS Code's settings, **EDGEmat: Bridge Path** = the folder holding `REDbridge` | The EDGEmat icon in the activity bar |
| L2 | Open EDGEmat's side bar | **Output › EDGEmat** names the game folder it found (under `.var/app/com.valvesoftware.Steam/...` for Flatpak Steam) and starts REDbridge; **Game Materials** builds (386 surfaces, 131 microblends, as on Windows) |
| L3 | **Find** › the magnifier › `medium_dumpster_a`, Enter; the mesh line's **+** (Add to Desk); on the Desk, `appearance_4` › `ml_medium_dumpsters_masksset_all` | The setup editor shows the dumpster's 11 layers and its map |
| L4 | Layer 0's color: another swatch; then Ctrl+S | The map changes. The Desk entry's folder (`~/.cache/EDGEmat/desk/items/<id>/source/archive`) holds `base/environment/decoration/garbage/bins/medium_dumpster/textures/ml_medium_dumpsters.mlsetup` as real folders, not one file whose name has backslashes |
| L5 | The Desk line's **+** (**Add to Project**) › a new empty project folder | The project's `source/archive` has the setup and the mesh in real folders |
| L6 | **Reveal in File Explorer** on the project's setup (EDGEmat's **Project** view, right-click) | The system's file manager opens on that folder |

| Run | Result |
|---|---|

### Actions on a part in the 3D view

Added 2026-12-21 (the owner's go): REDcode #57 lets the tool that opened a model offer its own actions on a right-click of a part. EDGEmat's **View in 3D** opens a mesh file on disk (a Desk entry's copy, a project's mesh) with five actions, which run the Desk's part commands on the part clicked. Start: Ctrl+F5 with **Run EDGEmat with REDcode main** (REDcode 07a504b or later; #57 is not in 0.10.20 released). No game needed. For EDGEweb's script.

| # | Do | Expect |
|---|---|---|
| AP1 | **Find** › **Search...** › `medium_dumpster_a`, Enter › **+** on `medium_dumpster_a.mesh`. On the Desk, the look `appearance_4` › its eye (**View in 3D**) | REDcode's 3D view on `appearance_4` |
| AP2 | Right-click the dumpster's green body without dragging | A small menu at the pointer: the part's material name on top (`ml_medium_dumpsters_masksset_all`), then **Use a Game Surface...**, **Use a Game Material...**, **Compose a Material...**, **Match a Picture...**, **Edit Looks...**, **More for This Part...**. The body is outlined. Escape closes it |
| AP3 | Right-click the body › **Use a Game Surface...** › `iron cast painted 01 300` › a red | "... now wears iron cast painted 01 300, ..." as on the Desk. The 3D view draws the body red; on the Desk the dumpster reads "edited on the Desk" |
| AP4 | Right-click the body › **Edit Looks...** | The Looks tab of the dumpster, on `appearance_4`, the body's new material on it |
| AP5 | Right-click a graffiti patch (`z_decals_a`) › **More for This Part...** | The menu of what can go on it, titled with `z_decals_a`, as a click on its row on the Desk gives |
| AP6 | Open the same dumpster from **Find** by its eye on the mesh line (the game's file), and right-click a part | No EDGEmat actions: a game file opened by path cannot change; the right button pans as before |
| AP7 | With REDcode 0.10.20 (released, no #57), View in 3D on the Desk's dumpster | It opens on the look clicked, as before, with no error; a right-click pans |

| Run | Result |
|---|---|
| 2027-01-01, EDGEweb by script, the packaged 0.6.0, REDcode main 82d1c77 | **Passed**, AP1 to AP7 (AP7 with REDcode 0.10.20); AP1 again on the repacked file (591d97b). AP3: the message and the Desk changed at once, the 3D view drew the red 6 to 21 s later on a busy PC |
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **Passed**, AP1 to AP7 as expected (AP7 with REDcode 0.10.20). Found beside it: AP2's menu also has **Match a Picture...** (the step names it now); a right-click can pick the hidden part `off` lying in front (`chunk_invisible.mi`), asked of REDcode |

### Match check

Added 2026-12-22 (design, "Match a picture", T1 Suggest). `npm run build`, then `npm run match-check` in `extensions\edgemat` (needs the game and the library; the first run reads every surface's textures, about two minutes, kept in `%LOCALAPPDATA%\EDGEmat\looks.json`). Each picture is a game surface drawn as the bake draws it, so the right answer is known. It prints the folder of the pictures it made (used by the hand test below).

1. One surface, three kinds (denim camo, galvanized steel, bull leather), each in a colorful preset: one region; its color found within 0.03; the surface itself or its group among the five kept.
2. Denim and galvanized steel side by side in two colors: two regions near half each, each color found within 0.03.
3. The denim with a light-to-dark slope painted over it (as Tripo bakes in shading): still one region.
4. Brushed aluminium, whose color map is flat (its brushing is in its bumps), with the word `metal`, roughness 0.1 and metal 1: the first surface is a metal, its metal 0.8 or more.
5. With pictures: the region map, one strip per region as wide as its tiles, a picture per surface.
6. Added 2026-12-25 (#31), a plain `#31363b` picture with the part's own normal map: on a flat one nothing to add, every surface's bumps turned down and none bumpier than the part, each in a preset within 0.005 or a new color; on a bumpy one the surface may be bumpy.
7. Added 2026-12-25 (#32), black strokes 6 pixels wide on yellow, their edges blended, given as two regions: the yellow within 0.01 of its color, the black within 0.03.
8. Added 2026-12-28 (#36), an even wall: `concrete_new_dirty` with a third of its contrast taken off, the word `concrete`: the first surface is no busier than the picture, with no tiling given, with 2 and with 9.

`node scripts/match-check.mjs --picture <file> [--normal <file>] [--used <file>] [--words <w>] [--roughness <v>] [--metal <v>]` matches any picture and prints the answer, with no pass or fail.
9. Added 2026-12-30, lettering in the picture's own split: a yellow sign with dark strokes 4 pixels wide of 512, a dark band with cream letters, a grey frame. Four regions, each color within 0.03, and 93% of the strokes' pixels in their own region. The same picture given as one mask names the colors it also covers. Wooden planks with dark, sharp gaps stay one region.

| Run | Result |
|---|---|
| 2027-01-01, Claude, dev PC, after surfaces with a motif (camo, logos, plaid) cost more | **Passed**, all 30. Banned outright, the camo denim no longer found itself, so it is a cost, not a ban |
| 2026-12-30, Claude, dev PC, with step 9 (lettering) | **Passed**, all 30. Also on 16 generated textures (EDGEfab's sign, wall, vending machines, oil drum and crate), looked at one by one. The sign built on the dumpster's body: every letter readable in the bake. The build check passes, its dumpster as before (0.026) |
| 2026-12-28, Claude, dev PC, with step 8 (#36) | **Passed**, all 26. On the way: a surface was measured with its few strong marks and a picture without, so denim read as busier than a picture of itself; both are measured without now, and each surface finds itself first (denim at 0.06). EDGEfab's painted building, its wall marked out by hand, tiling 9: `factory floor cracked` in a new color, 0.037 from the picture, where `concrete new dirty` was 0.047 and looked blotchy |
| 2026-12-25, Claude, dev PC, with step 7 (#32) | **Passed**, all 23. EDGEfab found it on a real sign: black letters came out `#403c35` for `#131b24` |
| 2026-12-25, Claude, dev PC, with step 6 (#31) | **Passed**, all 22. On EDGEfab's neon vending box, each part with its own normal map: body, back and base read as flat (tilt 1.71, 1.61 and 0.2 degrees) and get flat, even surfaces in a new color. Found on the way and fixed: with new colors nearly free, a rusty steel won, its rust kept under the new color (a surface's own spread of hues now counts); a part's painted edges counted as its texture (its usual pixel counts now, not the mean); the base's small islands were all edge (measured on a larger copy) |
| 2026-12-22, Claude, dev PC | **Passed**, all 18 checks; each surface first in its own list. Found on the way and fixed: a surface's threads and painted-in shading split it into regions (the picture is smoothed first, and regions closer than 0.06 stay one); detail was measured in absolute lightness, so a darker color looked smoother (now over the lightness); one scale only (now 256, 128 and 64 pixels a tile, the closest counts); the word `metal` also matched a fabric called "nylon metallic" (a category word now keeps to its category). Also tried on a Tripo texture (EDGEfab's neon vending box, its largest part, 2048 pixels): 28% black padding left out, two regions (dark navy 74%, lighter blue 26%); with `metal painted`, painted cast iron and painted metal floor in a cool dark grey first. Look is rough on such a texture: its islands' painted shading counts as detail, so words matter most there |

### Color check

Added 2026-12-22 (the owner's go; design, "Match a picture"): how the game draws a layered surface's color preset. EDGEmat's swatches (and `mat_colors`' `near`) show a preset as a screen color; the bake draws it as preset × 2 × the surface texture's mean, in linear light. `npm run build`, then `node scripts/color-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ColorCheck"` makes the project and packs it: three copies of `engine\ink\util\advertisement_plane.mesh` (a 1 m square lying flat) at paths of their own.

| Panel | Mesh | Material |
|---|---|---|
| A | `edgemat\tests\color\panel_a_bake.mesh` | Plain textured (metal_base), flat grey 135 of 255: the bake's prediction |
| B | `edgemat\tests\color\panel_b_surface.mesh` | One layer: `plastic_pattern_bubble_01_30` (its color texture a flat grey, mean 0.5) in preset `7be2de_d42857` (0.241 grey), always rough, not metal, no bumps |
| C | `edgemat\tests\color\panel_c_swatch.mesh` | Plain textured, flat grey 62 of 255: the swatch's prediction |

All three rough and not metal, so only the color differs. In the game, through REDnode's Shadow Box (same lamp, same view, same tone mapping), with the owner's yes to install the archive:

| # | Do | Expect |
|---|---|---|
| CK1 | Shadow Box `show` with the three meshes, A at x −1.2, B at 0, C at +1.2, and the archive in `files`; a view from above (about 60°) | Three grey squares on the floor |
| CK2 | A picture (`game_image`); the mean grey of the middle of each square | **Look:** does B match A (the bake) or C (the swatch)? Under one lamp the squares can be compared with each other, whatever the exposure |
| CK3 | Turn the lamp (`light` around 90°, then 180°) and take a picture each time | The same answer each time |

| Run | Result |
|---|---|
| 2026-12-22, Claude, in the owner's game (Shadow Box through REDnode, each call allowed in the game; the archive installed by the box's `files`) | **Passed: the bake is right, the swatches are not.** Mean grey of each square's middle in `game_image` pictures (SDR from HDR, approximate). Lamp from the side (around 65°, above 45°): A 187, B 218, C 107 (A at the edge of the lamp's pool). Lamp overhead (above 88°): **A 212, B 214, C 121**. Which square was C was checked by taking it out of the box. So a preset is drawn as preset × 2 × the surface texture's mean, in linear light, and a swatch showing the preset as a screen color shows it far too dark (here 62 for what the game draws as 135). Its archive, and those of the shine, metal and bumps, and dumpster checks, were taken out of the game on 2026-12-22; to run one again, give its packed archive to `show`'s `files` |

### Shine in the game

Added 2026-12-22 (after the color check; design, "Toward the game's look"): how the game reads a layered surface's roughness presets. The bake takes a roughness map through the layer's In preset, then its Out preset (each scale × x + bias, clamped). `npm run build`, then `node scripts/game-shine-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ShineCheck"` makes and packs the project, three floor panels as in the color check, all dark grey 70 (the color as the game draws B's preset) and not metal:

| Panel | Mesh | Material |
|---|---|---|
| A | `edgemat\tests\shine\panel_a_bake.mesh` | Plain (metal_base): ebony's own roughness map, each pixel through the bake's reading (In then Out): about **0.09**, glossy |
| B | `edgemat\tests\shine\panel_b_surface.mesh` | One layer: `ebony_straight_polished_02_hrz_300`, its default In preset (scale 1.889, bias −0.889), Out `null` (as it is), not metal, its weakest bumps |
| C | `edgemat\tests\shine\panel_c_other.mesh` | Plain: the same map through the Out preset alone (In ignored): about **0.52**, satin |

A and C repeat their maps as often as B's layer does. In the game, through the Shadow Box:

| # | Do | Expect |
|---|---|---|
| SH1 | `show` the three meshes (A at x −1.2, B at 0, C at +1.2) with the archive in `files`; the view from around 90°, above 35°; the lamp opposite it (around 270°, above 35°, distance 6), so a glossy panel catches its reflection | Three dark squares, at least one with a bright reflection |
| SH2 | A picture (`game_image`); each square's brightest part and its spread | **Look:** does B shine like A (a tight, bright reflection) or like C (a broad, dim sheen)? |
| SH3 | Turn the lamp 20° each way and take a picture each time | The same answer |

| Run | Result |
|---|---|
| 2026-12-22, Claude, in the owner's game (Shadow Box 0.1.9 through REDnode, each call allowed in the game; the archive installed by `files`) | **Passed: the bake's reading is right** (In preset, then Out). With the three side by side and the lamp opposite the view, the reflection falls only on the middle panel, so each was then shown alone in the middle under the same lamp (around 270°, above 35°, distance 6, beam 150) and view (around 90°, above 35°, 4.5 m). Mean grey of the panel's four corners, away from the highlight: **A 100 to 128, B 85 to 109, C 214 to 226**; A and B a tight white highlight on a dark panel, C a broad sheen over the whole panel. Found: `show` with one smaller object moves the lamp in (to 2.2 m), so set the lamp again after each `show`. SH3 (the lamp turned) not run: the answer is not close |

### Metal and bumps in the game

Added 2026-12-22 (after color and shine; design, "Toward the game's look"). `npm run build`, then `node scripts/game-metal-bumps-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_MetalBumpsCheck"`: two sets of three floor panels (`edgemat\tests\metal\panel_a.mesh`, `_b`, `_c`, and the same under `bumps`), each set in one grey and one roughness.

| Set | A, the bake's reading | B, the game's surface | C, the other reading |
|---|---|---|---|
| Metal | Plain, its metal map through the In preset, then the Out preset (1.0 on the map's mean) | `concrete_smooth_tile_hex_foil_5x6_02_300`, In (3.109, −1.878), Out (−1, 1) | The Out preset alone (0.47) |
| Bumps | Plain, the normal map's slopes times the preset (0.33) | `plastic_pattern_bubble_01_30` on that preset | The normal map as it is |

In the Shadow Box, A at x −1.05, B at 0, C at +1.05; the view from around 90°, above 65°, 3.2 m. Metal with the lamp at around 90°, above 70°, distance 6, beam 150, and again with A and C swapped; bumps with the lamp low from the other side (around 270°, above 25°). Set the lamp again after each `show`, and wait a moment after `look` before the picture.

| Run | Result |
|---|---|
| 2026-12-22, Claude, in the owner's game (Shadow Box 0.1.9) | **Passed: the bake's readings are right.** Metal (A and C swapped, seen from around 30° since the picture came before the view had moved): mean grey and fine contrast **A 92 and 0.108, B 97 and 0.102, C 139 and 0.035**. In the first picture the light was uneven across the panels, so only its pattern counts, and that agrees. Bumps, fine contrast: **A 0.068, B 0.064, C 0.209** |

### Match a picture in the game

Added 2026-12-22 (design, "Match a picture", T2's last check). `npm run build`, then `node scripts/game-build-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_GameBuildCheck" [--words <w>]` (default `metal painted`): two copies of the game dumpster, its look `appearance_1` (red paint) baked as the picture. **A** (`edgemat\tests\gamebuild\dumpster_picture.mesh`): the body wears the picture itself as a plain texture. **B** (`dumpster_built.mesh`): the body wears what `buildFromPicture` built from it (`tries: 3`). Both shown in the Shadow Box on `appearance_1` (the look that wears the changed body; the default look wears another).

| Run | Result |
|---|---|
| 2026-12-22, Claude, in the owner's game (Shadow Box 0.1.9 through REDnode) | **As expected, with two differences to work on.** Built with `metal painted`: painted cast iron with studs in red (55%) and a dark grey (27%), plain painted cast iron in a pale grey (18%); 0.043 from the picture in the bake. In the game both dumpsters are the same red with a dark band low on the front, where the picture has it. Differences: B carries the studs surface's large square relief, which the picture does not have (the word chose a surface by color and look, and the picture's look gives no relief to compare); and the picture's pale wear and brown rust specks read finer on A than on B. Found: the first `show` used the default look, which wears another body entry, so both looked green; `show` must name `appearance_1` |
| 2026-12-22, Claude, the same after the relief fix | **The studs are gone.** All three layers on plain painted cast iron, 0.033 from the picture (0.043 before), and in the game B is smooth painted metal as A is. Two causes: matching did not weigh raised shapes, and the part's size was read through the mesh's first look only, which does not wear this body, so a surface was stretched 7 times too large. Left: the picture's fine wear comes out as soft blobs, and its brown rust merges into the dark grey |
| 2026-12-22, Claude, the same after the fine wear fix | **As expected.** Four layers: red paint 54%, brown rust 21%, pale wear 15%, dark metal 10%; 0.024 from the picture. In the game B has ragged paint edges, pale scratches, rust drips and brown rust inside, where A has them. On the way: a first try's fourth region was only the blend of red and dark that smoothing makes (now a region's color must be in the picture as it is), and the red base showed as a thin line between rust and dark metal (a layer now reaches two pixels under the ones above it). Left: the rust is painted iron in brown, since `metal painted` holds for every region; a choice for that region gives it a rust surface |
| 2026-12-22, Claude, the same with `--region "2=rust"` | **As expected.** The brown is the game's thick rust, with its own grain and pits, on the other three regions' painted iron; 0.024 from the picture |

### Match a Picture

Added 2026-12-22 (design, "Match a picture", T1). For EDGEweb's script. Start: Ctrl+F5, the game folder set (REDbridge reads the surfaces). Before: run `npm run match-check` once in `extensions\edgemat`; its last line names a folder with `two.png` and `aluminium-brushed.png`.

| # | Do | Expect |
|---|---|---|
| MP1 | EDGEmat's side bar › **Game Materials** › its title bar's **...** menu › **Match a Picture...** | A file dialog titled "Match a Picture: the texture to match", for pictures |
| MP2 | Choose `two.png` from the check's folder | A box: "Match a Picture: what is it made of? (optional)" |
| MP3 | Leave it empty, Enter | A progress notice, then a list titled "Match a Picture: 2 regions, the best surfaces first", with two headings, **Region 1: 50% of the picture, ...** and **Region 2: 50% ...**, each with five surfaces. Each line: the surface's name, its color in words and hex and its category, and below it why it was chosen. In VS Code 1.81 or later each line has a small picture of the surface in that color |
| MP4 | Choose the first surface under Region 1 | Its surface page opens, and a message names it with its color ("EDGEmat: denim camo 01 30 in ...") |
| MP5 | The Explorer › right-click `aluminium-brushed.png` (add the check's folder to the workspace first) › **Match a Picture...** | No file dialog: the words box at once. Type `metal`, Enter: one region; every surface listed is a metal (category `metal` on each line) |
| MP6 | Command Palette › `EDGEmat: Match a Picture...` | The same file dialog as MP1 |
| MP7 | **Look:** in MP3's list, the small pictures | Does each look like its surface's name (denim like denim, steel like steel) in about the region's color? |
| MP8 | Added 2026-12-22 (T2). **Find** › **Search...** › `medium_dumpster_a`, Enter › **+** on `medium_dumpster_a.mesh`. On the Desk, open the dumpster › `appearance_4` › right-click the body (`ml_medium_dumpsters_masksset_all`) › **Match a Picture...** | The file dialog "Match a Picture: the texture to match" at once (the body is layered, so it has no texture of its own to offer; a part with one first gets a list of the two) |
| MP9 | Choose a picture: the match check's `two.png`; **Laid out for this part**; words `metal painted`, Enter. In the list of the picture's colors, choose the second and type `rust`, Enter; then **Build it** | The list titled "Match a Picture on ...: 2 colors": **Build it**, then each color with a square of it, its share and the surface it would get. After `rust`, the second names a rust surface and "from your words: rust". After Build it, a progress notice, then "EDGEmat: ml_medium_dumpsters_masksset_all now wears ... · ..., close to the picture" (or "very close"), with **Show the Comparison** and **Open Setup**. On the Desk the dumpster reads "edited on the Desk" |
| MP10 | **Show the Comparison** | A picture: `two.png` on the left, the built material's bake on the right, its two halves in the picture's two colors, the second a rust |
| MP11 | **View in 3D** on `appearance_4` | The body in one painted metal all over, the color of the picture's left half: all of this body's UVs lie in the left half of its texture. (A picture made for the body is MO5 and MO6, passed by the owner 2026-12-23) |
| MP12 | Added 2026-12-25 (#31), after `edgemat-main` with it. With a mesh in the open project that has a textured part with its own normal map (an EDGEfab prop before its game materials): right-click that part › **Match a Picture...** › **Its own texture**, no words, then **Build it** if a list of colors comes. Then **Open Setup** | The part wears its new surface with no error. In the setup, on a part whose normal map is flat, the layer's **Bumps** is the lowest or near it, not the surface's own |

| Run | Result |
|---|---|
| 2026-12-26, this session by script in a separate plain VS Code 1.151.1, `edgemat-main-c3eef9a.vsix`, REDcode 0.10.19, REDbridge 0.25.0, a copy of EDGEmat_PropParts | **MP12 as expected:** the vending machine's body (its panels flat in its normal map), no words: three layers, **no bumps**, **no bumps** and **faint bumps**. Two faults found and fixed the same day: surface copies made for tries that were not kept stayed in the project (two of them here), and the list of colors did not say a surface can give way to its next best (it named rust, the part got duct tape). Run again on the fixed build: only the copies the part wears are left |
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **As expected: MP1 to MP6, MP9, MP10** (MP3: nine of the ten lines read, the tenth below the list's edge). **MP8 and MP11 were wrong as written**, the build right: with one choice there is no list, and all of the body's UVs lie in the picture's left half, so it is one color all over. Both reworded, so the test passed. MP7, the small pictures in the list, was the owner's yes the day before (MO7 of "Match a Picture by the owner"). Found beside it: a mask set once came back empty when two were read at once (fixed the same night) |

### Match a Picture by the owner

Added 2026-12-23 (the owner asked for it; EM19). The feature as a modder meets it, in the F5 window (what the owner uses). Before: `npm run build` in `extensions\edgemat` (Claude does it: F5 does not build), then in VS Code on the EDGEmat repo, F5 or Ctrl+F5 with **Run EDGEmat**. The picture: `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_MatchTest\red_rusty_dumpster.png` (the game's red dumpster paint, laid out for the dumpster's body). The game is not needed.

| # | Do | Expect |
|---|---|---|
| MO1 | EDGEmat's side bar › **Find** › the magnifier › `medium_dumpster_a`, Enter. On the line `medium_dumpster_a.mesh`, its **+**. On the **Desk**, open that line, then the look `appearance_4` | The dumpster's materials under `appearance_4`; the body is `ml_medium_dumpsters_masksset_all` |
| MO2 | Right-click the body › **Match a Picture...** › **Choose a picture...** › the picture above › **Laid out for this part** › type `metal painted`, Enter | A list titled "Match a Picture on ...: 4 colors": **Build it**, then **brown, 54%** (the red paint; its square is brick red), **greyish brown, 21%** (the rust), **greyish red, 15%** and **dark grey, 10%**, each with a color square and a painted surface |
| MO3 | Choose **greyish brown, 21%** › type `rust`, Enter | The list again; that line now names a rust surface and "from your words: rust" |
| MO4 | **Build it** | A message that the body now wears the four surfaces, "very close to the picture", with **Show the Comparison** and **Open Setup** |
| MO5 | **Show the Comparison** | **Look:** the picture on the left, the result on the right: the same red, rust, pale wear and dark metal in the same places? |
| MO6 | On the Desk, the eye on `appearance_4` (**View in 3D**) | **Look:** the green dumpster is now red with rust, and it looks like worn painted metal? |
| MO7 | EDGEmat's **Game Materials** › the **...** in its title bar › **Match a Picture...** › the same picture › `metal`, Enter | A list of the picture's colors as headings, each with the metal surfaces that fit it best and a small picture of each. **Look:** do they look right for their color? Choosing one opens its page |

| Run | Result |
|---|---|
| 2026-12-23, the owner, in the F5 window | **Passed**, all 7 |

### Match a Picture reads a sign

Added 2026-12-30 (the owner asked for it: signs first). Lettering in the editor; a script can run it, the owner's word of 2026-12-30 through EDGEweb. It costs nothing. Before: `npm run build` in `extensions\edgemat` (Claude does it), then in VS Code on the EDGEmat repo, F5 or Ctrl+F5 with **Run EDGEmat**. The picture is a generated sign, cut in pieces as a model's texture is. The game is not needed.

| # | Do | Expect |
|---|---|---|
| MS1 | EDGEmat's side bar › **Game Items** › the magnifier › `medium_dumpster_a`, Enter. On the line `medium_dumpster_a.mesh`, its **+**. On the **Desk**, open that line, then the look `appearance_4` | The dumpster's materials under `appearance_4`; the body is `ml_medium_dumpsters_masksset_all` |
| MS2 | Right-click the body › **Match a Picture...** (this part has no texture of its own, so the file dialog opens at once) › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_MatchTest\kowloon_sign.png` › **Laid out for this part** › type `painted metal`, Enter | A list titled "Match a Picture on ...: 6 colors": **Build it**, then **yellow, 34%**, **black, 30%**, **muted yellow, 12%**, **grey, 12%**, **cool black, 10%** and **light greyish orange, 3%** (the cream letters). (Since 2027-01-01 only what the body shows of the picture counts; before, the whole picture did, with yellow at 53% and a dark red) |
| MS3 | **Build it** | A message that the body now wears the six surfaces, with **Show the Comparison** and **Open Setup** |
| MS4 | **Show the Comparison** | **Look:** the picture on the left, the result on the right. Can you read `OON` and the Chinese strokes on the right as well as on the left? (Only the pieces the body uses are drawn, so `CITY` is not among them) |

| Run | Result |
|---|---|
| 2026-12-30, through the core | The six colors as above, 0.053 from the picture, every letter readable |
| 2027-01-01, EDGEweb by script, the packaged 0.6.0 (`dist\0.6.0\edgemat-0.6.0.vsix`) | **Passed**, all four: MS2's colors and MS4's letters as the steps now say. The same six colors through the core the same day, with the part's shape; the old six without it |
| 2026-12-30, EDGEweb by script, `edgemat-main-2c8572f.vsix` | **Passed**, all four: exactly the six colors and shares, after 2.6 s. `CITY` reads as well as on the left; the Chinese characters can all be read, their thinnest strokes a little broken. MS2 reworded: no **Choose a picture...** list comes first on this part |

### Make a surface check

Added 2027-01-01 (design, "Match a picture", T3). `npm run build`, then `npm run make-surface-check` in `extensions\edgemat` (needs the game and the library). It works on a copy of the game's dumpster in a temporary folder of its own.

1. A region's piece: the largest square of a picture that is nearly all one color region, its painted-in shadow evened out, its pattern kept.
2. `writeSurface`: the `.mltemplate` and its three textures written; its own color reads as the picture's; the same picture again writes nothing.
3. `matchPicture` says when no surface has a region's pattern (planks), and does not for a plain picture.
4. `buildFromPicture` with `make` puts the planks on the part, closer to the picture than without, and lists every file it wrote. Without it, a note says the pattern is missing.
5. Two colors: one made, the other a game surface. The made one repeats so its planks keep their size.
6. Refused, with nothing written: a color in no piece large enough, and `make` with a picture that repeats.
7. The made surface by its path: on a part, as a layer, composed, and in a new color (added to the same file).
8. Into another project: its textures go along.
9. Only what the part shows is matched: an empty white texture with the part's own pieces painted green is one green.

| Run | Result |
|---|---|
| 2027-01-01, Claude, dev PC | **Passed**, all 9. The planks 0.016 from the picture, 0.045 with the best game surface. Also passed the same day, on the same code: unit tests, smoke, and the match, build, parts, layer, new part, desk parts, new color, compose, looks and MCP annotations checks |

### Make a Surface from a Picture

Added 2027-01-01 (design, "Match a picture", T3). A script can run it, and it costs nothing. Before: `npm run build` in `extensions\edgemat` (Claude does it), then in VS Code on the EDGEmat repo, F5 or Ctrl+F5 with **Run EDGEmat**, with REDcode installed. The game is not needed.

| # | Do | Expect |
|---|---|---|
| SF1 | EDGEmat's side bar › **Game Items** › the magnifier › `medium_dumpster_a`, Enter. On the line `medium_dumpster_a.mesh`, its **+**. On the **Desk**, open that line, then the look `default` | The dumpster's materials; the body is `ml_medium_dumpsters_masksset_all` |
| SF2 | Right-click the body › **Make a Surface from a Picture...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_MatchTest\planks.png` › **Satin** › **Strong** › type `old planks`, Enter | A message that the body now wears old planks, a surface made from the picture, with **Open Setup** |
| SF3 | Right-click `medium_dumpster_a.mesh` › **View in 3D** | **Look:** is the dumpster made of wooden boards, with dark gaps between them and the grain along them? |
| SF4 | Click the body. In the setup, open the layer, then its surface's **Open** | The layer wears old planks. The surface's own page shows the picture in its own colors, one color, and its ways to shine and its bumps. Its **Bumps** picture shows the boards' edges, not "One flat tone" |
| SF5 | Back in the setup, the layer's **Change...** | At the top **Make a surface from a picture...**, then **old planks** under **Made from pictures, here**, then the game's surfaces. Making one there puts it on the layer |
| SF6 | Right-click the body › **Use a Game Surface...** › **old planks** | Its colors start with **New Color...** and **The picture's own colors** |
| SF7 | On a part of a generated model in a project: **Match a Picture...** › **Its own texture** › in the words box type `metal painted`, Enter. In the list open a color | Only colors the part shows. Among its surfaces, **Make a surface from this part of the picture** |
| SF8 | On that part again: **Match a Picture...** | **The model's own texture** is offered |
| SF9 | Right-click `medium_dumpster_a.mesh` › **Add to Project...**, with a project open | The mesh, its material, and `base\surfaces\materials\made\edgemat\old_planks_<code>` with its three textures are in the project |

| Run | Result |
|---|---|
| 2027-01-01, Claude by script, on the final code, VS Code 1.151.1, REDcode main 385fd3f, REDbridge 0.25.0 | **Passed**, all nine: SF1 to SF3 and SF9 on the dumpster, SF4 to SF8 on EDGEfab's vending machine. Found on the way and fixed: the empty part of a model's texture was matched as material; a part matched once did not offer the model's own texture again; the surface's page tinted the picture with its own color, then showed it too pale. The last change, the Desk's row saying "one surface" in place of "a game surface", was made after this run and not looked at again |
| 2027-01-01, EDGEweb by script, the packaged 0.6.0 (built before the Bumps picture's fix) | **Passed**, SF1 to SF6 and SF9 (SF2 in 3.6 s, SF9 seven files in the project). Found: the surface page said "One flat tone" for the Bumps picture of boards that run across, since it was drawn from the sideways tilt only. Fixed the same day (`writeThumbnail`, unit tests in `scripts/thumbnail.test.mjs`; a made surface with such boards drawn and looked at). |
| 2027-01-01, EDGEweb by script, the repacked 0.6.0 (591d97b), REDcode main 82d1c77, REDbridge 0.25.0 | **SF4 passed**: the Bumps picture shows the six boards, light and dark lines at their edges |
| 2027-01-02, EDGEweb by script, the same file, REDcode main 5061bbc, REDbridge 0.26.0 | **SF7 and SF8 passed**, so all nine have on the packaged 0.6.0. SF7's step reworded: for the part's own texture the editor goes straight to the words, with no question how it is laid out |

**By the owner** (EM24, when they like; it does not hold 0.6.0). F5 with **Run EDGEmat**, no game.

| # | Do | Expect |
|---|---|---|
| SP1 | EDGEmat's side bar › **Game Items** › the magnifier › type `medium_dumpster_a`, Enter. On the line `medium_dumpster_a.mesh` press its **+**. On the **Desk** (top of the side bar), open that line, then the look `default` | Three materials; the body is the first, `ml_medium_dumpsters_masksset_all` |
| SP2 | Right-click the body › **Make a Surface from a Picture...** › `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_MatchTest\planks.png` › **Satin** › **Strong** › type `old planks`, Enter | A message: the body now wears old planks, a surface made from the picture |
| SP3 | Right-click `medium_dumpster_a.mesh` › **View in 3D** | **Look:** does the dumpster look made of wooden boards, with dark gaps between them? |
| SP4 | Right-click the body › **Make a Surface from a Picture...** again, with a picture of your own: a photo of a wall, cloth or metal, taken straight on. Choose its shine and bumps | **Look:** does the dumpster now look made of that material, with no clear seam where the picture repeats? |

| Run | Result |
|---|---|
| | Not run yet |

### A new surface in the game

Added 2026-12-30 (design, "Match a picture", T3's first step). Does the game draw a surface that is a mod's own, its `.mltemplate` and its textures both? `npm run build`, then `node scripts/game-surface-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_SurfaceCheck"`: three floor panels (`edgemat\tests\surface\panel_a_picture.mesh`, `panel_b_surface.mesh`, `panel_c_red.mesh`) with one picture, boards of four browns with a blue L.

| Panel | Wears |
|---|---|
| A | The picture on a plain material, with the same bumps and shine: what it should look like |
| B | The surface made from the picture (`writeSurface`), one layer |
| C | The same surface with a new color added (red) and its glossiest preset |

In the Shadow Box, A at x −1.05, B at 0, C at +1.05, one lamp straight overhead. **B like A** (the same browns, the L the same way round, the same number of boards) says yes. C red with a sharper highlight says the presets work on it. White, black or missing boards on B say no. The steps: [one sitting](#a-new-surface-and-the-match-service-one-sitting).

| Run | Result |
|---|---|
| 2026-12-30, outside the game | **As expected**: the textures in the game's own groups for surfaces, every preset read back, the bake of B 1.4 of 255 from the picture, packed |
| 2027-01-01, in the game, EDGEweb's run (REDnode 0.107.4, Shadow Box 0.1.17) | **Passed.** B like A: eight boards each in the same four browns, the same grain, the blue Ls the same way round and the same size. C: the same boards in red, with a clearly sharper white highlight where A and B stay matt. Its Ls are black, as they should be: a color multiplies the surface's texture, and red times blue is near black. No panel white or black |

### Match service

Added 2026-12-31 (design, "Match a picture", T4): Match a picture as a REDnode service for other packages. `npm run build` in `extensions\edgemat`, then `npm run check` in `packages\edgemat-service`: the built service with a stand-in for REDnode's `rednode` package, a small green picture with a rust-brown patch, and a copy of the game's dumpster in a temporary project. After a change to the service's comments, `npm run describe` writes `service.json` again (it needs REDnode's checkout beside this one).

In the game a small test package makes the calls, `packages\edgemat-service-check` (EDGEmat Match check, never shipped, asks for no permission). It builds into a project of its own, made first: `node scripts/service-check.mjs --project "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ServiceCheck"` in `packages\edgemat-service` (the folder must be new). The steps: [one sitting](#a-new-surface-and-the-match-service-one-sitting).

| Run | Result |
|---|---|
| 2026-12-31, Claude, outside the game | **Passed.** `match`: two colors, three surfaces each, in 3.4 s. `build`: two layers on the dumpster's body in 1.8 s, 0.012 from the picture, all five files there and worn by the part. A missing picture, a path that is not whole, a folder that is no project and a missing part are each answered with why. A caller that gives up stops the work, and the next call runs |
| | Not run in the game yet |

### A new surface and the Match service, one sitting

Added 2026-12-31 (EM23): the game half of the two tests above. Neither holds 0.6.0. **Steps 5, 6 and 8 are done** (EDGEweb's run, 2027-01-01). Left: the Match service, steps 1 to 4 and 7, about 5 minutes. A script runs step 4; the rest are the owner's.

The owner's yes to both of these came on 2026-12-31 (EDGEweb's morning page: during a test session). Before: the game running with REDnode and a save loaded. EDGEweb says when to start.

| What goes in | From | How | Comes out |
|---|---|---|---|
| `EDGEmat_SurfaceCheck.archive` (3.2 MB, three floor panels) | `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_SurfaceCheck\packed\archive\pc\mod` | The Shadow Box puts it into the running game (`show` with `files`), as on 2026-12-22. Not through EDGEdeck, no deploy. It lands in the game's `archive\pc\mod` | Step 8, with the game closed. Step 4 does not need it |
| EDGEmat Match and EDGEmat Match check | `E:\Modding\Cyberpunk 2077\EDGEmat\packages` | A development folder in REDnode. Nothing is copied into the game | Step 7 |

| # | Who | Do | Expect |
|---|---|---|---|
| 1 | Owner | Press **F10** and open the launcher's settings (the gear at the right of the Theme row). Switch on **Developer mode**. Under **Development folders** paste `E:\Modding\Cyberpunk 2077\EDGEmat\packages` and press **Enter** | The Mod Manager lists **EDGEmat Match** and **EDGEmat Match check**, both marked **DEV** |
| 2 | Owner | In the Mod Manager open **EDGEmat Match** and allow its one permission, REDbridge | It asks for nothing else, and **EDGEmat Match check** asks for no permission |
| 3 | Owner | Tell EDGEweb you are ready. When the test session window opens, tick only **Tools and assistants call mods**, then press **Allow** | The launcher's **TEST** line shows the minutes left. Then the script works for a minute; nothing shows in the game |
| 4 | Script | `test_call` with the tool `edgemat-match-check__run` | `ok: true`: two colors, two layers, files written into `Projects\EDGEmat_ServiceCheck`, and the wrong path refused. The Mod log has a line `EDGEmat Match check: ok` |
| 5 | Script | Shadow Box `show` with the three panels, A at x −1.05, B at 0, C at +1.05, the archive in `files`, one lamp straight overhead; then pictures | B like A: the same browns, the L the same way round, the same number of boards. C red with a sharper highlight. No panel white or black |
| 6 | Script | Close the Shadow Box and end the test session | The game is back as it was |
| 7 | Owner | When the script says it is done: in the launcher's settings, under **Development folders**, press **Remove** beside the folder | Both packages are gone from the Mod Manager |
| 8 | Script | When the game is next closed, delete `EDGEmat_SurfaceCheck.archive`, and only it, from the game's `archive\pc\mod` | It is gone; the game's other archives are as they were |

| Run | Result |
|---|---|
| 2026-12-31, step 4 outside the game | As expected with a stand-in for REDnode, on a copy of the project: two colors, two layers, the wrong path refused |
| 2027-01-01, steps 5 and 6, EDGEweb | **Passed**: see [A new surface in the game](#a-new-surface-in-the-game). The box closed again |
| 2027-01-01, step 8, EDGEweb, the game closed | **Done**: that one file deleted |
| | Steps 1 to 4 and 7 not run yet |

### View in Shadow Box

Added 2026-12-23 (the owner's ask; EM20), reworked the same day: a surface on a cube, a mesh as itself. Before: `npm run build` in `extensions\edgemat` (Claude does it), the game running with REDnode and a save loaded, then F5 or Ctrl+F5 with **Run EDGEmat**.

| # | Do | Expect |
|---|---|---|
| VB1 | EDGEmat's side bar, **Game Materials** › metal › a surface, such as `iron cast painted 01 300`. On its page choose a color, then press **View in Shadow Box** at the page's top right. The first time, allow EDGEmat in the game (F10) | A few seconds of packing, then in the game a cube in the black room in that surface and color, three sides showing. **Look:** is each side lit differently, the color the one chosen, and none washed out? |
| VB2 | Turn the cube with the mouse. Then choose another color on the page and press the button again | The light slides over the cube; then it changes color, seen from where you left it |
| VB3 | On the **Desk**, open `medium_dumpster_a.mesh` and point at the look `appearance_4`: press the half-dark circle on its line (also in its right-click menu) | The dumpster itself in the black room, in that look's materials. **Look:** does it look as that dumpster should? |
| VB4 | Under `appearance_4`, click the body `ml_medium_dumpsters_masksset_all`. In its tab change layer 0's color, do not save, and press the half-dark circle at the tab's top right | The dumpster in the box takes the new color, seen from where you left it |
| VB5 | Esc in the game | The game is back as it was |

| Run | Result |
|---|---|
| 2026-12-23, the owner, F5 window | **Passed**, all 5. Found beside it: in a narrow tab the surface page's swatches scrolled over the preview; fixed the same day ("Width check") |

### Width check

Added 2026-12-23 (the owner's finding in EM20). `npm run build`, then `npm run width-check` in `extensions\edgemat` (`-- --out <dir>` keeps a picture of every width): a surface's page and a setup's tab, a layer open, laid out by headless Chrome at 300, 400, 560, 740, 900 and 1300 pixels.

1. At each width nothing is wider than the page.
2. Scrolled down, the preview never covers the colors or the layers.

| Run | Result |
|---|---|
| 2026-12-23, Claude, before the fix | The surface page overlapped at 300 to 740 (the owner's finding); the setup's tab ran 70 to 226 pixels past the edge at 300, 400 and 900 |
| 2026-12-23, Claude, after it | **Passed**, both pages at all 6 widths. The Looks editor and New Material not measured: their previews do not stay in place, so they cannot overlap |
| 2026-12-24, Claude, with a third page: a setup as another tool's file (#30) | **Passed**, all three at all 6 widths; the picture shows the tool's title, **Save**, its save line, no path |

### Cube check

Added 2026-12-23. `npm run build`, then `npm run cube-check` in `extensions\edgemat`: the previews View in Shadow Box shows, packed, outside the game.

1. A game setup on the cube with an unsaved change and its game mask set: the packed setup has the change, the material names the game's masks.
2. A project's setup with a mask set and a surface (a new color) of its own: both come along.
3. One layer and no mask set: packed, with nothing left of the last preview.
4. One surface in a color, alone on the cube, one repeat a side.
5. A game mesh with an unsaved change to its setup: its material wears the change, with the mesh's own masks.
6. A project's mesh with an `.mi`, a mask set and a surface of its own: all come along at the preview's paths, none at the game's.
7. A mesh with no change wears the game's materials; a change no material names is said.

| Run | Result |
|---|---|
| 2026-12-23, Claude | **Passed**, 1 to 3. The cube seen in the game through REDnode's `shadow_box__show`, in the rusty dumpster's setup |
| 2026-12-23, Claude | **Passed**, all 7. Then `mat_preview` over stdio and `shadow_box__show`: painted iron in dark red on the cube, `medium_dumpster_a.mesh` and a vest (`t2_073_pwa_vest__tactic_collar2.mesh`) each draw as themselves; the lamp was twice too bright (the vest washed out) and was halved. An unsaved edit on a mesh not seen in the game yet (VB4) |

### Build check

Added 2026-12-22 (design, "Match a picture", T2 Build). `npm run build`, then `node scripts/build-check.mjs` in `extensions\edgemat` (`--keep` leaves the scratch project; `--picture <file> [--normal <file>] [--used <file>] [--words <w>]` builds any picture onto the dumpster's body and prints the answer). The known answer: the game dumpster's own body material (`ml_medium_dumpsters_appearance_1.mlsetup`, 11 layers) baked as View in 3D draws it, in the mesh's UV space as a Tripo texture is, then built back from that picture onto a copy of the dumpster.

1. Written: the mask set, the setup, its .mi and the mesh; one layer per region.
2. The result's bake against the picture: under 0.1 mean OKLab distance.
3. The setup opens with its mask set, every layer showing.
4. The comparison picture (the picture beside the bake) written.
5. A choice for region 1 (the second candidate) kept: layer 0 reads that surface.
6. Added 2026-12-22 (the search): with `tries: 3`, a region over 0.06 from the picture tries its next two candidates; no region comes out farther than with the best alone, and the setup on disk is the kept build's.
7. Added 2026-12-22 (`layout: "tile"`, a picture that repeats): one layer per region, each above the base scattered by a microblend (not the default), as Compose writes it; the setup opens with them; no comparison with the picture.
8. Added 2026-12-22 (relief and size): with `metal painted`, no layer takes a surface with raised shapes (studs, corrugation), and the part's size is read though only a later look wears the part.
9. Added 2026-12-22 (words for one color): with `metal painted` and `rust` for the brown region, that layer takes a rust surface and the others stay painted.
10. Added 2026-12-25 (#31), a flat part of one color, `#31363b`, with a flat normal map: compared with the picture though it has no layers, its color within 0.006 and under 0.6 degrees of bumps added; the same when its choice is built again from `choices`; the same for a surface the match did not list.
11. Added 2026-12-25 (#32), regions given by the caller: that grey with rust painted over part of it, fading at its edge, and pink lettering in no mask. The base's color is the clean grey's within 0.006 and no bumps added; the rust layer is a rust surface, with its own bumps; its mask is full inside, half at the fading edge and empty on the lettering; built again from `choices` it is the same.

| Run | Result |
|---|---|
| 2027-01-01, Claude, dev PC, now that only what the part shows is matched | **Passed**, all 11. The regions are counted without the unused parts, so step 9's brown is region 1. EDGEfab's vending machine, six parts from their own textures: 0.035 to 0.056 from the picture, in the dark greys and blues it has; before, the empty 30 to 81% of each texture was matched too, and the body came out white |
| 2026-12-28, Claude, dev PC, after #36 | **Passed**, all 11; the dumpster 0.026 from its picture without words, as before |
| 2026-12-25, Claude, dev PC, with step 11 (#32) | **Passed**, all 11. EDGEfab's vending machine body with rust painted over 15% and a pink block, `--given`: the base `#31373b` (`#31363b` clean), 0.002 from its color, 0.34 degrees of bumps added; `rust_thick_rough_01_300` where the rust was painted. Found on the way and fixed: the rust's edges were cut by the coarser used mask. Match check, unit tests, smoke and the MCP annotations check pass too. Not looked at in the game |
| 2026-12-25, Claude, dev PC, with step 10 (#31) | **Passed**, all 10; the dumpster 0.026 from its picture without words. EDGEfab's neon vending box (`--picture`, `--normal`, `--used`, `metal paint plastic`): body 0.003 from its color with 0.32 degrees of bumps added (0.014 and 1.15 before), base 0.002 and 0.32, back 0.013 and 0.46. Unit tests, match check and smoke test pass too. Not looked at in the game |
| 2026-12-22, Claude, dev PC, with step 9 | **Passed**, all 9: `rust_thick_rough_01_300` for the brown, painted iron for the rest |
| 2026-12-22, Claude, dev PC, after the fine wear fix | **Passed**, all 8. Four regions and layers, 0.029 from the picture without words, 0.024 with `metal painted` |
| 2026-12-22, Claude, dev PC, with step 8 | **Passed**, all 8. Plain painted cast iron on all three layers (relief 0.026; its studs 0.115), 0.033 from the picture, tiling 7.1 from the part's 7.11 m. The match, compose, parts, layer and desk parts checks and the smoke test pass too |
| 2026-12-22, Claude, dev PC, with step 7 | **Passed**, all 7. The dumpster's picture as a repeating texture: the base 55%, the dark region 27% by `pattern_lines`, the pale grey 18% by `stone_veins_01` (whether those patterns look right is unverified) |
| 2026-12-22, Claude, dev PC, with step 6 | **Passed**, all 6. Region 3 (0.069) tried denim camo (0.089) and sequin (0.069) and kept its first; regions 1 and 2 were under 0.06 and tried nothing |
| 2026-12-22, Claude, dev PC | **Passed**, all 5. Three regions (red paint 55%, dark 27%, pale grey 18%), three layers, **0.045** from the picture (per region 0.032, 0.055, 0.069). Found on the way and fixed: the split stopped at one region on this picture (a seed on the yellow specks made a cluster under 3%; small clusters now fold into their neighbours, and a step needs 15% less spread, not 30%, since rust speckled over paint blends into a run of colors once smoothed); the masks came from the picture smoothed for splitting and turned the speckle into blobs (they now come from the picture smoothed one pixel; 0.053 before, 0.045 after). Without words it chose fabrics for a metal dumpster, as expected. `mat_match_build` over stdio: the vending box's Tripo texture onto the dumpster's body with `metal painted`: painted cast iron in two colors, 0.061 |

### Another tool's setup

Added 2026-12-24 ([#30](https://github.com/Edgemodders/EDGEmat/issues/30), from EDGEfab: its **Edit** on a prop's part opens the part's setup here). For EDGEweb's script. `npm run test:unit` covers reading the file. Before, in a scratch project of its own (a folder with `Scratch.cpmodproj` and `source\archive`): the game's `base\environment\decoration\garbage\bins\medium_dumpster\textures\ml_medium_dumpsters.mlsetup` extracted twice into `source\archive\words\`, as `plain.mlsetup` and `body.mlsetup`, and beside the second a file `body.mlsetup.edgemat.json` with `{ "title": "Medium Dumpster: body", "saveLabel": "Ctrl+S puts it on the prop", "owned": true }`.

| # | Do | Expect |
|---|---|---|
| OS1 | The Explorer › `plain.mlsetup` | As before: "Setup · project file", `plain`, the path with **Copy path**, a yellow **Save to Project** on the page and **Save to Project** on the tab bar, "Ctrl+S saves this project file; Ctrl+Z undoes." |
| OS2 | The Explorer › `body.mlsetup` | "Setup" alone, then `Medium Dumpster: body`. No path. **Save** in place of **Save to Project**, greyed out. "Ctrl+S puts it on the prop; Ctrl+Z undoes." No **Save to Project** on the tab bar |
| OS3 | Click a layer, change its color | **Save** lights up; "Edited, not saved yet." |
| OS4 | **Save** on the page | The file on disk changes, "Edited, not saved yet." goes and **Save** greys out. No question about a project, and no message |
| OS5 | Change a color again, Ctrl+S | The same as OS4 |
| OS6 | Command Palette › `EDGEmat: Save to Project...`, with `body.mlsetup` in front | A message: "EDGEmat: Medium Dumpster: body is kept by the tool that opened it. Ctrl+S puts it on the prop." Nothing is written |
| OS7 | Command Palette › `Developer: Reload Window` | The tab comes back with the same words as OS2 |
| OS8 | Go to `plain.mlsetup`'s tab, then back | The tab bar's **Save to Project** is there on `plain`, and not on `body` |

| Run | Result |
|---|---|
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **Passed**, OS1 to OS8 as expected |

### Remove closes REDcode's tab

Built 2026-12-21 (EDGEweb's finding that day); its own steps written 2026-12-24. For EDGEweb's script.

| # | Do | Expect |
|---|---|---|
| RT1 | **Find** › **Search...** › `medium_dumpster_a`, Enter › **+** on `medium_dumpster_a.mesh`. On the Desk, the look `appearance_4` › its eye (**View in 3D**) | REDcode's 3D view on the Desk's copy of the dumpster |
| RT2 | In **Find**, the eye on `medium_dumpster_a.mesh`'s own line | A second 3D view, on the game's file |
| RT3 | The Desk's line › **Remove** (and **Remove** again if it asks) | The line goes and the first 3D view closes by itself. The second, of the game's file, stays |

| Run | Result |
|---|---|
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **Passed**, RT1 to RT3 as expected |

### Search and Filter

Added 2026-12-20 (the owner's rule for every EDGE tool's side bar views, EDGEweb's `CLAUDE.md`, Conventions): **Search** (the magnifier) decides what a view holds; **Filter** (the funnel) narrows what it shows, in place, by exactly what was typed in a line's name or path, every word, in any order. Start: Ctrl+F5, no game needed for SF1 to SF4 and SF7. For EDGEweb's script. The matcher is core `filter.ts`, with unit tests (`scripts/filter.test.mjs`).

| # | Do | Expect |
|---|---|---|
| SF1 | EDGEmat's activity bar icon. Point at each view's header in turn: **Desk**, **Project**, **Game Materials**, **Game Items** | Each has a funnel (**Filter...**). Game Items also has a magnifier (**Search...**); nothing says Find |
| SF2 | **Game Materials** › the funnel › `car_paint metallic`, Enter | The list narrows to the car paint metallic surfaces, their groups open. The line above the rows starts **Filter: "car_paint metallic"** and gives the counts, the header reads **filtered**, and **Clear the Filter** (the clear-all icon) appears beside the funnel |
| SF3 | The funnel again › `nothing_like_this`, Enter | The list is empty, and its message says the filter "nothing_like_this" hides every surface and microblend. **Clear the Filter**: the whole list is back, and the header is plain |
| SF4 | **Game Items** › the magnifier › `dumpster`, Enter. Then its funnel › `lid`, Enter | The search's meshes (about 86), then only those with "lid" in their path: **Meshes 18 of 86**. The line above the rows reads **Search: "dumpster", 0 items, 86 meshes · Filter: "lid"** (the numbers as the search found them), the header **searched, filtered**, with one Clear in the title bar, **Clear the Filter**. (A mesh search, which needs no item list; an item search, such as `slim-fits`, works the same with the game's TweakDB) |
| SF5 | Press the Clear button. Press it again. Then search `dumpster` and filter `lid` again, and run **EDGEmat: Clear the Search** from the command palette (Ctrl+Shift+P); then search `medium_dumpster` | After the first: every hit of the search is back, and the button, in the same place, is now **Clear the Search**. After the second: the hits are gone and so is the button. After the palette: the hits are gone and the line above the rows reads **Filter: "lid"** alone. The new search is narrowed by it at once: **Meshes 4 of 18** |
| SF6 | Put two meshes on the **Desk** (Game Items' **+**). The Desk's funnel › part of one mesh's file name | Only that line shows, with its looks. The line above the rows reads **Filter: "..."**, the header **filtered** |
| SF7 | The Desk's funnel › `nothing_like_this` | One line: the filter hides all the Desk's lines; the Desk's welcome text does not show. **Clear the Filter** brings every line back |
| SF8 | With a filter on the Desk that hides it, put another mesh on the Desk from Game Items | A message: it is on the Desk, hidden by the filter, with **Clear the Filter**. Pressing it shows the line |
| SF9 | Added 2026-12-21 (EDGEfx's finding). On the Desk, open one mesh line and one of its looks, and fold another mesh line. Filter with a word that hides them, then **Clear the Filter**. The same in **Project** with a group folded, in **Game Materials** with a category open, and in **Game Items** after a search, with an item open | Each line comes back as it was: the open ones open, the folded ones folded. Before, a line a filter had hid came back with VS Code's default (folded, or open for Project's groups) |
| SF10 | Added 2026-12-23. The **Desk** with a filter on: point at its header | **Clear the Filter** wears the clear-all icon and **Clear the Desk...** a trash can, so the two do not look alike |
| SF11 | Added 2026-12-25 (the owner's rule for every tool). In each of the four views: the funnel › a word that finds something, Enter; then **Clear the Filter** | The funnel is filled while the filter is on, in the same place, and pressing it offers the filter to change. Cleared, it is an outline again |
| SF12 | Added 2026-12-25 (the owner's rule). **Game Materials** › filter `metal` › fold the group **metal**. Filter `metal painted`, then **Clear the Filter**. After the Clear, set a new filter that finds something in the folded line, then Clear again. The same, with words of your own, with a mesh line on the **Desk** (filter by the name of one of its looks or materials that is not in the mesh's own name), a group in **Project**, and **Meshes** in **Game Items** | The line stays folded under the second filter and after the Clear. The new filter opens it; after the second Clear it is folded. A line not folded by hand under the filter opens when the filter finds something inside it; one shown only for its own name stays as it was |
| SF13 | Added 2026-12-26 (the owner's words). The four views' names; then **Project** with a project open › the funnel › a word that finds a file; then make the side bar narrow; then **Clear the Filter** | The last view is **Game Items**, and no view, button or message says Find as a name. With the filter on, a line above the rows reads **Filter: "..."** in full and wraps in the narrow side bar; the header says **filtered** where there is room. Cleared, both are gone |
| SF14 | Added 2026-12-28 (the owner's rule for every tool, through EDGEweb). **Game Items** › the magnifier › `punk jeans`, Enter. Press the magnifier again, then Esc. Then **Clear the Search** | The magnifier is filled while the search is on, in the same place; pressed again, its box holds `punk jeans`. Cleared, it is an outline again. The command palette has one **EDGEmat: Search...** |

| Run | Result |
|---|---|
| 2026-12-28, this session by script in a separate plain VS Code 1.151.1, main with the filled magnifier, REDcode 0.10.19, REDbridge 0.25.0 | **SF14 as expected** (the others not run again) |
| 2026-12-26, this session by script in a separate plain VS Code 1.151.1, `edgemat-main-c3eef9a.vsix`, REDcode 0.10.19, REDbridge 0.25.0, a copy of EDGEmat_PropParts | **SF2, SF4, SF5, SF6, SF9, SF11, SF12 and SF13 as expected, so the test passed.** SF9 on the Desk with lines put there in the same session: folded lines stay folded. SF12 in all four views. SF13: a long line wraps over three rows in the narrowest side bar; no name says Find |
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **SF2, SF4, SF5 and SF10 as expected. SF9 failed on the Desk** (seen twice): a line put on the Desk in this session came back open after it was folded; Project, Game Materials and Find kept theirs. Fixed the same night (`folding.test.mjs`); SF9's Desk part to run again |
| 2026-12-21, EDGEweb by script, the rerun, `edgemat-main-f64fbe2.vsix` in EDGEkit, REDbridge 0.24.0, HUD theme | **SF4 and SF5 as reworded (a mesh search), and SF3's message, as expected, so the test passed.** `dumpster`: 0 items, 86 meshes, the line saying the item list could not be read; `lid`: **Meshes 18 of 86**; Clear the Filter keeps the hits, Clear the Search keeps the filter, `medium_dumpster` then **Meshes 4 of 18**; an emptied list names the filter; Game Materials' message reads "The filter "nothing_like_this" hides every surface and microblend. Clear the Filter to see them." The item search itself (`slim-fits`) waits on the game's TweakDB |
| 2026-12-21, EDGEweb by script, `edgemat-main-065a895.vsix` in EDGEkit, REDbridge 0.24.0, HUD theme | **Partly run.** SF1 to SF3 and SF6 to SF8 as expected; also two words in either order, capitals, a misspelt word, a folder word in Project. SF4 and SF5 not run: the game folder had lost its TweakDB, so Search failed. Found and fixed on f64fbe2: a failed search left its words in the header with no **Clear the Search** (it now stays in force with its Clear, and without the item list meshes are still searched, with a line saying why there are no items); Game Materials' empty message did not name the filter (it does now, in place of the welcome text). Open for the owner: the view is still named Find; the header is cut at the side bar's narrow width |

### Looks check

Added 2026-12-20 (design, "The Looks editor"; on branch `looks`): a game mesh's looks read and changed on a scratch copy. `npm run build` in `extensions\edgemat`, then `npm run looks-check` (`-- --project <folder>` builds the game's check project instead).

1. The dumpster (`medium_dumpster_a.mesh`): 6 looks, 11 materials, 22 submeshes; the body is submeshes 0, 8 and 15 at three distances, shared with two other looks than the one read; `off` reads as hidden.
2. A new look from `appearance_4` wears the same materials; the same name again, and a name with a space, are refused.
3. `ownMaterial` on the body: a new entry on all three submeshes with an `.mi` and a setup of its own, drawn byte for byte the same; the other looks keep theirs; asked again, nothing is written.
4. A dark red game surface on that copy shows in the new look only.
5. Another of the mesh's materials on the part, and on submesh 8 alone; a part, a material and a submesh that are not there are refused.
6. A part hidden with the game's invisible material, which the game has.
7. Undo: the mesh byte for byte as before, the new `.mi` gone; refused once another change came after.
8. Rename, then remove: the look's own material and files go with it. The game's own looks are refused.
9. A Desk entry with an added look goes into a project with its mesh and files; a project with its own copy of the mesh is asked about; the dumpster put on the Desk again is a new variation.
10. Takemura's hair, whose external material is in the mesh's preload list: hiding the cap and giving the cards their own material leaves the cap's own entry as it was.

| Run | Result |
|---|---|
| 2026-12-20, Claude, dev PC, game 2.51, branch `looks` | **Passed**, all 10 steps. The smoke test, unit tests, the compose, layer, Desk parts and MCP annotations checks pass; `mat_looks` list, add, own, hide and its refusals over stdio |

### The Looks editor

Added 2026-12-20, on branch `looks`. Start: Ctrl+F5 with **Run EDGEmat with REDcode main**, or the branch's VSIX beside REDcode 0.10.18 or later (REDcode main): an older REDcode, such as EDGEkit's built-in 0.10.13, opens a mesh on its first look and draws hidden parts white, so LK6 and LK7 need the newer one. No game needed. For EDGEweb's script.

| # | Do | Expect |
|---|---|---|
| LK1 | EDGEmat's activity bar icon › **Find** › the magnifier › `medium_dumpster_a`, Enter; the line `medium_dumpster_a.mesh` › **+** (**Add to Desk**). On the **Desk**, point at the look `appearance_4` › the palette icon (**Edit Looks**) | A tab **Looks: medium_dumpster_a.mesh**: 6 looks at the left, `appearance_4` chosen; at the right its parts, the body as "Layers: medium dumpsters", "Also worn in default, appearance_3", and a dashed box "Hidden: not drawn" |
| LK2 | **New Look...** › the name `mine`, Enter | `mine` at the bottom of the list, chosen, marked "yours", with the same parts. **Rename...** and **Remove** appear. On the Desk the dumpster lists `mine` and says "edited on the Desk" |
| LK3 | The body's **Change...** | A question: "In this look only" (default, appearance_3, appearance_4 stay as they are) or "In every look that wears it (4)" |
| LK4 | **In this look only** | The body is now `ml_medium_dumpsters_masksset_all_mine`, "Worn in this look only", and a menu opens: **Edit Its Layers**, **Use a Game Surface...**, **Use a Game Material...**, **Compose a Material...**. No New Material Here |
| LK5 | **Use a Game Surface...** › `iron cast painted 01 300` › a red | "... now wears iron cast painted 01 300, ...". The page's body says that surface and color |
| LK6 | **View in 3D** on the page | REDcode's 3D view on the look `mine`: the body red. In its look list, `appearance_4` is green as before |
| LK7 | Back on the page: `xdecal`'s **Hide**, then **View in 3D** | The part moves to "Not drawn in this look". The 3D view opens anew on `mine`. Submesh 1, the small dark tech marks `xdecal` draws on the body, is not drawn; the large graffiti stay, since they are other parts (`z_decals_a`, `_f`, `_e`) |
| LK8 | Press **Undo** once | `xdecal` is back among the parts |
| LK9 | Press **Undo** again | A message: not undone, the mesh or its materials changed since in another way (LK5's surface came after). Nothing changes; Undo is faded |
| LK10 | Choose `appearance_4`. Its body's **Wears** list › the material of `appearance_1` (`ml_medium_dumpster_masksset_a_appearance_1`); then **Undo** | The body changes, and `appearance_4` is marked "changed"; after Undo both are as before |
| LK11 | The Desk line's new-file icon (**Add to Project...**) › a scratch project. Then in the **Project** view right-click the dumpster › **Edit Looks** | The project gets the mesh and, under `edgemat\medium_dumpster_a\`, the look's `.mi` and `.mlsetup`. The Looks tab of the project's mesh shows `mine` with the red body, and says changes go to the project |
| LK12 | On the Desk's Looks tab choose `mine` › **Remove**. Then the Desk line › **Remove** | `mine` is gone from the page and the Desk, and the Desk line no longer reads "edited on the Desk" (unless a setup was edited there too). **Remove** on the Desk asks first when something is still changed, and closes the Looks tab and REDcode's 3D tab of that line (since 2026-12-21; before, the 3D tab stayed on a file that was gone) |

| Run | Result |
|---|---|
| 2026-12-21, EDGEweb by script, `edgemat-main-9b5efca.vsix` (the merge) beside REDcode main 584ae07 (0.10.20) | **LK1 whole, as expected, so the test passed**: Search found `medium_dumpster_a` by path (0 items, 2 meshes, the line saying the item list could not be read), **+** put it on the Desk, Edit Looks on `appearance_4` opened the Looks tab as written. LK6's first sentence held after the merge (the 3D view on the look clicked, the picture about 12 s after the press). Seen in passing: after the Desk line's **Remove**, REDcode's 3D tab of it stayed open on a file that was gone; fixed the same day (Remove and Clear the Desk close it) |
| 2026-12-21, EDGEweb by script, the rerun, `edgemat-looks-bd5ad79.vsix` beside a scratch build of REDcode main 87b912b (0.10.20), REDbridge 0.24.0, HUD theme | **As expected:** LK1's second half, LK2 to LK8, LK11 (Edit Looks in the Project view opens the project's Looks tab, no error) and LK12 (the Desk line no longer reads "edited on the Desk" after `mine` went). LK6: the 3D view opens on `mine`, the body red; `appearance_4` green with rust. LK7: submesh 1 listed "off", the small dark marks gone (434 pixels differ, all at those marks), the large graffiti unchanged. Seen: the 3D view follows a pick in its look list about 5 s late. **Not run:** LK1's first half. Looks of LK6 and LK7 put to the owner on EDGEweb's page |
| 2026-12-21, EDGEweb by script, `edgemat-looks-765ffb4.vsix`, EDGEkit's built-in REDcode 0.10.13, REDbridge 0.24.0, HUD theme | **Partly run.** LK1's second half, LK2 to LK5, LK8 to LK10 and LK12 as expected (LK9 refused as written). LK6 and LK7: the page as expected, but the 3D view opened on `default` and drew the hidden part white: REDcode 0.10.13 has neither `openMesh` with a look nor cut-outs, so they need REDcode 0.10.18 or later; LK7's wording also corrected (`xdecal` draws small tech marks, not the large graffiti). LK11: the project got the mesh and the look's `.mi` and `.mlsetup`, but **Edit Looks** in the Project view failed ("Cannot read properties of undefined (reading 'mesh')"): fixed. LK12: the Desk line still read "edited on the Desk" after `mine` went: fixed. LK1's Find half not run: the game folder had lost its TweakDB that night |

### Looks in the game

Added 2026-12-20. The questions: does the game draw a look EDGEmat added, a look's own copy of a layered material with one layer recolored, and a part hidden in a look? The project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_LooksCheck` (made by `npm run looks-check -- --project <folder>`, packed) holds the dumpster at a path of its own, `edgemat\tests\looks\dumpster_looks.mesh`, with three added looks. Nothing of the game's is replaced.

| # | Do | Expect |
|---|---|---|
| LG1 | With the game closed: the project's archive (`packed\archive\pc\mod\EDGEmat_LooksCheck.archive`) installed through EDGEdeck (the owner's yes first). Start the game, load a save in daylight | |
| LG2 | Claude, through REDnode: `world_spawn` the mesh four times in a row before V: `appearance_4`, `red_body`, `recolored`, `no_graffiti`; `game_image` of them | Four dumpsters side by side |
| LG3 | **Look** (the owner), from the left: the first is the game's green one | Yes or no for each: the second one plain even color with no rust (orange in the project of 2026-12-20, whose "dark red" was picked by the old swatches; dark red in one made since 2026-12-22); the third blue (pale in that project) where the first is green, with the same rust and scratches; the fourth green like the first, with no graffiti or stickers on it? |

| Run | Result |
|---|---|
| 2026-12-23, the owner, with Claude | **Passed: yes to all three.** Four dumpsters in a row with the sun behind V. The second came out orange and the third pale blue, where the test said dark red and blue: the project was made before the swatches were fixed, and the colors in its files are those (`#bf6c13` and `#7094be` by the bake's math, which today's swatches show). So the looks draw as made, and the color check's answer holds in daylight on a real mesh |
| 2026-12-22, Claude | LG1 half done: the archive installed through EDGEdeck at the owner's yes, the game closed. LG2 and LG3 wait for the game |

### Compose check

Added 2026-12-18 (design, "Compose a material"; on branch `next`): a whole layered material from a recipe in words on a prop's part, with no painted mask. Each layer's mask is one flat value, chosen so its microblend lets through the share asked (a layer shows where its mask and its microblend add up past 1). `npm run build` in `extensions\edgemat`, then `npm run compose-check` (`-- --project <folder>` builds the game's check project instead of a scratch one, packed, with the bake as `baked-beige_weathered.png`).

1. Coverage words as shares (all 1, most 0.7, half 0.5, patches 0.3, light wear 0.15, scratches 0.08, specks 0.04, percentages, numbers); on a ramp microblend, `maskForShare` then `coveredShare` give back 10%, 30% and 60%.
2. `composeMaterial` on a copy of the game's air conditioner (at `edgemat\tests\compose\airconditioner_composed.mesh`) body (`rich_airconditioner_a_material_masksset`), as the look `beige_weathered`: painted iron in beige (made as a new color), light rust through `scratches_and_flakes_a`, dirt patches through `dirt_stains`. The `.mlmask` is made; each layer's cut lets through its share within 5 points; the beige copy is in the project.
3. The setup opens with that mask, 3 layers, no warnings; each layer's share of the part about what was asked (layer 1 less where layer 2 lies over it).
4. The bake of the new look: warm and light on average, and varied (not flat).
5. "Patches" with no microblend is refused, saying it needs a microblend.
6. The same recipe on the part itself (`onPart`), twice: the part's own entry wears the three layers; no look and no material entry is added.
7. `useSurface` in beige with `newColor`: the part wears the exact color on a copy of the painted iron, and the composed mask is gone; without `newColor` it takes the closest preset, as before.
8. Neither a name nor `onPart`, and both together: refused before a file is written.
9. Nothing is left that the results do not name (EDGEfab relies on it): no flat mask in `source\raw`, and in `source\archive` only files the calls listed in `written`.
10. A texture written into the same project (`writeTexture`) imports. Steps 6 to 10 run without `--project` only.

With `-- --long` the scratch project sits in folders so deep that every file's path passes 260 characters.

| Run | Result |
|---|---|
| 2026-12-20, Claude, dev PC, `main`, pictures imported through a short folder | **Passed**, all 10 steps, and again with `--long` (the texture at 362 characters). Measured first: the import reads a picture at 259 characters and fails at 260, masks and textures alike. The smoke test, unit tests and the Desk parts, parts and layer checks pass |
| 2026-12-19, Claude, dev PC, `main`, the flat masks now deleted after their import | **Passed**, all 9 steps. Step 9: 0 mask files, 0 unlisted files |
| 2026-12-19, Claude, dev PC, `main` | **Passed**, all 8 steps. Step 6: 3 looks and 6 entries before and after. Step 7: `edgemat_d8c8a0`, against `53e3a1_null` without it. The smoke test, unit tests, the new color, layer, parts and Desk parts checks and the annotations check pass |
| 2026-12-18, Claude, dev PC, game 2.51, branch `next` | **Passed**, all 5 steps. Step 2: masks 1, 0.757 and 0.249; rust covers 15% of 15%, dirt 30% of 30%. Step 3: shares 60%, 10%, 29% against about 60%, 10%, 30%. Step 4: mean 173,155,123, varied by 41.9. Looked at: beige paint, fine rust scratches through it, dark dirt patches. Smoke, unit tests, the layer check (all 9 steps, on a copy of EDGEmat_PropParts) and the MCP annotations check pass |

### Compose a Material on the Desk

Added 2026-12-18 (Compose a material, on branch `next`): **Compose a Material...** on a part's right-click menu on the Desk (and in a plain part's click menu). Start: Ctrl+F5 with **Run EDGEmat with REDcode main**, on `next`. For EDGEweb's script.

| # | Do | Expect |
|---|---|---|
| CM1 | EDGEmat's **Find** › the magnifier › `rich_airconditioner_a`, Enter; the line `rich_airconditioner_a.mesh` › **+** (**Add to Desk**). On the **Desk**, under the air conditioner's first look, right-click `rich_airconditioner_a_material_masksset` › **Compose a Material...** | A list of the game's surfaces: "Compose a Material on rich_airconditioner_a_material_masksset: the base, over the whole part" |
| CM2 | In the surface list type `iron cast painted`, pick **iron cast painted 01 300**; in its colors pick **New Color...**, type `beige`, Enter | A list: **Add a layer over it...** only (no Compose yet) |
| CM3 | **Add a layer over it...** › `rust thick flaky` › its color: the first (the surface's own) › **Light wear** › the microblend list (fitting ones first, marked "fits") › `scratches and flakes a` | Back at the list, titled "Compose a Material: iron cast painted 01 300, beige · rust thick flaky 01 300, ..., light wear": **Add a layer over it...**, **Compose it on the part (2 layers)** and **Compose it as a new look... (2 layers)** |
| CM4 | **Add a layer over it...** › `dirt universal` › any dark color › **Patches** › `dirt stains`; then **Compose it as a new look... (3 layers)**, and Enter on the name `composed` | A progress note, then "rich_airconditioner_a.mesh has a new look, composed: ...". **Output › EDGEmat**: each layer's "covers N% (asked N%...)", light wear about 15%, patches about 30% |
| CM5 | On the Desk, the air conditioner now lists the look `composed`: its eye (**View in 3D**) | REDcode's 3D view: the body beige, with fine rust scratches and dark dirt patches; the other parts as on the first look |
| CM6 | The message's **Open Setup** (or click the composed material under `composed`) | The setup editor: 3 layers (iron cast painted in a light muted yellow swatch, rust, dirt), no warnings, the map beige with rust specks and dirt patches. The rows show about 60%, 10% and 29%: what is seen of each layer, less what the layers above hide, where the log's 15% and 30% are what each covers on its own |
| CM7 | On the Desk, under the first look again, right-click `rich_airconditioner_a_material_masksset` › **Compose a Material...** › `iron cast painted 01 300` › any color › **Add a layer over it...** › `rust thick flaky` › its own color › **Patches** › `scratches and flakes a` (type its name: it is not among the ones marked "fits" at this share) › **Compose it on the part (2 layers)** | "rich_airconditioner_a_material_masksset now wears iron cast painted 01 300, ...". No look is added. The first look's eye (**View in 3D**) shows its body in the new paint with rust; the look `composed` stays as it was |
| CM8 | Right-click the same part › **Use a Game Surface...** › `iron cast painted 01 300` › **New Color...** › `beige`, Enter | "... now wears iron cast painted 01 300, beige." with a tiling. The first look's body is plain beige paint, no rust. Afterwards: the Desk line › **Remove**: it asks first, saying its changed part's new material is deleted |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb by script, the rerun, `edgemat-main-801c5d3.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | **CM1 to CM6 as expected, so the test passed** with CM7 and CM8 below. CM4: layer 1 covers 15% (asked 15%, mask 0.757), layer 2 30% (asked 30%, mask 0.249). CM5: beige with fine rust scratches and dark dirt patches, the other parts unchanged. CM6: 3 layers, no warnings. No flat masks left in the Desk entry. **Remove** asked first |
| 2026-12-20, EDGEweb by script, `edgemat-main-1d1c218.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | **Partly run.** CM1 to CM3, CM7 and CM8 as expected. **CM4 failed** three times of three: "[RedImage] ... contains invalid data or has an invalid color space!". The mask's picture had a path of 260 characters or more, which WolvenKit's image reader cannot open; the part itself (CM7) has shorter names and got through. Fixed 2026-12-20 (pictures go through a short folder); CM4 to CM6 to run again. Also seen: **Remove** did not ask about an entry with a changed part; it does now |

### Composed wear in the game

Added 2026-12-18 (design, "Compose a material", "Wear without painted masks", unverified until this runs). The question: does the game place a layer by its microblend when its mask is one flat value, the way EDGEmat draws it? The project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ComposeCheck` (made by `npm run compose-check -- --project <folder>`) holds the air conditioner at a path of its own, `edgemat\tests\compose\airconditioner_composed.mesh`, with the look `beige_weathered` (the compose check's recipe): nothing of the game's is replaced. It also carries the beige copy of the painted iron, so it answers "New colors in the game" too.

| # | Do | Expect |
|---|---|---|
| CW1 | With the game closed: the project's archive (`packed\archive\pc\mod\EDGEmat_ComposeCheck.archive`) installed through EDGEdeck (the owner's yes first). Start the game, load a save in daylight | |
| CW2 | Claude, through REDnode: `world_spawn` the mesh `edgemat\tests\compose\airconditioner_composed.mesh` with the look `beige_weathered` 2 m to V's left, and the game's `rich_airconditioner_a.mesh` 2 m to V's right; `game_image` of both, close | Two air conditioners side by side |
| CW3 | **Look** (the owner): the left one's body | Yes or no: is it beige paint with small rust scratches and dark dirt patches over about a third of it, much like `baked-beige_weathered.png` in the project folder (not plain beige, not all rust or all dirt)? |
| CW4 | Claude: the picture beside REDcode's 3D view of the project's mesh on `beige_weathered` | How far the shares look the same (the rule was measured on clothing) |

| Run | Result |
|---|---|
| 2026-12-18, the owner and Claude, in the game (2.51; the same sitting as "New colors in the game") | **Passed.** CW2: both spawned, seen up close in shade. CW3, the owner: "Yes": beige paint with small orange-brown rust specks and scratches and brownish dirt smudges, the game's own dark grey beside it; so **a flat mask and a microblend place wear in the game**, with no painted mask. CW4 (Claude): the dirt reads lighter and softer than the bake's large dark-brown patches, more tan smudges, mostly along the top edge and one end: either the game lets less of the layer through at that mask value, or blends it more lightly. To measure (a ramp of mask values on one part) before trusting the coverage numbers |

### New Color in the setup editor

Added 2026-12-18 (New colors, on branch `next`): **New Color...** beside a layer's color swatches. Start: Ctrl+F5 with **Run EDGEmat with REDcode main**, on `next`. For EDGEweb's script.

| # | Do | Expect |
|---|---|---|
| NC1 | EDGEmat's activity bar icon › **Find** › the magnifier › type `medium_dumpster_a`, Enter. On the line `medium_dumpster_a.mesh`, its **+** (**Add to Desk**). On the **Desk**, under the dumpster, the look `appearance_4` › click its layered material `ml_medium_dumpsters_masksset_all` | The setup editor opens on the dumpster's 11 layers; layer 0 is "iron cast painted 01 300", very dark greyish green |
| NC2 | Click layer 0 to open its details. In its color filter (**Filter: red, dark blue, grey...**), type `beige` | A note: "None is beige; the closest of this surface's colors first. New Color... adds beige to this surface; Change... picks a surface with more colors.", then greys and light greens. A **New Color...** button beside "904 colors on this surface" |
| NC3 | Click **New Color...**. The box at the top shows `beige`: press Enter | A short progress note, then layer 0's color is a light muted yellow swatch (#d8c8a0), chosen; the map's large green areas turn beige; layer 0 still says "iron cast painted 01 300" with its finish and bumps as before, and no warning. **Output › EDGEmat**: "New color, layer 0: Copied into the project with the color edgemat_d8c8a0 ..." |
| NC4 | With both setup tabs still open (Add to Desk opened the first look's, NC1 opened `appearance_4`'s; they are the same setup): on the Desk, the look `appearance_4` › its eye (**View in 3D**) | REDcode's 3D view: the dumpster's body beige, with its rust, scratches, black paint and graffiti as on the green one |
| NC5 | Back in the setup editor: Ctrl+Z, then Ctrl+Y | Ctrl+Z: layer 0 green again, map and 3D view too. Ctrl+Y: beige again |
| NC6 | Close the setup editor's tab › **Save**. On the Desk, the dumpster's **+** (**Add to Project**) › a scratch project (a new empty one) | The project gets the dumpster's setup under a new name, the dumpster mesh pointed at it, and `base\surfaces\materials\metal\iron_cast_painted\edgemat\iron_cast_painted_01_300.mltemplate` (in **Output › EDGEmat**, or right-click a project file › **Reveal in File Explorer** and look under `source\archive\base\surfaces\...`). **Output › EDGEmat** does not say the surface "is not in the project". The other setup tab, still open, now shows layer 0 beige too |
| NC7 | Afterwards: the Desk's dumpster line › **Remove**; delete the scratch project | |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb by script, the rerun, `edgemat-main-801c5d3.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | **Passed**, all 7 steps. NC4, with both setup tabs open: the body beige, with its rust, black paint and graffiti. NC5: Ctrl+Z and Ctrl+Y show in the 3D view too. NC6: the other tab shows beige after the save; the project got the setup, the mesh and the surface copy, and the log has no wrong line |
| 2026-12-20, EDGEweb by script, `edgemat-main-1d1c218.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | **Partly run.** NC1 to NC3 and NC7 as expected. **NC4 and NC5 failed:** REDcode's 3D view stayed green through New Color, Ctrl+Z, Ctrl+Y and Save. Add to Desk had opened the first look's setup; `appearance_4` uses the same setup in a tab of its own, and EDGEmat gave the 3D view the first tab, the one with no edits. Any edit did this, not only a new color. NC6: the files as expected, but the log said the surface copy was not in the project while it was. Both fixed 2026-12-20; NC4 to NC6 to run again |

### New colors in the game

Added 2026-12-18 (design, "New colors": the hand check first). The question: does the game read a surface (`.mltemplate`) from a mod's archive, with a color the game's own copy does not have? The project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_NewColorCheck` (made by `npm run new-color-check -- --project <folder>`) holds the dumpster at a path of its own, `edgemat\tests\newcolor\dumpster_beige.mesh`, on a setup whose layer 0 (its green paint) is the painted iron's copy with beige (`edgemat_d8c8a0`): nothing of the game's is replaced. Rebuild it with the same command after a change.

| # | Do | Expect |
|---|---|---|
| NG1 | With the game closed: the project's archive (`packed\archive\pc\mod\EDGEmat_NewColorCheck.archive`) installed through EDGEdeck (the owner's yes first). Start the game, load a save in daylight | |
| NG2 | Claude, through REDnode: `world_spawn` the mesh `edgemat\tests\newcolor\dumpster_beige.mesh` (look `appearance_4`) 2 m to V's left, and the game's `base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh` (look `appearance_4`) 2 m to V's right; `game_image` of both | Two dumpsters side by side |
| NG3 | **Look** (the owner): the left dumpster | Yes or no: is its body beige (not white, not green), with the same rust, scratches, black paint and graffiti as the green one on the right? White would mean the game did not read the copied surface or its new color |
| NG4 | Claude: the picture beside REDcode's 3D view of the project's `dumpster_beige.mesh` | The beige reads about the same in both (EDGEmat's bake picks the color's values; how the game reads presets, linear or not, is unverified) |

| Run | Result |
|---|---|
| 2026-12-18, the owner and Claude, in the game (2.51; the archive deployed through EDGEdeck, the owner's yes; a save the owner chose, in sun) | **Passed.** NG2: both dumpsters spawned beside V (they stood side-on, so their ends faced V). NG3, the owner: "Yes": the project's dumpster beige, with its dirt and wear, beside the game's green one; so **the game reads a surface (`.mltemplate`) a mod brings, with a color its own copy lacks**. NG4: the beige reads creamy, a little paler than `#d8c8a0` in warm evening light; how the game reads presets (linear or not) is still unmeasured |

### Cover check

Added 2026-12-16 (EDGEmat #28, from REDcode's side-by-side of the Type-66 Avenger): how a microblend cuts a layer's mask. A layer painted whole got holes where its microblend is black: pale spots over the car's dark fender, which the game does not show. Now a whole layer is solid, one not painted never shows, and between them the cut is where it was (core `microblendCover`), in the baked maps and the live shader. Maps cached by the old rule are not used (`CutVersion`). `npm run build` in `extensions\edgemat`, then `npm run cover-check` (`--save <folder>` writes the fender's color map).

1. The rule on its own, with the two cases measured in the game on 2026-10-26 (the slim-fits' piping solid, their denim layer hidden).
2. The Avenger's body (`v_sport2_quadra_type66_vtech__ext01_body_01.mesh`, look `avenger_03`, `avenger__ext01_03`): where layer 9 is painted whole and nothing lies over it, under 0.2% of the pixels are pale.
3. The slim-fits' leather look: where each layer shows most.

| Run | Result |
|---|---|
| 2026-12-16 night, EDGEweb by script, REDcode's 3D view, `edgemat-main-0f4fabf.vsix` beside c9cf7fe | **Seen in the view:** five or six ragged white blotches round the front wheel arch on c9cf7fe, none on 0f4fabf, where the fender is evenly dark with one soft highlight; nothing else in the pair of pictures differs (looked at by Claude too) |
| 2026-12-16, Claude, dev PC | **Passed**, all 3 steps. Step 2: 0.07% pale (6.08% with the old rule). Step 3: 87.2% base, 6.5% piping, 5.3% the top layer (87.8, 6.5 and 4.8 with the old rule). Two more setups moved by 1.5 points at most (the sneakers, a vest). The live, coat and shine checks and the smoke test pass |

### Hair check

Added 2026-12-16, for HV4. A hair profile's gradients end early in the game for some `sampleCount`s, and the pictures of natural colors contradict each other: Takemura's temples (64 samples) look as if the gradient runs out at half of the lookup, purple hair (64) as if it does not. So this check makes hair in plain bands: a copy of the game's `hh_028_ma__corpo_bun.mesh` at a new path, seven of its looks each with a test profile whose quarters are red, green, blue and white. It replaces no game file. `npm run build` in `extensions\edgemat`, then `npm run hair-check -- "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_HairCheck"`.

| Look of `edgemat\tests\hair\hair_check.mesh` | Bands | Samples |
|---|---|---|
| `black_carbon`, `blonde_dishwater`, `blonde_golden` | Root to tip | 127, 64, 43 |
| `blonde_platinum`, `blue_sapphire`, `blue_steel` | By strand | 127, 64, 43 |
| `brown_liquorice` | Red to 0.5, green from 0.5, two stops at one place (as Takemura's temples have) | 127 |

1. The archive in the game: add the project in EDGEdeck and deploy, with the game closed.
2. A save that may be thrown away, daylight, open ground (the owner's Skip Time, never the clock from here). Claude places the seven looks in a row with REDnode's `world_spawn` and takes the pictures.
3. Read, for each of the first six: which colors show and how much of the strands each covers. If all four quarters show evenly, the gradient fills the lookup; if white covers the rest early, it runs out there. On the last: plain red and green only, or brownish mixes (the two stops swapped).
4. EDGEmat's rule follows what is read; then HV4 again. Set 2 (`-- --set 2`, `hair_check2.mesh`, 2026-12-18) changes one thing a look: the stops' order, their spacing, a stop's alpha, the sample count with plain stops, and Takemura's own profile as a control.
5. Take the project out of EDGEdeck and deploy again.

| Run | Result |
|---|---|
| 2026-12-18, Claude with the owner, in the game, **set 2** (`--set 2`: `hair_check2.mesh` in the same project, swapped into the running game with RedSwap; seven looks spawned, each named by REDnode's outline) | **Settled.** Piece 1 (set 1's bands, stops descending): red, blue and white, no green, as set 1, so **the stops' order does not matter**. Pieces 2 and 3 (four stops evenly spaced, ascending and descending): red, green, blue and white in full. Pieces 4 and 5 (black_carbon's ID stops recolored red, green and blue, its first stop's alpha 0, then all solid; the root to tip white): plain white, so **the ID gradient does not color hair**, whatever the alpha. Piece 6 (the four stops at 43 samples): all four colors, red at the root to white at the tips, mostly blue where the strands show, so **the sample count does not shorten the gradient**. Piece 7 (Takemura's own profile, the control): near black, as his hair in the game; the strands that show sit mostly in the upper part of the root-to-tip range (piece 6), where his gradient is dark. Two stops at nearly one place (0.249 and 0.251) lose a band; the game's own files do not do that. **The rule: the root-to-tip gradient at Strand_Gradient, over the whole lookup.** Built the same day: `hairGradientEnd` removed, `bakeHair` without the ID multiply; the hair view check reworded |
| 2026-12-18, Claude with the owner, in the game (2.51, REDnode 0.101.1; a save the owner chose, skipped to noon by the owner; the seven looks spawned in a row, then 1 and 7 again for close-ups) | **Ran; EDGEmat's model contradicted, the rule not settled.** (1) Pieces 1 to 3 (root to tip at 127, 64 and 43 samples) look the same: red at the base, mostly blue, white strands among the blue, and **no green**, though 31% of the shown strands have a `Strand_Gradient` in the green quarter (the hairstyle's `hh_long01_grad01_r.xbm`, read the same day: 29%, 31%, 25%, 15% by quarter). So the sample count changed nothing here, against `hairGradientEnd`'s compression for 43 and 64. (2) Pieces 4 to 7 (colors by strand, the root to tip plain white) are plain white-silver, piece 7 too (its strand colors red and green only): **the ID gradient did not color the hair**, against EDGEmat's ID × root-to-tip. Yet Takemura's main hair (43 samples) came out near black on 2026-12-15, as the compression predicts, and his root-to-tip alone (204 to 102 to 28 over 0, 0.6, 1) would read mid grey. An `.hp` holds only its stops and `sampleCount` (no baked table, read the same day), so the difference lies elsewhere: unverified ideas are the stops' order (the game's files list them unsorted or descending; the check wrote them ascending), a stop's alpha (black_carbon's first ID stop has alpha 0), and two stops at nearly one place (the check's bands step at 0.249 and 0.251). Next: a second check that changes one of these at a time. `hairGradientEnd` stays as built until then; HV4 waits |
| 2026-12-16, Claude, outside the game | The seven profiles and materials read back as written, all seven on the mesh; 15 files packed. Not in the game yet |

### Hair and eyes measured in the game

2026-12-15, Claude with the owner's test session in REDnode 0.98.1, game 2.51. The game draws a hair, head or eye mesh spawned alone (`world_spawn` with `mesh` and `meshAppearance`), so the mesh and look REDcode shows can stand in the game's light. Pictures with `game_image`, linear colors read from boxes on them, each shot beside the same `gray_gunmetal` hair.

| What | Measured |
|---|---|
| Hair colors (`hh_028_ma__corpo_bun.mesh`: black, brown, grey, red, blonde, blue, purple, lilac) | Close to EDGEmat's (most within twice): the two gradients, sorted and multiplied, are right. Their files list the stops out of order (87 of 117) and the game sorts them |
| Profiles with `sampleCount` 43 (`hb_001_ma_a__takemura.hp`, `black_salt_n_pepper.hp`; `mr_hands_white.hp` by eye) | 4 to 17 times darker than EDGEmat drew them. Closest of the rules tried: the gradients run out after 43 of 128 samples and stay on the last color (`hairGradientEnd`); still up to 3 times off on Takemura's. Profiles with 127 are as drawn; those with 64 are not settled (purple and lilac near what is drawn, Takemura's temples not): the hair check is for that |
| Takemura's eye (IrisSize 0.265) | The iris texture shown at 0.32 of its size, out to IrisCoordFactor (0.153), the plain texture's dark rim outside |
| A common eye (`he_001_ma_c__hugo.mesh`, `gradient_blue`, IrisSize 0.85) | Shown at 0.86 to 0.90. Both fit IrisSize + 0.05 (`IrisSizeAdd`), a fit to two eyes, not the shader's formula |

**Never spawn a car with `world_spawn`:** a car's `.ent` crashed the game at once on 2026-12-16 (REDcode's finding). Call one V owns.

**For the next time:** setting the clock to noon (`SetGameTimeByHMS`) failed a timed job in the owner's game ("No Easy Way Out"). The save from before it was loaded again afterwards. Ask for a throwaway save first, or let the owner skip time.

### Eye view check

Added 2026-12-11 (M5 step 4, eyes, the last of skin, hair and eyes): eyes as `renderMaterials` sends them. An eye mesh has three materials: the eye (`eye_gradient.mt`, or `eye.mt`), a wet shadow shell over it (`eye_shadow.mt`) and the lashes (`hair.mt`, covered by the hair work). The eye drew its texture already, but its iris is grey-blue in the texture: the color comes from `IrisColorGradient` (a `.gradient`) looked up by `IrisMask`'s grey where the mask's alpha is (the iris); now laid over. The shell sent nothing, so REDcode drew it in a plain color over the eye; now it is a decal (REDcode #48's fields), `ShadowColor` where `Mask`'s alpha to the power `Exponent` times `Intensity` says, clear over the eye's middle. **Unverified against the game:** both blends; the refraction, the highlight (`Blick`, a cubemap) and the wetness are not drawn. `npm run build` in `extensions\edgemat`, then `npm run eye-view-check` (`--save <folder>` writes the maps).

1. Takemura's eyes (`base\characters\main_npc\takemura\h0_001_ma_a__takemura\he_001_ma_a__takemura.mesh`, look `default`): the eye with `eye_brown.gradient`, its iris at the size the game shows it (since 2026-12-15): black to 0.105 of the map's width from the middle, a white ring at 0.132 to 0.148, a dark rim at 0.157 to 0.162; a common brown eye (IrisSize 0.85) with a dark pupil and a brown iris; the shell a decal, its `alphaMap` over half clear and showing somewhere; the lashes strands with an `alphaMap`.
2. With `RenderOptions.basic` (pictures): the shell sends nothing.
3. `irisColor` and `eyeShadowAlpha` on two-pixel images.

| Run | Result |
|---|---|
| 2026-12-15, Claude, dev PC, game 2.51 | **Passed**, all 3 steps, after the iris size fix (step 1 changed, below). Takemura's eye shown at 0.315: pupil 5,8,8, ring 225,225,225, rim 49,46,53; a common brown eye (`he_001_ma_c__hugo.mesh`, `gradient_brown`) at 0.900: pupil 5,7,7, iris 82,65,53 |
| 2026-12-11, Claude, dev PC, game 2.5 | **Passed**, all 3 steps. Step 1: iris 69,55,47, pupil 4,6,6; the shell's `alphaMap` 256 × 256, at most 114, 91% clear, color 125,58,58. Looked at: the iris brown with its fibres, the pupil and its white rim kept |

### Eyes in the 3D view

Added 2026-12-11 (M5 step 4), for EDGEweb's script. Set-up: EDGEmat main from 2026-12-11 (the eye commit or later), REDcode main, launch config **Run EDGEmat with REDcode main**.

1. **EV1.** REDcode's **Game Assets** › **Filter Game Assets** › `he_001_ma_a__takemura` › click the row `he_001_ma_a__takemura.mesh`: it opens in REDcode's 3D view, look `default`, with **EDGEmat** in the shading list in its top bar. Expected (since a7c9ee2, 2026-12-15): two eyeballs, each with a large black center, a white ring round it and a thin dark rim, as in the game, with no brown iris (until then a brown iris with a small pupil); nothing solid in a plain color over them (the wet shell shows at most as a faint reddish shadow at the corners); the material line names nothing as not rendered (the tooltip lists the shell as a decal). Seen without a head, the eyeball's sides and back show the eye texture's red outer part, with its veins: the game hides it in the socket and behind the lids. The lashes are single thin cards, so without the lids round them they show at most as small dark specks.
2. **EV2.** Turn round the eyes and close in. Expected: no flicker where the shell lies over the eyeball; the ring and the black center stay the same from every side. Then a common eye: the same filter with `he_001_ma_c__hugo`, its `.mesh` row, appearance `gradient_brown`: a brown iris round a dark pupil.
3. **EV3.** EDGEmat's **Find** view › the magnifier › `he_001_ma_a__takemura` › the look row `default` › its eye (**View in 3D**). Expected: as EV1.
4. **EV4, a look for the owner, beside the game:** Takemura's eyes in the game (spawned as in SK4; he wears this mesh's `default`) beside REDcode's view: do the eye's black center and white ring match the game's? The game's eye has a highlight and wetness REDcode's view does not draw.

| Run | Result |
|---|---|
| 2026-12-16, the owner, on EDGEweb's results page (their game picture beside REDcode's, from the run below) | **EV4: passed.** "Do the eye's black center and white ring match the game's?": "Yes". **The test passed** |
| 2026-12-15 night, EDGEweb by script, `edgemat-main-a7c9ee2.vsix`, REDcode b87cbd9, REDbridge 0.24.0 | **EV1 to EV3: as expected** after the fix: a large black center, a white ring and a thin dark rim, no brown; 0 pixels differ between two stills; the common eye (`gradient_brown`) a grey-brown iris round a dark pupil. EV4's picture, beside the owner's own from the game, is on EDGEweb's results page |
| 2026-12-15, the owner, game 2.51, on 093232b | **EV4: failed.** "The eyes appear to be different": a brown iris, where the game shows a black center in a white ring. `zoomIris` the same day (a7c9ee2) |
| 2026-12-11 night, EDGEweb by script, `edgemat-main-b9514c8.vsix`, REDcode f102b6a, a trial EDGEkit | **EV1: as expected, but for two points the step did not say (reworded since). EV2, EV3: as expected.** EV1: dark brown-grey irises, each pupil a dark dot in a white ring; "EDGEmat: approximate"; tooltip "pasted__eyeWetness_MAT: decal / pasted__eyeMat: cut out"; nothing not rendered; the shell `alphaMap` and `decal`. Not in the step: the whole eyeball red-pink, blood red from the side and back. Read from EDGEweb's pictures: the eye texture's own red outer part with its veins, not the shell (91% clear, its color only at the corners); the game hides that part in the socket and behind the lids, and here the eye mesh is seen without a head. And no lashes to see, only a few dark specks from the side: single thin lash cards with no lids round them (unverified that they read right; the owner's EV4). EV2: no flicker (0 pixels between two stills 2 s apart); the iris edge-on and dark from the side. EV3: the same through Find. Left: EV4 |

### Wiki check

Added 2026-12-11 ([#26](https://github.com/Edgemodders/EDGEmat/issues/26), from REDcode, the owner's ask: a book button on each EDGE tool's views and tabs that opens its wiki page). `src/wikiPages.ts` maps each view and editor tab to a page; `npm run check:wiki` in `extensions\edgemat` checks the map for each kind of tab, that every view in `package.json` has a page and a button, and fetches every page (and heading, if any) from the live wiki. Run it when the wiki's EDGEmat pages change, and before a release.

| Run | Result |
|---|---|
| 2026-12-11, Claude, dev PC | **Passed**: the setup editor, New Material (with VS Code's `mainThreadWebview-` prefix) and a surface page to their pages, anything else to the front page; Desk, Project (the front page, no section yet), Game Materials and Find each with a page and a button; the 7 pages answer |

### Wiki buttons

Added 2026-12-11 (#26), for EDGEweb's script. Set-up: EDGEmat main from 2026-12-11 (the wiki commit or later), Ctrl+F5. A view's buttons show while the pointer is over the view (or always, with **Workbench › View: Always Show Header Actions**). If a book seems dead ("Activating Extension" and no page), click it again: a slow extension can hold the others up for a minute. Count a failure only when the window's renderer log does not say "unresponsive" (EDGEhack's finding, 2026-12-22).

1. **WB1.** EDGEmat's side bar › the **Desk** view's title bar › the book button at its right end (tooltip "Open the Desk in the Wiki"). Expected: an editor tab (the integrated browser since 2026-12-22, with its own Open in External Browser; Simple Browser in an older editor) with "The Desk" page of the EDGE wiki, `https://edgemodders.ai/wiki/edgemat/desk.html`, with back, forward and open-in-browser buttons.
2. **WB2.** The same on **Project**, **Game Materials** and **Find**. Expected: Project opens EDGEmat's front page (no Project view section yet); Game Materials its page; Find its page.
3. **WB3.** Open a setup in the setup editor (**Find** › `t2_078` › click a setup row), then the book button at the top right of the editor area, in the row of buttons level with the tab's name, beside Split Editor and **...** (tooltip "Open This Page in the Wiki"). Expected: "The setup editor" page. Then a surface page (**Game Materials** › any surface) and **New Material** (Find's **New Material Here...** on a material row): their own pages ("Surface pages", "New Material").
4. **WB4.** The Command Palette › `EDGEmat: Open the Wiki`. Expected: EDGEmat's front page. The view and tab commands (`Open the Desk in the Wiki` and the rest) are not in the palette.
5. **WB5.** On a tab that is not EDGEmat's (a text file): no book button from EDGEmat on its title bar.
6. **WB6** (added 2026-12-22, EDGEkit's idea through EDGEweb). Needs an EDGEkit with `viewContainer/title` (its main 6b5845e or later; ask EDGEkit's session for a build until its next release) and EDGEmat packaged for it (`npm run edgemat:package`, then install `dist\edgemat-<version>.vsix` in EDGEkit; F5 does not show the book since 2026-12-24). EDGEmat's side bar › its top header, the line that reads EDGEMAT above the views › the book button at its right (tooltip "Open the Wiki"). Expected: EDGEmat's front page, `https://edgemodders.ai/wiki/edgemat/index.html`. Each view's own book is still there (WB1, WB2). In VS Code with F5 or the plain copy (`npm run edgemat:package:vscode`): no book in that header, and no error about a "proposed menu identifier".

| Run | Result |
|---|---|
| 2026-12-26, this session by script in a separate plain VS Code 1.151.1, `edgemat-main-c3eef9a.vsix`, REDcode 0.10.19, REDbridge 0.25.0, a copy of EDGEmat_PropParts | **WB6's plain half as expected:** no book in the EDGEMAT header, no "proposed" menu error in the logs |
| 2026-12-24, EDGEweb by script, `edgemat-main-70315bb.vsix` in EDGEkit, REDcode main fd9f324, REDbridge 0.24.0 | **WB6 as expected in EDGEkit.** Its plain VS Code half did not run |
| 2026-12-11 night, EDGEweb by script, `edgemat-main-b9514c8.vsix`, a trial EDGEkit | **Passed**, all 5 steps. WB1 "Open the Desk in the Wiki": `.../wiki/edgemat/desk.html`. WB2: Project `.../edgemat/index.html`, Game Materials `.../edgemat/game-materials.html`, Find `.../edgemat/find.html`. WB3 "Open This Page in the Wiki": the setup editor `.../edgemat/setup-editor.html`, a surface page `.../edgemat/surfaces.html`, New Material `.../edgemat/new-material.html`. WB4: `EDGEmat: Open the Wiki` the front page, the only one of these in the palette. WB5: a `.json` tab has only Split Editor and More Actions. Wording fixed since: in Find a click on the setup row opens it (no Open Setup action), and New Material Here is on the material row |

### Annotations check

Added 2026-12-10 ([#24](https://github.com/Edgemodders/EDGEmat/issues/24), from EDGEchat: Codex reads MCP tool annotations to decide whether to ask before a call). Every tool of the MCP server carries one set of annotations, the strongest of its actions: reads `readOnlyHint` (`mat_templates`, `mat_microblends`, `mat_colors`, `mat_describe`, `mat_find`, `mat_parts`, `mat_materials`); writes on this PC, never the game folder, `destructiveHint` and `openWorldHint` false (`mat_library`, `mat_edit`, `mat_apply`, `mat_from_image`, `mat_from_model`, `mat_layer_part`, `mat_mesh_decal`); `mat_desk` destructive (its remove and clear delete Desk work); an AI service on the user's key `openWorldHint` (`mat_generate`, `mat_reshape`, `mat_restyle` for its patterns). `npm run build`, then `npm run annotations-check`, in `packages\edgemat-mcp`: it starts the server, reads `tools/list`, and says for each tool whether Codex runs it or asks (Codex's rule as EDGEchat read it: a missing hint counts as true). It fails when a tool has no annotations or a read would ask.

| Run | Result |
|---|---|
| 2026-12-10, Claude, dev PC | **Passed**: 18 tools, all annotated. Codex runs 14 without asking; it asks before `mat_generate`, `mat_reshape`, `mat_restyle` and `mat_desk` |

### Decal view check

Added 2026-12-09 (M5 step 4, [REDcode #48](https://github.com/Edgemodders/REDcode/issues/48)): mesh decals as `renderMaterials` sends them. A material on a `mesh_decal*.mt` shader (or `vehicle_mesh_decal.mt`) comes with `decal: true` and an `alphaMap` (white shows): plain decals from the color texture's alpha times `DiffuseAlpha`, color times `DiffuseColor`; gradient-recolor decals take their color from the gradient strip's middle row at the picture's grey, and their see-through from the strip's alpha there times the mask's grey, the picture's alpha and `DiffuseAlpha` (read from the textures, unverified against the game). A cut-out (an instance with `enableMask`, such as `chunk_invisible.mi`, which hides a look's unused patches) comes with an `alphaMap` from its color texture's alpha against `AlphaThreshold`, and no `decal`. `npm run build` in `extensions\edgemat`, then `npm run decal-view-check` (`--save <folder>` writes each decal's color and alpha PNGs).

1. The dumpster (`medium_dumpster_a.mesh`, look `appearance_4`): its four decals (`xdecal`, `z_decals_a`, `z_decals_f`, `z_decals_e`) with `decal` and an `alphaMap` with clear parts; `off` (`chunk_invisible.mi`) all clear, no `decal`; the layered metal neither.
2. A gradient-recolor decal (`z_decals_a`, the "Dope" graffiti): its color map in color, not grey.
3. With `RenderOptions.basic` (pictures): no decal fields.
4. `bakeDecal` on a half-clear picture: an `alphaMap`, 0 then 255; on a solid one: none.
5. A decal from a picture (`meshDecal`, a red disc on see-through, 256 × 128) on the dumpster's sticker patch (`z_decals_e`) in a scratch project's copy of the mesh: `decal`, and an `alphaMap` with the disc's shape (about 65% clear). Added 2026-12-09, since DC3 ran on a game decal only.
6. A gradient decal's edges (#29): an 8 × 8 grey with a diagonal edge and a red-then-green strip bake to 32 × 32, and the edge sits at more than 16 places down the rows (a smooth line; picked per texel it would sit at 8 at most). Added 2026-12-18. The grey is enlarged smoothly before the colors are picked (`DecalGrow` 4, at least the mask's size, at most 2048 a side), as the game picks per screen pixel.

| Run | Result |
|---|---|
| 2026-12-18, Claude, dev PC, game 2.51, branch `next` | **Passed**, all 6 steps. Step 1: `z_decals_a` now 2048 × 1024 (was 512 × 256), `z_decals_f` 2048 × 2048. Step 6: the edge at 21 places. The "Dope" graffiti looked at: smooth outlines. A thin red line shows where blue meets the background, since the smoothed grey passes the strip's red between them; the game filters the grey too, so it likely shows the same (unverified) |
| 2026-12-09, Claude, dev PC, game 2.5, with step 5 | **Passed**, all 5 steps. Step 5: 256 × 128, 66% clear |
| 2026-12-09, Claude, dev PC, game 2.5 | **Passed**, all 4 steps. Step 1: `xdecal` 52% clear, `z_decals_a` 64%, `z_decals_f` 93%, `z_decals_e` 11% (the NOTICE sticker: solid, clear edges), `off` 100%. Looked at over a checkerboard: the "Dope" graffiti in its colors with its outline, the NOTICE sticker, the small text faint, the parallax decal's faint shapes. Smoke, the coat check and the unit tests pass |

### Mesh decals in the 3D view

Added 2026-12-09 (M5 step 4): the hand test is REDcode's, "Mesh decals (#48)" in REDcode's `docs/testing.md` (DC1 to DC4), run with this build and REDcode main 4ffac3e or later. The dumpster for DC1 and DC2: `base\environment\decoration\garbage\bins\medium_dumpster\medium_dumpster_a.mesh` on the look **appearance_4** (the "Dope" graffiti, small text and the NOTICE sticker; EDGEmat's **Find** view › the magnifier › `medium_dumpster_a` › the mesh row's eye, **View in 3D**, then the look). DC3: an EDGEfab prop with a decal from a picture (EDGEmat #23). DC1 to DC3 are for EDGEweb's script; DC4 is a look for the owner. The side-by-side with the game is REDcode's too: "Side by side with the game (CC3, DC4)" in REDcode's `docs/testing.md`, GS1 to GS7 (REDcode ae75722).

| Run | Result |
|---|---|
| 2026-12-17, the owner, in REDcode's chat (its docs/testing.md), EDGEmat 0f4fabf | **DC4: passed.** The same dumpster in the game and in REDcode's 3D view: "the graffiti matches the game". Seen beside it, filed as [#29](https://github.com/Edgemodders/EDGEmat/issues/29): blocky graffiti edges up close, two of three hinges green in place of yellow, larger rust patches. **The test passed** |
| 2026-12-09, EDGEweb by script, `edgemat-main-fad6c3e.vsix`, REDcode main 4ffac3e | **DC1, DC2: as expected. DC3: as expected for a game decal, not as written** (no decal from a picture was made; EDGEmat's decal view check step 5 covers a picture's decal outside the view). DC1: `xdecal`, `z_decals_a`, `z_decals_f`, `z_decals_e` with `alphaMap` and `decal`; `off` `alphaMap` only ("off: cut out"); the metal neither, live. DC2: the "Dope" graffiti (gold letters, blue and green outlines), a red tag, a stencil and the small text as shapes with the green metal and rust round and through them; NOTICE a solid yellow and black rectangle; no white or black rectangles, no stripes; two frames a second apart differ in 8 pixels of 902 × 741. DC3: a copy of an EDGEfab scratch project (the game's "dope" decal, EDGEfab eb931a1): look `default` `off` cut out; look `neon_vending_box2_weathered` `_decal_1` and `_decal_2` with `alphaMap` and `decal`; drawn: only the word's shape on the left side, in color, upright. Not seen: `_decal_2` (the Arasaka logo) on the front, not checked further (its fields were sent; where EDGEfab placed the patch is EDGEfab's to check). DC4: the owner's look, on EDGEweb's page |

### The dumpster beside the game again

Added 2026-12-18 ([#29](https://github.com/Edgemodders/EDGEmat/issues/29), on branch `next`, after 0.4.0): the three differences the owner saw on 2026-12-17 between the game and REDcode's 3D view of one dumpster. Two fixes: gradient decals pick their colors from the grey enlarged smoothly (the graffiti's edges), and the live shader's masks repeat past the UV square (the hinges: half the dumpster's UVs run past 1, where every layer but the base was lost). The larger rust may have the same cause or not: DB3 says. Start: Ctrl+F5 with **Run EDGEmat with REDcode main**, on `next`.

The dumpster: EDGEmat's **Find** view (EDGEmat's activity bar icon › **Find**) › the magnifier › type `medium_dumpster_a`, Enter › the line `medium_dumpster_a.mesh` › its eye (**View in 3D**), then in REDcode's 3D view the look list › **appearance_4**.

| # | Do | Expect |
|---|---|---|
| DB1 | Turn the view to the front (the side with the "Dope" graffiti and the NOTICE sticker) and zoom until the three hinges on the front's middle seam fill a third of the view | All three hinges yellow brass. Before: the left one yellow, the middle and right ones green |
| DB2 | Zoom in on the graffiti's blue and red lines until one line is about 50 px wide | The lines' edges are smooth curves. Before: steps of a few pixels |
| DB3 | **Look** (the owner): beside your game picture of the same dumpster (2026-12-17, entry 759 of `exterior_-22_25_0_0.streamingsector`, Watson), the bare rust on the green paint near the top edge and at the right | Yes or no: is the rust about the size it is in the game (small specks and scratches), not larger dark patches? |

| Run | Result |
|---|---|
| 2026-12-20, the owner, on EDGEweb's results page: its pictures of 1d1c218 beside their game picture of 2026-12-17 | **DB3: passed, so the test passed.** "It's hard to compare because the editor view is from the rear of the dumpster and the in game view is the front, but the rust looks very similar and convincing either way". The two pictures show different sides, so the size of single patches was not compared |
| 2026-12-20, EDGEweb by script, `edgemat-main-1d1c218.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | DB1 as expected (all three hinges yellow brass). DB2 as expected (a line about 45 px wide, soft smooth edges). DB3's pictures taken for the owner: small specks over the green, and larger dark brown patches along the right edge and lower left |

### Coat check

Added 2026-12-08 (M5 step 4, [REDcode #46](https://github.com/Edgemodders/REDcode/issues/46)): car paint's clear coat as `renderMaterials` sends it. Car bodies are on `vehicle_destr_blendshape.mt`, whose `CoatLayerMin` and `CoatLayerMax` name the setup layers under the coat (player cars: 0 and 0, the paint; their LOD bodies: 0 and −1, none). `npm run build` in `extensions\edgemat`, then `npm run coat-check`.

1. The Quadra Turbo-R's body paint (`v_sport1_quadra_turbo__ext01_body_01.mesh`, `default_ext_01`): `clearcoat` 1; `clearcoatMap` 512 px, white where layer 0 shows, black where upper layers (trims, rubber, chrome) cover it; `coatTint` facing, grazing and bias passed on.
2. Its LOD body (`lod_ext_player`, CoatLayerMax −1): drawn, no coat.
3. The same paint with `RenderOptions.basic` (a picture, or a REDcode before #42): no coat.
4. A garment (the s1_055 sneakers, `multilayered.mt`): no coat.
5. A parked car's proxy (`quadra_turbo_basic_player.mesh`, `Body`: `metal_base.remt` with `EmissiveEV` 7.5 and a white `EmissiveColor`, no `Emissive` mask): no glow, since `metal_base`'s own mask is black. Added 2026-12-09 after EDGEweb's run found it drawn white.
6. A glow with its own mask still glows: the sneakers' light strip (`dec_lights`).

| Run | Result |
|---|---|
| 2026-12-09, Claude, dev PC, game 2.5, with the proxy fix | **Passed**, all 6 steps. Step 5: no glow; step 6: glows, intensity 1. The smoke test passes too (the neon sign on `device_diode.mt`, which has no mask, still glows) |
| 2026-12-08, Claude, dev PC, game 2.5 | **Passed**, all 4 steps. Step 1: coat map mean 0.50, 37% white, 48% black; tint facing 0.749 grey, grazing 0.498 grey, bias 2. A look at the coat map beside the baked color: white on the grey paint, black on the gold trims, the rubber and the dark parts. Unverified: whether the game coats only layer 0 (the read of CoatLayerMin/Max), and the lacquer's roughness (REDcode's default 0.03 until step 1's pictures) |

### Clear coat in the 3D view

Added 2026-12-08 (M5 step 4): the hand test is REDcode's, "Car paint's clear coat (#46)" in REDcode's `docs/testing.md` (CC1 to CC3), run with this build. Set-up: REDcode main (0eeabe7 or later; it ships in REDcode 0.10.19) and EDGEmat main from 2026-12-08, launch config **Run REDcode with Opens Test and EDGEmat** in REDcode (or EDGEmat's **Run EDGEmat with REDcode main**). The car for CC1: `base\vehicles\sport\v_sport1_quadra_turbo\entities\meshes\v_sport1_quadra_turbo__ext01_body_01.mesh` on its first look (EDGEmat's **Find** view › the magnifier (**Find...**) › `quadra_turbo__ext01_body_01` › hover the mesh row `v_sport1_quadra_turbo__ext01_body_01.mesh` › its eye, **View in 3D**). CC1 and CC2 are for EDGEweb's script; CC3 is a look for the owner, now a side-by-side with the game: "Side by side with the game (CC3, DC4)" in REDcode's `docs/testing.md`, GS1 to GS7 (REDcode ae75722; GS2 is CC1 again in the editor, the owner's ask, EM14). The car is the Quadra Turbo-R V-Tech (`Vehicle.v_sport1_quadra_turbo_r_player`) in its stock paint: its body asks the mesh for `default`, which the mesh lacks, so the game draws its first look, `player` (REDcode's read of the game files); the Turbo-R 740 (`player_02`) does not use this mesh.

**CC1 is a look too** (added 2026-12-09): EDGEweb's pictures of the body under **Fixed light**, turned. Ask: "On these pictures of the Quadra Turbo-R in REDcode's 3D view, do the grey painted panels show a glossy sheen that moves as the view turns, while the gold trims and the black rubber do not?"

**CC2 as written cannot run**: the world places no Quadra body; a parked car in a sector is a proxy mesh on `metal_base.remt`, with no coat, and the player's cars are spawned, not placed. Proposed to REDcode for CC2 (its step): the parked proxy in `ep1\exterior_-54_6_0_0`, node #362 (`quadra_turbo_basic_player.mesh`), **Materials** on: the proxy shows its own painted texture, not white and not glowing, with no coat. That checks the sector path; the coat itself is checked in CC1, since the mesh, sector and animation views share one builder (REDcode's note on #46).

| Run | Result |
|---|---|
| 2026-12-17, the owner, in REDcode's chat (its docs/testing.md), EDGEmat 0f4fabf | **CC3: passed.** REDcode's CC-R2, the Type-66 Avenger beside the owner's game pictures: "the paint matches probably good enough for now". The owner then set the paint's finish with sliders in REDcode until it was "exactly like the game", and REDcode has it built in (PF5 passed): its part, what EDGEmat sends did not change. **The test passed** |
| 2026-12-08 night, EDGEweb by script, `edgemat-main-55c0714.vsix`, REDcode main c511007, REDbridge 0.23.0, a trial EDGEkit | **CC1: as expected on the sending side, the look the owner's.** Find › `quadra_turbo__ext01_body_01` (0 items, 5 meshes), the first mesh row's eye: look `player`, 8 submeshes. Sent: `default_ext_01` `clearcoat` 1, a `clearcoatMap` (about 188 KB), `coatTint` facing 0.749, grazing 0.498, bias 2, no `clearcoatRoughness`; `lod_ext_player` and the decals, stickers, diodes, lights, glass none. Drawn: the painted panels darker and glossier than at LOD 2; under Fixed light a bright band along the roof edge and door that moves as the view turns; the gold trims and rubber without it. EDGEweb's caveat: a narrow moving band of sheen rather than plainly "a sharp, small highlight". On the look `burnt_01`, `default_ext_01_burnt` and `lod_ext_burnt` are coated too (tint facing 1, grazing 0.976, bias 1): `burnt_ext.mi` sets no Coat values, so the template's defaults apply (layers 0 to 0, white and 249 grey); whether the game lacquers a burnt car is unverified. **CC2: not run as written** (above). On the proxy #362 the body was drawn plain white: EDGEmat painted a glow over the whole part (no mask in the chain read as "glow everywhere"); **fixed 2026-12-09** (coat check step 5), so CC2 is to rerun as proposed. CC3: not run (the owner's) |
| 2026-12-09, the owner, from EDGEweb's pictures of the 12-08 run (Overnight Results page) | **CC1: yes on the pictures** ("It looks that way, yes. Very nice."); the owner keeps the question to look again in the editor themself later (EM14). **CC3: not answered yet**: the owner will compare side by side, the Quadra Turbo-R in the game beside the same body in REDcode's 3D view, once the game runs on 2.51 ("the images do look close to the game"); the side-by-side steps are REDcode's, GS1 to GS7 (above) |
| 2026-12-09, EDGEweb by script, `edgemat-main-c727342.vsix`, REDcode main 8409a4f | **CC2 as reworded: as expected** (EDGEmat's check; REDcode keeps CC2 out of its own test). `ep1\exterior_-54_6_0_0`, "mesh \| quadra_turbo_basic_player.mesh \| #362", Only, Fly To, Materials on: "Materials by EDGEmat, approximate; 1 not rendered" (Lights). Sent: Body baseColor, normal, roughness, metalness, no emissive, no clearcoat; Glass baseColor, roughness, opacity. Drawn: the proxy's own paint (a dark body, gold stripes, rear lights, the QUADRA lettering), not white, not glowing, no sheen. The body mesh on look `player` unchanged (clearcoat 1, roughness 0.03, its map). Seen on REDcode's side and passed to it by EDGEweb: Only leaves the sector's other cars in flat colors; the move buttons did not move on one click |

### Size check

Added 2026-12-25 ([EDGEmat #34](https://github.com/Edgemodders/EDGEmat/issues/34), for EDGEfab's large parts): `renderMaterials` with a `size`, on the game's dumpster. `npm run build` in `extensions\edgemat`, then `npm run size-check` (optionally `-- --out <folder>` for the pictures, and a mesh). It uses a cache of its own, removed at the end.

1. Without a `size`: every map is 1024, as before.
2. `size` 2048 and 4096: color, bumps, roughness and metal are all that size. It prints the time and the size in MB.
3. Each larger map made small again is the 1024 one (under 4 of 255 apart).
4. The larger maps hold detail a 1024 one cannot.
5. The live shader is sent with larger textures (1024, not 512) for a surface that repeats few times.
6. Another number goes to the next size up, 4096 at most.

| Run | Result |
|---|---|
| 2026-12-25, Claude, dev PC | **Passed**, all 6 steps. The dumpster's layered body: 2048 in 8.7 s and 19 MB, 4096 in 23.6 s and 74 MB. Not seen in the 3D view |

### Decal check

Added 2026-12-08 ([EDGEmat #23](https://github.com/Edgemodders/EDGEmat/issues/23), for EDGEfab's decals, FMb): mesh decal materials written into a project through the core's `meshDecal` (`decal.ts`), as the API's `meshDecal` and the MCP server's `mat_mesh_decal` run it. `npm run build` in `extensions\edgemat`, then `npm run decal-check` (optionally `-- <scratch folder>`; by default a new folder in the system's temp folder). It touches nothing else.

1. A picture (a red disc on see-through, 256 × 128): imported as `sticker_d.xbm` (the color texture's settings), an `.mi` on `mesh_decal.mt` with it as `DiffuseTexture`; size 256 by 128.
2. A world graffiti (`valentinos_dec_v13.mi`, on `decal_gradientmap_recolor.mt`): on `mesh_decal_gradientmap_recolor.mt` with `DiffuseTexture`, `GradientMap` and `MaskTexture`; the size from its texture.
3. A letter cut from an atlas by `SubRegion` (`entropy_01_letter_l_white.mi`): on `mesh_decal.mt`, the region as `UVOffsetX`/`Y` and `UVScaleX`/`Y`, size 146 by 171, `SubRegion` not carried.
4. A quarter of a guideline by `SubUVx` 4: `UVScaleX` 0.25, `UVScaleY` 1, offset 0.
5. A glowing graffiti (`voodoo_boys_dec_v9_emissive_b.mi`, on `decal_emissive_color.mt`): on `mesh_decal_emissive.mt`, `Emissive` as `DiffuseTexture`, `EmissiveColor` as `DiffuseColor`, `EmissiveEV` kept.
6. A mesh decal already (the dumpster's `z_decals_bigguylying.mi`): the new `.mi` names it as its base, with no values.
7. A road marking (on `decal_terrain_projected.mt`): refused, nothing written.
8. A glitching tarot card (`king_of_cups_glitch.mi`, an `.mi` on an `.mi` on `decal_glitch.mt`): the chain followed, on `mesh_decal_gradientmap_recolor.mt` with its textures, no glitch values.
9. The same name again: the same file written over, no file added.
10. Added 2026-12-25 (#33). A texture used as a mask (`tyger_claws_29_white.mi`, `megabuilding_type_0.mi`): on `mesh_decal_gradientmap_recolor.mt` with `GradientMap` = the game's `gradient_white_a_g.xbm`, `DiffuseColor` kept, `DiffuseAlpha` 1.
11. World decals show in full: `DiffuseAlpha` 1 with a color texture, `NormalAlpha` 1 with a normal map, `RoughnessMetalnessAlpha` 1 with a roughness or metal map (the mesh shaders' own default is 0, the world shaders have no such value or 1). A mask that shows one frame of an atlas (the guideline of step 4) stays on `mesh_decal.mt` and its notes say it will most likely show as a grey rectangle.
12. A mask decal drawn for View in 3D: its color, clear where the mask is black.

| Run | Result |
|---|---|
| 2026-12-29, EDGEweb by script in the game, `08f2a1e` with EDGEfab 2c962bc | **Step 10 seen in the game:** `tyger_claws_29_white.mi`, a decal whose texture is a mask, on the same sign in daylight: the lettering in white strokes on the yellow paint, clean edges, no grey rectangle |
| 2026-12-29, EDGEweb by script in the game, `08f2a1e` (EDGEfab's GM8 step 8, the Kowloon building's sign) | **Step 11 seen in the game:** two world decals show in full on a prop, flat and sharp, with the right colors, no pale edge and no flicker, in the Shadow Box and in daylight: `notice_horiz_no_weapoon_cyber_a_d.mi` (on `mesh_decal.mt`) and `tyger_claws_10.mi` (on `mesh_decal_gradientmap_recolor.mt`, its own gradient). |
| 2026-12-25, Claude, dev PC | **Passed**, all 12 steps. The two mask decals drawn on red outside the game show as the lettering and the number. Seen in the game 2026-12-29 (above) |
| 2026-12-08, Claude, dev PC, game 2.5 | **Passed**, all 9 steps. Step 3: UV offset 0.143, 0.318, scale 0.143, 0.167. Step 1's texture decoded back to a PNG: 21,491 see-through pixels round the disc, the centre 220, 30, 30, 255. Unverified until EDGEfab's FMb in the game: how `mesh_decal` applies the UV offset and scale, and a world decal's `DiffuseTextureAsMaskTexture` look |

### Layer check

Added 2026-12-06 ([EDGEmat #22](https://github.com/Edgemodders/EDGEmat/issues/22), for EDGEfab's FM, weathering): a prop's part as several layers through a mask, as a new appearance, through the core's `layerPart` (`parts.ts`), as the API's `layerPart` and the MCP server's `mat_layer_part` run it. `npm run build` in `extensions\edgemat`, then `npm run layer-check -- <a copy of a project>` (`--mesh <game path>`, `--part <material entry>`). It changes the project: use a copy.

1. A two-layer mask made as EDGEfab makes one (a `.masklist` of 8-bit PNGs, layer 0 white 4×4, then 512×512; REDbridge's import makes the `.mlmask`): layer 1 white on the top half, layer 2 on the left half.
2. `layerPart`: car paint (red), rust thick flaky, dirt universal at 0.8, as the appearance `weathered`: a 3-layer setup, the layers on the base's tiling, its `.mi` on `multilayered.mt` naming the setup and the mask.
3. The mesh: one appearance and one material entry (external, the `.mi`) added; the part's submeshes on it in `weathered` only; the first appearance and the other entries unchanged.
4. The same name again: replaced, nothing added.
5. `partsOf`: the new entry wears `layers` (two over the base, the mask), used by `weathered` only.
6. `renderMaterials` draws `weathered` with the project's mask: rust above, dirt on the left, the base bottom right.
7. With no base: layer 0 is the surface the part wears now (`useSurface`'s); the appearance copied from refused as the new name.
8. `openSetup` (the setup editor's read) on the new setup, given the mask as the mesh's material names it (a game path, as the Desk passes it): the masks come from the project's own file. Added 2026-12-06 after "Layers on a prop's part" step 4.
9. `keep` ([EDGEmat #25](https://github.com/Edgemodders/EDGEmat/issues/25), EDGEfab's FMd, a game prop): a copy of the game's air conditioner (`rich_airconditioner_a.mesh`) in the project; its body (`rich_airconditioner_a_material_masksset`, a local `multilayered.mt` instance) keeps its 4 layers as the game has them, rust and dirt as layers 4 and 5; the result says `kept: 4` and its own `.mlmask`. `keep` with `base` refused; `keep` on a decal part (not layered) refused in plain words. Added 2026-12-11.

| Run | Result |
|---|---|
| 2026-12-11, Claude, a fresh copy of EDGEmat_PropParts, with step 9 | **Passed**, all 9 steps. Step 9: plastic pattern smooth, polyester knit metallic, steel dented anodised, dust light (the game's 4, unchanged), then rust thick flaky and dirt universal; `keptMask` the game's `rich_airconditioner_a_material_masksset.mlmask`; `decal_militarism2` refused (`mesh_decal_parallax.mt`) |
| 2026-12-06, Claude, a fresh copy of EDGEmat_PropParts, after the fix for step 8 | **Passed**, all 8 steps: "8. the setup opens with the project's mask: 3 masks from the project". The quarters as before. `npm run typecheck` and the smoke test pass |
| 2026-12-06, Claude, a copy of EDGEmat_PropParts, `vending_parts.mesh`, its body | **Passed**, all 7 steps. The quarters of the drawn color map: top left 122,102,91 (dirt over rust), top right 136,95,79 (rust), bottom left 159,109,103 (dirt over the red), bottom right 234,119,121 (the red car paint). The default tiling of a base named in words: 2.8, from the part's size. The MCP server's `mat_layer_part` over stdio on the same copy: the setup and `.mi` written, `mat_parts` lists the new entry as `layers` with its mask, in `weathered` only |

### Layers on a prop's part

Added 2026-12-06 ([EDGEmat #22](https://github.com/Edgemodders/EDGEmat/issues/22)): what `layerPart` makes shows in EDGEmat's views and REDcode's 3D view. EDGEfab calls it for weathering (its `fab_weather`); here the layer check makes it. No game: the in-game look is EDGEfab's test FMa.

| # | Do | Expect |
|---|---|---|
| 1 | Copy `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` to a scratch folder. In `extensions\edgemat`: `npm run build`, then `npm run layer-check -- <the copy>` | "Layer check passed". The copy's `vending_parts.mesh` has the looks `default`, `weathered` and `rusty` |
| 2 | **Ctrl+F5**; in the development host **File › Open Folder...** › the copy. REDcode's **Project** view › `source\archive\edgefab_partmaterials\props\vending_parts` › right-click `vending_parts.mesh` › **Open in EDGEmat** | On **THE DESK**, `vending_parts.mesh` with its looks `default`, `weathered` and `rusty` |
| 3 | Expand `weathered` | Its materials; the body's is `a_battered_cyberpunk_vending_machine_wit_body_weathered`, a layered material. The other parts' rows are the same as under `default` |
| 4 | Click `a_battered_cyberpunk_vending_machine_wit_body_weathered` | The setup editor opens on `a_battered_cyberpunk_vending_machine_wit_body__weathered.mlsetup`: 3 layers (car paint, rust thick spots, dirt universal at 0.8), the mask set `a_battered_cyberpunk_vending_machine_wit_body` named by the mesh's material; on the map (each layer's flat color, not the drawn surface, so not layer check's numbers), four quarters: rust's grey on top, dirt's warm dark grey on the left, the red car paint bottom right. Close it |
| 5 | On the `weathered` look's row, **View in 3D** | REDcode's 3D view on `weathered`: the body rust, dirt and red in patches (the mask's halves fall across the body's UV islands); the other parts as in `default`. Switch to `default`: the body blue car paint (the check put it there), no rust. **Look:** two pictures from the same front corner, `weathered` then `default`. Ask: "On the first picture, is the machine's outer shell (the body) a patchwork of rust, dirt and red, while every other part looks the same as on the second picture?" |
| 6 | Afterwards: the Desk line › **Remove**; delete the copy | |

| Run | Result |
|---|---|
| 2026-12-06, EDGEweb by script, `edgemat-main-d6acaff.vsix` in a trial EDGEkit, REDcode main 39a410b, REDbridge 0.23.0 | Steps 1, 2, 3, 5 and 6 as expected. **Step 4 failed:** the setup editor opened on the setup with its 3 layers right (dirt at 0.8, tiling 2.8), but drew no map: "'edgemat_layercheck\…\a_battered_cyberpunk_vending_machine_wit_body.mlmask' is not in the loaded archives". The Desk passes the mask the material names, a game path, and the editor asked the game's archives for it; a mask the project made is only in the project. Fixed the same day (core `inOwnArchive`: a named mask the setup's own project or Desk entry holds is read from there; layer check step 8); step 4 to rerun. Step 5's look (two pictures) is on EDGEweb's Looks to judge for the owner |
| 2026-12-06, EDGEweb by script, rerun of steps 1 to 4 and 6 on `edgemat-main-c5c3a3c.vsix`, a fresh copy, REDcode 39a410b, REDbridge 0.23.0 | Steps 1 to 4 and 6 as expected. Step 1: layer check's 8 lines ok. Step 4: "3 of 3 layers show · ratio 1", "Mask set: a_battered_cyberpunk_vending_machine_wit_body (named by the mesh's material)", no archive message; four quarters with soft edges, read from the screen: top left 62,56,52 (dirt over rust), top right 128,128,128 (rust's grey), bottom left 77,40,36 (dirt at 0.8 over red), bottom right 207,48,48 (red). These are the layers' flat colors, as the map is meant to show; the numbers Claude sent before the rerun were View in 3D's, so step 4 now says so. Step 5's look waits on the owner (EM11) |
| 2026-12-12, the owner on EDGEweb's Overnight Results page (21:46 UTC), step 5's two pictures from the 2026-12-06 run | **Step 5: passed.** Asked "On the first picture, is the machine's outer shell (the body) a patchwork of rust, dirt and red, while every other part looks the same as on the second picture?", the owner answered "Yes". **The test passed** |

### The Project view

Added 2026-12-07 (EDGEweb's Project view convention, as EDGEwave and EDGEdirector have one): the **Project** view lists what the open project holds for EDGEmat (meshes, setups, materials, mask sets), read from the project's files under `source\archive`. Editor only, no game. Unit tests of its list: `npm run build`, then `npm run test:unit` in `extensions\edgemat`.

Set-up: copy `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_PropParts` to a scratch folder; in `extensions\edgemat` run `npm run build`, then `npm run layer-check -- <the copy>` (it adds two setups, two materials and the mask set `edgemat_layercheck\...\a_battered_cyberpunk_vending_machine_wit_body.mlmask`). Make an empty project too: a folder `EmptyProject` with an empty `source\archive` folder inside.

| # | Do | Expect |
|---|---|---|
| 1 | **Ctrl+F5**, no folder open. The EDGEmat icon in the activity bar | Its views in order: **Desk**, **Project**, **Game Materials**, **Find**. **Project** says "No project open. Open a WolvenKit project in REDcode ..." |
| 2 | **File › Open Folder...** › `EmptyProject` | **Project** says "The open project has nothing for EDGEmat yet. EDGEmat looks under the project's source\archive folder ... meshes (.mesh), setups (.mlsetup), materials (.mi) and mask sets (.mlmask)." |
| 3 | **File › Open Folder...** › the copy. Open **Project** | Four groups with counts: **Meshes** 3, **Setups** 5, **Materials** 27, **Mask sets** 1. Each row is a file name with its folder beside it (such as `edgefab_partmaterials\props\vending_parts`). No `.xbm` or `.ent` rows. The title bar has **Refresh** |
| 4 | **Meshes** › click `vending_parts.mesh` | The **Desk** gets `vending_parts.mesh` with its looks `default`, `weathered` and `rusty` (as Open in EDGEmat from REDcode's Project view) |
| 5 | **Setups** › click `a_battered_cyberpunk_vending_machine_wit_body__weathered.mlsetup` | The setup editor opens on it: 3 layers, the mask set `a_battered_cyberpunk_vending_machine_wit_body` and the map in four quarters. Close it |
| 6 | **Materials** › click `body_red_paint.mi` | The file opens in an editor tab (REDcode's). Close it |
| 7 | **Mask sets** › hover the one row, then click it | The tooltip says it is read through a setup. A click selects the row and opens nothing |
| 8 | Hover any row | An inline open-folder button, **Reveal in File Explorer**; press it: File Explorer opens on the file's folder with the file selected |
| 9 | Right-click a row › **Copy Path**. Paste somewhere | The file's full path, such as `...\source\archive\edgefab_partmaterials\props\vending_parts\vending_parts.mesh`. The right-click menu also has **Reveal in File Explorer**; a mesh's also **Open in EDGEmat**, a setup's **Open Material in EDGEmat...** |
| 10 | In File Explorer, delete `body_red_paint.mi` from the copy | Within a second, **Materials** shows 26 and the row is gone. Undo the delete (Ctrl+Z in File Explorer): back to 27 |
| 11 | Afterwards: the Desk line › **Remove**; delete the copy and `EmptyProject` | |

| Run | Result |
|---|---|
| 2026-12-07, EDGEweb by script, `edgemat-main-69c1045.vsix`, REDcode main ea60d2f, REDbridge 0.23.0, a scratch copy of EDGEmat_PropParts | **Passed**, all 11 steps as expected. Set-up: layer check passed on the copy (from a scratch clone at 69c1045, which needed `npm ci` at the repo root and in `packages/edgemat-mcp` before `npm run build`); unit tests 5 of 5. Step 3: Meshes 3, Setups 5, Materials 27, Mask sets 1, the folder beside each name, no `.xbm` or `.ent` rows. Step 4: the Desk got `vending_parts.mesh` with `default`, `weathered`, `rusty`. Step 5: 3 layers, the mask set named by the mesh's material, the map in four quarters. Step 8: File Explorer on the folder with `body_red_paint.mi` selected. Step 10: 26, then 27 (the file moved out and back from a shell rather than Explorer's delete and Ctrl+Z: the same watcher events) |

### A setup in place, without MTO

Added 2026-12-16, after REDcode's finding: a replaced game `.mlsetup` swapped into the running game showed on a sign in the city with no Material Texture Override mod, where the 2026-10-15 test (the game started with the archive in, a shoe) had shown nothing. It settles what EDGEmat says when a setup is saved in place (the Save to Project list, the warning in the setup editor, `mat_edit`, `mat_desk`, the wiki's setup editor page). Not a release gate.

Set-up: Material Texture Override not installed. An archive that replaces `base\environment\decoration\advertising\signage\neon_japanese_text\textures\neon_24_open_arrow.mlsetup` with a color that cannot be missed (REDcode's AnimProbeD has one).

1. The archive deployed with the game closed. Start the game and go to the sign, with no swap. Does the sign's frame show the new color?
2. The same for a garment: a replaced setup of something V wears, the game started with it in.
3. With the game running, swap that garment's archive in (Pack and Play). Does the change show on V?

Reading it: 1 and 2 no, 3 yes: in place works for a live preview only, and a mod still needs MTO. 1 yes, 2 no: world meshes do not need it. Both yes: the rule has ended, perhaps with game 2.51, and EDGEmat's words change.

| Run | Result |
|---|---|
| 2026-12-16 evening, the owner, through the REDcode session, game 2.51 | **As a new setup holds through a restart, without MTO,** on the same sign: EDGEmat wrote `neon_24_open_arrow_animprobed.mlsetup` and pointed copies of the 7 sign meshes that use it ("7 of 49 read"); packed 19:15, the game started 19:16 with no swap since, and the new color shows (a picture through REDnode too). So AnimProbeD.archive does load at a start, which the run below had not checked |
| 2026-12-16 evening, the owner, through the REDcode session, game 2.51 | **Step 1: no.** The game started again at 19:09 with AnimProbeD.archive in (the same file that had shown the color live) and no swap since: the sign had the game's own color. So the rule stands for a fresh start, and in place works as a live preview. Not checked: that the game loaded the archive (it is not in `modlist.txt`; in October a replaced setup was ignored either way). Steps 2 and 3, a garment, not run |
| 2026-12-16, the REDcode session with the owner, game 2.51, REDnode 0.100.0, four times | The swap alone, on the sign: the changes showed with no restart (the game ran since 11:43, so each was a live swap). MTO was not there as an archive either: the REDcode session read all 37 archives in `archive\pc\mod`, and only three hold setups, none of them MTO's. Steps 1 to 3 not run; REDcode asks the owner to look at the sign at the next start (step 1) and passes the answer on |

### Calibration pictures

Added 2026-12-07 (M5 step 1, Calibrate; design, "Toward the game's look"). Pictures of the running game are the owner's to take: this is the owner's shot list (EM12), taken with EDGEweb's Screenshot Dossier app, listed with their file names on EDGEweb's Overnight Results page. EDGEmat then takes the same items in REDcode's 3D view and compares each pair: preset colors (sRGB or linear) and exposure. Three garments a feminine V can wear, chosen for range: near white, bright colors and near black. (The design names the Arasaka jacket, but no item gives it to V.)

| Garment | Item | REDnode Console | V's mesh (feminine) and look |
|---|---|---|---|
| Hat (near white) | Cowboy hat with hardened-leather band | `addItem("Items.Hat_02_basic_01")` | `h1_021_pwa_hat__cowboy_sheriff.mesh`, `white` |
| Sneakers (bright) | Sunny Ammo synthetic high-tops | `addItem("Items.CasualShoes_01_basic_01")` | `s1_055_pwa_shoe__converse.mesh`, `red_yellow_graphic` |
| Jeans (near black) | Sturdy-stitched punk jeans | `addItem("Items.Pants_03_basic_01")` | `l1_066_pwa_pants__rogue.mesh`, `black_punk` |

Set-up: the game with no mod that changes these items' materials (EDGEmat's test projects off). The graphics settings you play with; note whether **HDR** is on (it changes the tone mapping). Give V the three items (**F10** › the launcher › **Console**) and wear all three, with nothing else bright on V.

| # | Do | Picture (file name) |
|---|---|---|
| 1 | **Inventory** › the hat's slot, so V's preview shows. Turn V to face you; zoom in (mouse wheel) until the hat fills about a third of the preview | `calib-hat-inventory.png` |
| 2 | The same for the sneakers: their slot, V facing you, zoomed in on the feet | `calib-sneakers-inventory.png` |
| 3 | The same for the jeans: their slot, V facing you, zoomed in on the legs | `calib-jeans-inventory.png` |
| 4 | Go to V's apartment (megabuilding H10), the main room, lights as the game has them. Photo mode (**N**): **Depth of field** off, **Exposure** 0, no filter, no added lights. V facing the camera, the camera at chest height, close enough that the hat fills about a third of the picture | `calib-hat-photo.png` |
| 5 | Same place and settings, the camera lower, on the sneakers | `calib-sneakers-photo.png` |
| 6 | Same place and settings, on the jeans | `calib-jeans-photo.png` |

**For EDGEmat afterwards:** each mesh in REDcode's 3D view at the same look, from the same side, at Light 1× and 2.5×; each pair compared in color and brightness. The answers go in the design's "Open questions" (preset colors) and REDcode's request for the light (step 3).

### Reveal in File Explorer

Added 2026-12-04 ([EDGEmat #21](https://github.com/Edgemodders/EDGEmat/issues/21), from EDGEwave at the owner's request): every EDGE tool says **Reveal in File Explorer**, with the open-folder icon `$(folder-opened)`, for what opens Windows' File Explorer, and that icon means nothing else. Connect an Assistant's **Reveal the server file** became **Reveal in File Explorer**; the pickers that choose a folder or a file (Browse..., a project folder, a `.mlmask` on disk) and **Set Game Folder** now have the plain folder icon `$(folder)`. Wording and icons only. Needs no game.

| # | Do | Expect |
|---|---|---|
| 1 | EDGEmat's activity bar icon › **Game Materials** › its **...** (More Actions) › **Connect an Assistant (MCP)...** | The list's fourth line is **Reveal the server file** with the file icon, the server file's path beside it (`...\EDGEmat\mcp\edgemat-mcp.cjs`). (It read **Reveal in File Explorer** with the open-folder icon until 2026-12-21, when every tool's Connect list took EDGEfx's wording) |
| 2 | Pick **Reveal in File Explorer** | File Explorer opens on `%LOCALAPPDATA%\EDGEmat\mcp` with `edgemat-mcp.cjs` selected |
| 3 | **Game Materials** › **...** › **Set Game Folder** | The list ends with **Browse...** with a plain (closed) folder icon, not the open one |
| 4 | Press Escape. On the Desk, a setup's line (any, or put one there with Find's **+**) › open it; in the setup editor, the line that starts "Mask set:" › its **Change** button | The list's last line, **A .mlmask file on disk...**, has the plain folder icon. Press Escape |
| 5 | With no project open in REDcode, a Desk line's **Add to Project** | The project picker's **A project folder or .cpmodproj...** has the plain folder icon. Press Escape |

**Scripted run, 2026-12-04** (the EDGEweb session, on `dist\edgemat-main-5502d26.vsix`, REDcode 0.10.18, REDbridge 0.21.0, a scratch `LOCALAPPDATA`): steps 1, 3, 4 and 5 as expected (the icons `codicon-folder-opened` on Reveal in File Explorer, `codicon-folder` on Browse..., A .mlmask file on disk... and A project folder or .cpmodproj...). Step 2 as expected in a clean window, but in a window on a project with 11 tabs open, the pick from Game Materials' **...** menu opened File Explorer on an open tab's folder with that file selected, both times; from the Command Palette it was right. Cause: VS Code's `revealFileInOS` takes a focused list's selection over the file it is given. **Fixed 2026-12-04:** EDGEmat starts `explorer.exe /select,` itself on Windows (`src/reveal.ts`; New Material's Reveal in File Explorer too), checked by Claude on a path with spaces (the folder opened, the file selected). Step 2 to rerun in a clean window and in one with tabs open.

**Rerun of step 2, 2026-12-05** (the EDGEweb session, on `dist\edgemat-main-5d5b431.vsix`, both windows without `--disable-extensions`): as expected every time. In a clean window, and twice in the project window with 11 tabs open (one `.mlsetup` unsaved), picked from Game Materials' **...** menu: File Explorer on `<LOCALAPPDATA>\EDGEmat\mcp` with `edgemat-mcp.cjs` selected. **Passed by script**, all five steps. Not shown: whether `--disable-extensions` (on in the first run's project window) played a part in the old fault.

### Shared keys

Added 2026-11-22 ([EDGEmat #18](https://github.com/Edgemodders/EDGEmat/issues/18), K4d, after EDGEwave's pilot #12): EDGEmat's Google Gemini, OpenAI and Tripo keys come from REDcode's Keys, shared by every EDGE tool, and the MCP server reads them there too. One round per service you have a key for, Gemini and OpenAI (steps 1 to 6); step 7 once. Tripo is read only by the MCP server (`mat_reshape`'s make, about 60 Tripo credits), through the same `keys.get`: the 2026-11-22 check read it from the store; a real make is optional, the next time you reshape something. Every step uses the real store, `%APPDATA%\Edgemodders\keys`; nothing here spends credits except a Generate (one take each).

Before: in `..\REDcode`, `git pull` and `npm run build` in `extensions\redcode`; REDbridge 0.18.0 (**REDcode: Update REDbridge**); `npm run build` in `extensions\edgemat`. Then **Run and Debug** › **Run EDGEmat with REDcode main** › Ctrl+F5. If `GEMINI_API_KEY`, `OPENAI_API_KEY` or `TRIPO_API_KEY` is set in your Windows environment, that service's key comes from there and steps 1 to 5 do not show the store for it: test that service with the variable removed (and VS Code restarted), or skip it.

Your everyday VS Code, with EDGEmat 0.3.3, keeps using EDGEmat's own copy of each key. Step 1 moves that copy, so the everyday window asks for the key once more. That lasts only until the releases have the store.

| # | Do | Expect |
|---|---|---|
| 1 | **Moved.** With a Gemini or OpenAI key EDGEmat saved before (any 0.3.x), start the development host. With no key of EDGEmat's own there is no message (nothing to move): first, in your everyday window (EDGEmat 0.3.3 with REDcode 0.10.15, which has no Keys), **EDGEmat: Set Image Service Key...** › Google Gemini, paste the key; then start the development host. To see "now in REDcode's Keys" rather than "already had a key", **Remove Key** on Gemini in REDcode's Keys before starting it | Once, a message: "your ... key is now in REDcode's Keys, shared by every EDGE tool..." (or, when REDcode's Keys had one already, that EDGEmat uses it and removed its own copy), with **Open REDcode's Keys**, and **Connect an Assistant…** plus "Claude Code's entry for EDGEmat still holds a key" when it does. **Open REDcode's Keys**: the service shows set. Reload the window (`Ctrl+R`): no message |
| 2 | **Asked.** Game Materials title bar › **New Material** (the sparkle). The note under the service says EDGEmat reads the key from REDcode's Keys. Type `red brick`, press **Generate** | REDcode asks whether EDGEmat may have your key (Gemini, or the service picked). **Allow**: a take. **Generate again**: no question. In REDcode's Keys view, the service lists EDGEmat as a reader |
| 3 | **Changed.** REDcode's Keys view › **Set Key** on the same service, with a wrong key (one letter changed), the New Material page still open. Press **Generate** | No reload needed: the service refuses the key (an error line on the page, no take). **Set Key** with the right key again, **Generate**: a take |
| 4 | **Cleared.** Command palette › **EDGEmat: Clear Image Service Key...** | It says the keys are shared in REDcode's Keys, with **Open REDcode's Keys**; it asks for no service. There, **Remove Key** on the service. **Generate**: REDcode's password box. Cancel it: the page says there is no key |
| 5 | **Set.** Command palette › **EDGEmat: Set Image Service Key...** › the service | REDcode's password box (not EDGEmat's). Paste the key: the Keys view shows it set; **Generate** makes a take with no question |
| 6 | **Read by the MCP server.** **EDGEmat: Connect an Assistant (MCP)...** › **Connect Claude Code** | No question about the keys; "EDGEmat is connected to Claude Code, reading your image service and Tripo keys from REDcode's Keys". In `%USERPROFILE%\.claude.json`, the `edgemat` entry has no `GEMINI_API_KEY`, `OPENAI_API_KEY` or `TRIPO_API_KEY`. In a new Claude Code session in a normal terminal: "With EDGEmat, make just an image of a `red brick` material with mat_generate (imageOnly)": the image comes, and the Keys view lists EDGEmat MCP as a reader of that service. Then remove that key in REDcode's Keys and ask again, in the same session. With the other image service's key set, the image comes from that one (a request naming no service tries Gemini, then OpenAI); with neither set, or with the service named (`service: "gemini"`), the answer says no key is set and to use REDcode's Keys view, Set Key. Set it back |
| 7 | **Refused** (added 2026-11-22, with REDcode main `f6c7cbf` or later, which has `keys.status`). REDcode's Keys view › **Forget Tool Permissions for Keys**. On the New Material page press **Generate**, and in REDcode's question press **Don't Allow** | No password box. The page says you told REDcode that EDGEmat may not use your key, and to use Forget Tool Permissions for Keys. **Generate** again: the same words, no question. **Forget Tool Permissions for Keys**, **Generate**, **Allow**: a take |

| Run | Result |
|---|---|
| 2026-11-22, owner, dev PC (REDcode main, REDbridge 0.18.0) | **Passed**, all 6 steps. Before step 1, EDGEmat held no key of its own (the keys were all in REDcode's Keys already), so there was nothing to move and no message: step 1 now says to set one in the everyday window first. Step 6: with the Gemini key removed, `mat_generate` (no service named) made the image with OpenAI's key instead, as meant: a request naming no service tries Gemini, then OpenAI. The expectation now says so |
| 2026-11-22, owner, dev PC (REDcode main) | Step 7 (Don't Allow, added after the first run): **passed**. With steps 1 to 6 above, the whole test has passed |

### The Desk's edits in the 3D view

Added 2026-11-21 ([EDGEmat #17](https://github.com/Edgemodders/EDGEmat/issues/17), for REDcode's sector view). A change to one Desk entry (a setup edited or saved there) now tells the 3D views by naming that entry's copy of its mesh, where before it told every view. So a 3D view opened from the Desk still follows each edit, and one opened on the game's mesh keeps the game's look. The other half of #17 (a layered material drawn without EDGEmat's library) is checked by the smoke test: a world sidewalk drawn without it, on an empty cache, comes out the same as with it.

1. `npm run build` in `extensions\edgemat`, then **Ctrl+F5** (Run Without Debugging). REDcode must be installed in the development host (it is when you run from this repo's launch setup).
2. EDGEmat's activity bar icon › the **Find** header › its magnifier › type `rocker's heart` › open the item › your V's body (Feminine or Masculine) › on the mesh line `t2_084_pw?__short_sleeves.mesh`, press **+** (Add to Desk). The **DESK** shows the jacket with a look open and its materials below it.

| # | Do | Expect |
|---|---|---|
| 1 | On the Desk, the look row (above the materials), click the eye (**View in 3D**) | REDcode's 3D view opens the jacket in the editor area. Keep it open; the Desk stays in the side bar |
| 2 | On the Desk, click a material row with the layers icon (multilayered) | The setup editor opens it, saying it is on the Desk |
| 3 | In the setup editor, select the layer with the largest share, and pick a color far from its own (a green, say) | Within a second of letting go, the jacket in the 3D view changes to it, without closing anything |
| 4 | **Ctrl+Z** in the setup editor | The 3D view goes back to the old color |
| 5 | Pick the green again, then **Ctrl+S** | The Desk line says the entry is edited on the Desk; the 3D view keeps the green |
| 6 | REDcode's **Game Assets** view: find `t2_084_pw?__short_sleeves.mesh` (the same file as step 2) and open it in the 3D view | This view shows the game's own colors, not the green: the Desk's edit is the Desk's alone |
| 7 | Close the setup editor's tab | The Desk's 3D view keeps the green (it is saved on the Desk) |
| 8 | Afterwards: right-click the jacket's line on the Desk › **Remove**, then **Remove** in the question | |

| Run | Result |
|---|---|
| 2026-11-22, owner, dev PC (REDcode main) | **Passed**, all 8 steps: the Desk's 3D view follows the setup editor's edits, Ctrl+Z and the save; the game's mesh in Game Assets keeps the game's colors |

### Reshape with the game's materials

Added 2026-11-17 (owner: Reshape changes the shape, Restyle the material). Reshape's fit now keeps the game's materials by default instead of Tripo's paint (core `transfer.ts`; `reshapeFit` `wears: "game"`, `"tripo"` for the old way): the game mesh is bent onto the new shape and its UVs carried over, so every look of the item keeps its own colors and Restyle still works on it. Small parts lying over the garment (the hat's band) and small submeshes (its buckle and the buckle's glass) stay the game's own geometry, bent onto the new shape; the new surface under them is tucked 4 mm down. Built by Claude from the hat made in the Reshape and keys test (Tripo task `929d73c9`, no credits) into the project `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ReshapeGame`, packed as `packed\archive\pc\mod\EDGEmat_ReshapeGame.archive`. Claude's look first: `source\raw\edgemat\reshape\items_hat_02_basic_01_feminine\change_1_fitted_game.png` (the felt and brim in the game's materials, the band all the way round, the buckle in front). Rebuild it with `node scripts/reshape-check.mjs "E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ReshapeGame" --until fit --task 929d73c9-c8e1-4a4d-8b18-7e05b5d21b62` in `extensions\edgemat`.

| # | Do | Expect |
|---|---|---|
| 1 | First take Wardrobe Designer's made hat away, so it does not cover this one: in the game, Wardrobe Designer's window, press the **Head** button with the cowboy hat, then **Restore** (the Reshape and keys test's step 9 does this). Then close the game | The hat back to the game's own |
| 2 | Copy `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_ReshapeGame\packed\archive\pc\mod\EDGEmat_ReshapeGame.archive` into the game's `archive\pc\mod` folder (`E:\SteamLibrary\steamapps\common\Cyberpunk 2077\archive\pc\mod`) | |
| 3 | Start the game, load a save, REDnode's Console (**F10** › the launcher › **Console**): `addItem("Items.Hat_02_basic_01")`. Put it on V: the inventory (**I**), the **Head** slot, **Cowboy hat with hardened-leather band** (the newest one) | V wears the wide-brimmed hat, on the head, as in the Reshape and keys test |
| 4 | Look closely: the inventory's preview, then photo mode front, side and back. Screenshots | The felt is the game's: light grey with its grain, as the game's own hat, not Tripo's darker paint. The band runs all the way round with the buckle in front, crisp. Note any felt showing through the band, gaps or holes, stretched or smeared spots (most likely at the brim's edge, which was stretched to twice the width), and how the brim's underside looks |
| 5 | Other looks of the same hat: `addItem("Items.Hat_02_old_02")` (**Modified snake-skin cowboy hat**) and `addItem("Items.Hat_02_basic_02")` (**Reinforced Cyan cowboy hat**), each worn in turn | The same wide brim in that item's own colors and surface (snake skin, the cyan one). Unverified: that both wear this same mesh on V's body; if one shows the old narrow brim, it wears another mesh, which is not a failure |
| 6 | Optional: restyle the wide hat with Wardrobe Designer ("dark red leather") | The wide hat changes color like any other item. Then **Restore** |
| 7 | Close the game and delete `EDGEmat_ReshapeGame.archive` from `archive\pc\mod` | |

### Wardrobe Designer: the owner's sitting

Added 2026-12-30: what is left of "window fixes" (EM8) and "Reshape and keys" (EM2) in one short sitting. REDnode lets no script press anything in a window whose app may use API keys, so these clicks are the owner's. Load a save with a hat on V. When you are done, tell Claude, who reads the log.

**Free, about two minutes**

| # | Do | Expect |
|---|---|---|
| WS1 | **F10** › **REDNODE** tab › **Mod Manager** › **Wardrobe Designer** › **Restart** (it loads the fixed window). Open the inventory (**I**). If the window is not there, press **F11** | The whole window is on the screen, with no scroll bar of its own. No empty picture boxes. The log fills it down to the bottom edge, more than four lines of it |
| WS2 | Press the round arrow in the window's title bar, then **Refresh the list** under **Clothing** | Each time the log says "V (... body) wears N item(s)" at once |
| WS3 | In **Clothing** pick the hat, press **Reshape**, then click the left picture, then **Back** | Two pictures of the hat, light and in its own colors (they may show before you press Reshape). The click shows one larger in the same window, with **Back**, which brings the main view again, the log whole at its bottom |
| WS4 | In **Clothing** pick the pants (**Legs ...**), press **Reshape** | The pants drawn from four sides. The line says they can be changed in pictures but not made yet; **Make it** cannot be pressed |
| WS5 | Press the key in the title bar, then **Continue** | **your keys**, both **Ready**, then the main view, in the same place |
| WS6 | Close the window with its **✕**. Take the hat off V in the inventory, press **F11**, wait about 5 s | Only this one window comes back, and the hat goes from **Clothing** by itself |
| WS7 | Close it with its **✕** again and load a save. Then open **Wardrobe Designer** from REDnode's launcher | It stays closed after the load; from the launcher it opens on the main view |

**Paid, when you like**

| # | Do | Expect |
|---|---|---|
| WS8 | With the hat on V: pick it in **Clothing**, press **Reshape**, type `make the crown much taller` in **Change its shape**, press **Change** (a few tens of US cents). Click the right picture when it is done, then **Back** | A bar under the top line slides, and its label counts the seconds. Then the right picture shows the taller crown, also when larger |
| WS9 | Press **Make it** twice (about 60 Tripo credits, 4 to 5 minutes). Look at V, then press the **Back** beside **Make it** | The bar fills with a percentage, twice. V wears the hat with the tall crown. After **Back** V wears the hat as it was before Make it |
| WS10 | Only if you want the game's own hat back, since it drops the reshape and the red leather you gave it: press **Restore** | V wears the game's hat, and its entry in **Clothing** has no \* |

| Run | Result |
|---|---|
| 2026-12-30, 20:32, EDGEweb by script, REDnode 0.107.0, the build of that evening | **WS1 passed** (passed by EDGEweb's run, and seen in its picture): no scroll bar on the window, no empty picture boxes, the log to the bottom edge with 16 lines. Seen in the world, not over the inventory; the window's place and size are the same. The app loads a new build by itself. WS2 to WS10 are left for the owner |

### Wardrobe Designer install

Added 2026-10-30: the release zip in the game, as a player gets it (Vortex or extracted), not the development folder. Run it on each Wardrobe Designer release's zip before it goes to Nexus: the run's artifact **Wardrobe-Designer-build** from **Release Wardrobe Designer** without the ticks, or `npm run wardrobe:zip` (`dist/Wardrobe-Designer-<version>-draft.zip`).

| Step | Do | Expect |
|---|---|---|
| 1 | In the game: **F10** › the **REDNODE** tab › the gear › **Developer mode** › **Development folders**: remove `E:\Modding\Cyberpunk 2077\EDGEmat\apps`, so only the installed copy runs. Then close the game | |
| 2 | Install the zip with EDGEdeck (**Deploy**; the mod `wardrobe-designer`), Vortex, or extract it into the game folder | `red4ext\plugins\REDnode\apps\wardrobe-designer\` has `rednode-app.json`, `dist\mod.mjs`, `LICENSE.txt` and `THIRD-PARTY-NOTICES.txt` |
| 3 | Start the game, load a save, **F10** › **Mod Manager** › **Wardrobe Designer** | It is off, with its version, and needs REDnode 0.68.0 or later and its six permissions (REDbridge, REDagent, archives, the OpenAI, Tripo and Gemini keys) to allow. Allow them and switch it on |
| 4 | Open the inventory, pick a piece in **Clothing**, type `red leather` in **How should it look?**, press **Restyle**, then **Restore** | The piece turns red leather on V and the preview, its entry with a \*; **Restore** brings the game's look back (as in Wardrobe Designer W1, steps 2, 3 and 7) |
| 5 | Tell Claude | Claude reads the log and records the version and the result |

### Keys in VS Code

Added 2026-11-11 ([EDGEmat #10](https://github.com/Edgemodders/EDGEmat/issues/10)): the image service keys are in VS Code's secret storage again, as in 0.3.1, and the EDGE tools' shared key store is out of the extension and the MCP server. It replaces the test **Shared keys** (added 2026-10-30, never run). In the development host (F5), then a normal terminal with Claude Code.

| Step | Do | Expect |
|---|---|---|
| 1 | In the development host: Game Materials title bar › **New Material** (the sparkle). Type `red brick`, press **Generate** | With a key set in a build since 2026-10-30 (it went to the shared store), it asks once: a password box that says the key is kept in VS Code's secret storage, for EDGEmat only. With a key from 0.3.1, or `GEMINI_API_KEY` or `OPENAI_API_KEY` set in your environment, no question. Then a take |
| 2 | Command palette (`Ctrl+Shift+P`) › **EDGEmat: Set Image Service Key...** › **OpenAI** › type `abc` | Under the box: "OpenAI keys start with sk-". Press Escape: nothing saved |
| 3 | Command palette › **EDGEmat: Clear Image Service Key...** › the service from step 1 › **Clear It** | A warning first: "Generate asks for it again". Then **Generate** asks for the key again. Give it again for the next steps |
| 4 | Game Materials › **...** › **Connect an Assistant (MCP)...** › **Connect Claude Code** | A question: "Give the assistant your image service key too?" Choose **Yes**: "EDGEmat is connected to Claude Code" |
| 5 | A new Claude Code session: "Using EDGEmat, make just the image of a red brick material, don't apply it" | `mat_generate` with `imageOnly` returns an image file |
| 6 | Game Materials › **...** › **Connect an Assistant (MCP)...** › **Copy the Claude Code command**, paste it in Notepad | A message: "Copied. Put your key in place of <key>, or leave out that -e...". The line has `-e OPENAI_API_KEY=<key>` (or `GEMINI_API_KEY`, one for each key you set) before `--`, never your key. Close Notepad without saving. 2026-11-13: the line had no `-e` at all (the owner); fixed the same day, rerun |
| 7 | VS Code 1.101 or later: the editor's own agent chat, the same words as step 5 | EDGEmat's tools are listed, and `mat_generate` makes the image with the key from VS Code's secret storage |

### Buttons and the Desk's menu

Added 2026-12-19 (the owner's ask, through EDGEweb). The buttons' states are `extensions/edgemat/media/buttons.css`, EDGEfx's file taken as it is (its commit `f48c8db` since 2026-12-21, with the keyboard's focus ring in cyan at the owner's word; `06cac81` before): copy it again from there, never edit it here. The click script is `src/webview/buttons.ts`. **Ctrl+F5**, REDcode on, no game needed. A script's click flashes as a hand's does (the class `hit` on the button for 0.1 s).

| Step | Do | Should see |
|---|---|---|
| BT1 | EDGEmat's activity bar icon › point at the **Desk** header › **...** (More Actions) | **Connect an Assistant (MCP)...**. Pressing it opens the same list as Game Materials › **...** › **Connect an Assistant (MCP)...**; Esc closes it |
| BT2 | **Find** › `t2_078` › a setup row: the setup editor. Point at **Copy path**, then at **Save to Project** | **Copy path**: yellow border and words, a faint yellow fill. **Save to Project**: its words stay readable on its own color, with a yellow edge |
| BT3 | In the setup editor press **Selected layer**, then **All layers**, then a layer's **Open** beside its surface | Each flashes once, then rests; nothing moves. The view pressed last stays marked as on. **Open** opens the surface page |
| BT4 | On the surface page press **Copy path**, then a color swatch | Both answer: **Copy path** flashes; the swatch gets a yellow border for a moment (its own color stays its fill), then the selected outline |
| BT5 | **Game Materials** › the sparkle (**New Material...**): point at **Generate**, then press **From an image file** | The tab pressed flashes, then stays marked with a yellow border |

| Run | Result |
|---|---|
| 2026-12-20, EDGEweb by script, `edgemat-main-1d1c218.vsix`, REDcode 0.10.19 (b68046b), REDbridge 0.24.0 | **Passed**, all 5 steps. BT1: the item opens the same four-row list as Game Materials'. BT2 to BT4: yellow when pointed at, the flash (`hit`) gone 0.4 s later, a swatch keeps its own fill. BT5: **Generate** pointed at only. A faded button does not show on that page before a Generate, so its line was dropped here; it is checked outside VS Code |

### Connect an assistant

Added for 0.3.1, when the MCP server came into the extension. In a normal VS Code with EDGEmat installed from the Marketplace:

| Step | Do | Expect |
|---|---|---|
| 1 | Check `%LOCALAPPDATA%\EDGEmat\mcp\` | `edgemat-mcp.cjs` is there, made when EDGEmat started |
| 2 | Game Materials › **...** (top right of the view) › **Connect an Assistant (MCP)...** (after 0.4.0 also in the Desk's **...**) | Since 2026-12-26: a **Connect** line for each assistant found on the PC (**Connect Claude Code**, **Connect Codex**), its state beside it (nothing, **connected**, **connected in this folder only**, **connected by the EDGE plugin (...)**, **connected twice: ...**, or its command not on the PATH), then **Copy the ... command** for each the plugin does not connect, **Copy a JSON entry** and **Reveal the server file**. The hint at the top: in VS Code 1.101 or later with its chat on, "VS Code's own chat already sees EDGEmat's tools. For any other assistant, pick one below."; in EDGEkit (whose chat is off) or an older editor, "Pick how to connect an assistant to EDGEmat's tools." (since 2026-12-21; before, it said agents in this editor saw the tools, which was untrue in EDGEkit and for Claude Code) |
| 3 | **Connect Claude Code**; with a key set, answer the key question. With the EDGE plugin connecting it, see CA2 and CA3 below instead | "EDGEmat is connected to Claude Code". Also where `claude` is only in `%USERPROFILE%\.local\bin` (Claude Code's own installer) and not on the Windows PATH: the log says `MCP: claude is not on the PATH; using "...claude.exe"`, then connects (fixed 2026-11-25) |
| 4 | In a terminal: `claude mcp list` | `edgemat` points at the file from step 1, connected |
| 5 | A new Claude Code session: "Which EDGEmat tools do you have?", then "Describe the Comfy rocker slim-fits' materials" | The 14 `mat_` tools (since 0.3.1: `mat_desk`, `mat_from_model`, `mat_reshape`, `mat_restyle` added to the 10); `mat_find` and `mat_describe` answer. With the EDGE plugin for Claude Code installed, its own EDGEmat server (from npm) is listed too: two sets of tools until the plugin's copy is the same version |
| 6 | Only in VS Code 1.101 or later with its AI features on (not EDGEkit, which turns its chat off; not by script there): open the editor's own agent chat and its tools list | EDGEmat and its tools are listed |

**The list of assistants, 2026-12-26** (EDGEfx's pattern, for every EDGE tool). By script, with `EDGEMAT_CONNECT_HOME` naming a scratch home folder, so the real settings are never read or written; a script never picks a Connect line that would register. The unit tests (`scripts/connect.test.mjs`) cover what connecting runs, with stand-in commands.

| # | The scratch home has | Expect |
|---|---|---|
| CA1 | `.claude` and `.codex` folders, nothing connected | **Connect Claude Code** and **Connect Codex**, no "connected"; a copy line for each; the JSON and file lines last |
| CA2 | The EDGE plugin installed, enabled and carrying `edgemat`; Codex's `config.toml` with `[mcp_servers.edgemat]` | Claude Code: **connected by the EDGE plugin (plugin:edge:edgemat)**, no copy line; picking it says so and adds nothing. Codex: **connected** |
| CA3 | CA2, with `edgemat` in `.claude.json` too | **connected twice: by the EDGE plugin (plugin:edge:edgemat) and by an entry of its own**; picking it changes nothing and offers **Copy the Remove Command** |

**The five apps, 2026-12-27** (the owner's yes, through EDGEweb): Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode, each found by its settings folder and connected by an entry in its own settings file. By script in the same scratch home; there a script may pick these rows, since they write that folder only. Point `APPDATA` at a scratch folder too, or a key set in the test editor can reach the PC's real key store when REDcode is on.

| # | The scratch home has | Expect |
|---|---|---|
| CA5 | A settings file for Claude Desktop, Gemini CLI and Windsurf (this one with an old `edgemat`), an empty `.cursor`, an `opencode.jsonc` with a comment | A **Connect** line for each; Windsurf **connected**. Picking one says where its entry is and, where there was a file, the name of the copy kept beside it; every other entry stays. OpenCode's file is left alone: "is not plain JSON", with **Copy the Entry** |
| CA6 | CA5, REDcode off, a made-up OpenAI key set in EDGEmat | Picking Cursor asks about the key and says it is stored in plain text in `mcp.json` and in the copies kept of it. **Yes**: the key is in the file, never in the message. **No** the next time: it is taken out, and the message says the copy holds the earlier key |

**CA4, by the owner** (EM21), on the owner's own PC, since these steps read and write real settings. Close any open F5 window, then F5 with **Run EDGEmat** on the EDGEmat repo:

| Step | Do | Expect |
|---|---|---|
| 1 | EDGEmat's side bar › point at the **Desk** header › **...** › **Connect an Assistant (MCP)...** | **Connect** lines at the top. **Connect Claude Code** has **connected by the EDGE plugin (plugin:edge:edgemat)** beside it. **Connect Claude Desktop** has nothing beside it. There may be lines for other apps too: leave those. |
| 2 | Pick **Connect Claude Code**. | A message says the EDGE plugin already connects EDGEmat to Claude Code, and that nothing was added. |
| 3 | Open the list again and pick **Connect Claude Desktop**. | A message that EDGEmat is connected to it, with the name of the copy it kept of the settings file, and how to start the app again. |
| 4 | Start Claude Desktop again the way the message says, then ask it: `Which EDGEmat tools do you have?` | It names EDGEmat's tools, such as `mat_find` and `mat_describe`. |
| 5 | Codex, Gemini CLI, Cursor, Windsurf and OpenCode | **Skipped, not tried**: the owner has none of them (2026-12-30) |
| 6 | Open the list once more. | **Connect Claude Desktop** has **connected** beside it. Claude Code is as in step 1. |

Reworded 2026-12-30: the owner has only Claude Code and Claude Desktop, and Claude Code's hand-added EDGEmat server was taken off on their word, so "connected twice" no longer shows (CA3 covers it by script).

| Run | Result |
|---|---|
| Not run yet | CA4, the owner (EM21) |
| 2026-12-27, this session by script in the same editor | **CA5 and CA6 as expected.** Found and fixed the same day: the list's lines and the key question were cut off before they said a copy is kept and where the key ends up. Connecting again keeps what the modder put in the entry themselves (EDGEfab's finding; unit test) |
| 2026-12-26, this session by script in a separate plain VS Code 1.151.1 | **CA1 to CA3 as expected.** The message said "EDGEmat: EDGEmat is connected": fixed the same day. The copy buttons were not pressed (they write the PC's own clipboard) |

**Scripted run of 0.3.4, 2026-11-24** (the EDGEweb session, in EDGEkit 1.143.1, not a normal VS Code; fresh scratch profile and extensions folder; `LOCALAPPDATA`, `APPDATA` and `CLAUDE_CONFIG_DIR` scratch; no game folder; the other EDGE extensions off):

| Step | Result |
|---|---|
| 1 | Pass: `edgemat-mcp.cjs`, 1,267,951 bytes, written when EDGEmat started |
| 2 | Pass: the four choices; the hint "Agents inside this editor already see EDGEmat's tools." |
| 3 | Failed: "EDGEmat: Claude Code's claude command isn't on the PATH...". The log: `'claude' is not recognized`. On this PC `claude.exe` is in `%USERPROFILE%\.local\bin`, on the bash PATH only. Fixed 2026-11-25: Connect Claude Code looks there and in npm's folder |
| 4 | `No MCP servers configured.` (follows from step 3); the owner's own Claude Code config untouched |
| 5 | Skipped (needs the game) |
| 6 | Not seen: this EDGEkit has no MCP list in its palette |

### Install of the release

Asked for by the owner on 2026-10-16 as the CLI install of the VSIX. **Last run 2026-10-19 by the owner on a test build's VSIX: pass.** F5 runs the source; this tests what a user installs. From 0.3.0 a release is on the VS Code Marketplace and Open VSX, so the test installs from there, in a normal VS Code with no development host open ([Dev setup, "Releasing"](dev-setup.html#releasing)):

1. Extensions view (`Ctrl+Shift+X`), search `EDGEmat`, pick EDGEmat by Edgemodders with the Preview badge, **Install**. Or `code --install-extension edgemodders.edgemat`.
2. Check the version on its page is the release's.
3. Click the EDGEmat icon in the activity bar: the [Game Materials view](#game-materials-view-in-vs-code) checks, then Find and New Material open.

Without a store, the release's VSIX the same way:

```powershell
code --install-extension edgemat-<version>.vsix
```

Uninstall with `code --uninstall-extension edgemodders.edgemat`.

**Scripted run of 0.3.4, 2026-11-24** (the EDGEweb session, EDGEkit 1.143.1, scratch profile and folders, no game): step 1, `edgekit --install-extension edgemodders.edgemat --force` installed 0.3.4 from Open VSX over EDGEkit's built-in 0.3.3 (without `--force` it said 0.3.3 was installed); `code --install-extension edgemodders.edgemat` from the Marketplace also answered "v0.3.4 was successfully installed" in a real VS Code profile, whose window could not open. Step 2, the Extensions view lists EDGEmat 0.3.4. Step 3, Desk, Game Materials ("EDGEmat reads the game through REDbridge, which was not found...", as expected without REDcode), Find and New Material open with no error. The owner's run in a normal VS Code is still open.

### MCP server

Run 2026-10-16 (M1 tools) and 2026-10-17 (`mat_colors`, `mat_describe`, `mat_find`): **pass.** Register the server ([dev setup](dev-setup.html), section 4), start a new Claude Code session, and ask:

| Ask | Tool | Expected |
|---|---|---|
| "Is the EDGEmat library built?" | `mat_library` status | The counts above and the build date |
| "Which leather surfaces are there?" | `mat_templates` `leather` | 7 surfaces |
| "Find logo microblends" | `mat_microblends` `logos` | 6 microblends |
| "What's the closest dark red on leather bull?" | `mat_colors` `leather_bull_01_30`, near `dark red` | The surface's dark reds, closest first, each with its preset name, a plain name, RGB and distance; roughness, metal and bumps in words. Run 2026-10-17 over stdio: `c2162c_69039f` first, distance 0.032 |
| "Colors of leather" | `mat_colors` `leather` | Several surfaces fit: the 7 candidates, asking for one path |
| "Which materials do the punk jeans use?" | `mat_find` item `punk jeans` | The item `Items.Pants_03_basic_01` (its crafting copy shares the look, so it is not asked about); feminine: `l1_066_pwa_pants__rogue.mesh` with `ml_l1_066_black_punk.mlsetup` and its mask set; masculine: `l1_062_pma_pants__jeans.mesh` with `ml_l1_062_black_punk.mlsetup`. Run 2026-10-17 over stdio |
| "Find s1_055" | `mat_find` query `s1_055` | The two sneaker meshes, `_pma_` and `_pwa_` |
| Started as a Claude Code plugin with its options left empty (`EDGEMAT_GAME_PATH`, `REDBRIDGE_EXE` and `EDGEMAT_CACHE` set to "") | `mat_find` item `sunny ammo` | Empty counts as unset: it falls back to the VS Code settings and walks the item (2 looks). Run 2026-10-17 over stdio |
| "Make the jacket's biggest layer dark red and its next one glossy standard leather; just show me" | `mat_edit` with preview | Run 2026-10-20 over stdio on the Arasaka jacket's setup: layer 0 dark red (`c2162c_69039f`, distance 0.032), layer 2 leather standard clean, glossy to shiny, its color and bumps reset to the surface's defaults (said in notes); nothing written. "leather" alone is refused with the 7 surfaces it fits |
| "... and save it into this project" | `mat_edit` with project | Run 2026-10-20 over stdio into a scratch project: the new setup `..._mcp_project.mlsetup` and the three meshes that use it (`t2_078_ma`, `_mb`, `_mm`), with the materials pointed at it |
| "Make me a brown leather material" (no key set) | `mat_generate` | Refused in words: set `GEMINI_API_KEY` or `OPENAI_API_KEY` in the server's environment (Connect an Assistant can include the key). Run 2026-10-20 over stdio; again 2026-11-11 with no key in the environment, no network call |
| "Make a material from this image and put it on the Comfy rocker slim-fits, both bodies" | `mat_from_image` with targets | Run 2026-10-20 over stdio into a scratch project, repeat 6: the plain material and textures in `edgemat\materials\rust_plate\`, both bodies' meshes with `leather` on `rust_plate_x6_..._n01.mi` (repeat in the texture, the garment's normal map kept), the image and its record in `source\raw` |
| "Put that material on the Light Azure look too" | `mat_apply` | Run 2026-10-20 over stdio: the masculine mesh's `flames_blue_pink` on `rust_plate.mi`; an unknown material name is refused with the mesh's names |
| "Describe the sneakers' red_yellow_graphic setup" | `mat_describe` with the game path | 20 layers, 19 shown, the converse mask set and the songbird one as another choice, a color map file, each layer in plain words with its share. Run 2026-10-17 over stdio: layer 7 rubber bumper damaged, black, 11.3% |

## M0: the spec against the game

### Spec checks against the game

Checklist items 1 to 10 in the [behavior spec](design/behavior.html#checklist-for-the-local-session), each with its date and result. To redo one, read the files it names through `redcode-mcp` (`cr2w_read`, `texture_to_png`, `archive_search`; setup in [dev setup](dev-setup.html), section 3). The test garments are in the spec's [test set](design/behavior.html#test-set).

### Before any in-game test

| Need | Why |
|---|---|
| **Material Texture Override** (Nexus mod 25246, version 0.2), deployed | A replaced game `.mlsetup` has no effect in the game without it. This cost a day in M0 |
| The test archive deployed through EDGEdeck (called REDdeck until 2026-10-17), and listed in `archive\pc\mod\modlist.txt` | The game reads `modlist.txt`; earlier archives win |
| Only one test archive deployed at a time | Rounds replace the same files |
| The sneakers on V | "Sunny Ammo synthetic high-tops" (`Items.CasualShoes_01_basic_01`), or any of `basic_01` to `_05`, `old_01`, `old_02`. With Cyber Engine Tweaks: `Game.AddToInventory("Items.CasualShoes_01_basic_01", 1)` |
| A screenshot before and after | Kept outside the repo (game images are game content), for example in the test project |

### The test project

`E:\Modding\Cyberpunk 2077\Projects\EDGEmat_M0`, a WolvenKit project. Nothing from it goes into this repo.

| Folder or file | What it is |
|---|---|
| `source\archive\...\s1_055_shoe__converse\textures\` | The eight edited sneaker setups for round 1, written 2026-10-14 |
| `source\archive\...\t2_142_jacket__witcher\...` | A witcher jacket setup added 2026-10-15 by the owner, from tests for another EDGE mod. Not part of EDGEmat's tests, but it is in the round 1 archive below |
| `packed\archive\pc\mod\EDGEmat_M0.archive` | Round 1, packed by WolvenKit on 2026-10-15 |
| `tests\round2\archive\pc\mod\EDGEmat_M0_round2_ratio.archive` | Round 2 |
| `*_stage` folders | The working copies each archive was packed from: `round1_marked_stage` (round 1), `round1b_stage` (every layer hidden but a green base), `probe_stage` (a file only our archive has, to prove it mounts), `ratio_stage` (round 2) |

**WolvenKit's Pack clears the `packed` folder.** Keep any archive you want to reuse in `tests\`, never in `packed`.

### In-game round 1: colors, masks, overrides

Archive: `packed\archive\pc\mod\EDGEmat_M0.archive`. Run 2026-10-15 with MTO, on the "Sunny Ammo synthetic high-tops", feminine body.

| Test | Edit | Look at | Result |
|---|---|---|---|
| R1-A | Layer 4: a color name no surface has | The collar lining | Turned white. An unknown color renders white |
| R1-B | Layer 7: the surface's reddest color | The sole and rubber band | Turned red. Mask *i* drives layer *i* |
| R1-C | Layer 9: all preset names `None`, and an `overrides` string | The toe cap | Its black layer vanished, no green. All-`None` hides a layer; `overrides` is not a combined selection in this form |
| R1 | The whole round, packed from `source\archive` | That anything changes | Loads, with MTO |

Without MTO, nothing changes on the shoe. That run, and how the cause was found, is in the spec's [results](design/behavior.html#in-game-tests).

### In-game round 2: ratio

Archive: `tests\round2\archive\pc\mod\EDGEmat_M0_round2_ratio.archive`. Run 2026-10-15 with MTO, same shoe.

| Edit | Look at | Result |
|---|---|---|
| `ratio` = 4 on the unedited setups | The printed graphic on the side panel (a microblend on layer 10) | It showed a different part of its image: the hooded skull's face where its halo rays had been. Masks, sole, toe cap and stripes unchanged. `ratio` changes how the microblend maps onto the item |

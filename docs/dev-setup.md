# Dev setup

What a Windows PC needs to work on EDGEmat. The shared tools are the same as in [REDcode's setup guide](https://edgemodders.github.io/REDcode/dev-setup.html). The code starts in M1: the extension in `extensions/edgemat` and the MCP server in `packages/edgemat-mcp`, one npm workspace.

## 1. Base tools

| Tool | Version used | Why | Install |
|---|---|---|---|
| Git for Windows | as REDcode | Source control | `winget install --id Git.Git -e` |
| nvm for Windows and Node.js | as REDcode (Node 24) | The tool will be TypeScript, as the rest of the ecosystem | `winget install --id CoreyButler.NVMforWindows -e`, then `nvm install 24` and `nvm use 24` |
| Python | 3.10 or later | Brand tooling | |
| Chrome or Edge | any | Renders the brand images | Already present on Windows |
| REDbridge | 0.8.0 (0.7.0 or later works for M1) | Reads and writes game files | See [REDbridge's setup guide](https://edgemodders.github.io/REDbridge/dev-setup.html) |

## 2. Repository and GitHub

```powershell
git clone https://github.com/Edgemodders/EDGEmat.git
cd EDGEmat
git config user.name  "CyberbuildsAI"
git config user.email "340969962+CyberbuildsAI@users.noreply.github.com"
```

## 3. Game access for spec checks

M0 checks the [behavior spec](design/behavior.html) against the game through REDcode's MCP server, `redcode-mcp`, which runs REDbridge. Nothing is installed into EDGEmat itself. Set up on the dev PC on 2026-10-14:

| Tool | Version used | Notes |
|---|---|---|
| REDcode checkout | commit `31dd076` | `redcode-mcp` 0.1.0, already built at `packages\redcode-mcp\dist\server.cjs` |
| REDbridge | `bridge_info` reports 0.7.0, WolvenKit 9.1.0 | The built exe is older than its source (0.7.2). Nothing used here needs 0.7.1 or later |
| Claude Code | 2.1.299 | The MCP client |
| Node.js | 24.11.1 | Runs the server |
| Python | 3.13.9, with Pillow 11.3.0 and numpy 2.4.3 already present | Mask analysis in the scratchpad |

```powershell
# In the REDcode checkout, only if dist\server.cjs is missing:
npm install
npm run mcp:build

# Register it for Claude Code sessions in this repo (local scope, not committed):
claude mcp add redcode -- node "E:\Modding\Cyberpunk 2077\REDcode\packages\redcode-mcp\dist\server.cjs"
claude mcp list   # redcode: ... - Connected
```

The server finds REDbridge and the game from REDcode's VS Code settings (`redcode.bridgePath`, `redcode.gamePath`), so no arguments are needed on a PC with REDcode set up. A session already running when the server is added cannot see its tools; it can still drive the server as a plain MCP client over stdio.

In-game tests use a WolvenKit project outside the repo, `E:\Modding\Cyberpunk 2077\Projects\EDGEmat_M0`. Game files and anything extracted from them stay there or in the session scratchpad, never in this repo.

## 4. Build, test and package

Installed with `npm install` at the repository root on 2026-10-16 (Node 24.11.1, npm 11.14.1):

| Package | Version | Used by |
|---|---|---|
| `vscode-jsonrpc` | 9.0.3 | The bridge client (copied from REDcode), bundled into the extension and the MCP server |
| `pngjs` | 7.0.0 | Thumbnails, pure JavaScript, bundled |
| `@modelcontextprotocol/sdk` | 1.32.1 | The MCP server, bundled |
| `zod` | 3.25.76 | The MCP server's tool schemas, bundled |
| `esbuild` | 0.28.2 | Bundling |
| `typescript` | 5.9.3 | Type checks |
| `@types/vscode` | 1.70.0 | The extension's API level (VS Code 1.70 or later) |
| `@vscode/vsce` | 4.0.0 | Packaging the VSIX |

```powershell
npm install
npm run typecheck          # both packages
npm run build              # extensions/edgemat/dist, packages/edgemat-mcp/dist and packages/edgemat-core/dist
npm run smoke              # M1's test: builds the library from the game and checks its counts
npm run edgemat:package:vscode    # dist\vscode\edgemat-0.1.0.vsix, for VS Code
code --install-extension dist\vscode\edgemat-0.1.0.vsix
```

**Two copies of the VSIX** (the owner, 2026-12-24): `npm run edgemat:package` makes EDGEkit's, with the book in its side bar header (`viewContainer/title`, a menu only EDGEkit has; `tools/package-extension.mjs` writes it into `package.json` for the packaging and puts the file back; if it is stopped partway, `git status` shows the file changed: restore it). EDGEkit's local builds and Open VSX take that copy. VS Code reports the menu as an error, so the Marketplace, GitHub and Nexus take the plain one (`edgemat:package:vscode`), and the source has no such entry. EDGEkit's build takes the newest `dist\edgemat-<version>.vsix`, so its copy keeps that name, and the plain one goes to `dist\vscode`. The release workflow's first run with this (0.6.0) is to be checked.

The smoke test finds the game and REDbridge from the VS Code settings (`edgemat.*`, then `redcode.*`), as the extension does, and writes the library to `%LOCALAPPDATA%\EDGEmat`. F5 in VS Code, with the repository open, runs the extension in a development host (`.vscode/launch.json`, "Run EDGEmat"); build first. "Run EDGEmat with REDcode main" runs REDcode's checkout beside it (`../REDcode`: `git pull`, then `npm run build` in `extensions/redcode`), for what needs a REDcode not yet released, such as its Keys (EDGEmat #18).

Register the MCP server with Claude Code (no options needed on a PC with REDcode set up). `--scope user` makes it available in every folder, the development host's too; without it, only in the folder where the command ran:

```powershell
claude mcp add --scope user edgemat -- node "E:\Modding\Cyberpunk 2077\EDGEmat\packages\edgemat-mcp\dist\server.cjs"
```

For `mat_generate` (and `mat_reshape`'s Tripo step), the server reads each key at each call from its environment (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `TRIPO_API_KEY`) when set, else from REDcode's Keys (the EDGE tools' shared store), through a REDbridge 0.18.0 of its own started with `--keys` (found as for the game, else the one inside REDcode; EDGEmat #18). So with REDcode's Keys set up no `-e` is needed. `-e` with a key still wins; remove and add again to change it (`claude mcp remove --scope user edgemat`). `mat_from_image` and `mat_apply` need no key. The check scripts (`paint-check`, `reshape-check`) take the same variables, or on the dev PC the keys still in the shared key store, through REDnode's checkout (`scripts/devKey.mjs`).

```powershell
claude mcp add --scope user edgemat -e GEMINI_API_KEY=<your key> -e OPENAI_API_KEY=<your key> -- node "E:\Modding\Cyberpunk 2077\EDGEmat\packages\edgemat-mcp\dist\server.cjs"
```

#### When F5's host crashes

The development host sometimes dies at startup with "Extension host terminated unexpectedly". It was seen with EDGEmat, EDGEfab and REDcode; pressing F5 again works, sometimes on the third or fourth try. Found on 2026-11-18 from VS Code's logs (`%APPDATA%\Code\logs\<session>\main.log` and each `window<n>\renderer.log`):

| Fact | Seen |
|---|---|
| Exit code | 134 (an abort), about 1.1 s after the host starts, before it writes its own log |
| Which windows | Only F5's development hosts (EDGEmat and EDGEfab); no normal window crashed in two days of logs |
| Windows' event log, crash dumps | Nothing for these crashes |
| The cause | Unverified. The timing points at the debugger connecting to the host, which waits at its first line under F5 |

What to do:

- **Ctrl+F5** (Run Without Debugging) starts the host without the debugger. EDGEmat's work does not need breakpoints, so this is the usual way to run it.
- `launch.json` turns off the debugger's web worker host and child process attaching (fewer connections at startup) and has `"trace": true`. After a crash, the debugger's log for that session is in the F5 window's log folder, `exthost\ms-vscode.js-debug` (or the folder the Debug Console names); the abort's message is in it. The F5 window's **Debug Console** shows the same message until the next run.

### Releasing

From 0.3.0, the first preview (0.2.0 was never released). `.github/workflows/release.yml` is the same workflow as REDnode's (from 2026-10-22; before that, `publish.yml` ran on a pushed `v*` tag). In the Actions tab, **Release** › **Run workflow** builds the files and keeps them as the run's artifact `EDGEmat-build`, to install and test before a release. With **Make a release** ticked, it also releases. It checks that both packages have one version (`tools/version.mjs --check`), stops when the run is not on `main` or the version's tag exists, takes the release notes from the version's section of [`docs/changelog.md`](changelog.html) (and stops when there is none), typechecks, builds, packages the VSIX for Windows x64, tags the commit `v<version>` and makes the GitHub release with the VSIX, the MCP server as `edgemat-mcp-<version>.cjs`, the Nexus Mods zip `EDGEmat-<version>-nexus.zip` ([`nexus/README.md`](https://github.com/Edgemodders/EDGEmat/blob/main/nexus/README.md)) and `THIRD-PARTY-NOTICES.txt`. Before the GitHub release it publishes the VSIX to the VS Code Marketplace and Open VSX, as REDcode's workflow does, with the Edgemodders organisation secrets `VSCE_PAT` and `OVSX_PAT`; each step runs even when another failed, and the run fails if any did. The extension's `"preview": true` gives it the Marketplace's Preview badge. The extension carries the MCP server (`dist/mcp/edgemat-mcp.cjs`, built by its `esbuild.mjs` from `packages/edgemat-mcp`). When all of that succeeded, the `npm` job publishes `@edgemodders/edgemat-mcp` with provenance (`NPM_TOKEN`, as REDcode's `redcode-mcp`), with the license and the notices copied beside it, then the core as `@edgemodders/edgemat-core` ([`packages/edgemat-core`](https://github.com/Edgemodders/EDGEmat/tree/main/packages/edgemat-core), EDGEmat #7, from 0.3.2): one CommonJS file built from `extensions/edgemat/src/core` with its types, `pngjs` and `vscode-jsonrpc` as dependencies, for EDGEfab and other tools' MCP servers. It publishes even when the server's step failed. Its first publish makes a new package under `@edgemodders`, so `NPM_TOKEN` must be allowed to (unverified: a token for `edgemat-mcp` only would refuse it).

**The changelog** is `docs/changelog.md`, kept the same way as REDnode's: each change a modder would notice gets a line under **Unreleased** in its group (**New**, **Changed**, **Fixed**, **Other**), in the same commit as the change. `tools/release/notes.mjs` turns it into the GitHub notes, the version's short Nexus summary (`--nexus`: the hand-written `<!-- nexus ... -->` block under the version's heading, rules at the top of the changelog; the release stops without it), and the extension's `CHANGELOG.md` (`--extension`, run by `vscode:prepublish` when the VSIX is packaged; that file is generated, not committed).

1. Make sure every test since the last release passed ([Tests](testing.html)). Untested or failed means no release. Run `npm run check:wiki` in `extensions\edgemat` too: every wiki button's page and heading answers on the live wiki (#26).
2. In `docs/changelog.md`, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it. Check the notes with `npm run release:notes -- <version>`.
3. Raise the version: `node tools/version.mjs <version>` sets it in the extension, the MCP server, the core package and the lock file (`node tools/version.mjs` alone shows where each stands).
4. Update `nexus/description.bbcode` for what changed (`npm run nexus:status` first: if the live description changed on Nexus, `npm run nexus:pull` and merge). **Nothing on Nexus names a paid service** (the owner, 2026-12-17: Gemini, OpenAI, Tripo, Claude, a key, a price): a feature that needs one is left off the page whole, and the same holds for the Nexus summary and the pictures. Check with `node tools/nexus-words.mjs nexus/description.bbcode` (a copy of REDcode's, kept the same: ask REDcode for a new word, and look at every picture by eye); the release run checks it as well. Commit and push to `main`.
5. On GitHub: **Actions** › **Release** (left) › **Run workflow** (right) › branch `main`, tick **Make a release** and **Update Nexus Mods**, press the green **Run workflow** (or `gh workflow run release.yml --ref main -f release=true -f nexus=true` from a terminal; `npm run release` leaves Nexus out). Watch the run. Without the ticks, the same button gives a test build: the run's page has the files under **Artifacts**. Then install the release in a normal VS Code (not the development host): from the Extensions view, which takes it from the Marketplace, or the release's VSIX with `code --install-extension`. Check that its version is the new one, and that the Nexus page shows it.
6. **Bring EDGEweb up to the release** (every Edgemodders repo's rule, [EDGEmat #16](https://github.com/Edgemodders/EDGEmat/issues/16)): right after the release, in the same piece of work, EDGEmat's session brings every EDGEweb page about EDGEmat up to the released version. It follows releases, not `main`: never before the release. It is prose a session writes, so no workflow does it. In the sibling checkout `../EDGEweb` (`git pull` first), with the version's section of `docs/changelog.md` as the list of what changed:

   | Pages | What |
   |---|---|
   | `docs/wiki/edgemat/` | Each page a change touches: its text, screenshots, and its `reviewed` date |
   | Shared wiki pages (`docs/wiki/library.md`, `glossary.md`, `first-hour.md`, `faq.md`, and others: `grep -rln EDGEmat docs/wiki`) | EDGEmat's rows and lines |
   | `docs/index.html` (EDGEmat's card) and `docs/platform.html` (its section, `#edgemat`) | The version, the status line, what is new and what is next |

   Follow EDGEweb's `CLAUDE.md`, Wiki, for front matter, terms and screenshots. Commit and push to EDGEweb's `main` as `CyberbuildsAI`, with the dashboard entry.

   **For the next release's wiki** (each change a modder would notice since the last release, with the pages it touches; emptied after each release's step 6):

   **Written for 0.6.0 on 2027-01-01**, on EDGEweb's branch `edgemat-0.6.0`: everything below but the pictures and Linux. After the release: rebase it on `main`, set the date in `index.md` and each `reviewed`, check the links, then merge. In `src/wikiPages.ts`, `find` can then go to `edgemat/game-items.html` and the Looks tab to `edgemat/looks.html`.

   | Change | EDGEweb pages |
   |---|---|
   | Linux, first stage (#27; only if the next release ships a Linux build, the owner's word) | `install.md`, `troubleshooting.md` |
   | Search and Filter: Find's button is **Search...**; **Filter...** on the Desk, Project, Game Materials and Find; the header and the one Clear button (**Clear the Filter** first, then **Clear the Search**); the funnel filled while a filter is on, the magnifier while a search is on; **Clear the Desk...** is a trash can; Search without the item list | `find.md`, `desk.md` (the Desk and the Project view), `game-materials.md`, `settings.md` (the commands) |
   | **The Find view is now Game Items** (the owner, 2026-12-26). The page moves with it: `find.md` becomes `game-items.md`, and `find.html` keeps going to it, since the released versions' wiki buttons open that address. Then `find` in `src/wikiPages.ts` follows. The state line above the rows in every view | `find.md`, and every page that names Find (`desk.md`, `game-materials.md`, `in-the-game.md`, `index.md`, `settings.md`, the tutorials); also `extensions/edgemat/README.md` and `nexus/description.bbcode` here |
   | Connect an Assistant lists each assistant found (Claude Code, Codex) with its state, a copy line for each; the EDGE plugin's server, and connected twice | `assistants.md` ("Connect Claude Code", and a Codex section) |
   | Connect an Assistant connects Claude Desktop, Gemini CLI, Cursor, Windsurf and OpenCode through their settings files, a copy kept, a key only after a yes | `assistants.md` (a section for the five apps) |
   | Connect an Assistant's hint names VS Code's own chat, and only when it is on | `assistants.md` ("Connect Claude Code", step 1's hint) |
   | The Looks editor (**Edit Looks**; `mat_looks`) | `desk.md` (a section of its own or a new page), `assistants.md` (the tools list) |
   | Actions on a part in REDcode's 3D view (needs a REDcode with #57) | `view-in-3d.md`, `desk.md` |
   | **Make a Surface from a Picture...** (a part's right-click, **Use a Game Surface...**, the setup editor's **Change...**, Match a Picture; `mat_surface`), with its limit: planks and brick can break up on a generated model | `game-materials.md`, `desk.md`, `assistants.md` (the tools list) |
   | **Match a Picture...** (Game Materials' **...** menu, a picture's right-click; `mat_match`) | `game-materials.md`, `assistants.md` (the tools list) |
   | **View in Shadow Box** on a surface's page (on a cube), on a mesh or look on the Desk, in Find and in the Project view, and on a setup's tab (its mesh with unsaved edits); needs REDnode and EDGEfab's Shadow Box in the game; `mat_preview` | The surface page's page, `desk.md`, `setup-editor.md`, `assistants.md` (the tools list) |
   | A setup another tool opened (EDGEfab's **Edit** on a part): its own title, **Save** in place of **Save to Project** (needs an EDGEfab that writes the words) | `setup-editor.md` |
   | The book in the side bar's top header (EDGEkit only) | `index.md` (where the wiki buttons are named) |
   | Pictures wanted since 0.5.0: **New Color...** beside the swatches (`setup-editor.md`), the **Compose a Material** list and its result in 3D (`desk.md`) | the owner's or EDGEweb's screenshot run |
   | Screenshots out of date since 0.4.0's wiki (EDGEweb's report): `edgemat/index-overview.png` and `install-first-start.png` (no Project view), `assistants-connect.png` (Reveal the server file), `view-in-3d-sneakers.png` and `view-in-3d-jacket.png` (no shine or bumps; also on `platform.html`) | the owner's or EDGEweb's screenshot run |

**When Open VSX is down** (its maintenance of January 2027): release without it (`gh workflow run release.yml --ref main -f release=true -f nexus=true -f openvsx=false`). When it is back, and the owner has signed its new agreements: `gh workflow run finish-release.yml --ref main -f version=<version> -f openvsx=true`, which builds EDGEkit's copy from the tag. Until then EDGEkit keeps the earlier version.

**When a release run stops partway** (0.3.2, 2026-11-13: the VS Code Marketplace step failed on an expired `VSCE_PAT`, so npm never ran): do not run Release again, which stops at "already released". Fix the cause (renew the token in the organisation's secrets), then **Actions** › **Finish a release** › **Run workflow** with the version and what is missing (`gh workflow run finish-release.yml --ref main -f version=<version> -f marketplace=true -f npm=true`). It works from the tag: the Marketplace gets the GitHub release's VSIX, and npm the MCP server and the core built from the tag, skipping a package already at that version. `VSCE_PAT` is an Azure DevOps personal access token with the **Marketplace › Manage** scope for **All accessible organizations**; they expire, at most a year after they are made.

**Nexus Mods** (page 35422) is kept through Nexus's v3 API, as REDnode's is: the Nexus tool (in [EDGErepo](https://github.com/Edgemodders/EDGErepo): check it out beside this repo to run the `nexus:*` scripts; the release workflows clone it at the tag `v1`), `nexus/nexus.json`, the organisation secret `NEXUS_KEY` in CI and a DPAPI key file on the dev PC. With **Update Nexus Mods** the workflow checks the page before building (it stops if the description changed on Nexus since the last pull) and, after the GitHub release, uploads the Nexus zip as the main file's new version with Mod Manager Download off (an extension, not a game mod), archives the old one, adds the changelog and pushes the description. Details in [`nexus/README.md`](https://github.com/Edgemodders/EDGEmat/blob/main/nexus/README.md).

**Licenses.** The extension and the MCP server bundle npm packages (MIT, ISC, BSD-3-Clause). `tools/release/notices.mjs` lists them from the builds' source maps with their license texts: into the VSIX (`vscode:prepublish`), and into `dist/THIRD-PARTY-NOTICES.txt` for the release and the Nexus zip. Generated, never committed.

```powershell
npm run release:notes                  # the GitHub notes of the extension's version
npm run release:notes -- 0.3.0 --nexus # plain lines for Nexus's changelog field
```

### Releasing Wardrobe Designer

Wardrobe Designer (`apps/wardrobe-designer`, a REDnode app) has its own release, apart from EDGEmat's, the way REDnode's app packs have theirs: its version in `rednode-app.json` (and `package.json`, the same), its changelog [`apps/wardrobe-designer/changelog.md`](https://github.com/Edgemodders/EDGEmat/blob/main/apps/wardrobe-designer/changelog.md), its tags `wardrobe-designer-v<version>`, its workflow `.github/workflows/release-wardrobe.yml` (**Release Wardrobe Designer**) and its Nexus page, [mod 36636](https://www.nexusmods.com/cyberpunk2077/mods/36636) (`apps/wardrobe-designer/nexus/`). The zip, built by `tools/release/wardrobe-zip.mjs`, is laid out like the game folder (`red4ext/plugins/REDnode/apps/wardrobe-designer/`, with the app off until the player switches it on, `LICENSE.txt` and `THIRD-PARTY-NOTICES.txt` from `tools/release/notices.mjs --wardrobe`), so Vortex installs it; Mod Manager Download is on. Its GitHub release is not marked as the repo's latest, which stays EDGEmat's.

1. Make sure every Wardrobe Designer test since its last release passed ([Tests](testing.html)). Untested or failed means no release.
2. Raise `version` in `apps/wardrobe-designer/rednode-app.json` and `package.json`. In its changelog, rename **Unreleased** to `## <version> (<date>)`, start a new empty **Unreleased** above it, and write the Nexus summary under the heading. Check: `node tools/release/notes.mjs --wardrobe` and `node tools/release/notes.mjs --wardrobe --nexus`.
3. Update `apps/wardrobe-designer/nexus/description.bbcode` for what changed (`npm run wardrobe:nexus:status` first: if the live description changed on Nexus, `npm run wardrobe:nexus:pull` and merge). Check it with `node tools/check-bbcode.mjs apps/wardrobe-designer/nexus/description.bbcode`. Commit and push to `main`.
4. **Actions** › **Release Wardrobe Designer** › **Run workflow** › branch `main`, tick **Make a release** and **Update Nexus Mods** (or `npm run wardrobe:release -- -f nexus=true`). Without the ticks, it builds the draft zip as the run's artifact `Wardrobe-Designer-build`.
5. Install the release's zip in the game (Vortex, or extracted into the game folder) and check the app starts, as the test "Wardrobe Designer install" says.
6. Bring EDGEweb up to the release, as EDGEmat's step 6 says, for the pages that mention Wardrobe Designer (`grep -rln -i "wardrobe" docs` in `../EDGEweb`), with its changelog's section as the list.

```powershell
npm run wardrobe:zip            # builds the app and dist/Wardrobe-Designer-<version>-draft.zip
npm run wardrobe:nexus:status   # the page, its files, and whether its description matches the repo
```

## 5. Docs site and brand images

The site at https://edgemodders.github.io/EDGEmat/ is built by `.github/workflows/pages.yml` on every push to `main`. **Settings > Pages > Source** must be **GitHub Actions**.

```powershell
.\tools\brand\render.ps1   # banner, social preview, icon, badges
```

| Output | Used by |
|---|---|
| `docs/assets/brand/banner.png` | README header |
| `docs/assets/brand/social.png` | Upload by hand in Settings > General > Social preview |
| `docs/assets/brand/nexus.png` | The Nexus page's primary image, 1280 x 640. Made by hand, not rendered |
| `docs/assets/brand/icon.png` | Site icon, and the extension's Marketplace icon later |
| `tools/brand/activity.svg` | The activity bar icon. Drawn by hand, not rendered: 24 × 24, stroke 2, `currentColor`, the family's HUD brackets as in REDcode and EDGEdeck. M1 copies it to `extensions/edgemat/images/activity.svg` |
| `docs/assets/brand/badges/*.svg` | README badges. Edit the list in `tools/brand/badges.py` |
| `docs/assets/wardrobe-designer/*.png` | Wardrobe Designer's banner, social, Nexus (with room for the EDGEmodders header, added by hand) and icon images, drawn by `.\tools\brand\render-wardrobe.ps1` from `tools/brand/wardrobe.html` (the style of REDnode's app packs) |

// EDGEmat's extension: the activity bar container and its Game Materials view (M1). Finds the game and
// REDbridge as the design says ("The game folder and the bridge"), uses REDcode's running bridge when
// REDcode is active, and builds the material library from the user's game in the background.

import * as vscode from "vscode";
import type { EDGEmatApi, MaterialsChange } from "./api";
import * as path from "node:path";
import * as fs from "node:fs";
import { addToInventory, answerFree, IdleMs, itemsWearing, namedMaterials, projectArchive, propRecord, backToModel, BridgeClient, buildLibrary, defaultCacheDir, Desk, deskLabel, deskProjectName, findGames, findTemplate, gamePathInProject, isCurrent, isFilePath, isGameFolder, layerPart, loadLibrary, meshDecal, onDisk, partsOf, projectAt, liveUniforms, materialsFromModel, renderMaterials, resolveBridge, resolveGame, suffixFor, useGameMaterial, useSurface, type DeskConflict, type GameChoice, type Library, type OpenedSetup, type Project } from "./core";
import { registerPartCommands } from "./partCommands";
import { matchPictureCommand } from "./matchCommand";
import { loadSurfaceMeans } from "./core";
import { DeskView } from "./deskView";
import { ProjectView } from "./projectView";
import { openHairTuner } from "./hairTuner";
import { revealInFileExplorer } from "./reveal";
import { registerWiki } from "./wiki";
import { FindView, openFoundSetup, type Node } from "./findView";
import { LibraryView } from "./libraryView";
import { looksFile, LooksPages, type LooksTarget } from "./looksPage";
import { MaterialPage } from "./materialPage";
import { connectAssistant, installServer, registerWithEditor } from "./mcp";
import { Keys } from "./keys";
import { GameFiles, gamePathOfUri, GameScheme, gameUri, openSetupCommand, SetupEditor, type SetupDocument, type SetupEditorHost } from "./setupEditor";
import { SurfacePages } from "./surfacePage";

/** The parts of REDcode's API (version 1, docs/api.md) EDGEmat uses. project and packAndTry came after 0.9.0, packAndPlay (its new name) in 0.10.5. */
interface REDcodeApi {
  readonly apiVersion: 1;
  bridge(): BridgeClient | undefined;
  gamePath(): string | undefined;
  /** The open WolvenKit project. */
  project?(): { name: string; dir: string; archive: string } | undefined;
  /** Packs the open project and gets it into the game: hot when Red Hot Tools runs, else installed. */
  packAndPlay?(): Promise<"hot" | "installed" | undefined>;
  /** packAndPlay's name in REDcode 0.10.4 and older; still there after. */
  packAndTry?(): Promise<"hot" | "installed" | undefined>;
  /** Selects a file of the open project in REDcode's Project view; false when it is not there. Since REDcode 0.10.10. */
  revealInProject?(file: string): Promise<boolean>;
  /**
   * Opens a mesh's 3D view on a look (matched without case; the first look when it has none of that name),
   * or brings its open tab forward on that look. `path`: a game path or a file on disk. REDcode #38, after
   * REDcode 0.10.16 (on its main 2026-11-28, not released yet).
   */
  openMesh?(path: string, options?: { appearance?: string }): Promise<unknown>;
  /**
   * Opens a model in REDcode's 3D view; with partActions (REDcode #57, after 0.10.20) a right-click on a part offers
   * them, for a file on disk. The same file again keeps its open tab and sets its actions.
   */
  openModel?(file: string, options?: { title?: string; partActions?: { id: string; label: string }[] }): Promise<void>;
  /** An action picked on a part of a model this extension opened with partActions (REDcode #57). */
  onPartAction?(listener: (e: PartPick) => void): vscode.Disposable;
}

/** REDcode #57's pick: the file, the action, and the part (its material entry in the look shown). */
interface PartPick {
  file: string;
  action: string;
  material: string;
  submesh: number;
  appearance?: string;
}

/**
 * EDGEmat's actions on a part of a mesh in REDcode's 3D view (REDcode #57): the Desk's part commands, from a
 * right-click on the part itself. Only on a mesh file on disk (a Desk entry's copy, a project's mesh): a game
 * file opened by path cannot change.
 */
const PartActions = [
  { id: "edgemat.part.surface", label: "Use a Game Surface..." },
  { id: "edgemat.part.material", label: "Use a Game Material..." },
  { id: "edgemat.part.compose", label: "Compose a Material..." },
  { id: "edgemat.part.match", label: "Match a Picture..." },
  { id: "edgemat.part.looks", label: "Edit Looks..." },
  { id: "edgemat.part.more", label: "More for This Part..." },
];
/** What a pick does: set in activate(), where the Desk and the commands are. */
let onPartPick: ((e: PartPick) => Promise<void>) | undefined;
/** Whether this REDcode's onPartAction is listened to yet (once per activation). */
let partListener = false;

/** The part of EDGEdeck's API (version 1) EDGEmat uses. */
interface EDGEdeckApi {
  readonly apiVersion: 1;
  gamePath(): string;
}

type State = "noGame" | "noBridge" | "building" | "ready" | "error";

let output: vscode.OutputChannel;
let view: LibraryView;
let tree: vscode.TreeView<unknown>;
let ownBridge: BridgeClient | undefined;
let ownBridgeGame: string | undefined;
/** EDGEmat's own bridge while it starts: two callers at once get one process, not two. */
let bridgeStarting: { game: string; bridge: Promise<BridgeClient | undefined> } | undefined;
let sharedBridge: BridgeClient | undefined;
let building: Promise<void> | undefined;
const cacheDir = defaultCacheDir();

const log = (line: string) => output.appendLine(`${new Date().toISOString().slice(11, 19)} ${line}`);

function setState(state: State): void {
  void vscode.commands.executeCommand("setContext", "edgemat.state", state);
}

function settings(key: string): string | undefined {
  const [section, name] = [key.slice(0, key.indexOf(".")), key.slice(key.indexOf(".") + 1)];
  const v = vscode.workspace.getConfiguration(section).get<string>(name, "");
  return v && v.trim() ? v.trim() : undefined;
}

/** An extension's API, only when the extension is already active (activating another extension here could race a reload). */
function activeApi<T extends { apiVersion: number }>(id: string): T | undefined {
  const ext = vscode.extensions.getExtension<T>(id);
  const api = ext?.isActive ? ext.exports : undefined;
  return api?.apiVersion === 1 ? api : undefined;
}

const REDcodeId = "edgemodders.redcode-cyberpunk";
const redcode = () => activeApi<REDcodeApi>(REDcodeId);

/**
 * Whether the 3D view draws glow and glass from a rendered material's `emissive` and `opacity`: REDcode 0.10.18
 * or later (REDcode #42), or a caller other than REDcode. An older REDcode gets the glow painted into the color.
 */
function viewerDrawsGlow(): boolean {
  const v = vscode.extensions.getExtension(REDcodeId)?.packageJSON?.version as string | undefined;
  if (!v) return true;
  const [a, b, c] = v.split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  return a > 0 || b > 10 || (b === 10 && c >= 18);
}

/**
 * True when REDcode's 3D view runs EDGEmat's live shader and takes `uniforms` in onDidChangeMaterials
 * (REDcode #43): a REDcode after 0.10.18, or one run from its own checkout (its main, during development).
 * An older REDcode reloads on every event, so it is sent no uniform-only events.
 */
function viewerDrawsLive(): boolean {
  const ext = vscode.extensions.getExtension(REDcodeId);
  if (!ext) return false;
  // Installed extensions sit in a folder named publisher.name-version; a checkout does not.
  if (!/[\\/][\w-]+\.[\w-]+-\d+\.\d+\.\d+[^\\/]*[\\/]?$/.test(ext.extensionPath)) return true;
  const [a, b, c] = String(ext.packageJSON?.version ?? "").split(/[.-]/).map((n) => parseInt(n, 10) || 0);
  return a > 0 || b > 10 || (b === 10 && c > 18);
}
const edgedeck = () => activeApi<EDGEdeckApi>("edgemodders.edgedeck");

/** Shows a project file in REDcode's Project view (#15); says so when REDcode does not have it open. */
async function revealInRedcode(file: string): Promise<void> {
  const ok = await redcode()?.revealInProject?.(file).catch(() => false);
  if (!ok) void vscode.window.showInformationMessage(`EDGEmat: REDcode's Project view does not have ${path.basename(file)}: open its project in REDcode first.`);
}

async function findGame(search: boolean): Promise<GameChoice | undefined> {
  return resolveGame(settings, { redcodeGamePath: () => redcode()?.gamePath(), edgedeckGamePath: () => edgedeck()?.gamePath() }, search);
}

/** REDcode's running bridge when it reads the same game; otherwise EDGEmat's own, started once. */
async function getBridge(game: GameChoice): Promise<BridgeClient | undefined> {
  const rc = redcode();
  const shared = rc?.bridge();
  if (shared?.running && rc?.gamePath()?.toLowerCase() === game.path.toLowerCase()) {
    if (sharedBridge !== shared) log(`Using REDcode's REDbridge for ${game.path}`);
    sharedBridge = shared;
    return shared;
  }
  sharedBridge = undefined;
  if (ownBridge?.running && ownBridgeGame === game.path) return ownBridge;
  if (bridgeStarting?.game !== game.path) {
    const one = (bridgeStarting = { game: game.path, bridge: startBridge(game) });
    const done = () => {
      if (bridgeStarting === one) bridgeStarting = undefined;
    };
    one.bridge.then(done, done);
  }
  return bridgeStarting!.bridge;
}

async function startBridge(game: GameChoice): Promise<BridgeClient | undefined> {
  ownBridge?.stop();
  const choice = resolveBridge(settings);
  if (!choice) return undefined;
  log(`Starting REDbridge from ${choice.exe} (${choice.from}) for ${game.path}`);
  const b = new BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot, idleMs: IdleMs.window });
  b.on("log", (line) => output.appendLine(`  bridge | ${line}`));
  b.on("exit", (code) => log(`REDbridge exited (${code}); it restarts when needed`));
  b.on("error", (e) => log(`REDbridge could not start: ${e.message}`));
  b.start();
  try {
    const info = await b.info();
    if (!info.gameLoaded) await b.load(game.path);
    log(`REDbridge ${info.version}, WolvenKit ${info.wolvenKit}`);
  } catch (e) {
    b.stop();
    throw e;
  }
  ownBridge = b;
  ownBridgeGame = game.path;
  return b;
}

/** The bridge for the game in use now, for work outside a library build such as the surface page. */
async function bridgeNow(): Promise<BridgeClient | undefined> {
  const game = await findGame(false);
  return game ? getBridge(game) : undefined;
}

function show(library: Library | undefined): void {
  view.set(library, cacheDir);
  tree.message = view.summary() || undefined;
  tree.description = view.header();
}

/** Shows the cached library, then checks it against the game and rebuilds it in the background when needed. */
function refresh(force = false): Promise<void> {
  if (building) return building;
  building = (async () => {
    const cached = loadLibrary(cacheDir);
    show(cached);
    // With REDcode installed, wait for its REDbridge (it starts one with VS Code), so EDGEmat uses that one
    // instead of starting a second, also when EDGEmat starts first, as it does when a project folder opens.
    const rcExt = vscode.extensions.getExtension<REDcodeApi>(REDcodeId);
    if (rcExt) {
      const rc = rcExt.isActive ? rcExt.exports : await rcExt.activate().then((a) => a, () => undefined);
      for (let i = 0; i < 60 && rc?.apiVersion === 1 && !rc.bridge()?.running; i++) await new Promise((r) => setTimeout(r, 250));
    }
    const game = await findGame(true);
    if (!game) {
      setState(cached ? "ready" : "noGame");
      return;
    }
    let bridge: BridgeClient | undefined;
    try {
      bridge = await getBridge(game);
    } catch (e) {
      log(`REDbridge failed: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!bridge) {
      setState(cached ? "ready" : "noBridge");
      return;
    }
    if (!force && cached && (await isCurrent(cached, bridge))) {
      setState("ready");
      return;
    }
    setState(cached ? "ready" : "building");
    log(force ? "Rebuilding Game Materials" : cached ? "The game changed: rebuilding Game Materials" : `Building Game Materials from ${game.path} (${game.from})`);
    await vscode.window.withProgress({ location: { viewId: "edgemat.library" }, title: "Building Game Materials" }, async () => {
      await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: "EDGEmat" }, async (p) => {
        let last = 0;
        const lib = await buildLibrary(bridge!, cacheDir, (message, done, total) => {
          if (total && done && done - last >= 10) {
            last = done;
            p.report({ message: `${message} ${done}/${total}` });
          }
        });
        log(`Game Materials built in ${lib.seconds} s: ${lib.counts.templates} surfaces, ${lib.counts.microblends} microblends, ${lib.counts.setups} setups, ${lib.counts.masks} mask sets${lib.failed.length ? `; ${lib.failed.length} files failed, see below` : ""}`);
        for (const f of lib.failed) log(`  failed: ${f}`);
        for (const f of lib.missing) log(`  referenced by a surface but missing in the game: ${f}`);
        show(lib);
      });
    });
    setState("ready");
  })()
    .catch((e) => {
      log(`Game Materials could not be built: ${e instanceof Error ? e.message : String(e)}`);
      setState(view.current ? "ready" : "error");
    })
    .finally(() => {
      building = undefined;
    });
  return building;
}

async function setGameFolder(): Promise<void> {
  const current = settings("edgemat.gamePath") ?? (await findGame(false))?.path ?? "";
  const found = await findGames();
  const items: (vscode.QuickPickItem & { dir?: string })[] = [
    ...found.map((g) => ({ label: g.path, description: g.source + (g.path.toLowerCase() === current.toLowerCase() ? ", in use" : ""), dir: g.path })),
    { label: "$(folder) Browse...", description: "the folder that holds bin\\x64\\Cyberpunk2077.exe" },
  ];
  const pick = await vscode.window.showQuickPick(items, { title: "Cyberpunk 2077 folder", placeHolder: current ? `In use: ${current}` : "Pick the game install EDGEmat reads" });
  if (!pick) return;
  let dir = pick.dir;
  if (!dir) {
    const chosen = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, title: "The Cyberpunk 2077 folder", openLabel: "Use This Folder" });
    dir = chosen?.[0]?.fsPath;
  }
  if (!dir) return;
  if (!isGameFolder(dir)) {
    void vscode.window.showErrorMessage(`EDGEmat: ${dir} is not the game: it has no bin\\x64\\Cyberpunk2077.exe.`);
    return;
  }
  await vscode.workspace.getConfiguration("edgemat").update("gamePath", dir, vscode.ConfigurationTarget.Global);
}

const LastProject = "edgemat.lastProject";

/**
 * The project to save into: the one REDcode has open, else one the modder picks (the last one used is
 * offered first). Remembered for next time.
 */
async function chooseProject(context: vscode.ExtensionContext, title = "Save to Project"): Promise<Project | undefined> {
  const open = redcode()?.project?.();
  const fromRedcode = open ? projectAt(open.dir) : undefined;
  if (fromRedcode) return fromRedcode;
  const last = context.globalState.get<string>(LastProject);
  const lastProject = last ? projectAt(last) : undefined;
  const items: (vscode.QuickPickItem & { project?: Project })[] = [
    ...(lastProject ? [{ label: lastProject.name, description: "used last", detail: lastProject.dir, project: lastProject }] : []),
    { label: "$(folder) A project folder or .cpmodproj...", detail: "A WolvenKit project, such as one made with REDcode: New Project" },
  ];
  const pick = await vscode.window.showQuickPick(items, { title: `${title}: which project?`, placeHolder: redcode() ? "REDcode has no project open. Pick one, or open it in REDcode first." : "Pick a WolvenKit project" });
  if (!pick) return undefined;
  let project = pick.project;
  if (!project) {
    const chosen = await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: true, canSelectMany: false, filters: { "WolvenKit project": ["cpmodproj"] }, title: "A WolvenKit project", openLabel: "Use This Project" });
    const p = chosen?.[0]?.fsPath;
    if (!p) return undefined;
    project = projectAt(p);
    if (!project) {
      void vscode.window.showErrorMessage(`EDGEmat: ${p} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
      return undefined;
    }
  }
  await context.globalState.update(LastProject, project.dir);
  return project;
}

/** REDcode's Pack and Play, when REDcode has this project open. */
function packAndPlayFor(project: Project): (() => Promise<unknown>) | undefined {
  const rc = redcode();
  const open = rc?.project?.();
  const go = rc?.packAndPlay ?? rc?.packAndTry;
  if (!rc || !go || !open || path.resolve(open.dir).toLowerCase() !== path.resolve(project.dir).toLowerCase()) return undefined;
  return async () => {
    const r = await go.call(rc);
    log(`REDcode Pack and Play: ${r ?? "cancelled or failed"}`);
  };
}

const sameDir = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** Whether REDcode has this project open (its project is the folder open in this window). */
function openInRedcode(project: Project): boolean {
  const open = redcode()?.project?.();
  return !!open && sameDir(open.dir, project.dir);
}

/** What to do once a project EDGEmat opened is open: kept across the window's reload. */
const PendingOpen = "edgemat.pendingProjectOpen";
interface PendingOpen {
  dir: string;
  /** The file to show in REDcode's Project view, such as the mesh just added. */
  file?: string;
  /** The "Added ..." message, shown again once the project is open. */
  message: string;
  at: number;
}

/**
 * Opens a project EDGEmat just wrote into, so the modder sees what went in (the owner, 2026-11-13): in this
 * window when it has no folder open (it reloads), else in a new window, keeping the modder's folder.
 * finishProjectOpen picks it up in the window that opens.
 */
async function openProject(context: vscode.ExtensionContext, project: Project, file: string | undefined, message: string): Promise<void> {
  const pending: PendingOpen = { dir: project.dir, file, message, at: Date.now() };
  await context.globalState.update(PendingOpen, pending);
  const busy = !!vscode.workspace.workspaceFolders?.length;
  log(`Opening ${project.dir}${busy ? " in a new window" : ""}${file ? `, to show ${file}` : ""}`);
  await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(project.dir), { forceNewWindow: busy });
}

/** In the window a project opened in: focuses REDcode's Project view, shows the added file, says what was added. */
async function finishProjectOpen(context: vscode.ExtensionContext): Promise<void> {
  const p = context.globalState.get<PendingOpen>(PendingOpen);
  if (!p) return;
  if (Date.now() - p.at > 5 * 60_000) return void context.globalState.update(PendingOpen, undefined);
  if (!vscode.workspace.workspaceFolders?.some((f) => sameDir(f.uri.fsPath, p.dir))) return; // another window's
  await context.globalState.update(PendingOpen, undefined);
  const project = projectAt(p.dir);
  const ext = vscode.extensions.getExtension<REDcodeApi>(REDcodeId);
  let shown = false;
  if (ext) {
    const rc = ext.isActive ? ext.exports : await ext.activate().then((a) => a, () => undefined);
    for (let i = 0; i < 40 && !(project && openInRedcode(project)); i++) await new Promise((r) => setTimeout(r, 250));
    await vscode.commands.executeCommand("redcode.project.focus").then(undefined, () => undefined);
    // REDcode selects a file in its Project view through revealInProject (REDcode #27, 0.10.10 and later).
    const reveal = (rc as { revealInProject?: (f: string) => Promise<boolean> } | undefined)?.revealInProject;
    if (p.file && typeof reveal === "function") shown = (await reveal.call(rc, p.file).then((ok) => ok !== false, () => false)) ?? false;
  } else if (p.file && fs.existsSync(p.file)) {
    shown = await vscode.commands.executeCommand("revealInExplorer", vscode.Uri.file(p.file)).then(() => true, () => false);
  }
  const where = p.file && !shown ? ` It is in the Project view under ${path.relative(p.dir, path.dirname(p.file))}.` : "";
  const pack = project && packAndPlayFor(project);
  const choice = await vscode.window.showInformationMessage(`EDGEmat: ${p.message}${where}`, ...(pack ? ["Pack and Play"] : []));
  if (choice === "Pack and Play" && pack) await pack();
}

/** The Filter's box (the funnel): what it matches, and the filter in force to change; empty clears it. Undefined when cancelled. */
function askFilter(where: string, line: string, example: string, value: string): Thenable<string | undefined> {
  return vscode.window.showInputBox({
    title: `Filter ${where}`,
    prompt: `Narrows what ${where} shows, in place: each ${line} whose name or path holds every word you type, such as ${example}. Empty clears the filter.`,
    value,
  });
}

/**
 * Filter... and Clear the Filter for a side bar view (`edgemat.filter<View>`, `edgemat.clear<View>Filter`), with the
 * view's header naming the filter in force and the context key `edgemat.<view>Filtered` for its Clear button and
 * for the filled funnel (`edgemat.filter<View>Change`, the same command with $(filter-filled)) shown while it is on.
 */
function filterCommands(
  key: string, where: string, line: string, example: string,
  provider: { filter: string; setFilter(text: string): void; header(): string | undefined; stateLine(): string | undefined },
  view: vscode.TreeView<unknown>,
): vscode.Disposable[] {
  const name = key[0].toUpperCase() + key.slice(1);
  const set = (text: string) => {
    provider.setFilter(text);
    view.description = provider.header();
    view.message = provider.stateLine();
    void vscode.commands.executeCommand("setContext", `edgemat.${key}Filtered`, provider.filter !== "");
  };
  const ask = async () => {
    const q = await askFilter(where, line, example, provider.filter);
    if (q !== undefined) set(q);
  };
  return [
    vscode.commands.registerCommand(`edgemat.filter${name}`, ask),
    vscode.commands.registerCommand(`edgemat.filter${name}Change`, ask),
    vscode.commands.registerCommand(`edgemat.clear${name}Filter`, () => set("")),
  ];
}

/** Mesh files whose looks changed since REDcode's 3D view last opened them, in lower case. */
const staleLooks = new Set<string>();

/**
 * Opens a mesh in REDcode's 3D view, which asks EDGEmat for its materials (renderMaterials below), on the
 * look asked for through REDcode's openMesh (REDcode #38). An older REDcode opens it at the mesh's first
 * look, so the look to pick is shown in the status bar.
 */
async function viewIn3D(target: { mesh: string; appearance?: string } | undefined): Promise<void> {
  if (!target) return;
  const ext = vscode.extensions.getExtension<REDcodeApi>(REDcodeId);
  if (!ext) {
    const pick = await vscode.window.showInformationMessage("EDGEmat: View in 3D uses REDcode's 3D view, and REDcode is not installed.", "Show REDcode");
    if (pick) await vscode.commands.executeCommand("extension.open", REDcodeId);
    return;
  }
  const api = ext.isActive ? ext.exports : await ext.activate();
  // REDcode starts its bridge when VS Code starts; give a fresh start a moment to load the game.
  for (let i = 0; i < 30 && !api?.bridge()?.running; i++) await new Promise((r) => setTimeout(r, 500));
  if (!api?.bridge()?.running) {
    const pick = await vscode.window.showWarningMessage("EDGEmat: REDcode's REDbridge is not running, so its 3D view cannot open game files.", "Restart REDbridge");
    if (pick) await vscode.commands.executeCommand("redcode.restartBridge");
    return;
  }
  // REDcode reads a mesh's looks when its tab opens: a tab from before a look changed is closed, to open anew.
  if (isFilePath(target.mesh) && staleLooks.delete(target.mesh.toLowerCase())) {
    const old = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input instanceof vscode.TabInputCustom && t.input.viewType.startsWith("redcode.") && t.input.uri.fsPath.toLowerCase() === target.mesh.toLowerCase() && !t.isDirty);
    if (old.length) await vscode.window.tabGroups.close(old);
  }
  if (typeof api?.openMesh === "function") {
    await api.openMesh(target.mesh, target.appearance ? { appearance: target.appearance } : undefined);
    // A mesh file on disk gets EDGEmat's actions on a right-click of its parts (REDcode #57); an older REDcode has no onPartAction.
    if (isFilePath(target.mesh) && typeof api.onPartAction === "function" && typeof api.openModel === "function") {
      if (!partListener) {
        partListener = true;
        api.onPartAction((e) => void onPartPick?.(e)?.catch((err: unknown) => void vscode.window.showErrorMessage(`EDGEmat: ${err instanceof Error ? err.message : String(err)}`)));
      }
      await api.openModel(target.mesh, { partActions: PartActions }).catch((err: unknown) => log(`3D view: part actions not set on ${target.mesh}: ${err instanceof Error ? err.message : String(err)}`));
    }
    return;
  }
  // A project's copy opens as the file; a game mesh through REDcode's game files.
  const uri = isFilePath(target.mesh) ? vscode.Uri.file(target.mesh) : vscode.Uri.from({ scheme: "redcode-game", path: "/" + target.mesh.replace(/\\/g, "/") });
  await vscode.commands.executeCommand("vscode.openWith", uri, "redcode.cr2w");
  if (target.appearance) vscode.window.setStatusBarMessage(`$(eye) EDGEmat: pick the look "${target.appearance}" in the 3D view`, 15000);
}

/**
 * What Open in EDGEmat hands over from REDcode's 3D view: the mesh as REDcode's viewer names it to
 * renderMaterials (its game path, or the file on disk), and the look on screen. Also takes a Uri, a plain
 * string, a node of REDcode's Project view ({ file }), or one of its Game Assets view ({ file: { name } }).
 */
export interface OpenMeshRequest {
  mesh?: string;
  uri?: vscode.Uri | string;
  appearance?: string;
}

function meshOfRequest(arg: unknown): { mesh: string; appearance?: string } | undefined {
  if (arg instanceof vscode.Uri) return arg.scheme === "file" ? { mesh: arg.fsPath } : gamePathOfUri(arg) ? { mesh: gamePathOfUri(arg)! } : undefined;
  if (typeof arg === "string") return arg.trim() ? { mesh: arg.trim() } : undefined;
  const r = (arg ?? {}) as OpenMeshRequest & { file?: unknown };
  const appearance = typeof r.appearance === "string" && r.appearance.trim() ? r.appearance.trim() : undefined;
  const uri = typeof r.uri === "string" ? vscode.Uri.parse(r.uri) : r.uri;
  const asset = (r.file as { name?: unknown } | undefined)?.name;
  const mesh =
    typeof r.mesh === "string" && r.mesh.trim() ? { mesh: r.mesh.trim() }
    : uri ? meshOfRequest(uri)
    : typeof r.file === "string" ? { mesh: r.file }
    : typeof asset === "string" ? { mesh: asset }
    : undefined;
  return mesh && { ...mesh, appearance };
}

/**
 * What Open Material in EDGEmat was given: a file from the Explorer or an editor tab (a Uri), a node of
 * REDcode's Project view ({ file }, docs/api.md there), or a game path.
 */
function materialUri(arg: unknown): vscode.Uri | undefined {
  if (arg instanceof vscode.Uri) return arg;
  if (typeof arg === "string" && arg.trim()) return path.isAbsolute(arg) ? vscode.Uri.file(arg) : gameUri(arg.trim());
  const file = (arg as { file?: unknown } | undefined)?.file;
  if (typeof file === "string") return vscode.Uri.file(file);
  return undefined;
}

/** Opens a material file in the EDGEmat page for its kind: a setup in the setup editor, a surface on its page. */
async function openMaterial(arg: unknown, host: SetupEditorHost): Promise<void> {
  const uri = materialUri(arg) ?? vscode.window.activeTextEditor?.document.uri;
  if (!uri) return openSetupCommand(host);
  const name = uri.path.toLowerCase();
  if (/\.mlsetup(\.json)?$/.test(name)) {
    await vscode.commands.executeCommand("vscode.openWith", uri, SetupEditor.viewType);
  } else if (name.endsWith(".mltemplate")) {
    const gamePath = gamePathOfUri(uri) ?? (uri.scheme === "file" ? gamePathInProject(uri.fsPath) : undefined);
    if (gamePath) host.openSurface(gamePath);
    else void vscode.window.showInformationMessage("EDGEmat opens a surface (.mltemplate) from the game or a project's source\\archive folder.");
  } else {
    void vscode.window.showInformationMessage(`EDGEmat opens setups (.mlsetup) and surfaces (.mltemplate). Other material files come later.`);
  }
}

export function activate(context: vscode.ExtensionContext): EDGEmatApi {
  output = vscode.window.createOutputChannel("EDGEmat");
  registerWiki(context);
  view = new LibraryView();
  tree = vscode.window.createTreeView("edgemat.library", { treeDataProvider: view, showCollapseAll: true }) as vscode.TreeView<unknown>;
  void vscode.commands.executeCommand("setContext", "edgemat.filtered", false);
  const pages = new SurfacePages(context.extensionUri, () => cacheDir, bridgeNow, log, () => library());
  const library = () => view.current ?? loadLibrary(cacheDir);
  // Surface texture means measured so far, so swatches show presets as the game draws them on each surface.
  try { loadSurfaceMeans(cacheDir); } catch { /* none yet: swatches take 0.5 */ }
  const find = new FindView(bridgeNow, () => cacheDir, log);
  const findTree = vscode.window.createTreeView("edgemat.find", { treeDataProvider: find, showCollapseAll: true });
  context.subscriptions.push(...find.folding.watch(findTree), ...view.folding.watch(tree as vscode.TreeView<never>));
  const desk = new Desk(cacheDir);
  fs.mkdirSync(desk.dir, { recursive: true });
  desk.sweep(); // folders Windows held when they were removed from the Desk
  const heldNote = () => void vscode.window.showInformationMessage("EDGEmat: removed from the Desk. Some of its files are still open (a setup tab or a 3D view of them), so Windows kept them for now; EDGEmat deletes them when it next starts.");
  const deskView = new DeskView(desk, bridgeNow, () => cacheDir, log);
  const deskTree = vscode.window.createTreeView("edgemat.desk", { treeDataProvider: deskView, showCollapseAll: true });
  context.subscriptions.push(...deskView.folding.watch(deskTree));
  const projectView = new ProjectView(context);
  const projectTree = vscode.window.createTreeView("edgemat.project", { treeDataProvider: projectView, showCollapseAll: true });
  context.subscriptions.push(...projectView.folding.watch(projectTree));
  context.subscriptions.push(
    projectTree,
    vscode.commands.registerCommand("edgemat.refreshProject", () => projectView.refresh()),
    vscode.commands.registerCommand("edgemat.revealProjectFile", (node) => {
      const file = ProjectView.fileOf(node);
      if (file) return revealInFileExplorer(file);
    }),
    vscode.commands.registerCommand("edgemat.copyProjectPath", async (node) => {
      const file = ProjectView.fileOf(node);
      if (!file) return;
      await vscode.env.clipboard.writeText(file);
      vscode.window.setStatusBarMessage(`$(copy) EDGEmat: copied ${file}`, 4000);
    }),
  );
  // The MCP server's mat_desk changes desk.json too.
  const deskWatcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(desk.dir), "desk.json"));
  for (const on of [deskWatcher.onDidChange, deskWatcher.onDidCreate, deskWatcher.onDidDelete]) on(() => deskView.load());
  // Fired without a mesh (every view redraws), except for a change to one Desk entry: then `mesh` is that
  // entry's copy of its mesh (deskChanged below). Never a game path for a project's change: REDcode's 3D view
  // keeps only events whose mesh is the name it opened the mesh by, a project's mesh being its file on disk.
  const materialsChanged = new vscode.EventEmitter<MaterialsChange>();
  /**
   * A change to one Desk entry (EDGEmat #17): the event names the entry's copy of its mesh, which
   * renderMaterials draws with the entry's edits. REDcode's 3D view opened from the Desk shows that copy, and
   * its sector view matches it by the game path it ends in. A setup alone on the Desk tells every view.
   */
  const deskMaterialsChanged = async (deskId?: string) => {
    const e = deskId ? desk.get(deskId) : undefined;
    const bridge = e?.kind === "mesh" && !isFilePath(e.path) ? await bridgeNow() : undefined;
    const mesh = e && bridge ? await desk.meshFile(bridge, e).catch(() => undefined) : undefined;
    materialsChanged.fire(mesh ? { mesh, materials: [] } : { materials: [] });
  };
  /**
   * Live shaders sent to 3D views for setups open in an editor (REDcode #43): by the mesh as the view asked
   * for it, then by material. An edit that keeps a shader's shape goes to those views as uniforms alone.
   */
  const liveSent = new Map<string, Map<string, { doc: SetupDocument; global?: string; shape: string }>>();
  /** Sends an edit to every view drawing that setup live as new numbers; false when one needs a new render. */
  const liveEdit = (doc: SetupDocument): boolean => {
    if (!doc.view || !viewerDrawsLive()) return false;
    const byMesh = new Map<string, Record<string, Record<string, number[]>>>();
    for (const [mesh, sent] of liveSent) {
      for (const [material, s] of sent) {
        if (s.doc !== doc) continue;
        const now = liveUniforms(doc.view, library(), cacheDir, s.global);
        if (!now || now.shape !== s.shape) return false;
        if (!byMesh.has(mesh)) byMesh.set(mesh, {});
        byMesh.get(mesh)![material] = now.uniforms;
      }
    }
    for (const [mesh, uniforms] of byMesh) materialsChanged.fire({ mesh, materials: Object.keys(uniforms), uniforms });
    return byMesh.size > 0;
  };
  const host: SetupEditorHost = {
    extensionUri: context.extensionUri,
    cacheDir: () => cacheDir,
    bridge: bridgeNow,
    library,
    log,
    openSurface: (p) => {
      const template = findTemplate(library(), p);
      if (template) void pages.show({ kind: "surface", template });
      else void vscode.window.showInformationMessage(`EDGEmat: ${p} is not in Game Materials: a custom or missing surface.`);
    },
    openMicroblend: (p) => {
      const found = library()?.microblends.find((m) => m.path.toLowerCase() === p.toLowerCase());
      void pages.show({ kind: "microblend", microblend: found ?? { path: p, name: (p.split("\\").pop() ?? p).replace(/\.xbm$/i, "") } });
    },
    project: () => chooseProject(context),
    packAndPlay: packAndPlayFor,
    materialsChanged: (deskId) => void deskMaterialsChanged(deskId),
    liveEdit,
    desk,
    deskChanged: () => {
      deskView.refresh();
      looksPages.deskChanged();
    },
  };
  /**
   * Closes every tab of Desk entries as they leave the Desk: their setups (unsaved edits dropped), their Looks
   * editors, and REDcode's tabs of their files, such as a 3D view of the entry's copy of a mesh, which would
   * otherwise stay on a file that is gone (EDGEweb's run of 2026-12-21). A REDcode tab with unsaved edits stays.
   */
  const closeDeskTabs = async (ids: string[]) => {
    await setupEditor.closeDesk(ids);
    looksPages.closeDesk(ids);
    const folders = ids.map((id) => path.dirname(path.dirname(desk.archiveOf({ id }))).toLowerCase() + path.sep);
    const theirs = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) =>
      t.input instanceof vscode.TabInputCustom && t.input.viewType.startsWith("redcode.") && !t.isDirty && folders.some((f) => (t.input as vscode.TabInputCustom).uri.fsPath.toLowerCase().startsWith(f)));
    if (theirs.length) await vscode.window.tabGroups.close(theirs);
  };
  /** The trees and REDcode's views after a mesh copy changed: a Desk entry's (`deskId`) or a project's. */
  const meshChangedOn = (archive: string, mesh: string, deskId?: string) => {
    find.refresh();
    deskView.refresh();
    // A game mesh on the Desk: REDcode's views redraw the entry's copy (#17).
    if (deskId) return void deskMaterialsChanged(deskId);
    desk.recopy(archive, mesh);
    materialsChanged.fire({ materials: [] });
  };
  /** A mesh's looks changed: its file and the Desk's copies of it open anew in the 3D view. */
  const looksChanged = (archive: string, mesh: string) => {
    staleLooks.add(onDisk(archive, mesh).toLowerCase());
    for (const e of desk.entries()) if (e.kind === "mesh" && e.root && path.resolve(e.root).toLowerCase() === path.resolve(archive).toLowerCase() && e.path.toLowerCase() === mesh.toLowerCase()) staleLooks.add(onDisk(desk.archiveOf(e), mesh).toLowerCase());
  };
  onPartPick = async (e) => {
    if (!e.action.startsWith("edgemat.part.")) return;
    // The file: a Desk entry's copy of its mesh (of the game's mesh, or of a project's), or a project's own mesh.
    const at = desk.entryAt(e.file);
    const entry = at?.entry.kind === "mesh" ? at.entry : undefined;
    const root = entry ? entry.root : projectArchive(e.file);
    const mesh = entry ? at!.gamePath : gamePathInProject(e.file);
    const bridge = await bridgeNow();
    if (!mesh || !bridge || (!entry && !root)) return void vscode.window.showInformationMessage("EDGEmat: that part is not in a project or on the Desk, so it cannot change here.");
    const deskArchive = entry && !root ? desk.archiveOf(entry) : undefined;
    const look = e.appearance ?? "";
    if (e.action === "edgemat.part.looks") {
      return looksPages.open(root ? { archive: root, mesh, desk: entry?.id, onDesk: false } : { archive: await desk.partArchive(bridge, entry!), mesh, desk: entry!.id, onDesk: true }, look || undefined);
    }
    const use = (await namedMaterials(bridge, mesh, [e.material], root ?? deskArchive))[0];
    if (!use || (!use.base && !use.instances.length)) return void vscode.window.showInformationMessage(`EDGEmat: ${path.win32.basename(mesh)} has no material named "${e.material}" to change.`);
    const node: Node = {
      kind: "material", use, via: `${path.win32.basename(mesh)}, ${look}`, mesh, look, targets: [{ mesh, material: use.name }],
      root, desk: entry?.id, deskArchive, model: root ? propRecord(root, mesh)?.materials.find((m) => m.name.toLowerCase() === use.name.toLowerCase())?.mi : undefined,
      changed: !!entry?.parts?.some((p) => p.toLowerCase() === use.name.toLowerCase()),
    };
    const command = { "edgemat.part.surface": "edgemat.useGameSurface", "edgemat.part.material": "edgemat.useGameMaterial", "edgemat.part.compose": "edgemat.composeMaterial", "edgemat.part.match": "edgemat.matchPicturePart", "edgemat.part.more": "edgemat.changePart" }[e.action];
    if (command) await vscode.commands.executeCommand(command, node);
  };
  const looksPages = new LooksPages({
    extensionUri: context.extensionUri,
    desk,
    bridge: bridgeNow,
    library,
    log,
    changed: (t: LooksTarget) => {
      looksChanged(t.archive, t.mesh);
      meshChangedOn(t.archive, t.mesh, t.onDesk ? t.desk : undefined);
    },
    viewIn3D: async (t, look) => {
      // A project's mesh on the Desk opens as the entry's copy, as its eye there does.
      const entry = t.onDesk ? undefined : desk.get(t.desk);
      const bridge = entry ? await bridgeNow() : undefined;
      await viewIn3D({ mesh: entry && bridge ? await desk.meshFile(bridge, entry) : looksFile(t), appearance: look });
    },
    worn: async (mesh) => {
      const bridge = await bridgeNow();
      if (!bridge) return undefined;
      return new Map((await itemsWearing(bridge, cacheDir, mesh)).map((l) => [l.appearance.toLowerCase(), new Set(l.items.map((w) => w.id)).size]));
    },
  });
  const setupEditor = new SetupEditor(host);
  const keys = new Keys(context, settings, log);
  void keys.watch().then((d) => context.subscriptions.push(...d), (e) => log(`Keys: ${e instanceof Error ? e.message : String(e)}`));
  const materialPage = new MaterialPage(context, { extensionUri: context.extensionUri, bridge: bridgeNow, project: () => chooseProject(context), packAndPlay: packAndPlayFor, materialsChanged: (archive, meshes) => {
    for (const mesh of meshes) desk.recopy(archive, mesh);
    find.refresh();
    deskView.refresh();
    materialsChanged.fire({ materials: [] });
  }, log }, keys);

  context.subscriptions.push(
    output,
    tree,
    vscode.commands.registerCommand("edgemat.rebuildLibrary", () => refresh(true)),
    // A measuring tool for HV4 (2026-12-18): sliders for how hair is drawn, every 3D view drawing again.
    vscode.commands.registerCommand("edgemat.tuneHair", () => openHairTuner(() => materialsChanged.fire({ materials: [] }), log)),
    vscode.commands.registerCommand("edgemat.setGameFolder", setGameFolder),
    vscode.commands.registerCommand("edgemat.showLog", () => output.show()),
    // A filter, not a search: it narrows the Game Materials list in place (ids kept from when it was called Search).
    // Two commands for its two funnels: filled while the filter is on.
    ...["edgemat.searchLibrary", "edgemat.searchLibraryChange"].map((id) => vscode.commands.registerCommand(id, async () => {
      const q = await askFilter("Game Materials", "surface or microblend", "leather, chrome or car_paint", view.query);
      if (q === undefined) return;
      view.setFilter(q);
      tree.message = view.summary() || undefined;
      tree.description = view.header();
    })),
    vscode.commands.registerCommand("edgemat.matchPicture", (file?: vscode.Uri) =>
      matchPictureCommand({ bridge: bridgeNow, library, cacheDir: () => cacheDir, showSurface: (template) => void pages.show({ kind: "surface", template }), log }, file instanceof vscode.Uri ? file : undefined),
    ),
    vscode.commands.registerCommand("edgemat.clearSearch", () => {
      view.setFilter("");
      tree.message = view.summary() || undefined;
      tree.description = view.header();
    }),
    vscode.workspace.registerFileSystemProvider(GameScheme, new GameFiles(bridgeNow, () => cacheDir), { isCaseSensitive: false }),
    vscode.window.registerCustomEditorProvider(SetupEditor.viewType, setupEditor, { supportsMultipleEditorsPerDocument: true }),
    vscode.commands.registerCommand("edgemat.shadowBox", () => setupEditor.viewActiveInShadowBox()),
    vscode.commands.registerCommand("edgemat.shadowBoxSurface", () => pages.viewActiveInShadowBox()),
    vscode.commands.registerCommand("edgemat.saveToProject", () => setupEditor.saveActiveToProject()),
    vscode.commands.registerCommand("edgemat.openSetup", () => openSetupCommand(host)),
    vscode.commands.registerCommand("edgemat.openMaterial", (arg) => openMaterial(arg, host)),
    vscode.commands.registerCommand("edgemat.openItem", (node) => {
      const subject = LibraryView.subjectOf(node);
      if (subject) void pages.show(subject);
    }),
    findTree,
    // Search (the magnifier) decides what the Game Items view (its id: find) holds; its Filter narrows that (the EDGE tools' rule of 2026-12-20).
    // Two commands for one button: while a search is on, the magnifier is filled and its box holds the words to change.
    ...["edgemat.find", "edgemat.findChange"].map((id) => vscode.commands.registerCommand(id, async () => {
      const q = await vscode.window.showInputBox({ title: "Search", value: id === "edgemat.findChange" ? find.query : undefined, prompt: "A garment's in-game name, such as punk jeans or Sunny Ammo, or part of a mesh path, such as s1_055. A filter in force stays on." });
      if (!q?.trim()) return;
      // Whatever the search finds, or fails to, it is in force: its words above the rows, with Clear the Search.
      try {
        await vscode.window.withProgress({ location: { viewId: "edgemat.find" }, title: "Searching" }, () => find.search(q));
      } finally {
        findTree.message = find.stateLine();
        findTree.description = find.header();
        void vscode.commands.executeCommand("setContext", "edgemat.findActive", true);
      }
    })),
    ...filterCommands("find", "Game Items", "line the search found", "an item's name, its record id, or part of a mesh path", find, findTree),
    ...filterCommands("desk", "the Desk", "line", "part of a mesh's or setup's path, or a name you gave a line", deskView, deskTree),
    ...filterCommands("project", "the Project view", "file", "part of a file's name or folder", projectView, projectTree),
    // Open in EDGEmat, from REDcode's Game Assets and Project views and its 3D view: a mesh or a setup goes on
    // the Desk, shown there with the look on screen open; a setup opens too, and a surface opens on its page.
    vscode.commands.registerCommand("edgemat.openMesh", async (arg?: OpenMeshRequest) => {
      const req = meshOfRequest(arg ?? vscode.window.activeTextEditor?.document.uri);
      const kind = !req ? undefined : /\.mesh$/i.test(req.mesh) ? "mesh" : /\.mlsetup$/i.test(req.mesh) ? "setup" : /\.mltemplate$/i.test(req.mesh) ? "surface" : undefined;
      if (!req || !kind) {
        void vscode.window.showInformationMessage("EDGEmat: Open in EDGEmat takes a mesh (.mesh), a setup (.mlsetup) or a surface (.mltemplate), from REDcode's Game Assets, Project or 3D view.");
        return;
      }
      if (kind === "surface") {
        const gamePath = isFilePath(req.mesh) ? gamePathInProject(req.mesh) : req.mesh;
        if (gamePath) host.openSurface(gamePath);
        return;
      }
      const there = desk.matching(req.mesh, kind).length;
      const { node, entry, created } = deskView.put(kind, req.mesh, req.appearance);
      await vscode.commands.executeCommand("edgemat.desk.focus");
      // A line the Desk's Filter hides cannot be shown: say where it is, with the way to see it.
      if (node && !(await deskView.shows(node))) {
        void vscode.window.showInformationMessage(`EDGEmat: ${deskLabel(entry)} is on the Desk, hidden by the filter "${deskView.filter}".`, "Clear the Filter").then((pick) => pick && vscode.commands.executeCommand("edgemat.clearDeskFilter"));
      } else if (node) await deskTree.reveal(node, { select: true, focus: true, expand: true });
      if (created && there) vscode.window.setStatusBarMessage(`$(layers) EDGEmat: the Desk had this one edited already; this is a fresh copy, ${deskLabel(entry)}`, 10000);
      if (node?.kind === "setupFile") await openFoundSetup(entry.path, undefined, "the Desk", entry.root, entry.id);
      else if (node?.kind === "meshFile") await openLookSetup(node);
      // For the caller (REDcode's sector view, EDGEmat #17): the entry, and for a mesh its copy, which
      // renderMaterials draws with the entry's edits and which onDidChangeMaterials names when they change.
      if (kind !== "mesh" || isFilePath(entry.path)) return { desk: entry.id };
      const bridge = await bridgeNow();
      return { desk: entry.id, mesh: bridge ? await desk.meshFile(bridge, entry).catch(() => undefined) : undefined };
    }),
    // A mesh found in Find onto the Desk, with the look it was found in open: as Open in EDGEmat from REDcode.
    vscode.commands.registerCommand("edgemat.addToDesk", (node) => {
      const target = FindView.meshOf(node);
      if (target) return vscode.commands.executeCommand("edgemat.openMesh", target);
    }),
    deskTree,
    deskWatcher,
    vscode.commands.registerCommand("edgemat.removeFromDesk", async (node) => {
      const entry = DeskView.entryOf(node);
      if (!entry) return;
      const edits = desk.edited(entry).length;
      // Setups open from it with edits not saved yet count too (EDGEweb's run of 2026-11-30: none was asked).
      const unsaved = setupEditor.unsavedOnDesk([entry.id]);
      // So do parts given another material there (EDGEweb's run of 2026-12-20: an entry with a changed part went unasked).
      const parts = entry.parts?.length ?? 0;
      const looks = entry.looks?.length ?? 0;
      if (edits || parts || looks || unsaved.length) {
        const saved = (edits ? `Its ${edits === 1 ? "edit" : `${edits} edited setups`} on the Desk ${edits === 1 ? "is" : "are"} deleted. ` : "")
          + (parts ? `The new material${parts === 1 ? "" : "s"} of ${parts === 1 ? "its changed part is" : `its ${parts} changed parts are`} deleted. ` : "")
          + (looks ? `${looks === 1 ? `Its changed look ${entry.looks![0]} is` : `Its ${looks} changed looks are`} deleted. ` : "");
        const open = unsaved.length ? `${unsaved.join(", ")} ${unsaved.length === 1 ? "has" : "have"} edits not saved yet, which are dropped and ${unsaved.length === 1 ? "its tab" : "their tabs"} closed. ` : "";
        const go = await vscode.window.showWarningMessage(`EDGEmat: Remove ${deskLabel(entry)} from the Desk?`, { modal: true, detail: `${saved}${open}Your projects keep what you added to them.` }, "Remove");
        if (!go) return;
      }
      await closeDeskTabs([entry.id]);
      if (!deskView.remove([entry])) heldNote();
      materialsChanged.fire({ materials: [] });
    }),
    vscode.commands.registerCommand("edgemat.renameDeskEntry", async (node) => {
      const entry = DeskView.entryOf(node);
      if (!entry) return;
      const name = await vscode.window.showInputBox({ title: `Rename ${path.win32.basename(entry.path)} on the Desk`, prompt: "A name for this variation, such as dark red. Empty to clear it.", value: entry.name ?? "" });
      if (name === undefined) return;
      desk.rename(entry.id, name);
      deskView.load();
    }),
    vscode.commands.registerCommand("edgemat.deskEntryToProject", (node) => {
      const entry = DeskView.entryOf(node);
      if (entry) return deskToProject([entry.id]);
    }),
    vscode.commands.registerCommand("edgemat.clearDesk", async () => {
      const n = desk.entries().length;
      const edited = desk.editCount();
      if (!n && !edited) return;
      const go = await vscode.window.showWarningMessage(
        "EDGEmat: Clear the Desk?",
        { modal: true, detail: `${n} thing${n === 1 ? " is" : "s are"} removed from the Desk${edited ? `, and the edits of ${edited} setup${edited === 1 ? "" : "s"} saved there are deleted` : ""}. Nothing in your projects or the game changes.` },
        "Clear the Desk",
      );
      if (!go) return;
      await closeDeskTabs(desk.entries().map((e) => e.id));
      if (!desk.clear()) heldNote();
      deskView.load();
      materialsChanged.fire({ materials: [] });
    }),
    vscode.commands.registerCommand("edgemat.deskToProject", () => deskToProject()),
    vscode.commands.registerCommand("edgemat.clearFind", () => {
      find.clear();
      findTree.message = find.stateLine();
      findTree.description = find.header();
      void vscode.commands.executeCommand("setContext", "edgemat.findActive", false);
    }),
    vscode.commands.registerCommand("edgemat.openFoundSetup", (setup: string, mask?: string, via?: string, root?: string, deskId?: string, mesh?: string, look?: string) =>
      openFoundSetup(setup, mask, via, root, deskId, mesh, look)),
    // REDnode's Console command that gives V the item wearing a mesh look: what to type in the game after installing the project.
    vscode.commands.registerCommand("edgemat.copyRednodeCommand", async (node) => {
      const of = FindView.wornOf(node);
      if (!of) return;
      let id: string | undefined;
      if ("item" in of) id = of.item.id;
      else {
        const worn = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: "Finding the items that wear this mesh..." }, () => find.wornBy(of.mesh, of.appearance));
        if (!worn.length) {
          void vscode.window.showInformationMessage(`EDGEmat: No clothing item in the game wears ${of.mesh.split("\\").pop()}${of.appearance ? `, look ${of.appearance}` : ""}. It may be worn by an NPC, or added by a mod.`);
          return;
        }
        id = worn.length === 1 ? worn[0].id : (await vscode.window.showQuickPick(
          worn.map((w) => ({ label: w.name ?? "(no in-game name)", description: w.id, detail: w.body === "any" ? undefined : `${w.body} body`, id: w.id })),
          { title: "Which item? The command gives V that item", placeHolder: "Items that wear this mesh look" },
        ))?.id;
      }
      if (!id) return;
      await vscode.env.clipboard.writeText(addToInventory(id));
      vscode.window.setStatusBarMessage(`Copied ${addToInventory(id)}: paste it in REDnode's Console (F10 › the launcher › Console) once the project is installed`, 5000);
    }),
    vscode.commands.registerCommand("edgemat.copyGamePath", async (node) => {
      const p = LibraryView.gamePathOf(node) ?? FindView.gamePathOf(node);
      if (p) await vscode.env.clipboard.writeText(p);
    }),
    vscode.commands.registerCommand("edgemat.viewIn3D", async (node) => {
      const target = FindView.meshOf(node);
      // A mesh on the Desk opens as its entry's copy, which shows that entry's edits; the game's and the project's keep their look.
      const entry = desk.get(FindView.deskOf(node));
      const bridge = target && entry?.kind === "mesh" ? await bridgeNow() : undefined;
      if (target && entry && bridge) target.mesh = await desk.meshFile(bridge, entry);
      await viewIn3D(target);
    }),
    vscode.commands.registerCommand("edgemat.shadowBoxMesh", async (node) => {
      // A mesh's or a look's line on the Desk or in Find, or a mesh in the Project view.
      const row = ProjectView.fileOf(node);
      const at = row ? undefined : FindView.meshOf(node);
      const entry = row ? undefined : desk.get(FindView.deskOf(node));
      // Find names a project's mesh by its file.
      const file = row ?? (!entry && at && isFilePath(at.mesh) ? at.mesh : undefined);
      const mesh = file ? gamePathInProject(file) : (entry?.path ?? at?.mesh);
      if (!mesh || isFilePath(mesh)) return void vscode.window.showInformationMessage("EDGEmat: View in Shadow Box works on a game mesh, or one in a project's source\\archive.");
      const roots = file ? [projectArchive(file)] : [entry && desk.archiveOf(entry), entry?.root];
      await setupEditor.viewMeshInShadowBox({ mesh, look: at?.appearance, roots: roots.filter((r): r is string => !!r) });
    }),
    vscode.commands.registerCommand("edgemat.editLooks", async (node) => {
      // A Project view row is a file; FindView's helpers read only Find's and the Desk's lines.
      const file = ProjectView.fileOf(node);
      const look = file ? undefined : FindView.meshOf(node)?.appearance;
      const entry = file ? undefined : desk.get(FindView.deskOf(node));
      const root = file ? projectArchive(file) : entry?.root;
      const mesh = file ? gamePathInProject(file) : entry?.path;
      if (!mesh || isFilePath(mesh) || (entry && entry.kind !== "mesh")) {
        return void vscode.window.showInformationMessage("EDGEmat: Edit Looks works on a mesh on the Desk or in a project's source\\archive. Put the mesh on the Desk first (Open in EDGEmat, or + in Game Items).");
      }
      try {
        const bridge = await bridgeNow();
        if (!bridge) throw new Error("Edit Looks needs the game folder and REDbridge.");
        await looksPages.open(root ? { archive: root, mesh, desk: entry?.id, onDesk: false } : { archive: await desk.partArchive(bridge, entry!), mesh, desk: entry!.id, onDesk: true }, look);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEmat: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
    ...registerPartCommands({
      bridge: bridgeNow,
      library,
      cacheDir: () => cacheDir,
      log,
      desk,
      reveal: (file) => revealInRedcode(file),
      canReveal: () => !!redcode()?.revealInProject,
      looksChanged,
      changed: (archive, mesh, _material, deskId) => {
        meshChangedOn(archive, mesh, deskId);
        looksPages.meshChanged(archive, mesh);
      },
    }),
    vscode.commands.registerCommand("edgemat.newMaterial", () => materialPage.open()),
    vscode.commands.registerCommand("edgemat.newMaterialHere", (node) => materialPage.open(FindView.targetsOf(node))),
    vscode.commands.registerCommand("edgemat.setImageKey", () => keys.setKey()),
    vscode.commands.registerCommand("edgemat.clearImageKey", () => keys.clearKey()),
    vscode.commands.registerCommand("edgemat.connectAssistant", () => connectAssistant(context, keys, log)),
    ...registerWithEditor(context, keys, String(context.extension.packageJSON.version), log),
    materialsChanged,
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (["edgemat.gamePath", "edgemat.bridgePath", "edgemat.dotnetRoot", "redcode.gamePath", "redcode.bridgePath"].some((k) => e.affectsConfiguration(k))) {
        ownBridge?.stop();
        ownBridge = undefined;
        void refresh();
      }
    }),
    { dispose: () => ownBridge?.stop() },
    // REDcode's Stop REDbridge (#38). REDcode's own bridge, when EDGEmat uses that one, is REDcode's to answer for.
    answerFree(() => ownBridge, () => vscode.workspace.name),
  );

  /**
   * A mesh just put on the Desk: the open look's layered material opens in the setup editor (a tab already
   * open on it comes forward), so the editor area shows what was opened, not only the side bar (the owner,
   * 2026-11-13). A look with several layered materials leaves the choice to the Desk, and says so.
   */
  async function openLookSetup(meshNode: Node): Promise<void> {
    try {
      const look = (await deskView.getChildren(meshNode)).find((n) => n.kind === "mesh" && n.open !== undefined);
      if (look?.kind !== "mesh") return;
      const layered = (await deskView.getChildren(look)).filter((n): n is Extract<Node, { kind: "material" }> => n.kind === "material" && n.use.multilayered && !!n.use.setup);
      if (layered.length === 1) {
        const m = layered[0];
        await openFoundSetup(m.use.setup!, m.use.mask, m.via, m.root, m.desk, m.mesh, m.look);
      } else if (layered.length > 1) {
        vscode.window.setStatusBarMessage(`$(layers) EDGEmat: look ${look.mesh.appearance} has ${layered.length} layered materials; click one on the Desk to open it`, 10000);
      }
    } catch (e) {
      log(`Open in EDGEmat: the look's setup did not open: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /**
   * The Desk's + buttons, after the modder confirms: one entry (`only`, the + on its line), or everything on
   * the Desk (the + in its title bar), with one variation picked for each file on it more than once.
   */
  async function deskToProject(only?: string[]): Promise<void> {
    let ids = only ?? desk.entries().map((e) => e.id);
    if (!ids.length) {
      void vscode.window.showInformationMessage("EDGEmat: The Desk is empty. Right-click a mesh in REDcode's Game Assets or Project view and pick Open in EDGEmat to put it here.");
      return;
    }
    for (const group of only ? [] : desk.duplicates(ids)) {
      const items = group.map((e) => ({ label: deskLabel(e), description: desk.edited(e).length ? "edited on the Desk" : "as in the game", detail: e.root ? `from ${deskProjectName(e.root)}` : undefined, id: e.id }));
      const pick = await vscode.window.showQuickPick([...items, { label: "$(circle-slash) Skip this one", description: "none of them goes in", id: "" }], {
        title: `The Desk has ${group.length} variations of ${path.win32.basename(group[0].path)}`,
        placeHolder: "In the game one mesh wears one variation: which goes into the project?",
        ignoreFocusOut: true,
      });
      if (!pick) return;
      const out = group.map((e) => e.id).filter((id) => id !== pick.id);
      ids = ids.filter((id) => !out.includes(id));
    }
    if (!ids.length) return;
    const entries = desk.entries().filter((e) => ids.includes(e.id));
    const what = entries.length === 1 ? deskLabel(entries[0]) : "the Desk";
    const unsaved = setupEditor.unsavedOnDesk(ids);
    if (unsaved.length) {
      const go = await vscode.window.showWarningMessage(`EDGEmat: ${unsaved.join(", ")} ${unsaved.length === 1 ? "has" : "have"} edits not saved yet, which would not go into the project. Save them first with Ctrl+S.`, { modal: true }, "Add Without Them");
      if (!go) return;
    }
    const bridge = await bridgeNow();
    if (!bridge) {
      void vscode.window.showErrorMessage("EDGEmat: Adding the Desk to a project needs REDbridge. Set the game folder and REDbridge first.");
      return;
    }
    const project = await chooseProject(context, entries.length === 1 ? `Add ${deskLabel(entries[0])} to Project` : "Add the Desk to Project");
    if (!project) return;
    const suffix = suffixFor(project.name);
    const plural = (k: number, w: string) => `${k} ${w}${k === 1 ? "" : "s"}`;
    const base = (p: string) => p.split("\\").pop();
    // Meshes the project already has with other materials: replace them with the Desk's, or keep them and leave those edits on the Desk.
    let conflicts: DeskConflict[];
    try {
      conflicts = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: comparing ${what} with ${project.name}` }, () => desk.conflicts(bridge, project, suffix, ids));
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEmat: Could not compare the Desk with ${project.name}: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    let replace = false;
    if (conflicts.length) {
      const which = await vscode.window.showWarningMessage(
        `EDGEmat: ${project.name} already has its own ${conflicts.length === 1 ? base(conflicts[0].mesh) : plural(conflicts.length, "mesh")} from the Desk, with other materials.`,
        {
          modal: true,
          detail:
            `${conflicts.map((c) => `${base(c.mesh)} ${[c.setups.length ? `no longer uses ${c.setups.map(base).join(", ")}, which you edited on the Desk` : "", c.parts.length ? `has other materials on ${c.parts.join(", ")}, which you changed on the Desk` : ""].filter(Boolean).join(", and ")}.`).join("\n")}\n\n` +
            "Replace: the project's copy becomes the Desk's mesh, with your Desk edits; what the project's copy had is lost. " +
            "Keep: the project's copy stays as it is, and those edits stay on the Desk.",
        },
        "Replace with the Desk's",
        "Keep the Project's",
      );
      if (!which) return;
      replace = which === "Replace with the Desk's";
    }
    const meshes = entries.filter((e) => e.kind === "mesh").length;
    const edited = entries.reduce((n, e) => n + desk.edited(e).length, 0);
    const changedMeshes = entries.filter((e) => e.kind === "mesh" && e.parts?.length).length;
    const clearWord = entries.length === 1 ? "Add and Remove from the Desk" : "Add and Clear the Desk";
    // A project REDcode does not have open is opened afterwards, so the modder sees what went in.
    const opens = !openInRedcode(project) && fs.existsSync(project.dir);
    const opensHow = vscode.workspace.workspaceFolders?.length ? "in a new window" : "in this window, which reloads (the Desk stays as it is)";
    const go = await vscode.window.showWarningMessage(
      `EDGEmat: Add ${what} to ${project.name}?`,
      {
        modal: true,
        detail:
          `${plural(meshes, "mesh")} and ${plural(edited, "setup")} edited on the Desk go into ${project.archive}. ` +
          `Each edited setup is saved as a new setup (named with _${suffix}), and the mesh it was edited on is copied in and pointed at it; the other meshes are copied as they are. ` +
          (changedMeshes ? `${changedMeshes === 1 ? "The mesh" : plural(changedMeshes, "mesh")} whose materials you changed on the Desk ${changedMeshes === 1 ? "goes" : "go"} in changed, with ${changedMeshes === 1 ? "its" : "their"} new material files. ` : "") +
          `Meshes already in the project are kept, and changed only to point at the new setups${conflicts.length ? (replace ? ", except the ones you chose to replace" : "; the kept ones stay on the Desk with their edits") : ""}. ` +
          `${clearWord} removes from the Desk only what went into the project.` +
          (opens ? `\n\nThen ${project.name} opens in REDcode, ${opensHow}.` : ""),
      },
      "Add to Project",
      clearWord,
    );
    if (!go) return;
    try {
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: adding ${what} to ${project.name}` }, () => desk.toProject(bridge, project, suffix, { replace, ids }));
      log(`${what === "the Desk" ? "The Desk" : what} added to ${project.archive}: ${r.written.join(", ") || "nothing written"}`);
      for (const s of r.setups) log(`  ${s.from} saved as ${s.to}${s.meshes.length ? `, pointed at by ${s.meshes.join(", ")}` : ""}`);
      for (const n of r.notes) log(`  ${n}`);
      if (go === clearWord) {
        const cleared = desk.entries().filter((e) => r.added.includes(e.id) && !r.kept.includes(e.id));
        await closeDeskTabs(cleared.map((e) => e.id));
        if (!deskView.remove(cleared)) heldNote();
      }
      materialsChanged.fire({ materials: [] });
      const pack = packAndPlayFor(project);
      const kept = r.kept.length ? ` ${plural(r.kept.length, "mesh")} stayed on the Desk with ${r.kept.length === 1 ? "its" : "their"} edits, since the project keeps its own.` : "";
      const done = r.written.length ? `${plural(r.written.length, "file")} written` : "nothing new to write: the project has it all already";
      const message = `EDGEmat: Added ${what} to ${project.name}: ${done}.${kept}${r.notes.length ? ` Details in the EDGEmat log.` : ""}`;
      if (opens) {
        const mesh = entries.find((e) => e.kind === "mesh" && r.added.includes(e.id)) ?? entries.find((e) => r.added.includes(e.id));
        await openProject(context, project, mesh && onDisk(project.archive, mesh.path), message);
        return;
      }
      // Reveal in REDcode (#15): the first mesh that went in, else the first setup or file, in REDcode's Project view.
      const firstMesh = entries.find((e) => e.kind === "mesh" && r.added.includes(e.id) && !r.kept.includes(e.id));
      const shown = firstMesh?.path ?? r.setups[0]?.to ?? r.written[0];
      const revealable = shown && fs.existsSync(onDisk(project.archive, shown)) ? onDisk(project.archive, shown) : undefined;
      const choice = await vscode.window.showInformationMessage(
        message,
        ...(revealable && redcode()?.revealInProject ? ["Reveal in REDcode"] : []),
        ...(pack && r.written.length ? ["Pack and Play"] : []),
        ...(r.notes.length ? ["Show Log"] : []),
      );
      if (choice === "Reveal in REDcode" && revealable) await revealInRedcode(revealable);
      else if (choice === "Pack and Play" && pack) await pack();
      else if (choice === "Show Log") output.show();
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEmat: Adding ${what} to ${project.name} failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  // Not for a development (F5) build: the modder's assistants keep the server they have until a Connect row is picked.
  if (context.extensionMode !== vscode.ExtensionMode.Development) installServer(context.extensionPath, log);
  setState("building");
  void refresh();
  void finishProjectOpen(context);

  return {
    apiVersion: 1,
    async renderMaterials(req) {
      const bridge = await bridgeNow();
      if (!bridge) throw new Error("EDGEmat needs the game folder and REDbridge.");
      // Layer colors come from the library: wait for a first build.
      if (!view.current && building) await building;
      const started = Date.now();
      const sent = new Map<string, { doc: SetupDocument; global?: string; shape: string }>();
      const onLive = (s: { material: string; setup: OpenedSetup; global?: string; shape: string }) => {
        const doc = setupEditor.documentOf(s.setup);
        if (doc) sent.set(s.material, { doc, global: s.global, shape: s.shape });
      };
      const maps = await renderMaterials(bridge, library(), cacheDir, req, log, (setup, roots) => setupEditor.liveSetup(setup, roots), { basic: !viewerDrawsGlow(), onLive });
      // What this view now draws live replaces what it drew before.
      const forMesh = liveSent.get(req.mesh) ?? new Map();
      for (const name of [...Object.keys(maps), ...(req.materials ?? [])]) forMesh.delete(name);
      for (const [name, s] of sent) forMesh.set(name, s);
      if (forMesh.size) liveSent.set(req.mesh, forMesh);
      else liveSent.delete(req.mesh);
      log(`3D view: ${Object.keys(maps).length} of ${req.materials?.length ?? "the"} materials for ${req.mesh}${req.appearance ? `, look ${req.appearance}` : ""}, in ${Date.now() - started} ms`);
      return maps;
    },
    onDidChangeMaterials: materialsChanged.event,
    async materialsFromModel(req) {
      const bridge = await bridgeNow();
      if (!bridge) throw new Error("EDGEmat needs the game folder and REDbridge.");
      const p = projectAt(req.project);
      if (!p) throw new Error(`${req.project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
      log(`Materials from ${req.model ?? "texture files"} into ${p.dir}`);
      const r = await materialsFromModel(bridge, { ...req, project: { archive: p.archive, raw: path.join(p.dir, "source", "raw") }, log });
      for (const n of r.notes) log(`  ${n}`);
      if (req.mesh) desk.recopy(p.archive, req.mesh);
      materialsChanged.fire({ materials: [] });
      return r;
    },
    async parts(req) {
      const { bridge, p } = await forProject(req.project);
      const { parts } = await partsOf(bridge, library(), p.archive, req.mesh);
      return parts;
    },
    async usePartSurface(req) {
      const { bridge, p } = await forProject(req.project);
      if (!view.current && building) await building;
      const lib = library();
      if (!lib) throw new Error("Game Materials is not built yet.");
      const r = await useSurface(bridge, lib, p.archive, req.mesh, req.material, req);
      desk.recopy(p.archive, req.mesh);
      materialsChanged.fire({ materials: [] });
      find.refresh();
      deskView.refresh();
      return r;
    },
    async usePartMaterial(req) {
      const { bridge, p } = await forProject(req.project);
      const r = await useGameMaterial(bridge, p.archive, req.mesh, req.material, req.mi, { force: req.force });
      desk.recopy(p.archive, req.mesh);
      materialsChanged.fire({ materials: [] });
      find.refresh();
      deskView.refresh();
      return r;
    },
    async partBackToModel(req) {
      const { bridge, p } = await forProject(req.project);
      const r = await backToModel(bridge, p.archive, req.mesh, req.material);
      desk.recopy(p.archive, req.mesh);
      materialsChanged.fire({ materials: [] });
      find.refresh();
      deskView.refresh();
      return r;
    },
    async layerPart(req) {
      const { bridge, p } = await forProject(req.project);
      if (!view.current && building) await building;
      const lib = library();
      if (!lib) throw new Error("Game Materials is not built yet.");
      log(`Layers on ${req.part} as ${req.appearance}, ${req.mesh} in ${p.dir}`);
      const r = await layerPart(bridge, lib, p.archive, req);
      for (const n of r.notes) log(`  ${n}`);
      desk.recopy(p.archive, req.mesh);
      materialsChanged.fire({ materials: [] });
      find.refresh();
      deskView.refresh();
      return r;
    },
    async meshDecal(req) {
      const { bridge, p } = await forProject(req.project);
      log(`Mesh decal ${req.folder}\\${req.name} in ${p.dir}`);
      const r = await meshDecal(bridge, p.archive, req);
      for (const n of r.notes) log(`  ${n}`);
      return r;
    },
  };

  async function forProject(project: string): Promise<{ bridge: BridgeClient; p: Project }> {
    const bridge = await bridgeNow();
    if (!bridge) throw new Error("EDGEmat needs the game folder and REDbridge.");
    const p = projectAt(project);
    if (!p) throw new Error(`${project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
    return { bridge, p };
  }
}

export function deactivate(): void {
  ownBridge?.stop();
}

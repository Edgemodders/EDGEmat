// The setup editor (design, "In VS Code"): a custom editor for .mlsetup and WolvenKit .mlsetup.json
// files, wherever they come from: disk, a project, REDcode's game files (redcode-game:), EDGEmat's own
// game files (edgemat-game:), or a mod archive (extracted into the cache). It shows each layer in plain
// words, a flat color map of the setup in texture space, and where each layer shows. Since M3 it edits:
// each change applies live, with undo and redo through VS Code. Saving writes a project's own file in
// place; anything else (a game file, a file outside a project, a mod's) goes through Save to Project.
// A setup opened from the Desk saves on the Desk (EDGEmat's own folder) until it goes into a project.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { viewInShadowBox } from "./shadowBoxView";
import {
  addSurfaceColor, addToInventory, applyLayerEdit, Desk, deskLabel, describeSurface, findTemplate, gamePathInProject, parseColor, inOwnArchive, isFilePath, isGameFile, itemsWearing, loadMicroblends, meshesToPoint, meshesUsing, newestEdit, newPathFor, onDisk, openSetup, packCube, packMesh, projectArchive, readMicroblend, readSetupWords, sameSetup, saveToProject, setupToJson, suffixFor, withSetup,
  type BridgeClient, type LayerPatch, type Library, type MeshSearch, type OpenedSetup, type Project, type Setup, type SetupSource, type SetupWords, type WornBy,
} from "./core";
import type { SetupPageData, SurfaceChoices } from "./webview/setup";
import { makeSurface, surfaceItems } from "./makeSurface";
import ButtonCss from "../media/buttons.css";

export const GameScheme = "edgemat-game";
const RedcodeGameScheme = "redcode-game";

/**
 * edgemat-game:/base/x.mlsetup for base\x.mlsetup. `mask`: the mask set a mesh's material names for it;
 * `via`: where it was found, such as an item's name; `desk`: the Desk entry it was opened from, so it saves
 * in that entry's folder; `mesh` and `look`: the mesh (a game path) and mesh appearance it was opened under,
 * for the items that wear it. They ride in the query as base64 JSON, which survives VS Code decoding the URI
 * and names holding & or =.
 */
type UriOptions = { mask?: string; via?: string; desk?: string; mesh?: string; look?: string };
export const optionsQuery = (opts: UriOptions) => (Object.values(opts).some(Boolean) ? `o=${Buffer.from(JSON.stringify(opts)).toString("base64url")}` : "");
export const gameUri = (gamePath: string, opts: UriOptions = {}) =>
  vscode.Uri.from({ scheme: GameScheme, path: "/" + gamePath.replace(/\\/g, "/"), query: optionsQuery(opts) });

const uriOptions = (uri: vscode.Uri): UriOptions => {
  const o = /(?:^|&)o=([\w-]+)/.exec(uri.query)?.[1];
  try {
    return o ? JSON.parse(Buffer.from(o, "base64url").toString("utf8")) : {};
  } catch {
    return {};
  }
};
export const gamePathOfUri = (uri: vscode.Uri) =>
  uri.scheme === GameScheme || uri.scheme === RedcodeGameScheme ? uri.path.replace(/^\/+/, "").replace(/\//g, "\\") : undefined;

/**
 * A file system over the game archives, so a game setup opens in the setup editor. Reading bytes
 * extracts the file into the cache. Nothing is ever written: the setup editor saves a game setup into a
 * project instead (Save to Project).
 */
export class GameFiles implements vscode.FileSystemProvider {
  private readonly emitter = new vscode.EventEmitter<vscode.FileChangeEvent[]>();
  readonly onDidChangeFile = this.emitter.event;
  constructor(private readonly bridge: () => Promise<BridgeClient | undefined>, private readonly cacheDir: () => string) {}
  watch(): vscode.Disposable {
    return new vscode.Disposable(() => undefined);
  }
  stat(): vscode.FileStat {
    return { type: vscode.FileType.File, ctime: 0, mtime: 0, size: 0 };
  }
  async readFile(uri: vscode.Uri): Promise<Uint8Array> {
    const bridge = await this.bridge();
    if (!bridge) throw vscode.FileSystemError.Unavailable("REDbridge is not available.");
    const out = onDisk(this.cacheDir(), "files", gamePathOfUri(uri)!);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await bridge.extract(gamePathOfUri(uri)!, out);
    return fs.readFileSync(out);
  }
  readDirectory(): [string, vscode.FileType][] { return []; }
  createDirectory(): void { throw vscode.FileSystemError.NoPermissions("Game files are never changed. Save a setup into a project instead."); }
  writeFile(): void { throw vscode.FileSystemError.NoPermissions("Game files are never changed. Save a setup into a project instead."); }
  delete(): void { throw vscode.FileSystemError.NoPermissions(); }
  rename(): void { throw vscode.FileSystemError.NoPermissions(); }
}

/** Files taken out of mod archives: the extracted file, the game path inside the archive, and the archive's name. */
const fromMods = new Map<string, { gamePath: string; archive: string }>();

export class SetupDocument implements vscode.CustomDocument {
  /** The mask set named by the mesh's material, when the setup was opened from Find. */
  readonly mask?: string;
  readonly origin: string;
  /** The setup as read, with the masks in use. */
  opened?: OpenedSetup;
  /** The setup as edited now. */
  setup?: Setup;
  /** The setup as last saved or read: the editor is dirty when `setup` differs from it. */
  saved?: Setup;
  /** Edits restored from a backup, applied once the setup is read. */
  restored?: Pick<Setup, "layers" | "ratio" | "useNormal">;
  /** A line shown on the page after an edit or a save, such as presets reset by a new surface. */
  notice?: string;
  /** Asked once per document: saving in place over a game setup needs Material Texture Override. */
  warnedInPlace = false;
  /** 3D views were told once, on opening, to draw this setup through the editor. */
  drawnOpen = false;
  /** Where Save to Project last wrote it, as a game path: the project's meshes point there now. */
  savedTo?: string;
  /** The page's last view of the setup as edited, with its color map, for 3D views (liveSetup). */
  view?: OpenedSetup;
  /** When it was last opened, edited or saved, as a count: of two tabs on one setup, 3D views show the later (newestEdit). */
  touched = 0;
  readonly panels = new Set<vscode.WebviewPanel>();
  /** The mesh and mesh appearance it was opened under, when opened from Find or the Desk. */
  readonly mesh?: { path: string; look?: string };
  /** The game's items that wear that mesh look, once looked up; undefined until then. */
  worn?: WornBy[];
  wornAsked = false;
  /** What a tool that opened its own file here says about it (EDGEmat #30); empty for any other setup. */
  readonly words: SetupWords;
  /** `deskId`: the Desk entry it was opened from, so Ctrl+S saves that entry's copy. */
  constructor(readonly uri: vscode.Uri, readonly source: SetupSource, origin: string, readonly deskId?: string) {
    const { mask, via, mesh, look } = uriOptions(uri);
    this.mask = mask;
    this.words = uri.scheme === "file" ? readSetupWords(uri.fsPath) : {};
    this.origin = via ? `${origin} · from ${via}` : origin;
    if (mesh) this.mesh = { path: mesh, look };
  }
  /** The game path this setup stands for: a game file's own, a project file's, or the path inside a mod archive. */
  get gamePath(): string | undefined {
    return "gamePath" in this.source && this.source.gamePath ? this.source.gamePath : undefined;
  }
  get dirty(): boolean {
    return !!this.setup && !!this.saved && !sameSetup(this.setup, this.saved);
  }
  dispose(): void {}
}

export interface SetupEditorHost {
  extensionUri: vscode.Uri;
  cacheDir(): string;
  bridge(): Promise<BridgeClient | undefined>;
  library(): Library | undefined;
  openSurface(gamePath: string): void;
  openMicroblend(gamePath: string): void;
  /** The project to save into: REDcode's open project, else one the modder picks. Undefined when they cancel. */
  project(): Promise<Project | undefined>;
  /** REDcode's Pack and Play for that project, when REDcode has it open; undefined otherwise. */
  packAndPlay(project: Project): (() => Promise<unknown>) | undefined;
  /**
   * Tells 3D views (REDcode's, through EDGEmat's API) that materials changed, so they draw them again.
   * `deskId`: the change is to that Desk entry's copy alone (EDGEmat #17), so only views of it redraw.
   */
  materialsChanged(deskId?: string): void;
  /**
   * An edit to `doc` as live shader numbers alone (REDcode #43): true when every 3D view drawing it got the
   * new numbers, so it needs no new render; false to redraw as materialsChanged does.
   */
  liveEdit?(doc: SetupDocument): boolean;
  /** The Desk, where a setup opened from it is saved. */
  desk: Desk;
  /** Tells the Desk view a setup was saved on the Desk. */
  deskChanged(): void;
  log(line: string): void;
}

/** Where a save goes: the Desk's copy, the file itself (a project's own file), or into a project through Save to Project. */
function saveInPlace(doc: SetupDocument, desk: Desk): { file: string; json: boolean; desk?: boolean } | undefined {
  if (doc.deskId && doc.gamePath && desk.get(doc.deskId)) return { file: onDisk(desk.archiveOf({ id: doc.deskId }), doc.gamePath), json: false, desk: true };
  if (doc.uri.scheme !== "file" || !("file" in doc.source) || fromMods.has(doc.source.file.toLowerCase())) return undefined;
  const file = doc.source.file;
  if (/\.json$/i.test(file)) return /[\\/]source[\\/]raw[\\/]/i.test(file) ? { file, json: true } : undefined;
  return gamePathInProject(file) ? { file, json: false } : undefined;
}

export class SetupEditor implements vscode.CustomEditorProvider<SetupDocument> {
  static readonly viewType = "edgemat.setup";
  private readonly changes = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<SetupDocument>>();
  readonly onDidChangeCustomDocument = this.changes.event;
  /** The document of the setup editor in front, for the Save to Project command. */
  private active?: SetupDocument;
  /** Every document with a tab open, for liveSetup. */
  private readonly open = new Set<SetupDocument>();
  private liveTimer?: ReturnType<typeof setTimeout>;
  /** Counts opens, edits and saves, for SetupDocument.touched. */
  private touches = 0;
  /** The Desk entries the pending live change is for; `undefined` in it: a change outside the Desk. */
  private livePending = new Set<string | undefined>();
  /** Which document each drawn view of a setup came from, for documentOf. */
  private readonly viewDoc = new WeakMap<OpenedSetup, SetupDocument>();

  constructor(private readonly host: SetupEditorHost) {}

  /**
   * A setup as an open editor has it now, unsaved edits included, by the game path a mesh's material names:
   * the setup's own path, or where Save to Project wrote it. REDcode's 3D view draws its color and shine.
   * Only for a mesh read from the same place as the editor's setup (`roots`, undefined for the game): a setup
   * opened from a Desk entry shows on that entry's mesh, a project's file on that project's meshes, a game
   * file on the game's, and a setup alone on the Desk (no mesh of its own) on the game's too. With several tabs
   * on that setup (Add to Desk opens the first look's, and another look can share it), the one edited last.
   */
  liveSetup(setup: string, roots: (string | undefined)[]): OpenedSetup | undefined {
    const want = setup.toLowerCase();
    const same = (a?: string, b?: string) => (a ? path.resolve(a).toLowerCase() : "") === (b ? path.resolve(b).toLowerCase() : "");
    const shows = (doc: SetupDocument): boolean => {
      if (!doc.view) return false;
      if (doc.savedTo?.toLowerCase() === want) return true;
      if (doc.gamePath?.toLowerCase() !== want) return false;
      const file = "file" in doc.source ? doc.source.file : undefined;
      const place = doc.deskId ? this.host.desk.archiveOf({ id: doc.deskId }) : file ? projectArchive(file) : undefined;
      if (roots.some((r) => same(r, place))) return true;
      // A setup alone on the Desk (opened from Game Assets) has no mesh of its own: the game's meshes that use
      // it show it as edited, as when the game file is opened directly (EDGEweb's run of REDcode's L2).
      return !!doc.deskId && this.host.desk.get(doc.deskId)?.kind === "setup" && roots.some((r) => r === undefined);
    };
    return newestEdit([...this.open].filter(shows))?.view;
  }

  /**
   * A setup saved in its Desk entry, shown in the entry's other tabs on it that have no edits of their own:
   * they were read before the save, and Ctrl+S in one would put the older setup back.
   */
  private shareSaved(doc: SetupDocument): void {
    doc.touched = ++this.touches;
    if (!doc.deskId || !doc.gamePath) return;
    for (const other of this.open) {
      if (other === doc || other.dirty || !other.setup || other.deskId !== doc.deskId || other.gamePath?.toLowerCase() !== doc.gamePath.toLowerCase()) continue;
      other.setup = other.saved = doc.saved;
      other.notice = undefined;
      this.refresh(other);
    }
  }

  /** The setups open from the Desk (from the entries `ids`, else any) with edits not saved yet, by name. */
  unsavedOnDesk(ids?: string[]): string[] {
    return [...this.open].filter((d) => d.deskId && (!ids || ids.includes(d.deskId)) && d.dirty).map((d) => this.title(d));
  }

  /**
   * Closes the tabs of setups opened from the Desk entries `ids`, as those entries leave the Desk: their
   * unsaved edits are dropped without a save question, since the copy they would save to is gone.
   */
  async closeDesk(ids: string[]): Promise<void> {
    const uris = new Set([...this.open].filter((d) => d.deskId && ids.includes(d.deskId)).map((d) => d.uri.toString()));
    const tabs = vscode.window.tabGroups.all.flatMap((g) => g.tabs.filter((t) => t.input instanceof vscode.TabInputCustom && uris.has(t.input.uri.toString())).map((t) => ({ uri: (t.input as vscode.TabInputCustom).uri, column: g.viewColumn, dirty: t.isDirty })));
    for (const t of tabs) {
      if (t.dirty) {
        // Revert and Close works on the editor in front, so bring this one there first.
        await vscode.commands.executeCommand("vscode.openWith", t.uri, SetupEditor.viewType, { viewColumn: t.column, preserveFocus: false });
        await vscode.commands.executeCommand("workbench.action.revertAndCloseActiveEditor");
        continue;
      }
      const tab = vscode.window.tabGroups.all.flatMap((g) => g.tabs).find((x) => x.input instanceof vscode.TabInputCustom && x.input.uri.toString() === t.uri.toString());
      if (tab) await vscode.window.tabGroups.close(tab);
    }
  }

  /** The open document a setup drawn for a 3D view came from (liveSetup gave it out). */
  documentOf(view: OpenedSetup): SetupDocument | undefined {
    return this.viewDoc.get(view);
  }

  /**
   * Tells 3D views to draw again once edits pause, so dragging a color does not ask for a render per step.
   * When only numbers changed and the views run the live shader, they get the numbers at once instead
   * (`numbers` false: not tried, as when the editor closes and the views go back to the saved setup).
   */
  private changedLive(doc: SetupDocument, numbers = true): void {
    if (doc.panels.size) doc.touched = ++this.touches;
    if (numbers && this.host.liveEdit?.(doc)) return;
    this.livePending.add(doc.deskId && this.host.desk.get(doc.deskId) ? doc.deskId : undefined);
    if (this.liveTimer) clearTimeout(this.liveTimer);
    this.liveTimer = setTimeout(() => {
      this.liveTimer = undefined;
      const pending = [...this.livePending];
      this.livePending.clear();
      for (const id of pending) this.host.materialsChanged(id);
    }, 300);
  }

  async openCustomDocument(uri: vscode.Uri, context: vscode.CustomDocumentOpenContext): Promise<SetupDocument> {
    const doc = await this.makeDocument(uri);
    if (context.backupId) {
      try {
        const b = JSON.parse(fs.readFileSync(vscode.Uri.parse(context.backupId).fsPath, "utf8"));
        doc.restored = { layers: b.layers, ratio: b.ratio, useNormal: b.useNormal };
      } catch {
        // No backup to restore: open the file as it is.
      }
    }
    return doc;
  }

  private async makeDocument(uri: vscode.Uri): Promise<SetupDocument> {
    const gamePath = gamePathOfUri(uri);
    if (gamePath) {
      // From a Desk entry: the entry's copy once edited there, else the game's.
      const entry = this.host.desk.get(uriOptions(uri).desk);
      if (!entry) return new SetupDocument(uri, { gamePath }, "game file");
      const copy = this.host.desk.copyOf(entry, gamePath);
      const on = `on the Desk (${deskLabel(entry)})`;
      return new SetupDocument(uri, copy ? { file: copy, gamePath } : { gamePath }, copy ? `${on}, edited` : `${on}, as in the game`, entry.id);
    }
    if (uri.scheme === "file") {
      const mod = fromMods.get(uri.fsPath.toLowerCase());
      if (mod) return new SetupDocument(uri, { file: uri.fsPath, gamePath: mod.gamePath }, `from the mod ${mod.archive}`);
      const at = this.host.desk.entryAt(uri.fsPath);
      if (at) return new SetupDocument(uri, { file: uri.fsPath, gamePath: at.gamePath }, `on the Desk (${deskLabel(at.entry)}), edited`, at.entry.id);
      const inProject = gamePathInProject(uri.fsPath);
      return new SetupDocument(uri, { file: uri.fsPath, gamePath: inProject }, inProject ? "project file" : "file");
    }
    // Any other scheme: copy the bytes into the cache and read that.
    const bytes = await vscode.workspace.fs.readFile(uri);
    const out = path.join(this.host.cacheDir(), "files", "other", path.basename(uri.path));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, bytes);
    return new SetupDocument(uri, { file: out }, uri.scheme);
  }

  async resolveCustomEditor(doc: SetupDocument, panel: vscode.WebviewPanel): Promise<void> {
    const w = panel.webview;
    w.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.host.extensionUri, "dist"), vscode.Uri.file(this.host.cacheDir())] };
    doc.panels.add(panel);
    this.open.add(doc);
    this.tellOwned();
    this.active = doc;
    // A hidden tab's page is thrown away, and comes back from the html it was first given; edits since came
    // as updates, so it would show the setup as opened. Coming back, it gets the setup as it is now.
    let hidden = false;
    panel.onDidChangeViewState(() => {
      if (panel.active) this.active = doc;
      if (!panel.visible) hidden = true;
      else if (hidden) {
        hidden = false;
        this.post(doc, panel, true);
      }
    });
    panel.onDidDispose(() => {
      doc.panels.delete(panel);
      if (this.active === doc && !doc.panels.size) this.active = undefined;
      // Closed: 3D views go back to the setup on disk.
      if (!doc.panels.size && this.open.delete(doc)) {
        this.tellOwned();
        this.changedLive(doc, false);
      }
    });

    w.onDidReceiveMessage(async (m: { type: string; text?: string; path?: string; index?: number; patch?: LayerPatch }) => {
      try {
        if (m.type === "copy" && m.text) {
          await vscode.env.clipboard.writeText(m.text);
          vscode.window.setStatusBarMessage(`Copied ${m.text.length > 60 ? m.text.slice(0, 57) + "..." : m.text}`, 2500);
        } else if (m.type === "surface" && m.path) {
          this.host.openSurface(m.path);
        } else if (m.type === "microblend" && m.path) {
          this.host.openMicroblend(m.path);
        } else if (m.type === "chooseMask") {
          const picked = await this.chooseMask(doc.opened);
          if (picked) await this.load(doc, picked);
        } else if (m.type === "reload") {
          await this.load(doc);
        } else if (m.type === "edit" && m.index !== undefined && m.patch) {
          this.edit(doc, m.index, m.patch);
        } else if (m.type === "pickSurface" && m.index !== undefined) {
          const p = await this.pickSurface(doc, m.index);
          if (p) this.edit(doc, m.index, { material: p });
        } else if (m.type === "pickMicroblend" && m.index !== undefined) {
          const p = await this.pickMicroblend(doc, m.index);
          if (p !== undefined) this.edit(doc, m.index, { microblend: p });
        } else if (m.type === "save") {
          // The page was just clicked, so its tab is the editor in front.
          await vscode.commands.executeCommand("workbench.action.files.save");
        } else if (m.type === "saveToProject") {
          await this.saveToProjectFlow(doc);
        } else if (m.type === "newColor" && m.index !== undefined) {
          await this.newColorFlow(doc, m.index, m.text ?? "");
        }
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEmat: ${e instanceof Error ? e.message : String(e)}`);
      }
    });

    if ("file" in doc.source) {
      const file = doc.source.file;
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)));
      // A change on disk reloads the file, unless there are edits not saved yet.
      watcher.onDidChange(() => {
        if (!doc.dirty) void this.load(doc, undefined, true);
      });
      panel.onDidDispose(() => watcher.dispose());
    }
    if (doc.opened) this.post(doc, panel);
    else await this.load(doc);
  }

  /** Reads the setup (again), with `mask` or the one in use. Edits not saved yet are kept unless `fromDisk`. */
  private async load(doc: SetupDocument, mask?: string, fromDisk = false): Promise<void> {
    const loading: SetupPageData = { kind: "loading", title: this.title(doc), origin: doc.origin };
    const { setup, saved } = doc;
    // A file changed on disk (each save changes it) is read behind the page, which then updates in place: it keeps its scroll.
    if (!fromDisk) for (const p of doc.panels) p.webview.html = this.html(p.webview, loading);
    try {
      const bridge = await this.host.bridge();
      const inUse = doc.opened?.masks ? ("gamePath" in doc.opened.masks.source ? doc.opened.masks.source.gamePath : doc.opened.masks.source.file) : undefined;
      const keepMask = mask ?? inUse;
      const o = await openSetup(bridge, this.host.library(), this.host.cacheDir(), doc.source, keepMask ?? doc.mask);
      doc.opened = o;
      if (fromDisk && (doc.setup !== setup || doc.saved !== saved)) {
        // Edited or saved while the file was read: the edit stays, and after a save what was read is the older file (#35).
        if (doc.saved === saved) doc.saved = o.setup;
      } else if (!doc.setup || fromDisk) {
        doc.saved = o.setup;
        doc.setup = doc.restored ? { ...o.setup, ...doc.restored } : o.setup;
        doc.restored = undefined;
      }
      for (const p of doc.panels) this.post(doc, p, !fromDisk);
      // Once open, 3D views showing this setup draw it again through the editor, so the first edit already
      // reaches them as numbers (live shader) rather than a render (EDGEweb's R1, 2026-12-04).
      if (!doc.drawnOpen) {
        doc.drawnOpen = true;
        this.changedLive(doc, false);
      }
      if (bridge && doc.mesh && !doc.wornAsked) {
        doc.wornAsked = true;
        void this.lookUpWorn(doc, bridge, doc.mesh);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.host.log(`The setup editor could not open ${doc.uri.toString()}: ${message}`);
      const page: SetupPageData = { kind: "error", title: this.title(doc), origin: doc.origin, message };
      for (const p of doc.panels) p.webview.html = this.html(p.webview, page);
    }
  }

  /** The items that wear the mesh look the setup was opened under, shown once found (the first time builds the index: about ten seconds). */
  private async lookUpWorn(doc: SetupDocument, bridge: BridgeClient, mesh: { path: string; look?: string }): Promise<void> {
    try {
      const looks = await itemsWearing(bridge, this.host.cacheDir(), mesh.path, mesh.look);
      doc.worn = looks.flatMap((l) => l.items).filter((w, i, all) => all.findIndex((x) => x.id === w.id && x.body === w.body) === i);
    } catch (e) {
      this.host.log(`Items wearing ${mesh.path}: ${e instanceof Error ? e.message : String(e)}`);
      doc.worn = [];
    }
    this.refresh(doc);
  }

  /** One change to one layer: applied, made undoable, and shown in every tab of the document. */
  private edit(doc: SetupDocument, index: number, patch: LayerPatch): void {
    if (!doc.setup) return;
    const before = doc.setup;
    const r = applyLayerEdit(before, index, patch, this.host.library());
    if (sameSetup(before, r.setup)) return;
    const after = r.setup;
    doc.setup = after;
    doc.notice = r.notes.join(" ") || undefined;
    const field = Object.keys(patch)[0] ?? "layer";
    this.changes.fire({
      document: doc,
      label: `Layer ${index}: ${field}`,
      undo: () => {
        doc.setup = before;
        doc.notice = undefined;
        this.refresh(doc);
        this.changedLive(doc);
      },
      redo: () => {
        doc.setup = after;
        this.refresh(doc);
        this.changedLive(doc);
      },
    });
    this.refresh(doc);
    this.changedLive(doc);
    if (patch.microblend) void this.loadMicroblend(doc, patch.microblend);
  }

  /** A microblend new to the cache cuts its layer once exported; until then the layer shows uncut. */
  private async loadMicroblend(doc: SetupDocument, gamePath: string): Promise<void> {
    const dir = this.host.cacheDir();
    if (readMicroblend(dir, gamePath)) return;
    const bridge = await this.host.bridge();
    if (!bridge) return;
    await loadMicroblends(bridge, dir, [gamePath]);
    if (!readMicroblend(dir, gamePath)) return;
    this.refresh(doc);
    this.changedLive(doc);
  }

  /** The open setups another tool keeps, for the tab bar's Save to Project, which they do without. */
  private tellOwned(): void {
    void vscode.commands.executeCommand("setContext", "edgemat.ownedSetups", [...this.open].filter((d) => d.words.owned).map((d) => d.uri.toString()));
  }

  private refresh(doc: SetupDocument): void {
    for (const p of doc.panels) this.post(doc, p);
  }

  /** Sends the page its data: the whole page the first time, an update after that so the page keeps its place. */
  private post(doc: SetupDocument, panel: vscode.WebviewPanel, full = false): void {
    if (!doc.opened || !doc.setup) return;
    const view = doc.setup === doc.opened.setup ? doc.opened : withSetup(doc.opened, doc.setup, this.host.library(), this.host.cacheDir());
    doc.view = view;
    this.viewDoc.set(view, doc);
    const data = this.data(panel.webview, doc, view);
    if (full || !panel.webview.html.includes('id="data"')) panel.webview.html = this.html(panel.webview, data);
    else void panel.webview.postMessage({ type: "update", data });
  }

  // ---- saving ------------------------------------------------------------------------------------

  async saveCustomDocument(doc: SetupDocument): Promise<void> {
    await this.save(doc);
    // VS Code takes the document as saved with every edit made up to now, also one made while the file was written
    // (#35). So once it has cleared the tab's unsaved mark, it is told of that edit again, and closing the tab asks.
    if (doc.dirty)
      setTimeout(() => {
        if (doc.dirty && this.open.has(doc)) this.changes.fire({ document: doc } as vscode.CustomDocumentEditEvent<SetupDocument>);
      }, 100);
  }

  /** Writes the setup as it is now. An edit made while it is written is not in the file, so it stays unsaved. */
  private async save(doc: SetupDocument): Promise<void> {
    if (!doc.setup) return;
    const inPlace = saveInPlace(doc, this.host.desk);
    if (!inPlace) {
      if (!(await this.saveToProjectFlow(doc))) throw new vscode.CancellationError();
      return;
    }
    const bridge = await this.host.bridge();
    const saving = doc.setup;
    if (inPlace.json) {
      fs.writeFileSync(inPlace.file, JSON.stringify(setupToJson(saving), null, 2));
    } else {
      if (!bridge) throw new Error("Saving a binary .mlsetup needs REDbridge.");
      fs.mkdirSync(path.dirname(inPlace.file), { recursive: true });
      await bridge.fromJson(inPlace.file, { json: JSON.stringify(setupToJson(saving)) });
    }
    doc.saved = saving;
    this.shareSaved(doc);
    this.host.log(`Saved ${inPlace.file}`);
    this.host.materialsChanged(inPlace.desk ? doc.deskId : undefined);
    if (inPlace.desk) {
      this.host.deskChanged();
      this.refresh(doc);
      return;
    }
    // A project file at one of the game's own paths replaces the game's setup.
    const gamePath = gamePathInProject(inPlace.file);
    if (bridge && gamePath && !doc.words.owned && !doc.warnedInPlace && (await isGameFile(bridge, gamePath))) {
      doc.warnedInPlace = true;
      void vscode.window.showWarningMessage(
        `EDGEmat: ${path.basename(inPlace.file)} replaces the game's own setup at ${gamePath}. That shows in the game only with the Material Texture Override mod installed. Save to Project, "As a new setup", needs no other mod.`,
      );
    }
    this.refresh(doc);
  }

  async saveCustomDocumentAs(doc: SetupDocument, destination: vscode.Uri): Promise<void> {
    if (!doc.setup) return;
    if (/\.json$/i.test(destination.fsPath)) {
      fs.writeFileSync(destination.fsPath, JSON.stringify(setupToJson(doc.setup), null, 2));
      return;
    }
    const bridge = await this.host.bridge();
    if (!bridge) throw new Error("Saving a binary .mlsetup needs REDbridge.");
    await bridge.fromJson(destination.fsPath, { json: JSON.stringify(setupToJson(doc.setup)) });
  }

  async revertCustomDocument(doc: SetupDocument): Promise<void> {
    doc.setup = doc.saved;
    doc.notice = undefined;
    this.refresh(doc);
    this.changedLive(doc);
  }

  async backupCustomDocument(doc: SetupDocument, context: vscode.CustomDocumentBackupContext): Promise<vscode.CustomDocumentBackup> {
    const file = context.destination.fsPath;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const s = doc.setup;
    fs.writeFileSync(file, JSON.stringify(s ? { layers: s.layers, ratio: s.ratio, useNormal: s.useNormal } : {}));
    return { id: context.destination.toString(), delete: () => fs.rmSync(file, { force: true }) };
  }

  /** Save to Project for the setup editor in front (the editor title button). */
  async saveActiveToProject(): Promise<void> {
    if (!this.active) {
      void vscode.window.showInformationMessage("EDGEmat: Open a setup in EDGEmat's setup editor first.");
      return;
    }
    if (this.active.words.owned) {
      void vscode.window.showInformationMessage(`EDGEmat: ${this.title(this.active)} is kept by the tool that opened it. ${this.active.words.saveLabel ?? "Ctrl+S saves it"}.`);
      return;
    }
    try {
      await this.saveToProjectFlow(this.active);
    } catch (e) {
      void vscode.window.showErrorMessage(`EDGEmat: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /**
   * View in Shadow Box for the setup editor in front (the editor title button): on the mesh it was opened from,
   * with the mesh's own masks; on a cube when it was opened alone.
   */
  async viewActiveInShadowBox(): Promise<void> {
    const doc = this.active;
    if (!doc?.setup) return void vscode.window.showInformationMessage("EDGEmat: Open a setup in EDGEmat's setup editor first.");
    const entry = this.host.desk.get(doc.deskId);
    const place = this.placeOf(doc);
    const mesh = doc.mesh?.path;
    if (mesh && !isFilePath(mesh)) return this.viewMeshInShadowBox({ mesh, look: doc.mesh?.look, roots: [place, entry?.root].filter((r): r is string => !!r) }, doc);
    const masks = doc.opened?.masks?.source;
    const setup = doc.setup;
    await viewInShadowBox(this.host, this.title(doc), "a cube", (bridge, dir) => packCube(bridge, dir, { setup, mask: masks ? ("file" in masks ? masks.file : masks.gamePath) : doc.mask, archive: place }));
  }

  /** The source\archive folder a setup's tab reads and saves in: its Desk entry's or its project's; undefined for the game's. */
  private placeOf(doc: SetupDocument): string | undefined {
    if (doc.deskId) return this.host.desk.archiveOf({ id: doc.deskId });
    return "file" in doc.source ? projectArchive(doc.source.file) : undefined;
  }

  /**
   * A mesh in its materials in the Shadow Box, with the unsaved edits of the setups open from the same place.
   * `from`: the tab it was asked on, whose setup shows even when saved elsewhere.
   */
  async viewMeshInShadowBox(on: { mesh: string; look?: string; roots: string[] }, from?: SetupDocument): Promise<void> {
    const same = (x?: string, y?: string) => (x ? path.resolve(x).toLowerCase() : "") === (y ? path.resolve(y).toLowerCase() : "");
    const places: (string | undefined)[] = on.roots.length ? on.roots : [undefined];
    // The tab edited last first: packMesh takes the first that a material names.
    const docs = [...this.open].filter((d) => d !== from && d.dirty && places.some((r) => same(r, this.placeOf(d)))).sort((x, y) => y.touched - x.touched);
    const edits = [...(from ? [from] : []), ...docs].flatMap((d) => (d.setup ? [{ setup: d.setup, named: [d.gamePath, d.savedTo].filter((p): p is string => !!p) }] : []));
    const name = path.win32.basename(on.mesh);
    await viewInShadowBox(this.host, on.look ? `${name}, ${on.look}` : name, undefined, (bridge, dir) => packMesh(bridge, dir, { ...on, edits }));
  }

  /**
   * Save to Project: as a new setup with the meshes that use it pointed at it (no other mod needed), at its
   * own path (over the game's needs Material Texture Override), or at a path the modder types. True when saved.
   */
  private async saveToProjectFlow(doc: SetupDocument): Promise<boolean> {
    if (!doc.setup) return false;
    const bridge = await this.host.bridge();
    if (!bridge) {
      void vscode.window.showErrorMessage("EDGEmat: Saving into a project needs REDbridge. Set the game folder and REDbridge first.");
      return false;
    }
    const project = await this.host.project();
    if (!project) return false;
    const suffix = suffixFor(project.name);
    const gamePath = doc.gamePath;
    type Route = "new" | "own" | "path";
    const items: (vscode.QuickPickItem & { route: Route })[] = [];
    if (gamePath) {
      const inGame = await isGameFile(bridge, gamePath);
      items.push({
        label: "$(add) As a new setup",
        description: inGame ? "recommended" : undefined,
        detail: `Saved beside it as ${path.win32.basename(newPathFor(gamePath, suffix))}, and the meshes that use it are copied into the project and pointed at it. Shows in the game with no other mod.`,
        route: "new",
      });
      items.push({
        label: inGame ? "$(replace) In place of the game's setup" : "$(save) At its own path",
        detail: inGame ? `${gamePath}: replaces the game's file, which shows in the game only with the Material Texture Override mod.` : gamePath,
        route: "own",
      });
    }
    items.push({ label: "$(edit) At a game path you choose...", detail: "The setup only; no mesh is changed.", route: "path" });
    const pick = await vscode.window.showQuickPick(items, { title: `Save to Project: ${project.name}`, placeHolder: "Where the setup goes in the project" });
    if (!pick) return false;

    const validPath = (v: string) =>
      !/\.mlsetup$/i.test(v.trim()) ? "A setup's game path ends in .mlsetup." : /^[a-z]:[\\/]|^\\\\/i.test(v.trim()) ? "A game path, such as base\\...\\x.mlsetup, not a path on disk." : undefined;
    let target = gamePath ?? "";
    let meshes: string[] = [];
    if (pick.route === "new" || pick.route === "path") {
      const suggested = pick.route === "new" ? newPathFor(gamePath!, suffix) : gamePath ? newPathFor(gamePath, suffix) : `${suffix}\\${this.title(doc)}.mlsetup`;
      const typed = await vscode.window.showInputBox({ title: "The setup's game path in the project", value: suggested, validateInput: validPath });
      if (!typed) return false;
      target = typed.trim().replace(/\//g, "\\");
    }
    if (pick.route === "new") {
      const search: MeshSearch = { folder: "", read: 0, skipped: [] };
      const uses = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEmat: finding the meshes that use this setup" }, () =>
        meshesUsing(bridge, gamePath!, project.archive, 60, true, search, [target]),
      );
      this.host.log(`Meshes that use ${gamePath}: ${uses.length} of ${search.read} read in ${search.folder}`);
      for (const s of search.skipped) this.host.log(`  could not read ${s.mesh}: ${s.reason}`);
      if (!uses.length) {
        const name = path.win32.basename(gamePath!);
        const why = search.skipped.length
          ? `EDGEmat could not read ${search.skipped.length} of the ${search.read} meshes in ${search.folder} (${search.skipped[0].reason}; the rest is in the EDGEmat log).`
          : search.read
            ? `None of the ${search.read} meshes in ${search.folder} uses ${name}.`
            : `No mesh found in ${search.folder}.`;
        const go = await vscode.window.showWarningMessage(`EDGEmat: ${why} So nothing would point at the new setup. Save the setup alone?`, { modal: true }, "Save the Setup Alone");
        if (!go) return false;
      } else {
        // The project's own meshes are ticked when any use the setup; the game's others are offered, not ticked.
        const ticked = new Set(meshesToPoint(uses).map((u) => u.mesh));
        const chosen = await vscode.window.showQuickPick(
          uses.map((u) => ({ label: path.win32.basename(u.mesh), description: `${u.inProject ? "in your project · " : ""}${u.materials.join(", ")}`, detail: u.mesh, picked: ticked.has(u.mesh) })),
          { title: "Point these meshes at the new setup", placeHolder: "Each is copied into the project (unless it is there already) with these materials changed", canPickMany: true },
        );
        if (!chosen) return false;
        meshes = chosen.map((c) => c.detail!);
      }
    }

    const saving = doc.setup;
    const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: saving into ${project.name}` }, () =>
      saveToProject(bridge, { setup: saving, archive: project.archive, target, from: gamePath, meshes, suffix, surfacesFrom: this.surfacesArchive(doc) }),
    );
    doc.saved = saving;
    doc.savedTo = target;
    // The Desk's copy keeps up, so adding the Desk to a project later saves these edits, not older ones.
    if (doc.deskId && gamePath && this.host.desk.get(doc.deskId)) {
      await this.host.desk.saveSetup(bridge, { id: doc.deskId }, gamePath, saving);
      this.shareSaved(doc);
      this.host.deskChanged();
    }
    this.host.log(`Saved into ${project.archive}: ${result.written.join(", ")}`);
    for (const n of result.notes) this.host.log(`  ${n}`);
    this.host.materialsChanged();
    const meshWord = result.meshes.length ? ` and ${result.meshes.length} mesh${result.meshes.length === 1 ? "" : "es"} pointed at it` : "";
    doc.notice = `Saved into ${project.name} as ${target}${meshWord}.`;
    this.refresh(doc);
    void this.afterSave(project, onDisk(project.archive, target), `Saved into ${project.name}: the setup${meshWord}.`);
    return true;
  }

  private async afterSave(project: Project, file: string, message: string): Promise<void> {
    const pack = this.host.packAndPlay(project);
    const buttons = [...(pack ? ["Pack and Play"] : []), "Open the Saved Setup"];
    const choice = await vscode.window.showInformationMessage(`EDGEmat: ${message}`, ...buttons);
    if (choice === "Pack and Play" && pack) await pack();
    else if (choice === "Open the Saved Setup") await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(file), SetupEditor.viewType);
  }

  // ---- choosing --------------------------------------------------------------------------------

  private async pickSurface(doc: SetupDocument, index: number): Promise<string | undefined> {
    const lib = this.host.library();
    if (!lib) {
      void vscode.window.showInformationMessage("EDGEmat: Game Materials is not built yet.");
      return undefined;
    }
    // One made from a picture is written beside the setup, so a game file opened alone has nowhere for it.
    const archive = this.surfacesArchive(doc), bridge = archive ? await this.host.bridge() : undefined;
    const pick = await vscode.window.showQuickPick(
      surfaceItems(lib, bridge, archive, doc.setup?.layers[index]?.material),
      { title: `Layer ${index}: a new surface`, placeHolder: "Type to search: leather, denim, chrome. Its colors and finish reset to the new surface's defaults.", matchOnDescription: true, matchOnDetail: true },
    );
    if (pick?.make && bridge && archive) return (await makeSurface(bridge, archive, (line) => this.host.log(line)))?.surface;
    return pick?.template?.path;
  }

  private async pickMicroblend(doc: SetupDocument, index: number): Promise<string | undefined> {
    const lib = this.host.library();
    if (!lib) {
      void vscode.window.showInformationMessage("EDGEmat: Game Materials is not built yet.");
      return undefined;
    }
    const current = doc.setup?.layers[index]?.microblend.toLowerCase();
    const pick = await vscode.window.showQuickPick(
      lib.microblends.map((m) => ({ label: m.name.replace(/_/g, " "), description: m.path.toLowerCase() === current ? "in use" : undefined, detail: m.path })),
      { title: `Layer ${index}: a microblend`, placeHolder: "Type to search: dirt, scratches, logos. default is the plain one.", matchOnDetail: true },
    );
    return pick?.detail;
  }

  /**
   * New Color...: a color the layer's surface does not offer, added to a copy of the surface in the document's
   * Desk entry or project (design, "New colors"), and the layer pointed at it as an edit (Ctrl+Z undoes it;
   * the copy stays, unused).
   */
  private async newColorFlow(doc: SetupDocument, index: number, typed: string): Promise<void> {
    const layer = doc.setup?.layers[index];
    if (!layer?.material) return;
    const archive = this.surfacesArchive(doc);
    if (!archive) {
      void vscode.window.showInformationMessage("EDGEmat: a new color is written into the Desk or a project, beside the setup. Open this setup from the Desk (Open in EDGEmat) or from a project to add one.");
      return;
    }
    const text = await vscode.window.showInputBox({
      title: `Layer ${index}: a new color for ${path.win32.basename(layer.material).replace(/\.mltemplate$/i, "").replace(/_/g, " ")}`,
      prompt: "As you want it to look: words (beige, light steel blue), #rrggbb, or r g b from 0 to 255. The surface's grain, finish and wear stay.",
      value: parseColor(typed) ? typed : "",
      validateInput: (v) => (v.trim() && !parseColor(v) ? "Not a color EDGEmat reads: try words such as beige, #d8c8a0, or 216 200 160." : undefined),
    });
    if (!text?.trim()) return;
    const bridge = await this.host.bridge();
    if (!bridge) return;
    const made = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEmat: adding the color to a copy of the surface" }, () =>
      addSurfaceColor(bridge, this.host.library(), this.host.cacheDir(), archive, layer.material, text.trim()),
    );
    for (const n of made.notes) this.host.log(`New color, layer ${index}: ${n}`);
    this.edit(doc, index, { material: made.surface, colorScale: made.name });
    if (!made.reached) void vscode.window.showWarningMessage(`EDGEmat: ${made.notes.find((n) => /too dark/.test(n)) ?? "This surface cannot reach that color in full."}`);
  }

  /** The source\archive folder a document's own files live in: its Desk entry's, or its project's. Surfaces with new colors are written there. */
  private surfacesArchive(doc: SetupDocument): string | undefined {
    if (doc.deskId && this.host.desk.get(doc.deskId)) return this.host.desk.archiveOf({ id: doc.deskId });
    return "file" in doc.source ? projectArchive(doc.source.file) : undefined;
  }

  private title(doc: SetupDocument): string {
    return doc.words.title ?? path.basename(doc.uri.path).replace(/\.mlsetup(\.json)?$/i, "");
  }

  private async chooseMask(o: OpenedSetup | undefined): Promise<string | undefined> {
    const current = o?.masks ? ("gamePath" in o.masks.source ? o.masks.source.gamePath : o.masks.source.file) : undefined;
    const items: (vscode.QuickPickItem & { value?: string; action?: "browse" | "search" })[] = [
      ...(o?.maskChoices ?? []).map((c) => ({ label: c.split(/[\\/]/).pop() ?? c, description: c === current ? "in use" : undefined, detail: c, value: c })),
      { label: "$(search) Search the game for a mask set...", action: "search" as const },
      { label: "$(folder) A .mlmask file on disk...", action: "browse" as const },
    ];
    const pick = await vscode.window.showQuickPick(items, { title: "The mask set for this setup", placeHolder: "Masks say where each layer shows. A mesh's material names its mask set." });
    if (!pick) return undefined;
    if (pick.value) return pick.value;
    if (pick.action === "browse") {
      const f = await vscode.window.showOpenDialog({ filters: { "Mask set": ["mlmask"] }, canSelectMany: false, title: "A mask set (.mlmask)" });
      return f?.[0]?.fsPath;
    }
    const bridge = await this.host.bridge();
    if (!bridge) return undefined;
    const words = await vscode.window.showInputBox({ title: "Search the game's mask sets", prompt: "Part of the name or folder, such as s1_055 or jacket" });
    if (!words) return undefined;
    const r = await bridge.search(".mlmask", 20000);
    const ws = words.toLowerCase().split(/\s+/).filter(Boolean);
    const found = r.items.map((i) => i.name).filter((n) => n.toLowerCase().endsWith(".mlmask") && ws.every((x) => n.toLowerCase().includes(x)));
    const chosen = await vscode.window.showQuickPick(found.slice(0, 500).map((n) => ({ label: n.split("\\").pop()!, detail: n })), { title: `${found.length} mask sets`, matchOnDetail: true });
    return chosen?.detail;
  }

  // ---- the page --------------------------------------------------------------------------------

  private data(w: vscode.Webview, doc: SetupDocument, o: OpenedSetup): SetupPageData {
    const uri = (f: string) => w.asWebviewUri(vscode.Uri.file(f)).toString();
    const lib = this.host.library();
    const sourcePath = "gamePath" in o.source && o.source.gamePath ? o.source.gamePath : "file" in o.source ? o.source.file : "";
    const fromMaterial = !!doc.mask && !!o.masks && ("gamePath" in o.masks.source ? o.masks.source.gamePath : o.masks.source.file) === inOwnArchive(o.source, doc.mask);
    // Each surface in use, with the presets a layer can pick from it.
    const surfaces: Record<string, SurfaceChoices> = {};
    for (const l of o.info.layers) {
      const t = l.surface.found ? findTemplate(lib, l.surface.path) : undefined;
      if (!t || surfaces[l.surface.path]) continue;
      const s = describeSurface(t);
      const presets = (list: typeof s.roughness) => list.map((p) => ({ name: p.name, plain: p.plain, raw: p.raw, isDefault: p.isDefault }));
      surfaces[l.surface.path] = {
        thumb: t.thumbnail ? uri(path.join(this.host.cacheDir(), "thumbs", t.thumbnail)) : undefined,
        factor: t.tiling,
        // rgb is what the page measures closeness by: the color as the game draws it on this surface.
        colors: s.colors.map((c) => ({ name: c.name, plain: c.plain, hex: c.hex, rgb: c.screen, isDefault: c.isDefault })),
        roughLevelsOut: presets(s.roughness),
        roughLevelsIn: presets(s.roughnessContrast),
        metalLevelsOut: presets(s.metal),
        metalLevelsIn: presets(s.metalContrast),
        normalStrength: presets(s.bumps),
      };
    }
    const inPlace = saveInPlace(doc, this.host.desk);
    const owned = !!doc.words.owned && !!inPlace;
    return {
      kind: "setup",
      title: this.title(doc),
      origin: doc.origin,
      path: "file" in doc.source && fromMods.has(doc.source.file.toLowerCase()) ? fromMods.get(doc.source.file.toLowerCase())!.gamePath : "file" in doc.source ? doc.source.file : sourcePath,
      // Masks past the last layer do no harm, and in another tool's file there is nothing to do about them.
      info: owned ? { ...o.info, warnings: o.info.warnings.filter((x) => !/masks are unused\.$/.test(x)) } : o.info,
      mask: o.masks
        ? { name: o.masks.name, from: fromMaterial ? "material" : o.maskFrom!, path: "gamePath" in o.masks.source ? o.masks.source.gamePath : o.masks.source.file, images: o.masks.files.map(uri), choices: o.maskChoices.length }
        : undefined,
      maskError: o.maskError,
      map: o.composite ? { image: uri(o.composite.file), pick: o.composite.pick } : undefined,
      surfaces,
      worn: doc.mesh
        ? { mesh: doc.mesh.path, look: doc.mesh.look, items: doc.worn?.map((w) => ({ id: w.id, name: w.name, body: w.body, command: addToInventory(w.id) })) }
        : undefined,
      edit: {
        dirty: doc.dirty,
        notice: doc.notice,
        words: doc.words.saveLabel,
        owned,
        saves: inPlace?.desk ? "desk" : inPlace ? "file" : "project",
      },
    };
  }

  private html(w: vscode.Webview, data: SetupPageData): string {
    const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
    const script = w.asWebviewUri(vscode.Uri.joinPath(this.host.extensionUri, "dist", "webview", "setup.js"));
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${w.cspSource}; style-src 'nonce-${nonce}' ${w.cspSource}; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${SetupCss}${ButtonCss}</style></head>
<body><script id="data" type="application/json" nonce="${nonce}">${json}</script>
<script nonce="${nonce}" src="${script}"></script></body></html>`;
  }
}

/**
 * A game setup found by words, as you type: each word is part of its name or folder ("s1_055 red").
 * Searches the game for the longest word, then keeps the setups holding every word. The game path, or
 * undefined when closed.
 */
function findGameSetup(bridge: BridgeClient): Promise<string | undefined> {
  const qp = vscode.window.createQuickPick<vscode.QuickPickItem & { path?: string }>();
  qp.title = "Open a game setup";
  qp.placeholder = "Part of its name or folder, such as s1_055 red, or jacket samurai";
  qp.matchOnDetail = true;
  let timer: NodeJS.Timeout | undefined;
  let asked = 0;
  const search = async (value: string) => {
    const ws = value.toLowerCase().split(/\s+/).filter(Boolean);
    const id = ++asked;
    if (!ws.some((w) => w.length >= 2)) {
      qp.items = [];
      qp.busy = false;
      return;
    }
    qp.busy = true;
    try {
      const r = await bridge.search([...ws].sort((a, b) => b.length - a.length)[0], 5000);
      if (id !== asked) return;
      const found = r.items.map((i) => i.name).filter((n) => n.toLowerCase().endsWith(".mlsetup") && ws.every((w) => n.toLowerCase().includes(w)));
      // alwaysShow: the words were matched here; the quick pick's own filter would hide multi-word matches.
      qp.items = found.length
        ? found.slice(0, 500).map((n) => ({ label: n.split("\\").pop()!.replace(/\.mlsetup$/i, ""), detail: n, path: n, alwaysShow: true }))
        : [{ label: `No game setup matches "${value.trim()}"`, alwaysShow: true }];
      qp.title = found.length > 500 ? `Open a game setup: the first 500 of ${found.length}, add a word to narrow` : `Open a game setup: ${found.length} found`;
    } catch (e) {
      if (id === asked) qp.items = [{ label: `Search failed: ${e instanceof Error ? e.message : String(e)}`, alwaysShow: true }];
    } finally {
      if (id === asked) qp.busy = false;
    }
  };
  qp.onDidChangeValue((v) => {
    clearTimeout(timer);
    timer = setTimeout(() => void search(v), 250);
  });
  return new Promise((resolve) => {
    qp.onDidAccept(() => {
      const path = qp.selectedItems[0]?.path;
      if (!path) return;
      resolve(path);
      qp.hide();
    });
    qp.onDidHide(() => {
      clearTimeout(timer);
      resolve(undefined);
      qp.dispose();
    });
    qp.show();
  });
}

/** Open Setup: a setup on disk (or a mod archive holding setups), or one from the game by name. */
export async function openSetupCommand(host: SetupEditorHost): Promise<void> {
  const pick = await vscode.window.showQuickPick(
    [
      { label: "$(search) From the game...", detail: "Find a game setup by name, such as s1_055 red", id: "game" },
      { label: "$(file) A file on disk...", detail: "A .mlsetup, a WolvenKit .mlsetup.json, or a mod's .archive holding setups", id: "file" },
    ],
    { title: "Open Setup" },
  );
  if (!pick) return;
  if (pick.id === "game") {
    const bridge = await host.bridge();
    if (!bridge) {
      void vscode.window.showErrorMessage("EDGEmat: Opening a game setup needs REDbridge. Set the game folder and REDbridge first.");
      return;
    }
    const chosen = await findGameSetup(bridge);
    if (chosen) await vscode.commands.executeCommand("vscode.openWith", gameUri(chosen), SetupEditor.viewType);
    return;
  }
  const files = await vscode.window.showOpenDialog({ filters: { "Setups and mod archives": ["mlsetup", "json", "archive"] }, canSelectMany: false, title: "Open Setup" });
  const file = files?.[0]?.fsPath;
  if (!file) return;
  if (!/\.archive$/i.test(file)) {
    await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(file), SetupEditor.viewType);
    return;
  }
  const bridge = await host.bridge();
  if (!bridge) {
    void vscode.window.showErrorMessage("EDGEmat: Reading a mod archive needs REDbridge.");
    return;
  }
  const mod = await bridge.openMod(file);
  const setups = mod.items.map((i) => i.name).filter((n) => /\.mlsetup$/i.test(n));
  if (!setups.length) {
    void vscode.window.showInformationMessage(`EDGEmat: ${mod.name} holds no setups (${mod.files} files).`);
    return;
  }
  const chosen = await vscode.window.showQuickPick(setups.map((n) => ({ label: n.split("\\").pop()!.replace(/\.mlsetup$/i, ""), detail: n })), { title: `${setups.length} setups in ${mod.name}`, matchOnDetail: true });
  if (!chosen?.detail) return;
  const root = path.join(host.cacheDir(), "mods", mod.name.replace(/[^\w.-]+/g, "_"));
  const out = onDisk(root, chosen.detail);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  // The mod's own mask sets beside the setup come along, so the editor finds them beside it on disk.
  const folder = chosen.detail.slice(0, chosen.detail.lastIndexOf("\\") + 1).toLowerCase();
  const masks = mod.items.map((i) => i.name).filter((n) => /\.mlmask$/i.test(n) && n.toLowerCase().startsWith(folder) && !n.slice(folder.length).includes("\\"));
  const r = await bridge.extractFromMod(file, [{ path: chosen.detail, outFile: out }, ...masks.map((m) => ({ path: m, outFile: onDisk(root, m) }))]);
  if (!r.extracted) {
    void vscode.window.showErrorMessage(`EDGEmat: Could not read ${chosen.detail} from ${mod.name}.`);
    return;
  }
  fromMods.set(out.toLowerCase(), { gamePath: chosen.detail, archive: mod.name });
  await vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(out), SetupEditor.viewType);
}

// Shares the surface page's look; theme colors only.
const SetupCss = `
:root { --accent: var(--vscode-textLink-foreground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); --warn: var(--vscode-editorWarning-foreground, #e0a000); }
body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 12px 20px 32px; margin: 0; }
header { border-bottom: 1px solid var(--line); padding-bottom: 10px; margin-bottom: 16px; }
.crumb { text-transform: uppercase; letter-spacing: .12em; font-size: 11px; color: var(--accent); }
.title-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
h1 { font-size: 1.5em; font-weight: 600; margin: 4px 0; flex: 1 1 220px; min-width: 0; word-break: break-all; }
h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .12em; color: var(--accent); margin: 0 0 6px; border-left: 2px solid var(--accent); padding-left: 8px; }
.actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
.path { display: flex; gap: 6px; align-items: center; min-width: 0; }
.path code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta { color: var(--vscode-descriptionForeground); margin-top: 6px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
code { font-family: var(--vscode-editor-font-family); font-size: .92em; color: var(--vscode-textPreformat-foreground); }
/* Buttons must read as buttons: a clear outline, and the accent color for actions such as Open. Their states
   (pointed at, pressed, on, cannot be used) are media/buttons.css, put after this. */
button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-border, var(--vscode-descriptionForeground)); border-radius: 2px; padding: 2px 8px; cursor: pointer; font: inherit; }
button.copy, button.small { font-size: 11px; padding: 0 6px; white-space: nowrap; flex: none; }
button.small { color: var(--accent); border-color: var(--accent); background: transparent; font-weight: 600; }
button.main { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); font-weight: 600; }
button.link { background: none; border: none; color: var(--accent); padding: 0; text-decoration: underline; cursor: pointer; }
.toggle { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; user-select: none; }
.warnings { border-left: 2px solid var(--warn); padding: 4px 10px; margin: 0 0 14px; color: var(--warn); }
.notice { border-left: 2px solid var(--accent); padding: 4px 10px; margin: 0 0 14px; }
.editbar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 8px; font-size: 12px; color: var(--vscode-descriptionForeground); }
.dirty { color: var(--warn); font-weight: 600; }
.worn { margin: 0 0 16px; font-size: 12px; }
.worn summary { cursor: pointer; list-style: none; display: flex; align-items: center; gap: 6px; }
.worn summary::-webkit-details-marker { display: none; }
.worn summary::before { content: "▸"; color: var(--accent); }
.worn[open] summary::before { content: "▾"; }
.worn summary h2 { margin: 0; }
.worn[open] summary { margin-bottom: 6px; }
.worn .item { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 2px 0; }
.worn .item code { user-select: all; }
.layout { display: grid; grid-template-columns: minmax(240px, 420px) minmax(0, 1fr); gap: 24px; align-items: start; }
.layout > * { min-width: 0; }
.side { position: sticky; top: 12px; display: flex; flex-direction: column; gap: 8px; }
/* One column in a narrow editor: the map stays in place above the layers, not pinned over them as they scroll. */
@media (max-width: 800px) { .layout { grid-template-columns: minmax(0, 1fr); } .side { position: static; max-width: 420px; } }

.map { position: relative; aspect-ratio: 1; border: 1px solid var(--line); background: #1f1f1f; cursor: crosshair; overflow: hidden; }
.map { touch-action: none; user-select: none; }
.map.zoomed { cursor: grab; }
.map.dragging { cursor: grabbing; }
.map .view { position: absolute; inset: 0; transform-origin: 0 0; }
.map .view.px img { image-rendering: pixelated; }
.map .tools { position: absolute; top: 6px; right: 6px; display: flex; gap: 2px; align-items: center; background: color-mix(in srgb, var(--vscode-editor-background) 80%, transparent); border: 1px solid var(--line); padding: 2px; cursor: default; }
.map .tools button { min-width: 24px; padding: 1px 6px; }
.map .tools .zoom { font-size: 11px; color: var(--vscode-descriptionForeground); padding: 0 4px; min-width: 28px; text-align: right; }
.map img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; image-rendering: auto; }
.map img.dim { filter: brightness(.3) saturate(.4); }
.map .lit { position: absolute; inset: 0; background: var(--accent); opacity: .85; -webkit-mask-size: 100% 100%; mask-size: 100% 100%; mask-mode: luminance; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; }
.map .none { display: flex; align-items: center; justify-content: center; height: 100%; color: var(--vscode-descriptionForeground); text-align: center; padding: 12px; box-sizing: border-box; }
.seg { display: inline-flex; border: 1px solid var(--line); }
.seg button { border-color: transparent; }
.seg button.on { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
.note { color: var(--vscode-descriptionForeground); font-size: 12px; margin: 4px 0; }
.layers { display: flex; flex-direction: column; gap: 2px; }
.layer { border: 1px solid transparent; border-bottom-color: var(--line); padding: 6px 8px; cursor: pointer; }
.layer:hover { background: var(--vscode-list-hoverBackground); }
.layer.selected { border: 1px solid var(--accent); background: var(--vscode-list-inactiveSelectionBackground); }
.layer.hidden { opacity: .5; }
.layer.selected.hidden { opacity: 1; }
.row { display: flex; gap: 10px; align-items: center; }
.idx { font-family: var(--vscode-editor-font-family); color: var(--vscode-descriptionForeground); width: 2.2em; text-align: right; flex: none; }
.chip { width: 22px; height: 22px; border: 1px solid rgba(128,128,128,.5); flex: none; background-size: cover; position: relative; }
.chip.thumb { width: 22px; height: 22px; }
.line1 { font-weight: 600; text-transform: capitalize; }
.line2 { color: var(--vscode-descriptionForeground); font-size: 12px; }
.grow { flex: 1; min-width: 0; }
.share { font-family: var(--vscode-editor-font-family); font-size: 12px; color: var(--vscode-descriptionForeground); flex: none; }
.bar { height: 3px; background: var(--accent); margin-top: 3px; }
.warn { color: var(--warn); }
.details { margin: 8px 0 4px 3.2em; cursor: default; }
table { border-collapse: collapse; width: 100%; }
td { padding: 4px 8px 4px 0; border-bottom: 1px solid var(--line); vertical-align: top; }
td:first-child { color: var(--vscode-descriptionForeground); width: 9em; }
/* A long preset name shortens in its list instead of pushing the page wider than the editor. */
.details table { table-layout: fixed; }
.details td { overflow-wrap: anywhere; }
.rawcol { display: none; }
body.raw .rawcol { display: table-cell; }
body.raw span.rawcol, body.raw p.rawcol { display: inline; }
.raw-inline { color: var(--vscode-textPreformat-foreground); font-family: var(--vscode-editor-font-family); font-size: .9em; margin-left: 8px; }
.maskthumb { width: 100%; aspect-ratio: 1; border: 1px solid var(--line); display: block; background: #000; }
.center { display: flex; align-items: center; justify-content: center; min-height: 50vh; color: var(--vscode-descriptionForeground); }
select, input[type=number], input[type=text] { background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, var(--line)); font: inherit; padding: 1px 4px; }
input[type=number] { width: 6em; }
select { max-width: 100%; }
.num { display: inline-flex; gap: 4px; align-items: center; margin-right: 12px; white-space: nowrap; }
.swatches { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 6px; max-height: 168px; overflow-y: auto; padding: 2px; }
.swatch { width: 20px; height: 20px; border: 1px solid rgba(128,128,128,.6); cursor: pointer; padding: 0; border-radius: 0; }
.swatch:hover { outline: 2px solid var(--accent); }
.swatch.on { outline: 2px solid var(--vscode-focusBorder, var(--accent)); outline-offset: 1px; }
.swatch.def { border-style: dashed; }
.colorpick { margin-top: 4px; }
.colorpick input { width: 16em; max-width: 100%; box-sizing: border-box; }
/* A very narrow editor: each value under its name. */
@media (max-width: 420px) {
  body { padding-inline: 12px; }
  .row { gap: 6px; }
  .idx { width: auto; }
  .details { margin-left: 0; }
  .details table, .details tbody, .details tr, .details td { display: block; width: auto; }
  .details td:first-child { width: auto; border-bottom: 0; padding-bottom: 0; }
}
`;

// The Looks editor (design, "The Looks editor"): an editor tab for one mesh's looks, on a project's mesh or a
// game mesh on the Desk (its entry's copy). The looks at the left, the parts of the chosen look at the right,
// each with the material it wears; a change is written at once and can be undone. What a material is made of
// changes through the part commands (partCommands.ts), after a question when other looks wear it too. The work
// is the core's (looks.ts), which mat_looks runs too.

import * as path from "node:path";
import * as vscode from "vscode";
import {
  addLook, changedLooks, deskLabel, deskPartFolder, deskProjectName, hidePart, onDisk, ownMaterial, readLooks, removeLook, renameLook, setLookMaterial, undoable,
  type BridgeClient, type Desk, type Library, type LookChange, type LookResult, type MeshLooks, type PartOfLook,
} from "./core";
import type { Node } from "./findView";
import type { LooksPageData, LooksRequest } from "./webview/looks";
import ButtonCss from "../media/buttons.css";

/** The mesh an editor is for. `archive`: the source\archive its copy is in, a project's or the Desk entry's own. */
export interface LooksTarget {
  archive: string;
  mesh: string;
  /** The Desk entry's id, when the mesh was opened from the Desk. */
  desk?: string;
  /** A game mesh on the Desk: it changes in the entry's copy. False for a project's mesh. */
  onDesk: boolean;
}

export interface LooksHost {
  extensionUri: vscode.Uri;
  desk: Desk;
  bridge(): Promise<BridgeClient | undefined>;
  library(): Library | undefined;
  log(line: string): void;
  /** After a look changed: the trees show it, and REDcode's 3D view of the mesh opens anew next time. */
  changed(target: LooksTarget): void;
  /** Opens the mesh in REDcode's 3D view on a look. */
  viewIn3D(target: LooksTarget, look: string): Promise<void>;
  /** How many of the game's items wear each look, by lower-case name; undefined while that is being read. */
  worn(mesh: string): Promise<Map<string, number> | undefined>;
}

interface Page {
  target: LooksTarget;
  panel: vscode.WebviewPanel;
  looks?: MeshLooks;
  changed: string[];
  worn?: Map<string, number>;
  selected?: string;
  /** Changes that can be taken back, the last one last. */
  undo: { label: string; change: LookChange }[];
  /** Why the mesh could not be read. */
  error?: string;
  /** One request at a time: each reads the mesh the one before wrote. */
  queue: Promise<void>;
}

const file = (p: string) => p.split("\\").pop() ?? p;
const key = (t: Pick<LooksTarget, "archive" | "mesh">) => `${path.resolve(t.archive)}|${t.mesh}`.toLowerCase();
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class LooksPages {
  private readonly pages = new Map<string, Page>();

  constructor(private readonly host: LooksHost) {}

  /** Opens a mesh's Looks editor, or brings its tab to the front, on `look` when given. */
  async open(target: LooksTarget, look?: string): Promise<void> {
    const there = this.pages.get(key(target));
    if (there) {
      if (look) there.selected = look;
      there.panel.reveal();
      return this.refresh(there);
    }
    const panel = vscode.window.createWebviewPanel("edgemat.looks", `Looks: ${file(target.mesh)}`, vscode.ViewColumn.Active, {
      enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(this.host.extensionUri, "dist")],
    });
    const page: Page = { target, panel, changed: [], selected: look, undo: [], queue: Promise.resolve() };
    this.pages.set(key(target), page);
    panel.onDidDispose(() => this.pages.delete(key(target)));
    panel.webview.onDidReceiveMessage((m: LooksRequest) => {
      page.queue = page.queue.then(() => this.handle(page, m)).catch((e) => {
        this.host.log(`Looks of ${file(target.mesh)}: ${message(e)}`);
        void vscode.window.showErrorMessage(`EDGEmat: ${message(e)}`);
        // A choice the mesh did not take (a refused material) goes back to what it wears.
        this.post(page);
      });
    });
    panel.webview.html = this.html(panel.webview, { title: file(target.mesh), where: this.where(target) });
    await this.refresh(page);
    void this.host.worn(target.mesh).then((w) => {
      page.worn = w;
      this.post(page);
    }, () => undefined);
  }

  /** After a mesh changed elsewhere (a part command, Compose as a new look): its open editor reads it again. */
  meshChanged(archive: string, mesh: string): void {
    const page = this.pages.get(key({ archive, mesh }));
    if (page) page.queue = page.queue.then(() => this.refresh(page));
  }

  /** After a setup was saved on the Desk: what a material is made of may read otherwise. */
  deskChanged(): void {
    for (const p of this.pages.values()) if (p.target.onDesk) p.queue = p.queue.then(() => this.refresh(p));
  }

  /** Closes the editors of Desk entries as they leave the Desk. */
  closeDesk(ids: string[]): void {
    for (const p of [...this.pages.values()]) if (p.target.onDesk && p.target.desk && ids.includes(p.target.desk)) p.panel.dispose();
  }

  private where(t: LooksTarget): string {
    const entry = t.onDesk ? this.host.desk.get(t.desk) : undefined;
    return entry ? `Changes go to the Desk: ${deskLabel(entry)}. The + on its Desk line puts it in a project.` : `Changes go to the project ${deskProjectName(t.archive)}. Pack it to see them in the game.`;
  }

  private async refresh(page: Page): Promise<void> {
    const { target } = page;
    try {
      const bridge = await this.host.bridge();
      if (!bridge) throw new Error("The Looks editor needs the game folder and REDbridge.");
      page.looks = await readLooks(bridge, this.host.library(), target.archive, target.mesh);
      page.changed = await changedLooks(bridge, target.archive, target.mesh);
      const has = (n?: string) => page.looks!.looks.find((l) => l.name.toLowerCase() === n?.toLowerCase())?.name;
      page.selected = has(page.selected) ?? page.looks.looks[0]?.name;
      page.error = undefined;
      this.post(page);
    } catch (e) {
      this.host.log(`Looks of ${target.mesh}: ${message(e)}`);
      page.error = message(e);
      void page.panel.webview.postMessage({ type: "error", message: page.error });
    }
  }

  private post(page: Page): void {
    if (!page.looks) return;
    const changed = new Set(page.changed.map((c) => c.toLowerCase()));
    const data: LooksPageData = {
      title: file(page.target.mesh), path: page.target.mesh, where: this.where(page.target), selected: page.selected,
      looks: page.looks.looks.map((l) => ({ ...l, changed: changed.has(l.name.toLowerCase()), worn: page.worn ? page.worn.get(l.name.toLowerCase()) ?? 0 : undefined })),
      materials: page.looks.materials, submeshes: page.looks.submeshes, undo: page.undo.at(-1)?.label,
    };
    void page.panel.webview.postMessage({ type: "data", data });
  }

  /** Runs one change, keeps it for Undo, marks the Desk entry, and shows the mesh again. */
  private async change(page: Page, label: string, run: (bridge: BridgeClient) => Promise<LookResult>): Promise<LookResult | undefined> {
    const { target } = page;
    const bridge = await this.host.bridge();
    if (!bridge) throw new Error("This needs the game folder and REDbridge.");
    const change = await undoable(target.archive, target.mesh, () => run(bridge));
    const r = change.result;
    for (const n of r.notes) this.host.log(`  ${n}`);
    if (!r.written.length) return r;
    this.host.log(`Looks of ${file(target.mesh)}${target.onDesk ? " (on the Desk)" : ""}: ${label}; wrote ${r.written.join(", ")}${r.deleted?.length ? `, deleted ${r.deleted.join(", ")}` : ""}`);
    page.undo.push({ label, change });
    await this.after(page, bridge);
    return r;
  }

  private async after(page: Page, bridge: BridgeClient): Promise<void> {
    const { target } = page;
    await this.refresh(page);
    if (target.onDesk && target.desk) {
      this.host.desk.markLooks(target.desk, await changedLooks(bridge, target.archive, target.mesh));
      // A part's material made for a look that went with it (Remove, Undo) is no change of the Desk's any more.
      const names = new Set((page.looks?.materials ?? []).map((m) => m.name.toLowerCase()));
      for (const p of this.host.desk.get(target.desk)?.parts ?? []) if (page.looks && !names.has(p.toLowerCase())) this.host.desk.markPart(target.desk, p, false);
    }
    this.host.changed(target);
  }

  private async handle(page: Page, m: LooksRequest): Promise<void> {
    const { target } = page;
    const { archive, mesh } = target;
    const folder = target.onDesk ? deskPartFolder(mesh) : undefined;
    const look = () => page.looks?.looks.find((l) => l.name === page.selected);
    const at = (x: { part?: string; submeshes?: number[] }): PartOfLook => ({ look: page.selected!, part: x.part, submeshes: x.submeshes });
    const which = (x: { part?: string; submeshes?: number[] }) => (x.submeshes ? `submesh ${x.submeshes.join(", ")}` : x.part);
    if (m.type === "ready") return page.error ? void page.panel.webview.postMessage({ type: "error", message: page.error }) : this.post(page);
    if (m.type === "select") {
      page.selected = m.look;
      return this.post(page);
    }
    if (m.type === "copy") {
      await vscode.env.clipboard.writeText(m.text);
      vscode.window.setStatusBarMessage(`Copied ${m.text}`, 2500);
      return;
    }
    if (m.type === "undo") {
      const last = page.undo.pop();
      if (!last) return;
      const bridge = await this.host.bridge();
      if (!bridge) return;
      if (!last.change.undo()) {
        // Something else (a surface, a setup saved) came after it: none of the earlier ones fit any more either.
        page.undo = [];
        this.post(page);
        return void vscode.window.showInformationMessage(`EDGEmat: "${last.label}" was not undone: the mesh or its materials changed since in another way.`);
      }
      this.host.log(`Looks of ${file(mesh)}: undid ${last.label}`);
      return this.after(page, bridge);
    }
    if (!page.selected || !look()) return;
    if (m.type === "view3d") return this.host.viewIn3D(target, page.selected);

    const named = (title: string, value: string, prompt: string) => vscode.window.showInputBox({
      title, value, prompt,
      validateInput: (v) => (!/^[a-z0-9_]+$/i.test(v.trim()) ? "Letters, digits and _ only." : page.looks!.looks.some((l) => l.name.toLowerCase() === v.trim().toLowerCase() && l.name !== value) ? "The mesh has a look of that name." : undefined),
    });
    if (m.type === "add") {
      let free = "my_look";
      for (let i = 2; page.looks!.looks.some((l) => l.name.toLowerCase() === free); i++) free = `my_look_${i}`;
      const name = (await named(`A new look, copied from ${page.selected}`, free, "It wears the same materials until you change a part."))?.trim();
      if (!name) return;
      const from = page.selected;
      page.selected = name;
      await this.change(page, `new look ${name}`, (b) => addLook(b, archive, mesh, name, from));
    } else if (m.type === "rename") {
      const was = page.selected;
      const name = (await named(`Rename the look ${was}`, was, "What shows this look by name must then use the new name."))?.trim();
      if (!name || name === was) return;
      page.selected = name;
      await this.change(page, `rename ${was} to ${name}`, (b) => renameLook(b, archive, mesh, was, name));
    } else if (m.type === "remove") {
      const was = page.selected;
      await this.change(page, `remove ${was}`, (b) => removeLook(b, archive, mesh, was));
    } else if (m.type === "wear") {
      await this.change(page, `${which(m)} of ${page.selected} wears ${m.material}`, (b) => setLookMaterial(b, archive, mesh, at(m), m.material));
    } else if (m.type === "hide") {
      await this.change(page, `hide ${which(m)} of ${page.selected}`, (b) => hidePart(b, archive, mesh, at(m)));
    } else if (m.type === "change") {
      const part = look()!.parts.find((p) => p.material === m.part);
      if (!part) return;
      let material = part.material;
      if (part.sharedWith.length) {
        const n = part.sharedWith.length;
        const scope = await vscode.window.showQuickPick(
          [
            { label: "$(symbol-color) In this look only", detail: `${page.selected} gets its own copy of the material. ${part.sharedWith.join(", ")} stay${n === 1 ? "s" : ""} as ${n === 1 ? "it is" : "they are"}.`, only: true },
            { label: `$(references) In every look that wears it (${n + 1})`, detail: [page.selected, ...part.sharedWith].join(", "), only: false },
          ],
          { title: `Change ${part.material}`, placeHolder: "Other looks wear this material too. Where should the change show?" },
        );
        if (!scope) return;
        if (scope.only) {
          const r = await this.change(page, `${part.material} of ${page.selected} on its own`, (b) => ownMaterial(b, archive, mesh, at({ part: part.material }), folder));
          material = r?.material ?? material;
        }
      }
      // Not awaited: its menus and messages stay up as long as the modder likes, and the page works meanwhile.
      const node = await this.nodeOf(page, material);
      if (node) void vscode.commands.executeCommand("edgemat.changePart", node);
    }
  }

  /** A material as the trees hold one, for the part commands. */
  private async nodeOf(page: Page, material: string): Promise<Node | undefined> {
    const { target } = page;
    const m = page.looks?.materials.find((x) => x.name.toLowerCase() === material.toLowerCase());
    if (!m) return undefined;
    const changed = target.onDesk && !!this.host.desk.get(target.desk)?.parts?.some((p) => p.toLowerCase() === m.name.toLowerCase()) && m.game;
    return {
      kind: "material", use: { name: m.name, chunks: 0, base: "", multilayered: !!m.setup, setup: m.setup, mask: m.mask, instances: m.mi ? [m.mi] : [] },
      via: `${file(target.mesh)}, ${page.selected}`, mesh: target.mesh, look: page.selected ?? "", desk: target.desk, model: m.model, changed, added: !m.game,
      // A new material from words or a picture goes into a project, on the mesh there.
      targets: [{ mesh: target.mesh, material: m.name }],
      ...(target.onDesk ? { deskArchive: target.archive } : { root: target.archive }),
    };
  }

  private html(w: vscode.Webview, loading: { title: string; where: string }): string {
    const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
    const script = w.asWebviewUri(vscode.Uri.joinPath(this.host.extensionUri, "dist", "webview", "looks.js"));
    const json = JSON.stringify(loading).replace(/</g, "\\u003c");
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${Css}${ButtonCss}</style></head>
<body><script id="data" type="application/json" nonce="${nonce}">${json}</script>
<script nonce="${nonce}" src="${script}"></script></body></html>`;
  }
}

/** The mesh file on disk, for REDcode's 3D view. */
export const looksFile = (t: LooksTarget) => onDisk(t.archive, t.mesh);

// Theme colors only, as the other pages. The buttons' states are media/buttons.css, put after this.
const Css = `
:root { --accent: var(--vscode-textLink-foreground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); }
* { box-sizing: border-box; min-width: 0; }
body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 12px 20px 32px; margin: 0; }
header { border-bottom: 1px solid var(--line); padding-bottom: 10px; margin-bottom: 16px; }
.crumb { text-transform: uppercase; letter-spacing: .12em; font-size: 11px; color: var(--accent); }
.title-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
h1 { font-size: 1.5em; font-weight: 600; margin: 4px 0; flex: 1; overflow-wrap: anywhere; }
h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .12em; color: var(--accent); margin: 0 0 8px; border-left: 2px solid var(--accent); padding-left: 8px; overflow-wrap: anywhere; }
.path { display: flex; gap: 8px; align-items: center; }
.path code { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
code { font-family: var(--vscode-editor-font-family); font-size: .92em; color: var(--vscode-textPreformat-foreground); }
.note { color: var(--vscode-descriptionForeground); font-size: 12px; margin: 6px 0; }
.error { color: var(--vscode-errorForeground); }
button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-border, var(--vscode-descriptionForeground)); border-radius: 2px; padding: 2px 8px; cursor: pointer; font: inherit; white-space: nowrap; }
button.small { font-size: 11px; padding: 0 6px; }
button.main { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); font-weight: 600; }
.layout { display: grid; grid-template-columns: minmax(190px, 270px) minmax(0, 1fr); gap: 24px; align-items: start; }
@media (max-width: 720px) { .layout { grid-template-columns: 1fr; } }
.looks { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
.looks button { text-align: left; white-space: normal; padding: 5px 8px; border-color: transparent; background: transparent; color: inherit; }
.looks .name { display: block; font-weight: 600; overflow-wrap: anywhere; }
.looks .about { display: block; font-size: 11px; color: var(--vscode-descriptionForeground); }
.row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.part { border: 1px solid var(--line); padding: 10px 12px; margin-bottom: 8px; }
.part.hidden { border-style: dashed; }
.part .head { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; align-items: start; }
.part .wears { font-weight: 600; overflow-wrap: anywhere; }
.part .wears::first-letter { text-transform: uppercase; }
.part .name { font-size: 12px; color: var(--vscode-descriptionForeground); overflow-wrap: anywhere; }
.part .also { font-size: 12px; color: var(--vscode-descriptionForeground); margin-top: 4px; }
select { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border: 1px solid var(--vscode-dropdown-border, var(--line)); font: inherit; padding: 2px 4px; max-width: 100%; }
.part > .row { margin-top: 8px; }
.part > .row select { flex: 1 1 220px; }
details summary { cursor: pointer; color: var(--vscode-descriptionForeground); font-size: 12px; margin-top: 8px; }
.subs { display: grid; grid-template-columns: auto auto auto minmax(0, 1fr); gap: 4px 12px; align-items: center; margin-top: 6px; font-size: 12px; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
`;

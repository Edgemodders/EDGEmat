// The New Material page (design, "Generate a material", "The UI"): a material from words through an AI
// image service the modder chose (their key, their credits), or from their own image. Each Generate adds
// a take; the chosen one is made seamless, its bumps and shine derived, and it is written into a project
// and put on the mesh materials the page was opened for. The key never reaches the page: the page asks,
// the extension calls the service. Nothing is sent until the modder presses Generate or lists models.
// The keys come from REDcode's Keys, shared by every EDGE tool, or with an older REDcode from VS Code's
// secret storage; an environment variable (GEMINI_API_KEY, OPENAI_API_KEY) wins (keys.ts, EDGEmat #18).

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { revealInFileExplorer } from "./reveal";
import {
  freeMaterialName, generateImage, imageAsPng, listModels, makeMaterial, makeSeamless, materialNamed, materialSlug, onDisk, readPng, resize, squareCrop, tiling, writePng, Services,
  type BridgeClient, type DetailSize, type MadeBy, type MaterialTarget, type Project, type Quality, type ServiceId, type Shine,
} from "./core";
import type { Keys } from "./keys";
import ButtonCss from "../media/buttons.css";

export interface MaterialPageHost {
  extensionUri: vscode.Uri;
  bridge(): Promise<BridgeClient | undefined>;
  project(): Promise<Project | undefined>;
  packAndPlay(project: Project): (() => Promise<unknown>) | undefined;
  /**
   * A project's meshes now wear the new material: refreshes the Desk's copies of them, Find and the Desk, and
   * tells 3D views (REDcode's, through EDGEmat's API) to draw them again, as the part commands do.
   */
  materialsChanged(archive: string, meshes: string[]): void;
  log(line: string): void;
}

/** What the page starts with. */
export interface MaterialPageData {
  target?: { label: string; targets: MaterialTarget[] };
  service: ServiceId;
  models: Partial<Record<ServiceId, { id: string; name: string }[]>>;
  model: Partial<Record<ServiceId, string>>;
  quality: Quality;
  services: { id: ServiceId; name: string; hasKey: boolean }[];
  /** The keys are REDcode's Keys, shared by every EDGE tool (EDGEmat #18); else EDGEmat's own secret storage. */
  sharedKeys: boolean;
}

export type MaterialRequest =
  | { op: "models"; service: ServiceId }
  | { op: "generate"; service: ServiceId; model: string; prompt: string; words: string; detail: DetailSize; quality: Quality }
  | { op: "fromFile" }
  | { op: "cancel" }
  | { op: "setKey"; service: ServiceId }
  | { op: "add"; take: string; name: string; repeat: number; bumps: number; shine: Shine; metal: boolean };

export interface Take {
  take: string;
  /** The image as made, and the same made seamless, as data URIs for the page. */
  image: string;
  seamless: string;
  about: string;
  name: string;
}

const MaxTakes = 20;
const PreviewSize = 512;

export class MaterialPage {
  private panel: vscode.WebviewPanel | undefined;
  private target: MaterialPageData["target"];
  private readonly takes = new Map<string, { png: Buffer; made: MadeBy; name: string }>();
  private nextTake = 1;
  private running: AbortController | undefined;

  constructor(private readonly context: vscode.ExtensionContext, private readonly host: MaterialPageHost, private readonly keys: Keys) {}

  /** Opens the page, for the mesh materials given (from Find) or for none. */
  open(target?: MaterialPageData["target"]): void {
    this.target = target;
    const title = target ? `New Material: ${target.targets[0]?.material ?? ""}` : "New Material";
    if (this.panel) {
      this.panel.title = title;
      this.panel.reveal();
      void this.panel.webview.postMessage({ type: "target", target });
      return;
    }
    const panel = vscode.window.createWebviewPanel("edgemat.material", title, vscode.ViewColumn.Active, {
      enableScripts: true,
      retainContextWhenHidden: true,
      localResourceRoots: [vscode.Uri.joinPath(this.host.extensionUri, "dist")],
    });
    this.panel = panel;
    panel.iconPath = vscode.Uri.joinPath(this.host.extensionUri, "images", "icon.png");
    // A key set, changed or removed elsewhere (REDcode's Keys, any tool): the page's key note follows.
    const keyChange = this.keys.onDidChange(() => void this.data().then((d) => panel.webview.postMessage({ type: "keys", services: d.services, sharedKeys: d.sharedKeys })));
    panel.onDidDispose(() => {
      keyChange.dispose();
      this.running?.abort();
      if (this.panel === panel) this.panel = undefined;
    });
    panel.webview.onDidReceiveMessage(async (m: { type: string; id: number; req: MaterialRequest }) => {
      if (m.type !== "op") return;
      try {
        const result = await this.handle(m.req);
        void panel.webview.postMessage({ type: "result", id: m.id, ok: true, result });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        this.host.log(`New Material, ${m.req.op}: ${message}`);
        void panel.webview.postMessage({ type: "result", id: m.id, ok: false, error: message });
      }
    });
    void this.data().then((data) => (panel.webview.html = this.html(panel, data)));
  }

  private async data(): Promise<MaterialPageData> {
    const g = this.context.globalState;
    const services = await Promise.all((Object.keys(Services) as ServiceId[]).map(async (id) => ({ id, name: Services[id].name, hasKey: await this.keys.known(id) })));
    return {
      target: this.target,
      service: g.get<ServiceId>("edgemat.generate.service") ?? "gemini",
      models: g.get("edgemat.generate.models") ?? {},
      model: g.get("edgemat.generate.model") ?? {},
      quality: g.get<Quality>("edgemat.generate.quality") ?? "medium",
      services,
      sharedKeys: await this.keys.shared(),
    };
  }

  /** The service's key (keys.ts: the environment, REDcode's Keys, or with an older REDcode, VS Code's secret storage). */
  key(service: ServiceId, ask = true): Promise<string | undefined> {
    return this.keys.key(service, ask);
  }

  setKey(service?: ServiceId): Promise<string | undefined> {
    return this.keys.setKey(service);
  }

  private async handle(req: MaterialRequest): Promise<unknown> {
    const g = this.context.globalState;
    switch (req.op) {
      case "setKey":
        return { hasKey: !!(await this.setKey(req.service)) };
      case "cancel":
        this.running?.abort();
        return {};
      case "models": {
        const key = await this.key(req.service);
        if (!key) throw new Error(`No ${Services[req.service].name} API key. EDGEmat: Set Image Service Key adds one.`);
        const models = await listModels(req.service, { key, timeoutMs: 30_000 });
        await g.update("edgemat.generate.models", { ...g.get("edgemat.generate.models"), [req.service]: models });
        if (!models.length) throw new Error(`${Services[req.service].name} lists no image models for this key.`);
        return { models };
      }
      case "generate": {
        if (!req.prompt.trim()) throw new Error("Describe the material first.");
        const key = await this.key(req.service);
        if (!key) throw new Error(`No ${Services[req.service].name} API key. EDGEmat: Set Image Service Key adds one.`);
        let model = req.model;
        let models: { id: string; name: string }[] | undefined;
        if (!model) {
          models = await listModels(req.service, { key, timeoutMs: 30_000 });
          await g.update("edgemat.generate.models", { ...g.get("edgemat.generate.models"), [req.service]: models });
          model = models[0]?.id;
          if (!model) throw new Error(`${Services[req.service].name} lists no image models for this key.`);
        }
        await g.update("edgemat.generate.service", req.service);
        await g.update("edgemat.generate.model", { ...g.get("edgemat.generate.model"), [req.service]: model });
        await g.update("edgemat.generate.quality", req.quality);
        const running = (this.running = new AbortController());
        const started = Date.now();
        const img = await Promise.resolve(
          vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: generating with ${Services[req.service].name} (${model})...`, cancellable: true }, (_, token) => {
            token.onCancellationRequested(() => running.abort());
            return generateImage(req.service, model, req.prompt, { key, signal: running.signal, quality: req.quality });
          }),
        ).finally(() => {
            if (this.running === running) this.running = undefined;
          });
        this.host.log(`New Material: ${Services[req.service].name} ${model} made an image in ${((Date.now() - started) / 1000).toFixed(1)} s`);
        const bridge = await this.host.bridge();
        const png = bridge ? await imageAsPng(bridge, img.bytes, img.mime.includes("jpeg") ? ".jpg" : img.mime.includes("webp") ? ".webp" : ".png") : img.bytes;
        return { ...this.addTake(png, { service: Services[req.service].name, model, prompt: req.prompt, words: req.words }, req.words, `${Services[req.service].name} · ${model}`), models, model };
      }
      case "fromFile": {
        const picked = await vscode.window.showOpenDialog({ canSelectMany: false, title: "An image for the material", openLabel: "Use This Image", filters: { Images: ["png", "jpg", "jpeg", "tga", "dds", "bmp", "tif", "tiff"] } });
        const file = picked?.[0]?.fsPath;
        if (!file) return { cancelled: true };
        const bridge = await this.host.bridge();
        const bytes = fs.readFileSync(file);
        const png = bridge ? await imageAsPng(bridge, bytes, path.extname(file)) : bytes;
        const words = path.basename(file, path.extname(file)).replace(/[_-]+/g, " ");
        return this.addTake(png, { file }, words, path.basename(file));
      }
      case "add":
        return this.add(req);
    }
  }

  private addTake(png: Buffer, made: MadeBy, name: string, about: string): Take {
    const img = squareCrop(readPng(png));
    const small = resize(img, PreviewSize, PreviewSize);
    const take = `take${this.nextTake++}`;
    this.takes.set(take, { png, made, name });
    while (this.takes.size > MaxTakes) this.takes.delete(this.takes.keys().next().value!);
    const uri = (b: Buffer) => `data:image/png;base64,${b.toString("base64")}`;
    // As makeMaterial does: only the directions the image does not tile in already are blended.
    const tiles = tiling(img);
    return { take, image: uri(writePng(small)), seamless: uri(writePng(makeSeamless(small, undefined, { across: !tiles.across, down: !tiles.down }))), about, name };
  }

  private async add(req: Extract<MaterialRequest, { op: "add" }>): Promise<unknown> {
    const t = this.takes.get(req.take);
    if (!t) throw new Error("That take is gone: generate it again.");
    const bridge = await this.host.bridge();
    if (!bridge) throw new Error("EDGEmat needs the game folder and REDbridge to write the material.");
    const project = await this.host.project();
    if (!project) return { cancelled: true };
    // A material of this name made from another picture: the parts that wear it would change too, so it is asked.
    let name = req.name;
    if (materialNamed(project.archive, name, t.png) === "other") {
      const free = freeMaterialName(project.archive, name, t.png);
      const pick = await vscode.window.showWarningMessage(`${project.name} has a material named ${materialSlug(name)} already, made from another picture.`, { modal: true, detail: `Keep Both adds this one as ${free}. Replace changes every part that wears the first one.` }, "Keep Both", "Replace");
      if (!pick) return { cancelled: true };
      if (pick === "Keep Both") name = free;
    }
    const targets = this.target?.targets ?? [];
    const started = Date.now();
    const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: writing ${materialSlug(name)} into ${project.name}...` }, () =>
      makeMaterial(bridge, project.archive, { name, image: t.png, repeat: req.repeat, bumps: req.bumps, shine: req.shine, metal: req.metal, made: t.made }, targets),
    );
    this.host.log(`New Material: ${result.written.length} files into ${project.name} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    for (const f of result.written) this.host.log(`  ${f}`);
    for (const a of result.applied) this.host.log(`  ${a.mesh} › ${a.material}: ${a.mi} (${a.how})`);
    for (const o of result.others) this.host.log(`  ${o.mesh} › ${o.material}: made again, it wore ${materialSlug(name)}`);
    for (const u of result.unread) this.host.log(`  ${u} could not be read: a part of it that wears ${materialSlug(name)} keeps its old bumps`);
    const too = result.others.length ? `, and changed ${result.others.length} other part${result.others.length === 1 ? "" : "s"} that wear${result.others.length === 1 ? "s" : ""} it` : "";
    const where = result.applied.length ? ` and put on ${result.applied.length} mesh material${result.applied.length === 1 ? "" : "s"}` : "";
    const changed = [...new Set([...result.applied, ...result.others].map((a) => a.mesh))];
    if (changed.length) this.host.materialsChanged(project.archive, changed);
    const pack = this.host.packAndPlay(project);
    const actions = [...(pack ? ["Pack and Play"] : []), "Reveal in File Explorer"];
    void vscode.window.showInformationMessage(`EDGEmat: Saved ${materialSlug(name)} into ${project.name}${where}${too}.`, ...actions).then(async (pick) => {
      if (pick === "Pack and Play") await pack?.();
      else if (pick === "Reveal in File Explorer") await revealInFileExplorer(onDisk(project.archive, result.mi));
    });
    return { folder: result.folder, mi: result.mi, applied: result.applied, written: result.written.filter((f) => f.startsWith(`${result.folder}\\`)).length, project: project.name };
  }

  private html(panel: vscode.WebviewPanel, data: MaterialPageData): string {
    const w = panel.webview;
    const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
    const script = w.asWebviewUri(vscode.Uri.joinPath(this.host.extensionUri, "dist", "webview", "material.js"));
    const json = JSON.stringify(data).replace(/</g, "\\u003c");
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${w.cspSource} data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style nonce="${nonce}">${Css}${ButtonCss}</style></head>
<body><script id="data" type="application/json" nonce="${nonce}">${json}</script>
<script nonce="${nonce}" src="${script}"></script></body></html>`;
  }
}

// Theme colors only, so the page follows the REDnode HUD theme (and any other). The buttons' states are
// media/buttons.css, put after this.
const Css = `
:root { --accent: var(--vscode-textLink-foreground); --line: var(--vscode-panel-border, rgba(128,128,128,.35)); }
body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); background: var(--vscode-editor-background); padding: 12px 20px 32px; margin: 0; }
header { border-bottom: 1px solid var(--line); padding-bottom: 10px; margin-bottom: 16px; }
.crumb { text-transform: uppercase; letter-spacing: .12em; font-size: 11px; color: var(--accent); }
h1 { font-size: 1.6em; font-weight: 600; margin: 4px 0; }
h2 { font-size: 12px; text-transform: uppercase; letter-spacing: .12em; color: var(--accent); margin: 0 0 8px; border-left: 2px solid var(--accent); padding-left: 8px; }
section { margin-bottom: 22px; max-width: 980px; }
.help, .note { color: var(--vscode-descriptionForeground); font-size: 12px; margin: 6px 0; }
.target { border: 1px solid var(--accent); padding: 6px 10px; display: inline-block; }
button { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); border: 1px solid var(--vscode-button-border, var(--vscode-descriptionForeground)); border-radius: 2px; padding: 3px 10px; cursor: pointer; font: inherit; }
button.main { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border-color: var(--vscode-button-background); }
textarea, input[type=text], input[type=number], select { background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, var(--line)); padding: 4px 6px; font: inherit; box-sizing: border-box; }
select { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border-color: var(--vscode-dropdown-border, var(--line)); }
textarea { width: 100%; resize: vertical; }
.row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 8px 0; }
.row label { display: inline-flex; gap: 6px; align-items: center; }
.tabs { display: flex; gap: 0; margin-bottom: 10px; }
.tabs button { border-radius: 0; }
details summary { cursor: pointer; color: var(--vscode-descriptionForeground); font-size: 12px; }
.status { min-height: 1.4em; color: var(--accent); }
.status.error { color: var(--vscode-errorForeground); }
.takes { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 10px; }
.take { border: 1px solid var(--line); padding: 4px; cursor: pointer; background: none; text-align: left; color: inherit; }
.take img { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; }
.take span { display: block; font-size: 11px; color: var(--vscode-descriptionForeground); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 3px; }
.take.on { border-color: var(--accent); outline: 1px solid var(--accent); }
.chosen { display: grid; grid-template-columns: minmax(220px, 420px) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 760px) { .chosen { grid-template-columns: minmax(0, 1fr); } .tiled { width: 100%; max-width: 420px; } }
.tiled { aspect-ratio: 1; border: 1px solid var(--line); background-size: 33.333% 33.333%; background-repeat: repeat; image-rendering: auto; }
dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; margin: 0; align-items: center; }
dt { color: var(--vscode-descriptionForeground); }
dd { margin: 0; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.done { border-left: 2px solid var(--accent); padding-left: 10px; }
code { font-family: var(--vscode-editor-font-family); font-size: .92em; color: var(--vscode-textPreformat-foreground); }
`;

// The Project view: what the open REDcode project holds for EDGEmat, in groups (Meshes, Setups, Materials,
// Mask sets), the convention EDGEwave's and EDGEdirector's Project views set. The project's whole tree is
// REDcode's; this lists only EDGEmat's kinds. A mesh opens on the Desk, a setup in the setup editor, a
// material as a file; a mask set is read through a setup. Every row: Reveal in File Explorer and Copy Path.

import * as path from "node:path";
import * as vscode from "vscode";
import { Folding } from "./folding";
import { filterMatches, filterWords, projectAt, projectMaterialFiles, ProjectFileKinds, type ProjectFile, type ProjectFileKind } from "./core";

/** The part of REDcode's API (version 1, docs/api.md there) the view reads. */
interface REDcodeProjectApi {
  readonly apiVersion: 1;
  project?(): { name: string; dir: string; archive: string } | undefined;
  onDidChangeProject?: vscode.Event<{ name: string; dir: string; archive: string } | undefined>;
}

type Where = { name: string; dir: string; archive: string };
type Node = { kind: "group"; group: ProjectFileKind; files: ProjectFile[]; of?: number } | (ProjectFile & { node: "file" }) | { kind: "message"; text: string };

const REDcodeId = "edgemodders.redcode-cyberpunk";
const Pattern = "source/archive/**/*.{mesh,mlsetup,mi,mlmask}";

const Icons: Record<ProjectFileKind, string> = { mesh: "symbol-misc", setup: "layers", material: "symbol-color", mask: "mirror" };

export class ProjectView implements vscode.TreeDataProvider<Node> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private redcodeProject: Where | undefined;
  private watcher: vscode.FileSystemWatcher | undefined;
  private timer: NodeJS.Timeout | undefined;
  /** The Filter (the funnel): the files whose name or folder holds every typed word. */
  private filterText = "";

  constructor(private readonly context: vscode.ExtensionContext) {
    context.subscriptions.push(this.changed, { dispose: () => this.watcher?.dispose() });
    context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => this.follow()));
    this.follow();
    // REDcode finds its project while it activates: read it once, then follow its changes.
    const ext = vscode.extensions.getExtension<REDcodeProjectApi>(REDcodeId);
    ext?.activate().then(
      (api) => {
        if (api?.apiVersion !== 1) return;
        this.redcodeProject = api.project?.();
        this.follow();
        if (api.onDidChangeProject) context.subscriptions.push(api.onDidChangeProject((p) => ((this.redcodeProject = p), this.follow())));
      },
      () => undefined,
    );
  }

  /** The open project: REDcode's, else a folder open in the window that is a WolvenKit project. */
  where(): Where | undefined {
    if (this.redcodeProject) return this.redcodeProject;
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      const p = projectAt(f.uri.fsPath);
      if (p) return p;
    }
    return undefined;
  }

  /** Watches the open project's files and redraws. */
  private follow(): void {
    this.watcher?.dispose();
    this.watcher = undefined;
    const w = this.where();
    if (w) {
      this.watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(w.dir, Pattern));
      const soon = () => this.soon();
      this.watcher.onDidCreate(soon);
      this.watcher.onDidDelete(soon);
    }
    this.refresh();
  }

  private soon(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 300);
  }

  refresh(): void {
    this.changed.fire();
  }

  get filter(): string {
    return this.filterText;
  }

  /** Sets the Filter; empty clears it. */
  setFilter(text: string): void {
    this.filterText = text.trim();
    if (!this.filterText) this.folding.filterCleared();
    this.changed.fire();
  }

  /** The view's header while the Filter is on, in a word. */
  header(): string | undefined {
    return this.filterText ? "filtered" : undefined;
  }

  /** The line above the rows while the Filter is on. */
  stateLine(): string | undefined {
    return this.filterText ? `Filter: "${this.filterText}"` : undefined;
  }

  getChildren(node?: Node): Node[] {
    if (node) return "kind" in node && node.kind === "group" ? node.files.map((f) => ({ ...f, node: "file" as const })) : [];
    const w = this.where();
    const files = w ? projectMaterialFiles(w.archive) : [];
    void vscode.commands.executeCommand("setContext", "edgemat.project", !w ? "none" : files.length ? "files" : "empty");
    const words = filterWords(this.filterText);
    const shown = files.filter((f) => filterMatches(words, path.basename(f.file), f.rel));
    // Emptied by the Filter: say so, not the welcome text that the project has nothing.
    if (files.length && !shown.length) return [{ kind: "message", text: `The filter "${this.filterText}" hides all ${files.length} files. Clear the Filter to see them.` }];
    // An empty group is left out; with nothing at all, the welcome text says why.
    return ProjectFileKinds.map((k) => ({ kind: "group" as const, group: k.kind, files: shown.filter((f) => f.kind === k.kind), ...(words.length ? { of: files.filter((f) => f.kind === k.kind).length } : {}) })).filter((g) => g.files.length);
  }

  /** Which groups the modder folded, given back after a filter hid them (folding.ts). A filter opens the groups it found files in. */
  readonly folding = new Folding<Node>((n) => ("kind" in n && n.kind === "group" ? `group:${n.group}` : undefined), { on: () => !!this.filterText, inside: () => true });

  getTreeItem(n: Node): vscode.TreeItem {
    return this.folding.apply(n, this.lineOf(n));
  }

  private lineOf(n: Node): vscode.TreeItem {
    if ("kind" in n && n.kind === "message") {
      const item = new vscode.TreeItem(n.text, vscode.TreeItemCollapsibleState.None);
      item.iconPath = new vscode.ThemeIcon("filter");
      return item;
    }
    if ("kind" in n && n.kind === "group") {
      const item = new vscode.TreeItem(ProjectFileKinds.find((k) => k.kind === n.group)!.group, vscode.TreeItemCollapsibleState.Expanded);
      // An id of the filter's own, or VS Code keeps the group as it was before the filter (as in Game Materials).
      item.id = `${this.filterText ? `filter:${this.filterText}:` : ""}group:${n.group}`;
      item.description = n.of !== undefined ? `${n.files.length} of ${n.of}` : `${n.files.length}`;
      item.iconPath = new vscode.ThemeIcon(Icons[n.group]);
      item.tooltip = this.where() ? `In ${this.where()!.name}: source\\archive` : undefined;
      return item;
    }
    const f = n;
    const item = new vscode.TreeItem(path.basename(f.file), vscode.TreeItemCollapsibleState.None);
    item.id = `file:${f.file.toLowerCase()}`;
    item.resourceUri = vscode.Uri.file(f.file);
    item.description = path.win32.dirname(f.rel) === "." ? "" : path.win32.dirname(f.rel);
    item.iconPath = new vscode.ThemeIcon(Icons[f.kind]);
    item.contextValue = `edgemat.projectFile ${f.kind}`;
    const uri = vscode.Uri.file(f.file);
    if (f.kind === "mesh") {
      item.tooltip = `${f.rel}\nClick: Open in EDGEmat (on the Desk, with its looks and materials)`;
      item.command = { command: "edgemat.openMesh", title: "Open in EDGEmat", arguments: [uri] };
    } else if (f.kind === "setup") {
      item.tooltip = `${f.rel}\nClick: open in the setup editor`;
      item.command = { command: "edgemat.openMaterial", title: "Open in the Setup Editor", arguments: [uri] };
    } else if (f.kind === "material") {
      item.tooltip = `${f.rel}\nClick: open the file. A mesh's materials change from the Desk (Open in EDGEmat on its mesh)`;
      item.command = { command: "vscode.open", title: "Open", arguments: [uri] };
    } else {
      item.tooltip = `${f.rel}\nA mask set says where each layer of a setup shows. It is read through a setup: open the setup, or the mesh whose material names it, to see it on the setup editor's map`;
    }
    return item;
  }

  /** The file a row stands for, from a command's argument. */
  static fileOf(node: unknown): string | undefined {
    const n = node as { node?: string; file?: unknown } | undefined;
    return n?.node === "file" && typeof n.file === "string" ? n.file : undefined;
  }
}

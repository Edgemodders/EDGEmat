// The Looks editor's page script, in the webview: a mesh's looks at the left, the chosen look's parts at the
// right. Each change goes to the extension, which writes it and sends the page back. Bundled by esbuild.

import "./buttons";
import type { LookInfo, MeshMaterial, Submesh } from "../core/looks";

export interface LooksPageData {
  title: string;
  path: string;
  /** Where changes go, in words: the Desk entry or the project. */
  where: string;
  selected?: string;
  /** changed: not as in the game (or not in the game at all); worn: how many of the game's items wear it, once known. */
  looks: (LookInfo & { changed: boolean; worn?: number })[];
  materials: MeshMaterial[];
  submeshes: Submesh[];
  /** What Undo would take back; undefined when nothing. */
  undo?: string;
}

/** What the page asks the extension for. `part`: every submesh of the look wearing that material; `submeshes`: those alone. */
export type LooksRequest =
  | { type: "ready" | "undo" | "view3d" | "add" | "rename" | "remove" }
  | { type: "select"; look: string }
  | { type: "copy"; text: string }
  | { type: "wear"; part?: string; submeshes?: number[]; material: string }
  | { type: "hide"; part?: string; submeshes?: number[] }
  | { type: "change"; part: string };

declare function acquireVsCodeApi(): { postMessage(m: unknown): void };
const vscode = acquireVsCodeApi();
const send = (m: LooksRequest) => vscode.postMessage(m);

const el = (tag: string, attrs: Record<string, string> = {}, ...children: (Node | string | undefined | false)[]): HTMLElement => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k === "class" ? (e.className = v) : e.setAttribute(k, v);
  e.append(...children.filter((c): c is Node | string => !!c));
  return e;
};
const button = (label: string, title: string, m: LooksRequest, cls = "") => {
  const b = el("button", { type: "button", title, ...(cls ? { class: cls } : {}) }, label);
  b.onclick = () => send(m);
  return b;
};

/** Which parts have their submeshes shown, kept as the page is drawn again: by look and material. */
const opened = new Set<string>();

function header(title: string, path: string | undefined, where: string, undo?: string, ready = true): HTMLElement {
  const back = button("Undo", undo ? `Take back: ${undo}` : "Nothing to undo", { type: "undo" });
  if (!undo) back.setAttribute("disabled", "");
  return el("header", {}, el("div", { class: "crumb" }, "Looks"),
    el("div", { class: "title-row" }, el("h1", {}, title), ready && back, ready && button("View in 3D", "The chosen look in REDcode's 3D view. After a look changed, press it again to see the change", { type: "view3d" }, "main")),
    path ? el("div", { class: "path" }, el("code", {}, path), button("Copy path", "Copy the mesh's game path", { type: "copy", text: path }, "small")) : "",
    el("div", { class: "note" }, where));
}

const distances = (s: Submesh | undefined) => (!s?.lods.length ? "" : s.lods.map((l) => (l === 1 ? "close up" : `far, step ${l}`)).join(", "));

function materialPick(data: LooksPageData, wears: string, label: string, pick: (material: string) => void): HTMLElement {
  const select = el("select", { title: label, "aria-label": label }) as HTMLSelectElement;
  for (const m of data.materials) {
    const o = new Option(`${m.plain} (${m.name})`, m.name);
    o.selected = m.name === wears;
    select.append(o);
  }
  select.onchange = () => pick(select.value);
  return select;
}

function partBox(data: LooksPageData, look: LooksPageData["looks"][number], part: LookInfo["parts"][number]): HTMLElement {
  const m = data.materials.find((x) => x.name === part.material);
  const name = part.material;
  const also = part.sharedWith.length ? `Also worn in ${part.sharedWith.join(", ")}` : "Worn in this look only";
  const change = button("Change...", part.sharedWith.length ? "A game surface, a game material, its layers... First asks: in this look only, or in every look that wears it" : "A game surface, a game material, its layers...", { type: "change", part: name });
  const hide = button("Hide", "Not drawn in this look, the way the game's own meshes hide parts", { type: "hide", part: name });
  const key = `${look.name}|${name}`;
  const subs = el("details", {}, el("summary", {}, `${part.submeshes.length} submesh${part.submeshes.length === 1 ? "" : "es"}`),
    el("div", { class: "subs" }, ...part.submeshes.flatMap((i) => {
      const s = data.submeshes[i];
      return [
        el("span", { class: "num" }, String(i)), el("span", {}, distances(s)), el("span", { class: "num" }, s?.triangles ? `${s.triangles.toLocaleString("en-US")} triangles` : ""),
        materialPick(data, name, `The material submesh ${i} wears in ${look.name}`, (material) => send({ type: "wear", submeshes: [i], material })),
      ];
    }))) as HTMLDetailsElement;
  // Hidden submeshes may come from several parts, so they are shown again one at a time.
  subs.open = opened.has(key);
  subs.ontoggle = () => (subs.open ? opened.add(key) : opened.delete(key));
  return el("div", { class: `part${part.hidden ? " hidden" : ""}` },
    el("div", { class: "head" },
      el("div", {}, el("div", { class: "wears" }, m?.plain ?? "no material of that name"), el("div", { class: "name" }, name)),
      el("div", { class: "row" }, !part.hidden && change, !part.hidden && hide)),
    !part.hidden && el("div", { class: "also" }, also),
    !part.hidden && el("div", { class: "row" }, el("span", { class: "note" }, "Wears"), materialPick(data, name, `The material this part wears in ${look.name}`, (material) => send({ type: "wear", part: name, material }))),
    subs);
}

function show(data: LooksPageData): void {
  const y = window.scrollY;
  const looks = el("div", { class: "looks" }, ...data.looks.map((l) => {
    const worn = l.worn ? `worn by ${l.worn} item${l.worn === 1 ? "" : "s"}` : "";
    const about = [l.game ? (l.changed ? "changed" : "") : "yours", worn].filter(Boolean).join(" · ");
    const b = button("", `Show ${l.name}`, { type: "select", look: l.name }, l.name === data.selected ? "on" : "");
    b.append(el("span", { class: "name" }, l.name), about ? el("span", { class: "about" }, about) : "");
    return b;
  }));
  const look = data.looks.find((l) => l.name === data.selected);
  const side = el("div", {}, el("h2", {}, `Looks (${data.looks.length})`), looks,
    el("div", { class: "row" },
      look && button("New Look...", `A copy of ${look.name} to change`, { type: "add" }),
      look && !look.game && button("Rename...", "Give this look another name", { type: "rename" }),
      look && !look.game && data.looks.length > 1 && button("Remove", "Take this look off the mesh, with the materials made for it alone", { type: "remove" })));
  let main = el("div", { class: "note" }, "This mesh has no looks.");
  if (look) {
    const about = look.game
      ? `The game's own look.${look.worn ? " The items that wear it show your changes." : " What shows it in the game shows your changes."}`
      : "Your look. It shows in the game where something names it: an object placed with it, or an item made for it.";
    const drawn = look.parts.filter((p) => !p.hidden), hidden = look.parts.filter((p) => p.hidden);
    main = el("div", {}, el("h2", {}, look.name), el("div", { class: "note" }, about), ...drawn.map((p) => partBox(data, look, p)), hidden.length > 0 && el("div", { class: "note" }, "Not drawn in this look. To show a submesh again, open the list and pick its material:"), ...hidden.map((p) => partBox(data, look, p)));
  }
  document.body.replaceChildren(header(data.title, data.path, data.where, data.undo), el("div", { class: "layout" }, side, main));
  window.scrollTo(0, y);
}

const loading = JSON.parse(document.getElementById("data")!.textContent!) as { title: string; where: string };
document.body.append(header(loading.title, undefined, loading.where, undefined, false), el("div", { class: "note" }, "Reading the mesh's looks..."));
window.addEventListener("message", (e: MessageEvent<{ type: "data"; data: LooksPageData } | { type: "error"; message: string }>) => {
  if (e.data.type === "data") show(e.data.data);
  else document.body.replaceChildren(header(loading.title, undefined, loading.where, undefined, false), el("div", { class: "note error" }, e.data.message));
});
send({ type: "ready" });

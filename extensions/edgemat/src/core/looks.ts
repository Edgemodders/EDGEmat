// A mesh's looks (design, "The Looks editor"). The game calls a look an appearance: for each submesh (render
// chunk), the name of one of the mesh's material entries. The distant versions (LODs) are submeshes of their
// own, so a part as a modder sees it, "the body", is every submesh of a look that wears one material, near and
// far; the functions here change parts that way, or single submeshes when they are named. Changes go into the
// mesh in a project (or a Desk entry's copy), never the game's file. A material entry is shared by every look
// that names it: ownMaterial gives one look a copy of its own to change.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { meshMaterials, namedMaterials } from "./find";
import { jsonValue, type Library } from "./library";
import { addExternal, appearanceName, cname, deskPartFolder, externalOf, materialFileJson, partFolder, partsOf, slug, type Part } from "./parts";
import { localMaterial, onDisk, readJson, writeJson } from "./project";

type Json = Record<string, any>;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The game's own material for a submesh that is not drawn (a cut-out with nothing left in it): its meshes hide parts with it. */
export const HiddenMaterial = "base\\environment\\decoration\\electronics\\devices\\universal_device_marker\\chunk_invisible.mi";
/** Whether an .mi is one the game hides parts with (Phantom Liberty's vehicles have one of their own). */
const isHidden = (mi?: string) => !!mi && /\\(chunk|mat)_invisible\.mi$/i.test(mi);

export interface Submesh {
  index: number;
  /** The distances it is drawn at: 1 is closest. Empty when the mesh does not say. */
  lods: number[];
  triangles: number;
}

/** The submeshes of a look that wear one material. */
export interface LookPart {
  material: string;
  submeshes: number[];
  /** The other looks that wear the same material entry: changing it changes them too. */
  sharedWith: string[];
  hidden: boolean;
}

export interface LookInfo {
  name: string;
  /** In the game's own mesh at this path; false for one added in the project or on the Desk. */
  game: boolean;
  parts: LookPart[];
}

export interface MeshMaterial {
  name: string;
  /** What it wears in plain words: a surface and color, its setup's name, a game material. */
  plain: string;
  mi?: string;
  /** Its setup, when it is layered, with the mask set it names. */
  setup?: string;
  mask?: string;
  hidden: boolean;
  /** The looks that use it. */
  looks: string[];
  /** In the game's own mesh at this path. */
  game: boolean;
  /** EDGEfab's own .mi for the part, when EDGEfab made the prop. */
  model?: string;
}

export interface MeshLooks {
  mesh: string;
  submeshes: Submesh[];
  looks: LookInfo[];
  materials: MeshMaterial[];
}

export interface LookResult {
  /** Files written, relative to source\archive. */
  written: string[];
  /** Files deleted with a look that alone used them. */
  deleted?: string[];
  /** The look changed or added. */
  look?: string;
  /** The material entry made or worn. */
  material?: string;
  notes: string[];
}

const chunksOf = (a: Json): string[] => ((a.Data ?? a).chunkMaterials ?? []).map((c: Json) => String(jsonValue(c)));
const entryName = (e: Json) => String(jsonValue(e.name));
const isLocal = (e: Json) => Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
const entriesOf = (root: Json): Json[] => (root.materialEntries ??= []);

function submeshesOf(root: Json, count: number): Submesh[] {
  const header = root.renderResourceBlob?.Data?.header ?? root.renderResourceBlob?.header;
  const infos: Json[] = header?.renderChunkInfos ?? [];
  return Array.from({ length: Math.max(count, infos.length) }, (_, index) => {
    const mask = Number(infos[index]?.lodMask ?? 0);
    return { index, lods: [0, 1, 2, 3, 4, 5, 6, 7].filter((b) => mask & (1 << b)).map((b) => b + 1), triangles: Math.round(Number(infos[index]?.numIndices ?? 0) / 3) };
  });
}

function lookNamed(root: Json, mesh: string, name: string): Json {
  const apps: Json[] = root.appearances ?? [];
  const found = apps.find((a) => same(appearanceName(a), name));
  if (!found) throw new Error(`${mesh} has no look ${name}. It has: ${apps.map(appearanceName).join(", ") || "none"}.`);
  return found;
}

/** A new look's name as the game takes it: letters, digits and _. */
function checkName(root: Json, name: string): string {
  const n = name.trim();
  if (!/^[a-z0-9_]+$/i.test(n)) throw new Error(`"${name}" is not a look's name: use letters, digits and _ only.`);
  if ((root.appearances ?? []).some((a: Json) => same(appearanceName(a), n))) throw new Error(`The mesh has a look ${n} already: pick another name.`);
  return n;
}

/** The game's own mesh at this path, undefined when the game has none (a prop EDGEfab made). */
async function gameRoot(bridge: BridgeClient, mesh: string): Promise<Json | undefined> {
  try {
    return (await readJson(bridge, undefined, mesh)).json.Data.RootChunk;
  } catch {
    return undefined;
  }
}

/** What a material wears in a few words, better than a file name where the files say more. */
function plainOf(p: Part, use?: { multilayered: boolean; setup?: string; instances: string[]; base: string }): string {
  if (p.wears.kind === "surface" || p.wears.kind === "model") return p.wears.plain;
  if (p.wears.kind === "layers") return (p.wears.layers?.length ?? 0) > 3 ? `${p.wears.plain.replace(/, with .*$/, "")}, with ${p.wears.layers!.length} layers over it` : p.wears.plain;
  const stem = (f: string) => path.win32.basename(f).replace(/\.[a-z]+$/i, "").replace(/_/g, " ");
  if (use?.multilayered && use.setup) return `layers: ${stem(use.setup).replace(/^ml /, "")}`;
  return p.wears.plain;
}

/** A mesh's looks, the parts of each, and the materials they can wear. */
export async function readLooks(bridge: BridgeClient, lib: Library | undefined, archive: string, mesh: string): Promise<MeshLooks> {
  const { json, fromProject } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const apps: Json[] = root.appearances ?? [];
  const own = fromProject ? await gameRoot(bridge, mesh) : root;
  const gameLooks = new Set<string>((own?.appearances ?? []).map((a: Json) => appearanceName(a).toLowerCase()));
  const gameEntries = new Set<string>((own?.materialEntries ?? []).map((e: Json) => entryName(e).toLowerCase()));
  const { parts } = await partsOf(bridge, lib, archive, mesh);
  const uses = new Map((await meshMaterials(bridge, mesh, undefined, archive)).flatMap((l) => l.materials).map((u) => [u.name.toLowerCase(), u]));
  const materials = parts.map((p): MeshMaterial => {
    const use = uses.get(p.name.toLowerCase());
    const hidden = isHidden(p.wears.mi) || !!use?.instances.some(isHidden);
    return {
      name: p.name, plain: hidden ? "hidden: not drawn" : plainOf(p, use), mi: p.wears.mi, hidden, looks: p.appearances, game: gameEntries.has(p.name.toLowerCase()),
      ...(use?.multilayered && use.setup ? { setup: use.setup, mask: use.mask } : {}), ...(p.model ? { model: p.model } : {}),
    };
  });
  const looks = apps.map((a): LookInfo => {
    const name = appearanceName(a);
    const byMaterial = new Map<string, number[]>();
    chunksOf(a).forEach((m, i) => byMaterial.set(m, [...(byMaterial.get(m) ?? []), i]));
    return {
      name,
      game: gameLooks.has(name.toLowerCase()),
      parts: [...byMaterial].map(([material, submeshes]) => {
        const m = materials.find((x) => same(x.name, material));
        return { material, submeshes, sharedWith: (m?.looks ?? []).filter((l) => !same(l, name)), hidden: !!m?.hidden };
      }),
    };
  });
  return { mesh, submeshes: submeshesOf(root, Math.max(0, ...apps.map((a) => chunksOf(a).length))), looks, materials };
}

/** The looks of a mesh copy that differ from the game's: added ones, and ones whose submeshes wear other materials. */
export async function changedLooks(bridge: BridgeClient, archive: string, mesh: string): Promise<string[]> {
  const own = await gameRoot(bridge, mesh);
  const was = new Map<string, string>((own?.appearances ?? []).map((a: Json) => [appearanceName(a).toLowerCase(), chunksOf(a).join("|").toLowerCase()]));
  const root = (await readJson(bridge, archive, mesh)).json.Data.RootChunk;
  return (root.appearances ?? []).filter((a: Json) => was.get(appearanceName(a).toLowerCase()) !== chunksOf(a).join("|").toLowerCase()).map(appearanceName);
}

/** Adds a look: a copy of `from` (the mesh's first when not given), on the same materials until a part changes. */
export async function addLook(bridge: BridgeClient, archive: string, mesh: string, name: string, from?: string): Promise<LookResult> {
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const n = checkName(root, name);
  const apps: Json[] = (root.appearances ??= []);
  const source = from ? lookNamed(root, mesh, from) : apps[0];
  if (!source) throw new Error(`${mesh} has no look to copy.`);
  const data = { ...JSON.parse(JSON.stringify(source.Data ?? source)), name: cname(n) };
  apps.push(source.Data ? { HandleId: nextHandle(root), Data: data } : data);
  await writeJson(bridge, archive, mesh, json);
  return { written: [mesh], look: n, notes: [`${n} is a copy of ${appearanceName(source)}: the same materials until a part is changed.`] };
}

/** The next free HandleId of a mesh's JSON, as WolvenKit numbers them. */
function nextHandle(root: Json): string {
  let most = -1;
  JSON.stringify(root, (k, v) => (k === "HandleId" && Number(v) > most ? ((most = Number(v)), v) : v));
  return String(most + 1);
}

/** Whether the game's own mesh at this path has the look: the game's items name it, so it is not renamed or removed. */
async function refuseGameLook(bridge: BridgeClient, mesh: string, look: string, what: string): Promise<void> {
  const own = await gameRoot(bridge, mesh);
  if ((own?.appearances ?? []).some((a: Json) => same(appearanceName(a), look))) {
    throw new Error(`${look} is one of the game's own looks of this mesh, and what wears it finds it by that name, so it is not ${what}. Add a look of your own instead.`);
  }
}

/** Renames a look the game does not have. */
export async function renameLook(bridge: BridgeClient, archive: string, mesh: string, look: string, name: string): Promise<LookResult> {
  await refuseGameLook(bridge, mesh, look, "renamed");
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const a = lookNamed(root, mesh, look);
  const n = same(look, name.trim()) && /^[a-z0-9_]+$/i.test(name.trim()) ? name.trim() : checkName(root, name);
  (a.Data ?? a).name = cname(n);
  await writeJson(bridge, archive, mesh, json);
  return { written: [mesh], look: n, notes: [`What shows ${look} by name (an item, a placed object) must name ${n} now.`] };
}

/**
 * Removes a look the game does not have, with the materials EDGEmat made for it alone (ownMaterial, layerPart)
 * and their files. The mesh's last look stays.
 */
export async function removeLook(bridge: BridgeClient, archive: string, mesh: string, look: string): Promise<LookResult> {
  await refuseGameLook(bridge, mesh, look, "removed");
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const a = lookNamed(root, mesh, look);
  const apps: Json[] = root.appearances;
  if (apps.length < 2) throw new Error(`${look} is the mesh's only look, so it stays.`);
  const worn = new Set(chunksOf(a).map((m) => m.toLowerCase()));
  apps.splice(apps.indexOf(a), 1);
  const still = new Set(apps.flatMap(chunksOf).map((m) => m.toLowerCase()));
  const own = await gameRoot(bridge, mesh);
  const gameEntries = new Set((own?.materialEntries ?? []).map((e: Json) => entryName(e).toLowerCase()));
  // Only entries with the look's name in theirs: made for it (layeredEntryName), not a prop's own part.
  const gone = entriesOf(root).filter((e) => {
    const n = entryName(e).toLowerCase();
    return worn.has(n) && !still.has(n) && !gameEntries.has(n) && n.endsWith(`_${slug(look)}`);
  });
  const folders = [deskPartFolder(mesh), partFolder(mesh)].map((f) => f.toLowerCase());
  const deleted: string[] = [];
  for (const e of gone) {
    // The entry's line goes; the list it points into keeps its place, so every other entry's index holds.
    const mi = isLocal(e) ? undefined : externalOf(root, e.index);
    root.materialEntries.splice(root.materialEntries.indexOf(e), 1);
    if (!mi || !folders.includes(path.win32.dirname(mi).toLowerCase())) continue;
    const named = (x: Json) => !isLocal(x) && same(externalOf(root, x.index) ?? "", mi);
    if (root.materialEntries.some(named)) continue;
    for (const ext of [".mi", ".mlsetup", ".mlmask"]) {
      const f = mi.replace(/\.mi$/i, ext);
      if (!fs.existsSync(onDisk(archive, f))) continue;
      fs.rmSync(onDisk(archive, f), { force: true });
      deleted.push(f);
    }
  }
  await writeJson(bridge, archive, mesh, json);
  return { written: [mesh], deleted, look, notes: gone.length ? [`Its own material${gone.length === 1 ? "" : "s"} went with it: ${gone.map(entryName).join(", ")}.`] : [] };
}

/** Which submeshes of a look a change is for: those wearing `part` (near and far), or the ones named. */
export interface PartOfLook {
  look: string;
  part?: string;
  submeshes?: number[];
}

function chosenChunks(root: Json, mesh: string, at: PartOfLook): { look: Json; chunks: Json[]; picked: number[]; part: string } {
  const look = lookNamed(root, mesh, at.look);
  const chunks: Json[] = (look.Data ?? look).chunkMaterials ?? [];
  const worn = chunksOf(look);
  const picked = at.submeshes?.length ? [...new Set(at.submeshes)] : worn.flatMap((m, i) => (at.part && same(m, at.part) ? [i] : []));
  const bad = picked.filter((i) => !Number.isInteger(i) || i < 0 || i >= chunks.length);
  if (bad.length) throw new Error(`${at.look} has submeshes 0 to ${chunks.length - 1}, not ${bad.join(", ")}.`);
  if (!picked.length) throw new Error(at.part ? `${at.look} does not wear ${at.part}. It wears: ${[...new Set(worn)].join(", ")}.` : "Name the part (the material it wears) or its submeshes.");
  return { look, chunks, picked, part: worn[picked[0]] };
}

/** Puts one of the mesh's own materials on a part of a look. The other looks stay. */
export async function setLookMaterial(bridge: BridgeClient, archive: string, mesh: string, at: PartOfLook, material: string): Promise<LookResult> {
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const entry = entriesOf(root).find((e) => same(entryName(e), material));
  if (!entry) throw new Error(`${mesh} has no material ${material}. It has: ${entriesOf(root).map(entryName).join(", ")}.`);
  const { look, chunks, picked } = chosenChunks(root, mesh, at);
  for (const i of picked) chunks[i] = cname(entryName(entry));
  await writeJson(bridge, archive, mesh, json);
  return { written: [mesh], look: appearanceName(look), material: entryName(entry), notes: [] };
}

/**
 * Hides a part of a look, the way the game's meshes do: its submeshes wear the game's invisible material
 * (one the mesh has, else a new entry `edgemat_hidden`).
 */
export async function hidePart(bridge: BridgeClient, archive: string, mesh: string, at: PartOfLook): Promise<LookResult> {
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const wears = (e: Json) => String((isLocal(e) ? jsonValue(localMaterial(root, e.index)?.baseMaterial) : externalOf(root, e.index)) ?? "");
  let entry = entriesOf(root).find((e) => isHidden(wears(e)));
  if (!entry) entry = addExternal(root, freeName(root, "edgemat_hidden"), HiddenMaterial);
  const { look, chunks, picked } = chosenChunks(root, mesh, at);
  for (const i of picked) chunks[i] = cname(entryName(entry));
  await writeJson(bridge, archive, mesh, json);
  return { written: [mesh], look: appearanceName(look), material: entryName(entry), notes: [] };
}

function freeName(root: Json, name: string): string {
  const taken = new Set(entriesOf(root).map((e) => entryName(e).toLowerCase()));
  let n = name;
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${name}_${i}`;
  return n;
}

/**
 * Gives a look its own copy of the material a part wears, so a change to it stays in this look: a new material
 * entry `<part>_<look>` that looks the same. The mesh's own material (a local instance, as the game's meshes
 * have) is written out as an .mi in `folder`, a layered one with a copy of its setup; a plain .mi the mesh only
 * names is named again. Nothing is made when no other look uses the material: `material` is then the part's own.
 */
export async function ownMaterial(bridge: BridgeClient, archive: string, mesh: string, at: PartOfLook, folder = partFolder(mesh)): Promise<LookResult> {
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const { look, chunks, picked, part } = chosenChunks(root, mesh, at);
  const name = appearanceName(look);
  const worn = chunksOf(look);
  if (picked.some((i) => !same(worn[i], part))) throw new Error(`Those submeshes wear more than one material (${[...new Set(picked.map((i) => worn[i]))].join(", ")}): take one part at a time.`);
  const entry = entriesOf(root).find((e) => same(entryName(e), part));
  if (!entry) throw new Error(`${mesh} has no material ${part}, though ${name} names it.`);
  const all = worn.every((m, i) => !same(m, part) || picked.includes(i));
  const others = (root.appearances as Json[]).filter((a) => a !== look && chunksOf(a).some((m) => same(m, part)));
  if (!others.length && all) return { written: [], look: name, material: entryName(entry), notes: [`${entryName(entry)} is used by this look alone already.`] };

  const copy = freeName(root, `${entryName(entry)}_${slug(name)}`);
  const base = `${folder}\\${slug(copy)}`;
  const written: string[] = [];
  const use = (await namedMaterials(bridge, mesh, [entryName(entry)], archive))[0];
  const setup = use?.multilayered ? use.setup : undefined;
  let mi = "", content: Json | undefined;
  if (isLocal(entry)) {
    content = localMaterial(root, entry.index);
    if (!content) throw new Error(`${mesh}: the material ${part} has no local instance to copy.`);
  } else {
    mi = externalOf(root, entry.index) ?? "";
    if (!mi) throw new Error(`${mesh}: the material ${part} names no file to copy.`);
    const inMesh = fs.existsSync(onDisk(archive, mi)) ? undefined : (json.Data.EmbeddedFiles ?? []).find((f: Json) => same(String(jsonValue(f.FileName) ?? ""), mi));
    content = inMesh?.Content ?? (setup ? (await readJson(bridge, archive, mi)).json.Data.RootChunk : undefined);
  }
  if (content) {
    content = JSON.parse(JSON.stringify(content)) as Json;
    if (setup) {
      // Its layers too: on a setup they share, an edit to one look's layers would change the others.
      await writeJson(bridge, archive, `${base}.mlsetup`, (await readJson(bridge, archive, setup)).json);
      written.push(`${base}.mlsetup`);
      const own = { $type: "rRef:Multilayer_Setup", MultilayerSetup: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: `${base}.mlsetup` }, Flags: "Default" } };
      content.values = [...(content.values ?? []).filter((v: Json) => !v.MultilayerSetup), own];
    }
    mi = `${base}.mi`;
    await writeJson(bridge, archive, mi, materialFileJson(content));
    written.push(mi);
  }
  addExternal(root, copy, mi);
  for (const i of picked) chunks[i] = cname(copy);
  await writeJson(bridge, archive, mesh, json);
  return { written: [...written, mesh], look: name, material: copy, notes: [`${copy} is ${name}'s own copy of ${entryName(entry)}; ${others.length ? `${others.map(appearanceName).join(", ")} keep${others.length === 1 ? "s" : ""}` : "the other submeshes keep"} ${entryName(entry)}.`] };
}

/** A file's content before a change, to put back. */
interface Before {
  file: string;
  bytes?: Buffer;
}

/** A change that can be taken back, as long as nothing else changed the same files since. */
export interface LookChange<T extends LookResult = LookResult> {
  result: T;
  /** Puts the files back. False, and nothing done, when one of them changed since. */
  undo: () => boolean;
}

/**
 * Runs one change to a mesh's looks so that it can be undone: the mesh, and the small material files in
 * EDGEmat's folders for it, are kept as they were and put back by `undo`.
 */
export async function undoable<T extends LookResult>(archive: string, mesh: string, change: () => Promise<T>): Promise<LookChange<T>> {
  const watched = () => {
    const files = [onDisk(archive, mesh)];
    for (const f of [deskPartFolder(mesh), partFolder(mesh)]) {
      const d = onDisk(archive, f);
      if (fs.existsSync(d)) for (const n of fs.readdirSync(d)) if (/\.(mi|mlsetup|mlmask)$/i.test(n)) files.push(path.join(d, n));
    }
    return new Map(files.map((f) => [f, fs.existsSync(f) ? fs.readFileSync(f) : undefined]));
  };
  const before = watched();
  const result = await change();
  const after = watched();
  const differs = (a?: Buffer, b?: Buffer) => (a && b ? !a.equals(b) : !!a !== !!b);
  const changed: Before[] = [...new Set([...before.keys(), ...after.keys()])].filter((f) => differs(before.get(f), after.get(f))).map((file) => ({ file, bytes: before.get(file) }));
  return {
    result,
    undo: () => {
      const now = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f) : undefined);
      if (changed.some((c) => differs(now(c.file), after.get(c.file)))) return false;
      for (const c of changed) {
        if (c.bytes) {
          fs.mkdirSync(path.dirname(c.file), { recursive: true });
          fs.writeFileSync(c.file, c.bytes);
        } else fs.rmSync(c.file, { force: true });
      }
      return true;
    },
  };
}

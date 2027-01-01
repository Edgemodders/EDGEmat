// New colors (design, "New colors"): a layer's colors live in its surface's .mltemplate, as rows of
// overrides.colorScale ({ n, v: [r, g, b] }, 0 to 2). A color no surface has is one more row in a copy of
// that surface, written into the project at `<surface folder>\edgemat\<surface file>` (a folder the game
// does not have, so no game file is replaced), and the layer pointed at the copy. Never the game's own file:
// that would recolor every item using the surface and need Material Texture Override.

import * as fs from "node:fs";
import * as path from "node:path";
import { loadSurfaceTextures, surfaceMeanLinear } from "./bake";
import type { BridgeClient } from "./bridgeClient";
import { parseColor, type Rgb } from "./colors";
import { addOwnTemplate, findTemplate, isOwnTemplate, ownTemplateArchive, parseTemplate, type Library, type Template } from "./library";
import { onDisk } from "./project";
import { describeSurface, nearestColors, setSurfaceMean } from "./surface";

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const hex2 = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0");

/** How far (colorDistance) a surface's nearest color may be from the one asked for before a new color is worth making. */
export const CloseColor = 0.03;

/**
 * The same for a color matched to a picture (match.ts), hue included: over this a preset beside the picture reads
 * as another color (a cool dark grey came back warm at 0.014, EDGEmat #31). **Unverified** value.
 */
export const SameColor = 0.005;

/** The folder a surface's copy goes in, beside the game's: `<folder>\edgemat\<file>`. */
export function ownSurfacePath(surface: string): string {
  const p = surface.replace(/\//g, "\\");
  if (/\\edgemat\\[^\\]+\.mltemplate$/i.test(p)) return p;
  const i = p.lastIndexOf("\\");
  return `${p.slice(0, i)}\\edgemat\\${p.slice(i + 1)}`;
}

/**
 * Reads the surfaces a setup's layers name that are files in the project (`archive`, its source\archive
 * folder), not game files, and adds them to the library's lookups (addOwnTemplate). Those that cannot be
 * read are left out. Returns the ones read.
 */
export async function readOwnTemplates(bridge: BridgeClient, archive: string, surfaces: string[]): Promise<Template[]> {
  const read: Template[] = [];
  for (const s of new Set(surfaces.filter((x) => /\.mltemplate$/i.test(x)))) {
    const file = onDisk(archive, s);
    if (!fs.existsSync(file)) continue;
    try {
      const r = await bridge.fileToJson(file);
      if (!r.json) continue;
      const t = parseTemplate(s, JSON.parse(r.json));
      addOwnTemplate(t, archive);
      // One made from a picture (newSurface.ts): its texture's mean, so its color reads as the picture's.
      const record = `${onDisk(path.resolve(archive, "..", "raw"), s.replace(/\.mltemplate$/i, ""))}.edgemat.json`;
      if (t.textures.color && fs.existsSync(record)) {
        const mean = JSON.parse(fs.readFileSync(record, "utf8")).mean;
        if (Array.isArray(mean) && mean.length === 3) setSurfaceMean(t.textures.color, mean as Rgb);
      }
      read.push(t);
    } catch {
      // Left to the setup's description, which says the surface is missing.
    }
  }
  return read;
}

export interface NewColorResult {
  /** The copy's game path, in the project: set the layer's surface to it. */
  surface: string;
  /** The copy on disk. */
  file: string;
  /** The new color's name: set the layer's color to it. */
  name: string;
  /** The row's values, 0 to 2. */
  preset: Rgb;
  /** The color asked for, as #rrggbb. */
  hex: string;
  /** False when the surface cannot reach the color (a value would pass 2): the nearest it can was written. */
  reached: boolean;
  /** True when the copy already had this color, so nothing was written. */
  existed: boolean;
  notes: string[];
}

/**
 * The preset values that show `color` (a screen color, 0 to 1) on a surface whose color texture's mean is
 * `mean` (linear): the bake draws a layer as preset × 2 × texture in linear light, so the preset is the
 * color in linear light over twice the mean. Clamped to 0 to 2, the range the game's presets use.
 * Unverified against the game: whether it reads presets as linear (design, open questions).
 */
export function presetFor(color: Rgb, mean: Rgb = [0.5, 0.5, 0.5]): { preset: Rgb; reached: boolean } {
  let reached = true;
  const preset = color.map((c, k) => {
    const v = toLinear(Math.max(0, Math.min(1, c))) / (2 * Math.max(1e-4, mean[k]));
    if (v > 2) reached = false;
    return Math.round(Math.min(2, v) * 1e6) / 1e6;
  }) as Rgb;
  return { preset, reached };
}

/**
 * Adds a color to a surface for a project: copies the surface (a game path) into the project's
 * source\archive (`archive`) beside the game's, at ownSurfacePath, or adds to the copy already there, with
 * one more color row named `edgemat_<rrggbb>`. `color`: words, #rrggbb or "r g b" (0 to 255), as the modder
 * sees it on screen. The copy is added to the library's lookups, so the setup editor and View in 3D know it.
 */
export async function addSurfaceColor(bridge: BridgeClient, lib: Library | undefined, dir: string, archive: string, surface: string, color: string | Rgb): Promise<NewColorResult> {
  const rgb = typeof color === "string" ? parseColor(color) : color;
  if (!rgb) throw new Error(`"${color}" is not a color EDGEmat reads: use words such as "beige", #rrggbb, or "r g b" from 0 to 255.`);
  const target = rgb.map((c) => Math.max(0, Math.min(1, c))) as Rgb;
  const hex = `#${target.map(hex2).join("")}`;
  const copy = ownSurfacePath(surface);
  const file = onDisk(archive, copy);
  const fromProject = fs.existsSync(file);
  // The game's surface the copy stands for.
  const gameSurface = copy.replace(/\\edgemat\\([^\\]+)$/i, "\\$1");
  const r = fromProject ? await bridge.fileToJson(file) : await bridge.toJson(gameSurface);
  if (!r.json) throw new Error(`${fromProject ? file : gameSurface} could not be read as a surface.`);
  const json = JSON.parse(r.json);
  const rc = json?.Data?.RootChunk;
  if (!rc || rc.$type !== "Multilayer_LayerTemplate") throw new Error(`${gameSurface} is not a surface (.mltemplate).`);
  const notes: string[] = [];
  const name = `edgemat_${hex.slice(1)}`;
  rc.overrides ??= { $type: "Multilayer_LayerTemplateOverrides" };
  const rows: any[] = (rc.overrides.colorScale ??= []);
  const had = rows.find((row) => (row?.n?.$value ?? row?.n) === name);

  // The surface's color texture, as the bake reads it: the copy registered first, so it loads without the library too.
  const t = parseTemplate(copy, json);
  addOwnTemplate(t, archive);
  await loadSurfaceTextures(bridge, lib, dir, [copy]).catch(() => undefined);
  const texture = t.textures.color;
  const mean = texture ? surfaceMeanLinear(dir, texture) : undefined;
  if (texture && !mean) notes.push(`The surface's color texture (${texture}) could not be read, so its mean was taken as mid grey: the color may come out lighter or darker.`);
  const { preset, reached } = presetFor(target, mean);
  if (!reached) notes.push(`${t.title} is too dark to reach ${hex} in full: the brightest it can was written. A lighter surface reaches it.`);

  if (!had) {
    rows.push({ $type: "Multilayer_LayerTemplateOverridesColor", n: { $type: "CName", $storage: "string", $value: name }, v: { Elements: [...preset] } });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await bridge.fromJson(file, { json: JSON.stringify(json) });
    notes.push(`${fromProject ? "Added to" : "Copied into the project with"} the color ${name} (${hex}): ${copy}.`);
  } else {
    notes.push(`${copy} already has ${name}.`);
  }
  const own = parseTemplate(copy, json);
  addOwnTemplate(own, archive);
  return { surface: copy, file, name, preset: had ? (had.v.Elements.slice(0, 3) as Rgb) : preset, hex, reached, existed: !!had, notes };
}

/**
 * A color for a layer on `surface` (a game path): the surface's own when it names one of its presets or one is
 * close (CloseColor), else the color added to a copy of the surface in `archive` (addSurfaceColor). Answers the
 * surface and color to set, and what was done in plain words. A color that cannot be read as one is handed back
 * as it came, for the caller's own words (patchFromWords) to take or refuse. `limit`: how far a preset may be and
 * still do (SameColor for a match); one between the limit and CloseColor stays when the surface is too dark for the color.
 */
export async function colorOrNew(bridge: BridgeClient, lib: Library | undefined, dir: string, archive: string, surface: string, color: string, limit = CloseColor): Promise<{ surface: string; color: string; added?: NewColorResult; notes: string[] }> {
  const t = findTemplate(lib, surface);
  const target = parseColor(color);
  if (!t || !target) return { surface, color, notes: [] };
  const info = describeSurface(t);
  if (info.colors.some((c) => c.name.toLowerCase() === color.trim().toLowerCase())) return { surface, color, notes: [] };
  const near = nearestColors(info, target, 1)[0];
  if (near && near.distance <= limit) return { surface, color, notes: [] };
  if (near && near.distance <= CloseColor && t.textures.color) {
    await loadSurfaceTextures(bridge, lib, dir, [surface]).catch(() => undefined);
    if (!presetFor(target, surfaceMeanLinear(dir, t.textures.color)).reached) return { surface, color: near.name, notes: [`${t.title} is too dark to reach ${color} in full, so its closest color was used: ${near.plain}, ${near.distance} apart.`] };
  }
  const added = await addSurfaceColor(bridge, lib, dir, archive, surface, color);
  const notes = [`${t.title} has ${near && near.distance <= CloseColor ? "no color quite the same as" : "nothing close to"} ${color}${near ? ` (nearest ${near.plain}, ${near.distance} apart)` : ""}, so the color was added to a copy of it: ${added.surface}.`];
  if (!added.reached) notes.push(`${t.title} is too dark to reach ${color} in full.`);
  return { surface: added.surface, color: added.name, added, notes };
}

/**
 * Puts a surface copy (`from`, a file) into a project at `to`: copied when the project has none there, else
 * its colors the project's copy lacks are added to it, so both sides' colors are kept. Returns whether `to`
 * changed.
 */
export async function mergeOwnSurface(bridge: BridgeClient, from: string, to: string): Promise<boolean> {
  if (!fs.existsSync(to)) {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
    return true;
  }
  const [a, b] = await Promise.all([bridge.fileToJson(from), bridge.fileToJson(to)]);
  if (!a.json || !b.json) throw new Error(`${!a.json ? from : to} could not be read as a surface.`);
  const src = JSON.parse(a.json), dst = JSON.parse(b.json);
  const name = (row: any) => row?.n?.$value ?? row?.n;
  const have = new Set<string>((dst.Data.RootChunk.overrides?.colorScale ?? []).map(name));
  const add = (src.Data.RootChunk.overrides?.colorScale ?? []).filter((row: any) => !have.has(name(row)));
  if (!add.length) return false;
  dst.Data.RootChunk.overrides ??= { $type: "Multilayer_LayerTemplateOverrides" };
  (dst.Data.RootChunk.overrides.colorScale ??= []).push(...add);
  await bridge.fromJson(to, { json: JSON.stringify(dst) });
  return true;
}

/** What writeSurface puts beside a made surface: its textures, and in source\raw their pictures and the record. */
const MadeFiles = { archive: ["_d.xbm", "_n.xbm", "_r.xbm"], raw: ["_d.png", "_n.png", "_r.png", ".edgemat.json"] };

/**
 * Brings a surface of the mod's own from one source\archive folder into another: mergeOwnSurface, and for one
 * made from a picture (newSurface.ts) the textures it reads, without which the game has nothing to draw, and
 * its pictures and record in source\raw. Files the other folder has are kept: a made surface's name carries
 * what it was made from. Returns the game paths written into the archive folder.
 */
export async function bringSurface(bridge: BridgeClient, from: string, to: string, surface: string): Promise<string[]> {
  const written = (await mergeOwnSurface(bridge, onDisk(from, surface), onDisk(to, surface))) ? [surface] : [];
  const base = surface.replace(/\.mltemplate$/i, "");
  const copy = (a: string, b: string): boolean => {
    if (!fs.existsSync(a) || fs.existsSync(b)) return false;
    fs.mkdirSync(path.dirname(b), { recursive: true });
    fs.copyFileSync(a, b);
    return true;
  };
  for (const s of MadeFiles.archive) if (copy(onDisk(from, base + s), onDisk(to, base + s))) written.push(base + s);
  const raw = (archive: string) => onDisk(path.resolve(archive, "..", "raw"), base);
  for (const s of MadeFiles.raw) copy(raw(from) + s, raw(to) + s);
  return written;
}

/** The project's own files a surface needs, as game paths: a copy with colors added, or one made from a picture with its textures. None for a game surface. */
export function ownSurfaceFiles(archive: string, surface: string): string[] {
  if (!/\.mltemplate$/i.test(surface) || !fs.existsSync(onDisk(archive, surface))) return [];
  const base = surface.replace(/\.mltemplate$/i, "");
  return [surface, ...MadeFiles.archive.map((s) => base + s).filter((p) => fs.existsSync(onDisk(archive, p)))];
}

/** A surface's texture as the project's own file, when it is one (a surface made from a picture); undefined for the game's. */
export function ownTextureFile(surface: string, texture: string): string | undefined {
  const archive = ownTemplateArchive(surface), file = archive && onDisk(archive, texture);
  return file && fs.existsSync(file) ? file : undefined;
}

/** Whether a surface path is a project's copy made by addSurfaceColor (it lives in an edgemat folder). */
export const isOwnSurfacePath = (p: string) => /\\edgemat\\[^\\]+\.mltemplate$/i.test(p.replace(/\//g, "\\")) || isOwnTemplate(p);

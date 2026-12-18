// Finding an item's materials (behavior spec, section 1): a clothing item's TweakDB record, its row in
// clothing.csv, the root entity's appearance rows (one per body), the .app appearance and its resolved
// mesh components, each mesh appearance's materials, and for a multilayered one its setup and its
// exact mask set. Also a mesh's materials on their own, and the item list, cached beside the library.

import * as fs from "node:fs";
import * as path from "node:path";
import type { BridgeClient } from "./bridgeClient";
import { gameKey, jsonValue } from "./library";
import { onDisk } from "./project";

export interface ItemEntry {
  /** The TweakDB record, such as Items.CasualShoes_01_basic_01. */
  id: string;
  /** The in-game name, such as "Sunny Ammo synthetic high-tops"; null when it has none. */
  name: string | null;
  entityName: string;
  appearanceName: string;
  /** The equipment slot, such as Feet. */
  slot: string;
}

export interface MaterialUse {
  /** The mesh's material entry name, as the appearance's chunkMaterials list it. */
  name: string;
  /** How many render chunks (across LODs) use it in this appearance. */
  chunks: number;
  /** The material template at the end of the chain, such as engine\materials\multilayered.mt. */
  base: string;
  multilayered: boolean;
  setup?: string;
  mask?: string;
  globalNormal?: string;
  /** A textured material's color texture: its BaseColor, DiffuseTexture, Albedo or Diffuse parameter, the nearest in its chain. */
  baseColor?: string;
  /** A textured material's normal map (Normal or NormalTexture), the nearest in its chain. A layered one's is globalNormal. */
  normal?: string;
  /** A textured material's BaseColorScale (metal_base.remt and kin), the nearest in its chain: the color texture is multiplied by it, 0 to 1 a channel. */
  tint?: [number, number, number];
  /** A textured material's glow, when its chain sets EmissiveEV above 0 (0 or below is off): the Emissive mask, EmissiveColor (0 to 255 a channel), EmissiveEV. */
  glow?: { mask?: string; color: [number, number, number]; ev: number };
  /**
   * Glass (base\materials\glass.mt, glass_onesided.mt, vehicle_glass.mt, frosted_glass.mt and their kin): its
   * TintColor (0 to 255 a channel; glass.mt's default 229 grey) and GlassTint texture, each the nearest in its
   * chain; `frosted` for frosted glass, which lets less through.
   */
  glass?: { tint: [number, number, number]; tintTexture?: string; frosted: boolean };
  /**
   * A textured material's shine (metal_base.remt and kin), each value the nearest in its chain, only those
   * the chain sets: the Roughness and Metalness maps (.xbm) and their scale and bias (the value is
   * scale × map + bias). metal_base.remt's own defaults: Roughness white, Metalness black, scales 1, biases 0.
   */
  shine?: { roughness?: string; roughnessScale?: number; roughnessBias?: number; metalness?: string; metalnessScale?: number; metalnessBias?: number };
  /**
   * A car body's clear coat (base\materials\vehicle_destr_blendshape.mt), each value the nearest in its
   * chain, the template's defaults otherwise: the setup layers it lies on (CoatLayerMin to CoatLayerMax,
   * defaults 0 and 0) and its tint seen facing and at grazing angles (CoatTintFwd, CoatTintSide, 0 to 255 a
   * channel; defaults white and 249 grey) with where it turns (CoatTintFresnelBias, default 1).
   */
  coat?: { layerMin: number; layerMax: number; tintFacing: [number, number, number]; tintGrazing: [number, number, number]; tintBias: number };
  /**
   * A mesh decal (mesh_decal*.mt, vehicle_mesh_decal.mt), each value the nearest in its chain, else the
   * template's: its DiffuseTexture, DiffuseColor (0 to 255 a channel) and DiffuseAlpha; on a gradient-recolor
   * shader also its GradientMap (a strip of colors the picture's grey picks from) and MaskTexture.
   */
  decal?: { diffuse?: string; color?: [number, number, number]; alpha: number; gradient?: string; mask?: string };
  /**
   * A cut-out material: an instance in the chain sets enableMask, so the color texture's alpha below
   * AlphaThreshold (the nearest, else the template's; 0.5 when neither says) is not drawn. chunk_invisible.mi
   * (metal_base.remt, an all-clear texture, threshold 1) hides a submesh this way: a look's unused decal patches.
   */
  cutout?: { threshold: number };
  /**
   * Hair strands (hair.mt and its kin): Strand_ID picks each strand's color from the hair profile's ID
   * gradient, Strand_Gradient (root 0 to tip 1) its color along the strand from the root-to-tip gradient,
   * and Strand_Alpha its see-through, cut at AlphaCutoff. Flow is the strands' direction (for shine along
   * them). The profile (.hp) is the nearest HairProfile in the chain, else the template's. Each gradient is
   * its stops as [position 0 to 1, r, g, b] (0 to 255), sorted.
   */
  /**
   * Skin (skin.mt and its kin): the skin tone a look sets over the color texture, TintColor (0 to 255 a
   * channel) at TintScale (0 to 1, 0 for none) where TintColorMask's red is (unverified: its green and blue
   * mean something else). Each the nearest in the chain, else the template's.
   */
  skinTone?: { color: [number, number, number]; scale: number; mask?: string };
  /**
   * An eye's wet shadow shell (eye_shadow.mt): a soft shadow over the eye's corners and lid edges, ShadowColor
   * (0 to 255 a channel) where Mask's alpha says, to the power Exponent, times Intensity (unverified). Each the
   * nearest in the chain, else the template's.
   */
  eyeShadow?: { mask?: string; color: [number, number, number]; intensity: number; exponent: number };
  /**
   * An eye's iris color (eye_gradient.mt): IrisColorGradient (a .gradient's stops, as HairStop) looked up by
   * IrisMask's grey, laid over the color texture where the mask's alpha is (the iris; unverified).
   */
  iris?: { mask: string; stops: HairStop[]; gradient?: string };
  /**
   * An eye's iris as the game sizes it (eye.mt, eye_gradient.mt): within `radius` of the texture's middle
   * (IrisCoordFactor, as a share of its width) the game samples the textures at `scale` times the distance
   * from the middle, so under 1 the pupil grows; it goes back to the plain texture over `margin`
   * (IrisCoordMargin). `scale` is IrisSize plus IrisSizeAdd. Each the nearest in the chain, else the template's.
   */
  irisZoom?: { scale: number; radius: number; margin: number };
  hair?: { id?: string; gradient?: string; alpha?: string; flow?: string; cutoff: number; profile?: string; idStops: HairStop[]; rootToTipStops: HairStop[] };
  /** The .mi files between the mesh and the base material, when the material is external. */
  instances: string[];
}

/**
 * The parameters that hold a material's color texture, in order. Sampled from the game on 2026-10-19:
 * BaseColor in metal_base.remt and its kin, DiffuseTexture in the mesh_decal family, Albedo in skin.mt,
 * Diffuse in hologram.mt.
 */
const ColorParameters = ["BaseColor", "DiffuseTexture", "Albedo", "Diffuse"];

export interface MeshLook {
  mesh: string;
  /** The mesh appearance, such as red_yellow_graphic. */
  appearance: string;
  /** The component that shows it, when found through an item. */
  component?: string;
  materials: MaterialUse[];
}

export interface ItemLook {
  /** masculine (&Male), feminine (&Female), or any (a row with no body suffix). */
  body: "masculine" | "feminine" | "any";
  app: string;
  appAppearance: string;
  meshes: MeshLook[];
}

export interface ItemMaterials {
  item: ItemEntry;
  root: string;
  looks: ItemLook[];
  warnings: string[];
}

type Json = Record<string, any>;
const v = jsonValue;
const ItemsFile = "items.json";

/** Every clothing item in the game with its in-game name. Read from TweakDB once per game version and cached in `dir`. */
export async function loadItems(bridge: BridgeClient, dir: string): Promise<ItemEntry[]> {
  const key = await gameKey(bridge);
  const file = path.join(dir, ItemsFile);
  try {
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as { key: string; items: ItemEntry[] };
    if (cached.key === key) return cached.items;
  } catch {
    // No cache yet.
  }
  const r = await bridge.tweakRecords({ type: "Clothing", flats: ["entityName", "appearanceName", "displayName", "equipArea"], resolveLocKeys: true, limit: 100000 });
  const items: ItemEntry[] = r.items
    .filter((i) => i.path && i.flats?.entityName && i.flats?.appearanceName)
    .map((i) => {
      const f = i.flats!;
      const name = f.displayName && typeof f.displayName === "object" && "text" in f.displayName ? (f.displayName as { text: string | null }).text : null;
      return { id: i.path!, name: name || null, entityName: String(f.entityName), appearanceName: String(f.appearanceName), slot: String(f.equipArea ?? "").replace(/^EquipmentArea\./, "") };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ key, items }));
  return items;
}

/**
 * Items whose name, record id or slot holds every word of `query`. Those holding the words as one
 * phrase come first (Pants_03_basic_01 before FormalPants_01_basic_03), then the game's own items
 * before crafting and test records.
 */
export function searchItems(items: ItemEntry[], query: string): ItemEntry[] {
  const phrase = query.toLowerCase().replace(/[._]/g, " ").replace(/\s+/g, " ").trim();
  const words = phrase.split(" ").filter(Boolean);
  if (!words.length) return [];
  const hay = (i: ItemEntry) => ` ${i.name ?? ""} ${i.id} ${i.slot} `.toLowerCase().replace(/[._]/g, " ").replace(/\s+/g, " ");
  const rank = (i: ItemEntry) => (hay(i).includes(` ${phrase} `) ? 0 : hay(i).includes(phrase) ? 1 : 2) * 3 + (!i.id.startsWith("Items.") ? 2 : /_crafting$/i.test(i.id) ? 1 : 0);
  return items.filter((i) => words.every((w) => hay(i).includes(w))).sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
}

/** A path on disk rather than a game path (a game path never starts with a slash; /home/... is Linux's, #27). */
export const isFilePath = (p: string) => /^[a-z]:[\\/]|^\\\\|^\//i.test(p);

/**
 * Reads files as JSON once per walk: a file on disk, a game path, or a game path that a project
 * overrides (a file at the same path under `root`, its source\archive folder). Several roots are read in
 * order: a Desk entry's own folder, then the project it came from.
 */
class Reader {
  private readonly cache = new Map<string, Promise<Json>>();
  private readonly roots: string[];
  constructor(private readonly bridge: BridgeClient, root?: string | (string | undefined)[]) {
    this.roots = (Array.isArray(root) ? root : [root]).filter((r): r is string => !!r);
  }
  json(p: string): Promise<Json> {
    const k = p.toLowerCase();
    if (!this.cache.has(k)) {
      const local = isFilePath(p) ? p : this.roots.map((r) => onDisk(r, p)).find((f) => fs.existsSync(f));
      this.cache.set(k, (local ? this.bridge.fileToJson(local) : this.bridge.toJson(p)).then((r) => {
        if (!r.json) throw new Error(`REDbridge returned no JSON for ${p}.`);
        return JSON.parse(r.json) as Json;
      }));
    }
    return this.cache.get(k)!;
  }
}

/** A glass template: glass.mt, glass_onesided.mt, glass_deferred.mt, vehicle_glass.mt, frosted_glass.mt and their kin in base\materials. */
export const isGlass = (base: string) => /^base\\materials\\(vehicle_|frosted_)?glass[a-z_]*\.mt$/i.test(base);

/**
 * Whether a material template's texture parameter defaults to a black texture (engine\textures\editor\black.xbm
 * and kin), so a material that leaves it unset shows nothing there. False when the template cannot be read or
 * has no such parameter.
 */
async function blackByDefault(read: Reader, template: string, parameter: string): Promise<boolean> {
  const tex = v((await templateParameter(read, template, parameter))?.texture);
  return typeof tex === "string" && /\\black\.xbm$/i.test(tex);
}

/** A material template's parameter as it declares it (its default in `texture`, `scalar`, `color` or `vector`); undefined when unreadable or absent. */
async function templateParameter(read: Reader, template: string, parameter: string): Promise<Json | undefined> {
  if (!template || /\.mi$/i.test(template)) return undefined;
  try {
    const root = (await read.json(template)).Data?.RootChunk;
    // WolvenKit JSON keeps a template's parameters as { Elements: [[...], [...], [...]] }, one list per group.
    const groups: Json[] = root?.parameters?.Elements ?? (Array.isArray(root?.parameters) ? root.parameters : []);
    for (const group of groups) {
      for (const p of Array.isArray(group) ? group : []) {
        const d = (p as Json)?.Data ?? p;
        if (v(d?.parameterName) === parameter) return d;
      }
    }
  } catch {
    // Unreadable: as if absent.
  }
  return undefined;
}

/** A mesh decal shader (mesh_decal*.mt, vehicle_mesh_decal.mt): a patch drawn over the surface beneath it. */
export const isMeshDecalBase = (base: string) => /^base\\materials\\(vehicle_)?mesh_decal[a-z0-9_]*\.mt$/i.test(base);

/** A stop of a hair profile's gradient: its position (0 to 1) and color (0 to 255 a channel). */
export type HairStop = [number, number, number, number];

/** An eyeball: eye.mt and eye_gradient.mt. */
export const isEye = (base: string) => /^base\\materials\\eye(_gradient)?\.mt$/i.test(base);

/**
 * What the game adds to IrisSize for the share of the iris texture it shows, measured in the game on 2026-12-15
 * from two eyes spawned alone: Takemura's (IrisSize 0.265) shows 0.32 of it, a common eye (0.85) 0.86 to 0.90.
 * A straight fit to the two, not the shader's own formula (which has a refraction too).
 */
export const IrisSizeAdd = 0.05;

/** An eye whose iris takes its color from a gradient: eye_gradient.mt. */
export const isIrisGradient = (base: string) => /^base\\materials\\eye_gradient\.mt$/i.test(base);

/** A .gradient's stops (gradientEntries), sorted; empty when it cannot be read. */
async function gradientStops(read: Reader, file: string | undefined): Promise<HairStop[]> {
  if (!file) return [];
  try {
    const list: Json[] = (await read.json(file)).Data?.RootChunk?.gradientEntries ?? [];
    return list
      .map((e) => [e.value, e.color?.Red, e.color?.Green, e.color?.Blue] as HairStop)
      .filter((s) => s.every((n) => typeof n === "number"))
      .sort((a, b) => a[0] - b[0]);
  } catch {
    return [];
  }
}

/** An eye's wet shadow shell: eye_shadow.mt and eye_shadow_blendable.mt. */
export const isEyeShadow = (base: string) => /^base\\materials\\eye_shadow(_blendable)?\.mt$/i.test(base);

/** Skin: skin.mt and skin_blendable.mt, skin_morph.mt, skin_cyberware_customization.mt. */
export const isSkin = (base: string) => /^base\\materials\\skin(_blendable|_morph|_cyberware_customization)?\.mt$/i.test(base);

/** Hair strands: hair.mt and hair_blendable.mt, hair_hideable.mt (not hair_proxy.mt, a far-off stand-in, nor hair_cyberspace.mt). */
export const isHair = (base: string) => /^base\\materials\\hair(_blendable|_hideable)?\.mt$/i.test(base);

/**
 * Where a hair profile's gradients end, as a share of the lookup. The game's files have a sampleCount of 127, 64
 * or 43. With 127 the colors measured in the game match the gradients over the whole lookup; with 43 (Takemura's
 * hair, black_salt_n_pepper, mr_hands_white) they come out far darker, as if the lookup ran out after 43 of 128
 * samples and stayed on the last color. With 64 it is not settled: purple and lilac look as drawn, Takemura's
 * temples as if it ran out at half. Measured 2026-12-15; scripts/hair-check.mjs is made to settle it.
 */
export const hairGradientEnd = (sampleCount: unknown): number => (typeof sampleCount === "number" && sampleCount > 1 && sampleCount < 64 ? sampleCount / 128 : 1);

/** A hair profile's two gradients, sorted, ending where the game's lookup does; empty when it cannot be read. */
async function hairProfile(read: Reader, profile: string | undefined): Promise<{ id: HairStop[]; rootToTip: HairStop[] }> {
  const stops = (list: Json[] | undefined): HairStop[] =>
    (list ?? [])
      .map((e) => [e.value, e.color?.Red, e.color?.Green, e.color?.Blue] as HairStop)
      .filter((s) => s.every((n) => typeof n === "number"))
      .sort((a, b) => a[0] - b[0]);
  if (!profile) return { id: [], rootToTip: [] };
  try {
    const root = (await read.json(profile)).Data?.RootChunk;
    const end = hairGradientEnd(root?.sampleCount);
    const to = (list: HairStop[]) => list.map(([at, ...c]) => [at * end, ...c] as HairStop);
    return { id: to(stops(root?.gradientEntriesID)), rootToTip: to(stops(root?.gradientEntriesRootToTip)) };
  } catch {
    return { id: [], rootToTip: [] };
  }
}

/** A car body's layered paint with a clear coat over chosen layers. */
export const isCarPaint = (base: string) => /^base\\materials\\vehicle_destr_blendshape\.mt$/i.test(base);

const isShadow = (meshPath: string) => /\\shadow_meshes\\|_shadow\.mesh$/i.test(meshPath);

/** A material's chain through .mi files to its base, and the multilayered parameters found on the way (the nearest wins). */
async function resolveMaterial(read: Reader, material: Json, name: string, chunks: number): Promise<MaterialUse> {
  const use: MaterialUse = { name, chunks, base: "", multilayered: false, instances: [] };
  // The glow's three values, each the nearest in the chain.
  let glowMask: string | undefined, glowColor: [number, number, number] | undefined, glowEV: number | undefined;
  let glassTint: [number, number, number] | undefined, glassTexture: string | undefined;
  const shine: NonNullable<MaterialUse["shine"]> = {};
  const coat: { min?: number; max?: number; facing?: [number, number, number]; grazing?: [number, number, number]; bias?: number } = {};
  const decal: { diffuse?: string; color?: [number, number, number]; alpha?: number; gradient?: string; mask?: string } = {};
  const xbm = (x: unknown) => (typeof x === "string" && /\.xbm$/i.test(x) ? x : undefined);
  const rgb = (c: Json | undefined): [number, number, number] | undefined => (c && [c.Red, c.Green, c.Blue].every((n) => typeof n === "number") ? [c.Red, c.Green, c.Blue] : undefined);
  const hair: { id?: string; gradient?: string; alpha?: string; flow?: string; cutoff?: number; profile?: string } = {};
  const tone: { color?: [number, number, number]; scale?: number; mask?: string } = {};
  const shadow: { mask?: string; color?: [number, number, number]; intensity?: number; exponent?: number } = {};
  const iris: { mask?: string; gradient?: string; size?: number; factor?: number; margin?: number } = {};
  let masked = false, threshold: number | undefined;
  let current: Json | undefined = material;
  for (let depth = 0; current && depth < 8; depth++) {
    if (current.enableMask === 1 || current.enableMask === true) masked = true;
    for (const value of current.values ?? []) {
      if (value.MultilayerSetup && !use.setup) use.setup = v(value.MultilayerSetup) || undefined;
      if (value.MultilayerMask && !use.mask) use.mask = v(value.MultilayerMask) || undefined;
      if (value.GlobalNormal && !use.globalNormal) use.globalNormal = v(value.GlobalNormal) || undefined;
      const s = value.BaseColorScale;
      if (s && !use.tint && [s.X, s.Y, s.Z].every((n) => typeof n === "number")) use.tint = [s.X, s.Y, s.Z];
      if (value.Emissive && glowMask === undefined) {
        const p = v(value.Emissive);
        if (typeof p === "string" && /\.xbm$/i.test(p)) glowMask = p;
      }
      // EmissiveColor; device_diode.mt (neon tubes, signs) names it EmissiveColor1, with an EmissiveColor2 it
      // may switch to (UseTwoEmissiveColors): the first is shown.
      const c = value.EmissiveColor ?? value.EmissiveColor1;
      if (c && !glowColor && [c.Red, c.Green, c.Blue].every((n) => typeof n === "number")) glowColor = [c.Red, c.Green, c.Blue];
      if (typeof value.EmissiveEV === "number" && glowEV === undefined) glowEV = value.EmissiveEV;
      const tc = value.TintColor;
      if (tc && !glassTint && [tc.Red, tc.Green, tc.Blue].every((n) => typeof n === "number")) glassTint = [tc.Red, tc.Green, tc.Blue];
      if (value.GlassTint && glassTexture === undefined) {
        const p = v(value.GlassTint);
        if (typeof p === "string" && /\.xbm$/i.test(p)) glassTexture = p;
      }
      if (typeof value.CoatLayerMin === "number" && coat.min === undefined) coat.min = value.CoatLayerMin;
      if (typeof value.CoatLayerMax === "number" && coat.max === undefined) coat.max = value.CoatLayerMax;
      if (typeof value.CoatTintFresnelBias === "number" && coat.bias === undefined) coat.bias = value.CoatTintFresnelBias;
      if (typeof value.AlphaThreshold === "number" && threshold === undefined) threshold = value.AlphaThreshold;
      if (value.DiffuseTexture !== undefined) decal.diffuse ??= xbm(v(value.DiffuseTexture));
      if (value.GradientMap !== undefined) decal.gradient ??= xbm(v(value.GradientMap));
      if (value.MaskTexture !== undefined) decal.mask ??= xbm(v(value.MaskTexture));
      decal.color ??= rgb(value.DiffuseColor);
      if (typeof value.DiffuseAlpha === "number" && decal.alpha === undefined) decal.alpha = value.DiffuseAlpha;
      if (value.IrisMask !== undefined) iris.mask ??= xbm(v(value.IrisMask));
      if (typeof value.IrisSize === "number" && iris.size === undefined) iris.size = value.IrisSize;
      if (typeof value.IrisCoordFactor === "number" && iris.factor === undefined) iris.factor = value.IrisCoordFactor;
      if (typeof value.IrisCoordMargin === "number" && iris.margin === undefined) iris.margin = value.IrisCoordMargin;
      if (value.IrisColorGradient !== undefined && iris.gradient === undefined) {
        const p = v(value.IrisColorGradient);
        if (typeof p === "string" && /\.gradient$/i.test(p)) iris.gradient = p;
      }
      if (value.Mask !== undefined) shadow.mask ??= xbm(v(value.Mask));
      shadow.color ??= rgb(value.ShadowColor);
      if (typeof value.Intensity === "number" && shadow.intensity === undefined) shadow.intensity = value.Intensity;
      if (typeof value.Exponent === "number" && shadow.exponent === undefined) shadow.exponent = value.Exponent;
      tone.color ??= rgb(value.TintColor);
      if (typeof value.TintScale === "number" && tone.scale === undefined) tone.scale = value.TintScale;
      if (value.TintColorMask !== undefined) tone.mask ??= xbm(v(value.TintColorMask));
      if (value.Strand_ID !== undefined) hair.id ??= xbm(v(value.Strand_ID));
      if (value.Strand_Gradient !== undefined) hair.gradient ??= xbm(v(value.Strand_Gradient));
      if (value.Strand_Alpha !== undefined) hair.alpha ??= xbm(v(value.Strand_Alpha));
      if (value.Flow !== undefined) hair.flow ??= xbm(v(value.Flow));
      if (typeof value.AlphaCutoff === "number" && hair.cutoff === undefined) hair.cutoff = value.AlphaCutoff;
      if (value.HairProfile !== undefined && hair.profile === undefined) {
        const p = v(value.HairProfile);
        if (typeof p === "string" && /\.hp$/i.test(p)) hair.profile = p;
      }
      coat.facing ??= rgb(value.CoatTintFwd);
      coat.grazing ??= rgb(value.CoatTintSide);
      for (const key of ["Roughness", "Metalness"] as const) {
        const p = value[key] !== undefined ? v(value[key]) : undefined;
        const k = key === "Roughness" ? "roughness" : "metalness";
        if (typeof p === "string" && /\.xbm$/i.test(p) && shine[k] === undefined) shine[k] = p;
      }
      for (const key of ["RoughnessScale", "RoughnessBias", "MetalnessScale", "MetalnessBias"] as const) {
        const k = (key[0].toLowerCase() + key.slice(1)) as "roughnessScale";
        if (typeof value[key] === "number" && shine[k] === undefined) shine[k] = value[key];
      }
    }
    if (!use.normal) {
      const found = (current.values ?? []).map((value: Json) => v(value.Normal ?? value.NormalTexture)).find((p: unknown) => typeof p === "string" && /\.xbm$/i.test(p));
      if (found) use.normal = found;
    }
    if (!use.baseColor) {
      for (const key of ColorParameters) {
        const found = (current.values ?? []).map((value: Json) => v(value[key])).find((p: unknown) => typeof p === "string" && /\.xbm$/i.test(p));
        if (found) {
          use.baseColor = found;
          break;
        }
      }
    }
    const base = v(current.baseMaterial) as string | undefined;
    if (!base) break;
    use.base = base;
    if (!/\.mi$/i.test(base)) break;
    use.instances.push(base);
    current = (await read.json(base)).Data?.RootChunk;
  }
  use.multilayered = !!use.setup || /multilayer/i.test(use.base);
  // EmissiveEV 0 or below is off (design, "How glow works in the game"). Without a color, the mask's own.
  // Without a mask in the chain, the template's own: metal_base.remt's is black, so nothing glows (a parked
  // car's proxy sets EmissiveEV 7.5 and a white EmissiveColor and no mask: it does not glow white in the game).
  // A template with no Emissive mask at all (device_diode.mt, neon) glows over the whole part.
  if (glowEV !== undefined && glowEV > 0 && (glowMask || glowColor) && (glowMask || !(await blackByDefault(read, use.base, "Emissive")))) {
    use.glow = { mask: glowMask, color: glowColor ?? [255, 255, 255], ev: glowEV };
  }
  if (!use.multilayered && Object.keys(shine).length) use.shine = shine;
  if (masked && !use.multilayered && !isMeshDecalBase(use.base)) {
    const t = threshold ?? (await templateParameter(read, use.base, "AlphaThreshold"))?.scalar;
    use.cutout = { threshold: typeof t === "number" ? t : 0.5 };
  }
  if (isMeshDecalBase(use.base)) {
    // What the chain leaves unset is the template's: its default texture, color and alpha.
    const tex = async (name: string) => xbm(v((await templateParameter(read, use.base, name))?.texture));
    const gradientShader = /gradientmap/i.test(use.base);
    const alphaDefault = (await templateParameter(read, use.base, "DiffuseAlpha"))?.scalar;
    use.decal = {
      diffuse: decal.diffuse ?? (await tex("DiffuseTexture")),
      color: decal.color ?? rgb((await templateParameter(read, use.base, "DiffuseColor"))?.color),
      alpha: decal.alpha ?? (typeof alphaDefault === "number" ? alphaDefault : 1),
      gradient: gradientShader ? decal.gradient ?? (await tex("GradientMap")) : undefined,
      mask: gradientShader ? decal.mask ?? (await tex("MaskTexture")) : undefined,
    };
  }
  if (isIrisGradient(use.base)) {
    const mask = iris.mask ?? xbm(v((await templateParameter(read, use.base, "IrisMask"))?.texture));
    const gradient = iris.gradient ?? (v((await templateParameter(read, use.base, "IrisColorGradient"))?.gradient) as string | undefined);
    const stops = await gradientStops(read, gradient);
    if (mask && stops.length) use.iris = { mask, stops, gradient };
  }
  if (isEye(use.base)) {
    const num = async (own: number | undefined, name: string) => own ?? (await templateParameter(read, use.base, name))?.scalar;
    const [size, radius, margin] = [await num(iris.size, "IrisSize"), await num(iris.factor, "IrisCoordFactor"), await num(iris.margin, "IrisCoordMargin")];
    if (typeof size === "number" && size > 0 && typeof radius === "number" && radius > 0) {
      use.irisZoom = { scale: size + IrisSizeAdd, radius, margin: typeof margin === "number" ? Math.max(0, margin) : 0 };
    }
  }
  if (isEyeShadow(use.base)) {
    const num = async (name: string, fallback: number) => {
      const s = (await templateParameter(read, use.base, name))?.scalar;
      return typeof s === "number" ? s : fallback;
    };
    use.eyeShadow = {
      mask: shadow.mask ?? xbm(v((await templateParameter(read, use.base, "Mask"))?.texture)),
      color: shadow.color ?? rgb((await templateParameter(read, use.base, "ShadowColor"))?.color) ?? [0, 0, 0],
      intensity: shadow.intensity ?? (await num("Intensity", 1)),
      exponent: shadow.exponent ?? (await num("Exponent", 1)),
    };
  }
  if (isSkin(use.base)) {
    const scale =tone.scale ?? (await templateParameter(read, use.base, "TintScale"))?.scalar;
    if (typeof scale === "number" && scale > 0) {
      const color = tone.color ?? rgb((await templateParameter(read, use.base, "TintColor"))?.color);
      const mask = tone.mask ?? xbm(v((await templateParameter(read, use.base, "TintColorMask"))?.texture));
      if (color) use.skinTone = { color, scale: Math.min(1, scale), mask };
    }
  }
  if (isHair(use.base)) {
    const tex = async (name: string) => xbm(v((await templateParameter(read, use.base, name))?.texture));
    const cutoff = hair.cutoff ?? (await templateParameter(read, use.base, "AlphaCutoff"))?.scalar;
    const profile = hair.profile ?? (v((await templateParameter(read, use.base, "HairProfile"))?.hairProfile) as string | undefined);
    const stops = await hairProfile(read, profile);
    use.hair = {
      id: hair.id ?? (await tex("Strand_ID")),
      gradient: hair.gradient ?? (await tex("Strand_Gradient")),
      alpha: hair.alpha ?? (await tex("Strand_Alpha")),
      flow: hair.flow ?? (await tex("Flow")),
      cutoff: typeof cutoff === "number" ? cutoff : 0.33,
      profile,
      idStops: stops.id,
      rootToTipStops: stops.rootToTip,
    };
  }
  if (isCarPaint(use.base)) {
    use.coat = { layerMin: coat.min ?? 0, layerMax: coat.max ?? 0, tintFacing: coat.facing ?? [255, 255, 255], tintGrazing: coat.grazing ?? [249, 249, 249], tintBias: coat.bias ?? 1 };
  }
  if (isGlass(use.base)) {
    // A plain white tint texture (the template's placeholder) adds nothing.
    const plain = !glassTexture || /(placeholder|editor)\\white\.xbm$|\\small_white\.xbm$/i.test(glassTexture);
    use.glass = { tint: glassTint ?? [229, 229, 229], tintTexture: plain ? undefined : glassTexture, frosted: /frosted_glass/i.test(use.base) };
  }
  return use;
}

async function meshLook(read: Reader, meshPath: string, appearance: string, component?: string): Promise<MeshLook> {
  const data = (await read.json(meshPath)).Data;
  const mesh = data.RootChunk;
  const looks = (mesh.appearances ?? []).map((a: Json) => a.Data ?? a);
  const look = looks.find((a: Json) => v(a.name) === appearance) ?? looks.find((a: Json) => v(a.name) === "default") ?? looks[0];
  const counts = new Map<string, number>();
  for (const n of look?.chunkMaterials ?? []) counts.set(v(n), (counts.get(v(n)) ?? 0) + 1);
  return { mesh: meshPath, appearance: v(look?.name) ?? appearance, component, materials: await materialsOf(read, mesh, counts, data.EmbeddedFiles) };
}

/** The materials a mesh names, with how many render chunks use each, resolved to their setups or textures. */
async function materialsOf(read: Reader, mesh: Json, counts: Map<string, number>, embedded?: Json[]): Promise<MaterialUse[]> {
  const entries: Json[] = mesh.materialEntries ?? [];
  const materials: MaterialUse[] = [];
  for (const [name, chunks] of counts) {
    const entry = entries.find((e) => v(e.name) === name);
    if (!entry) {
      materials.push({ name, chunks, base: "", multilayered: false, instances: [] });
      continue;
    }
    const local = Number(entry.isLocalInstance) === 1 || entry.isLocalInstance === true;
    if (local) {
      const m = mesh.localMaterialBuffer?.materials?.[entry.index] ?? mesh.preloadLocalMaterialInstances?.[entry.index]?.Data;
      materials.push(m ? await resolveMaterial(read, m, name, chunks) : { name, chunks, base: "", multilayered: false, instances: [] });
    } else {
      // Some meshes (hair caps) list an external material only in preloadExternalMaterials, its .mi embedded in
      // the mesh's own EmbeddedFiles rather than a file of its own in the archives.
      const ext = (v(mesh.externalMaterials?.[entry.index]) ?? v(mesh.preloadExternalMaterials?.[entry.index])) as string | undefined;
      const inMesh = ext ? embedded?.find((f) => v(f.FileName)?.toLowerCase() === ext.toLowerCase())?.Content : undefined;
      const use = inMesh
        ? await resolveMaterial(read, inMesh, name, chunks)
        : ext
          ? await resolveMaterial(read, { baseMaterial: { DepotPath: { $value: ext } } }, name, chunks)
          : { name, chunks, base: "", multilayered: false, instances: [] };
      materials.push(use);
    }
  }
  return materials;
}

/**
 * Named materials of a mesh (a game path or a file), resolved as Find resolves them. A mesh in a
 * project reads the project's own copies of its .mi files first, given `root`, its source\archive folder.
 */
export async function namedMaterials(bridge: BridgeClient, meshPath: string, names: string[], root?: string | (string | undefined)[]): Promise<MaterialUse[]> {
  const read = new Reader(bridge, root);
  const data = (await read.json(meshPath)).Data;
  return materialsOf(read, data.RootChunk, new Map(names.map((n) => [n, 0])), data.EmbeddedFiles);
}

/** A mesh's materials in one appearance, or in every appearance when none is given. */
export async function meshMaterials(bridge: BridgeClient, meshPath: string, appearance?: string, root?: string | (string | undefined)[]): Promise<MeshLook[]> {
  const read = new Reader(bridge, root);
  if (appearance) return [await meshLook(read, meshPath, appearance)];
  const mesh = (await read.json(meshPath)).Data.RootChunk;
  const names: string[] = (mesh.appearances ?? []).map((a: Json) => v((a.Data ?? a).name));
  const out: MeshLook[] = [];
  for (const n of names) out.push(await meshLook(read, meshPath, n));
  return out;
}

/** The mesh components of an .app appearance: resolved components first, else its parts with their overrides. */
async function appMeshes(read: Reader, app: Json): Promise<{ component: string; mesh: string; appearance: string }[]> {
  const fromComponents = (components: Json[] | undefined) =>
    (components ?? [])
      .filter((c) => c.mesh && /\.mesh$/i.test(v(c.mesh) ?? ""))
      .map((c) => ({ component: v(c.name) as string, mesh: v(c.mesh) as string, appearance: (v(c.meshAppearance) as string) || "default" }));
  const resolved = fromComponents(app.components);
  if (resolved.length) return resolved;
  const overrides = new Map<string, string>();
  for (const part of app.partsOverrides ?? []) for (const o of part.componentsOverrides ?? []) if (v(o.meshAppearance)) overrides.set(v(o.componentName), v(o.meshAppearance));
  const out: { component: string; mesh: string; appearance: string }[] = [];
  for (const part of app.partsValues ?? []) {
    const ent = v(part.resource) as string | undefined;
    if (!ent) continue;
    const root = (await read.json(ent)).Data.RootChunk;
    for (const c of fromComponents(root.components)) out.push({ ...c, appearance: overrides.get(c.component) ?? c.appearance });
  }
  return out;
}

const ClothingCsv = "base\\gameplay\\factories\\items\\clothing.csv";

/** clothing.csv: each item entity name's root entity. */
async function clothingRoots(read: Reader): Promise<Map<string, string>> {
  const csv = (await read.json(ClothingCsv)).Data.RootChunk;
  return new Map((csv.data as unknown[]).map((r: any) => (r.elements ?? r) as string[]).map((r) => [r[0], r[1]]));
}

/**
 * The root entity's appearance rows for an item. A row is the item's appearance name with tags: &Male or
 * &Female for the body, and on jackets and other outer wear &TPP or &FPP (third and first person).
 */
function appearanceRows(ent: Json, appearanceName: string): { row: Json; tags: string[]; body: ItemLook["body"] }[] {
  const tagsOf = (n: string) => (n === appearanceName ? [] : n.startsWith(`${appearanceName}&`) ? n.slice(appearanceName.length + 1).split("&") : undefined);
  const bodyOf = (tags: string[]): ItemLook["body"] => (tags.includes("Male") ? "masculine" : tags.includes("Female") ? "feminine" : "any");
  const out: { row: Json; tags: string[]; body: ItemLook["body"] }[] = [];
  for (const row of (ent.appearances ?? []) as Json[]) {
    const tags = tagsOf(v(row.name));
    if (tags) out.push({ row, tags, body: bodyOf(tags) });
  }
  return out;
}

/** An .app file's appearance by name. */
async function appAppearance(read: Reader, appPath: string, name: string): Promise<Json | undefined> {
  const app = (await read.json(appPath)).Data.RootChunk;
  return ((app.appearances ?? []) as Json[]).map((x) => x.Data ?? x).find((x) => v(x.name) === name);
}

/** Walks from a clothing item to its meshes and materials, for each body type it has. */
export async function itemMaterials(bridge: BridgeClient, item: ItemEntry): Promise<ItemMaterials> {
  const read = new Reader(bridge);
  const warnings: string[] = [];
  const root = (await clothingRoots(read)).get(item.entityName);
  if (!root) throw new Error(`${item.entityName} is not in clothing.csv: the item may come from a mod (ArchiveXL), which M2 does not follow yet.`);
  const ent = (await read.json(root)).Data.RootChunk;
  // One row per body: third person when both exist.
  const perBody = new Map<ItemLook["body"], { row: Json; tags: string[] }>();
  for (const { row, tags, body } of appearanceRows(ent, item.appearanceName)) {
    const had = perBody.get(body);
    if (!had || (had.tags.includes("FPP") && !tags.includes("FPP"))) perBody.set(body, { row, tags });
  }
  if (!perBody.size) warnings.push(`No appearance named ${item.appearanceName} in ${root}.`);
  const looks: ItemLook[] = [];
  for (const [body, { row: r }] of perBody) {
    const appPath = v(r.appearanceResource) as string;
    const appName = v(r.appearanceName) as string;
    const appearance = await appAppearance(read, appPath, appName);
    if (!appearance) {
      warnings.push(`No appearance ${appName} in ${appPath}.`);
      continue;
    }
    const meshes: MeshLook[] = [];
    for (const m of (await appMeshes(read, appearance)).filter((x) => !isShadow(x.mesh))) {
      try {
        meshes.push(await meshLook(read, m.mesh, m.appearance, m.component));
      } catch (e) {
        warnings.push(`${m.mesh}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    looks.push({ body, app: appPath, appAppearance: appName, meshes });
  }
  looks.sort((a, b) => a.body.localeCompare(b.body));
  return { item, root, looks, warnings };
}

/** An item that wears a mesh look in the game. */
export interface WornBy {
  /** The TweakDB record, for REDnode's Console's addItem. */
  id: string;
  name: string | null;
  slot: string;
  body: ItemLook["body"];
}

/** The mesh looks the game's clothing items wear: mesh path, then mesh appearance (both lower case), then the items. */
type WornIndex = Record<string, Record<string, WornBy[]>>;
const WornFile = "worn.json";
const wornBuilds = new Map<string, Promise<WornIndex>>();

/** The command that gives V an item, typed in REDnode's Console (F10 › the launcher › Console). */
export const addToInventory = (id: string) => `addItem("${id}")`;

/**
 * Every clothing item's meshes and mesh appearances, both bodies, first and third person: the walk of
 * itemMaterials without the materials. About ten seconds on the 2.31 game (1,997 items, 193 .app files),
 * once per game version; cached in `dir` beside the item list.
 */
async function wornIndex(bridge: BridgeClient, dir: string): Promise<WornIndex> {
  const key = await gameKey(bridge);
  const file = path.join(dir, WornFile);
  try {
    const cached = JSON.parse(fs.readFileSync(file, "utf8")) as { key: string; meshes: WornIndex };
    if (cached.key === key) return cached.meshes;
  } catch {
    // No cache yet.
  }
  const items = await loadItems(bridge, dir);
  const read = new Reader(bridge);
  const roots = await clothingRoots(read);
  const meshes: WornIndex = {};
  const add = (mesh: string, appearance: string, w: WornBy) => {
    const looks = (meshes[mesh.toLowerCase()] ??= {});
    const list = (looks[appearance.toLowerCase()] ??= []);
    if (!list.some((x) => x.id === w.id && x.body === w.body)) list.push(w);
  };
  await Promise.all(
    items.map(async (item) => {
      const root = roots.get(item.entityName);
      if (!root) return;
      try {
        const ent = (await read.json(root)).Data.RootChunk;
        for (const { row, body } of appearanceRows(ent, item.appearanceName)) {
          const appearance = await appAppearance(read, v(row.appearanceResource), v(row.appearanceName));
          if (!appearance) continue;
          for (const m of await appMeshes(read, appearance)) if (!isShadow(m.mesh)) add(m.mesh, m.appearance, { id: item.id, name: item.name, slot: item.slot, body });
        }
      } catch {
        // A file the game lacks: that item is left out.
      }
    }),
  );
  // The game's own records first, then crafting copies, then test and other records.
  const rank = (w: WornBy) => (!w.id.startsWith("Items.") ? 2 : /_crafting$/i.test(w.id) ? 1 : 0);
  for (const looks of Object.values(meshes)) for (const list of Object.values(looks)) list.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id) || a.body.localeCompare(b.body));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ key, meshes }));
  return meshes;
}

/**
 * The game's items that wear a mesh (a game path), by mesh appearance: in `appearance` only, else in each
 * of its looks. A mesh a project or the Desk changes shows on these items, so REDnode's Console can give V one of them.
 */
export async function itemsWearing(bridge: BridgeClient, dir: string, mesh: string, appearance?: string): Promise<{ appearance: string; items: WornBy[] }[]> {
  const k = dir.toLowerCase();
  if (!wornBuilds.has(k)) wornBuilds.set(k, wornIndex(bridge, dir).catch((e) => (wornBuilds.delete(k), Promise.reject(e))));
  const looks = (await wornBuilds.get(k)!)[mesh.toLowerCase()] ?? {};
  if (appearance) {
    const items = looks[appearance.toLowerCase()];
    return items ? [{ appearance, items }] : [];
  }
  return Object.entries(looks).map(([a, items]) => ({ appearance: a, items }));
}

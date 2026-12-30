// Textured materials (design, "Generate a material"): a texture written into a project from a PNG, a
// textured .mi on metal_base.remt, and one material of a mesh pointed at it. A test pattern shows how a
// texture lies on a mesh's UVs and what metal_base's LayerTile does (design, "Open questions").

import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { importTexture } from "./importImage";
import { jsonValue } from "./library";
import { localMaterial, onDisk, readJson, writeJson } from "./project";

type Json = Record<string, any>;

/** `surface...`: a texture of a layered surface (.mltemplate). The game keeps those in texture groups of their own. */
export type TextureKind = "color" | "normal" | "rough" | "surfaceColor" | "surfaceNormal" | "surfaceRough";

/**
 * Game textures whose import settings a new texture of each kind takes: WolvenKit's importer keeps the
 * settings of the .xbm it writes over, and makes a plain uncompressed one otherwise (REDbridge #8).
 */
export const TextureTemplates: Record<TextureKind, string> = {
  // TEXG_Generic_Color, TCM_QualityColor, isGamma 1, 1024 px.
  color: "ep1\\characters\\garment\\citizen_casual\\torso\\t2_160_full__blood\\textures\\t2_160_ma_full__blood_d01.xbm",
  // TEXG_Generic_Normal, TCM_Normalmap, 1024 px.
  normal: "base\\characters\\garment\\citizen_casual\\legs\\l1_012_pants__jeans_tight\\textures\\l1_012_wa_pants__jeans_tight_n01.xbm",
  // TEXG_Generic_Grayscale, TCM_QualityR, isGamma 0, 1024 px.
  rough: "base\\characters\\garment\\corp_kang_tao\\head\\h2_007_helmet__base\\textures\\h2_007_helmet__base_dec_stickers_r01.xbm",
  // TEXG_Multilayer_Color, TCM_QualityColor, isGamma 1, 1024 px (most of the game's are TCM_DXTNoAlpha, coarser).
  surfaceColor: "base\\surfaces\\materials\\terrain\\grass\\grass_generic\\grass_generic_green_01_300_d.xbm",
  // TEXG_Multilayer_Normal, TCM_Normalmap, 1024 px.
  surfaceNormal: "base\\surfaces\\materials\\plastic\\plastic_hq\\plastic_tech_hq_01_30_n.xbm",
  // TEXG_Multilayer_Grayscale, TCM_QualityR, isGamma 0, 1024 px.
  surfaceRough: "base\\surfaces\\materials\\paint\\paint_fine\\paint_fine_clean_01_300_r.xbm",
};

export const MetalBase = "engine\\materials\\metal_base.remt";

const ref = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });

/**
 * Writes a texture into a project at a game path (an .xbm): the PNG goes to source\raw beside where the
 * .xbm goes, a game texture of the kind is copied to the target first so the import takes its settings,
 * and REDbridge imports the PNG over it. Returns the files written, relative to source\archive.
 */
export async function writeTexture(bridge: BridgeClient, archive: string, gamePath: string, png: Buffer, kind: TextureKind): Promise<string[]> {
  if (!/\.xbm$/i.test(gamePath)) throw new Error(`A texture's game path ends in .xbm: ${gamePath}`);
  const raw = path.resolve(archive, "..", "raw");
  const pngFile = onDisk(raw, gamePath.replace(/\.xbm$/i, ".png"));
  const xbm = onDisk(archive, gamePath);
  fs.mkdirSync(path.dirname(pngFile), { recursive: true });
  fs.mkdirSync(path.dirname(xbm), { recursive: true });
  fs.writeFileSync(pngFile, png);
  if (!fs.existsSync(xbm)) await bridge.extract(TextureTemplates[kind], xbm);
  if (!(await importTexture(bridge, pngFile, raw, archive, xbm))) throw new Error(`REDbridge could not import ${pngFile} as a texture.`);
  return [gamePath];
}

/** The game's own plain textures, for a material slot that takes a value and no map. */
export const WhiteTexture = "engine\\textures\\editor\\white.xbm";

export interface TexturedMaterial {
  /** The color texture's game path (WhiteTexture with baseColorScale for a flat color). */
  baseColor: string;
  /** The color times this, red, green and blue 0 to 1 (metal_base's BaseColorScale; the game's default white). */
  baseColorScale?: [number, number, number];
  normal?: string;
  /** How strong the normal map's bumps are (the game's default 1). */
  normalStrength?: number;
  /** The roughness map; without one the game's default is white (rough). */
  roughness?: string;
  /** Roughness = scale × map + bias, each 0 to 1 (the game's defaults 1 and 0). */
  roughnessScale?: number;
  roughnessBias?: number;
  /** How many times the textures repeat across the UVs: metal_base's LayerTile, 0.1 to 100 (the game's default 1). */
  layerTile?: number;
  /** 0 not metal to 1 metal; the default is 0. With metalnessMap, added to the map. */
  metalness?: number;
  /** A metalness map (grayscale, white is metal); its value is metalnessScale × map + metalness. */
  metalnessMap?: string;
  metalnessScale?: number;
  /**
   * Glow: the map (WhiteTexture for the whole part) times the color (0 to 255, as the game keeps it), at
   * a brightness in EV (log2: one more is twice as bright). The game's own glowing metal_base materials
   * mostly take 4 to 6 (EDGEmat's survey of 92, 2026-11-04).
   */
  emissive?: { map: string; color: [number, number, number]; ev: number };
}

/** A textured .mi on metal_base.remt, as WolvenKit JSON. Values left out keep the template's defaults. */
export function texturedMaterialJson(m: TexturedMaterial): Json {
  const values: Json[] = [{ $type: "rRef:ITexture", BaseColor: ref(m.baseColor) }];
  if (m.baseColorScale) {
    const [X, Y, Z] = m.baseColorScale;
    values.push({ $type: "Vector4", BaseColorScale: { $type: "Vector4", W: 0, X, Y, Z } });
  }
  if (m.normal) values.push({ $type: "rRef:ITexture", Normal: ref(m.normal) });
  if (m.normalStrength !== undefined) values.push({ $type: "Float", NormalStrength: m.normalStrength });
  if (m.metalnessMap) values.push({ $type: "rRef:ITexture", Metalness: ref(m.metalnessMap) });
  if (m.metalnessScale !== undefined) values.push({ $type: "Float", MetalnessScale: m.metalnessScale });
  if (m.emissive) {
    const [Red, Green, Blue] = m.emissive.color.map((c) => Math.max(0, Math.min(255, Math.round(c))));
    values.push({ $type: "rRef:ITexture", Emissive: ref(m.emissive.map) });
    values.push({ $type: "Float", EmissiveEV: m.emissive.ev });
    values.push({ $type: "Color", EmissiveColor: { $type: "Color", Alpha: 255, Blue, Green, Red } });
  }
  if (m.roughness) values.push({ $type: "rRef:ITexture", Roughness: ref(m.roughness) });
  // A texture's value is scale × map + bias, and the default metal map is black.
  if (m.roughnessScale !== undefined) values.push({ $type: "Float", RoughnessScale: m.roughnessScale });
  if (m.roughnessBias !== undefined) values.push({ $type: "Float", RoughnessBias: m.roughnessBias });
  if (m.metalness !== undefined) values.push({ $type: "Float", MetalnessBias: m.metalness });
  if (m.layerTile !== undefined) values.push({ $type: "Float", LayerTile: m.layerTile });
  return {
    Header: { WolvenKitVersion: "9.1.0", WKitJsonVersion: "0.0.9", GameVersion: 2310, DataType: "CR2W" },
    Data: {
      Version: 195,
      BuildVersion: 0,
      RootChunk: {
        $type: "CMaterialInstance",
        audioTag: { $type: "CName", $storage: "string", $value: "None" },
        baseMaterial: ref(MetalBase),
        cookingPlatform: "PLATFORM_PC",
        enableMask: 0,
        metadata: null,
        resourceVersion: 4,
        values,
      },
      EmbeddedFiles: [],
    },
  };
}

/** Writes a textured .mi into a project at a game path. */
export async function writeTexturedMaterial(bridge: BridgeClient, archive: string, gamePath: string, m: TexturedMaterial): Promise<string[]> {
  if (!/\.mi$/i.test(gamePath)) throw new Error(`A material's game path ends in .mi: ${gamePath}`);
  await writeJson(bridge, archive, gamePath, texturedMaterialJson(m));
  return [gamePath];
}

/**
 * Points one material of a mesh at an .mi: the mesh is copied into the project (or its copy there is
 * changed), and the entry named `material` takes the .mi as its base with no values of its own, so the
 * .mi decides the look. Every appearance that uses that entry changes.
 */
export async function applyMaterial(bridge: BridgeClient, archive: string, mesh: string, material: string, mi: string): Promise<string[]> {
  const { json } = await readJson(bridge, archive, mesh);
  const root = json.Data.RootChunk;
  const entry = (root.materialEntries ?? []).find((e: Json) => String(jsonValue(e.name)).toLowerCase() === material.toLowerCase());
  if (!entry) {
    const names = (root.materialEntries ?? []).map((e: Json) => String(jsonValue(e.name)));
    throw new Error(`${mesh} has no material named ${material}. It has: ${names.join(", ")}.`);
  }
  const local = Number(entry.isLocalInstance) === 1 || entry.isLocalInstance === true;
  if (local) {
    const m = localMaterial(root, entry.index);
    if (!m) throw new Error(`${mesh}: the material ${material} has no local instance to change.`);
    m.baseMaterial = ref(mi);
    m.values = [];
  } else {
    const list: Json[] = root.externalMaterials?.[entry.index] ? root.externalMaterials : root.preloadExternalMaterials ?? [];
    if (!list[entry.index]) throw new Error(`${mesh}: the material ${material} names no file to change.`);
    list[entry.index] = { ...list[entry.index], ...ref(mi) };
  }
  await writeJson(bridge, archive, mesh, json);
  return [mesh];
}

/**
 * Puts one material of a project's copy of a mesh back as the game's mesh has it (its own setup or
 * textures), undoing applyMaterial on it; the mesh's other materials keep the project's changes.
 */
export async function restoreMaterial(bridge: BridgeClient, archive: string, mesh: string, material: string): Promise<string[]> {
  const game = (await readJson(bridge, undefined, mesh)).json.Data.RootChunk;
  const { json, fromProject } = await readJson(bridge, archive, mesh);
  if (!fromProject) return [];
  const root = json.Data.RootChunk;
  const named = (r: Json) => (r.materialEntries ?? []).find((e: Json) => String(jsonValue(e.name)).toLowerCase() === material.toLowerCase());
  const was = named(game), now = named(root);
  if (now && !was) throw new Error(`${material} is not one of the game's materials of this mesh: it was added here. Pick another material for it in Edit Looks.`);
  if (!was || !now) throw new Error(`${mesh} has no material named ${material}.`);
  const local = (e: Json) => Number(e.isLocalInstance) === 1 || e.isLocalInstance === true;
  if (local(was) !== local(now)) throw new Error(`${mesh}: the material ${material} changed kind in the project; Restore the item instead.`);
  if (local(now)) {
    const original = localMaterial(game, was.index);
    if (!original) throw new Error(`${mesh}: the game's material ${material} has no local instance.`);
    if (root.localMaterialBuffer?.materials?.[now.index]) root.localMaterialBuffer.materials[now.index] = original;
    else if (root.preloadLocalMaterialInstances?.[now.index]) root.preloadLocalMaterialInstances[now.index].Data = original;
    else throw new Error(`${mesh}: the material ${material} has no local instance to put back.`);
  } else {
    root.externalMaterials[now.index] = game.externalMaterials[was.index];
  }
  await writeJson(bridge, archive, mesh, json);
  return [mesh];
}

// ---- the test pattern ----------------------------------------------------------------------------

const Digits = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"];

function hsv(h: number, s: number, v: number): [number, number, number] {
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return [f(5), f(3), f(1)].map((x) => Math.round(x * 255)) as [number, number, number];
}

/**
 * A UV test pattern: `cells` × `cells` squares, the hue changing across (U) and the brightness down (V),
 * each labelled with its column and row from 1, so a mirrored or rotated island and the tiling show.
 */
export function uvTestPattern(size = 1024, cells = 8): Buffer {
  const png = new PNG({ width: size, height: size });
  const cell = size / cells;
  const put = (x: number, y: number, [r, g, b]: number[]) => {
    const i = (y * size + x) * 4;
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
      const line = x % cell < 3 || y % cell < 3;
      put(x, y, line ? [16, 16, 16] : hsv(cx / cells, 0.7, 0.95 - (0.55 * cy) / (cells - 1)));
    }
  }
  const scale = Math.max(2, Math.floor(cell / 16));
  const glyph = (d: number, ox: number, oy: number) => {
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      if (Digits[d][r * 3 + c] !== "1") continue;
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) put(ox + c * scale + dx, oy + r * scale + dy, [255, 255, 255]);
    }
  };
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const ox = Math.round(cx * cell + cell * 0.12), oy = Math.round(cy * cell + cell * 0.12);
      // A dark plate behind the label, then column and row.
      for (let y = oy - scale; y < oy + 6 * scale; y++) for (let x = ox - scale; x < ox + 8 * scale; x++) put(x, y, [0, 0, 0]);
      glyph((cx + 1) % 10, ox, oy);
      glyph((cy + 1) % 10, ox + 4 * scale, oy);
    }
  }
  return PNG.sync.write(png);
}

// Mesh decal materials (EDGEmat #23, for EDGEfab's decals): a material a decal patch on a mesh can wear,
// written into a project from a game world decal (its .mi, on a decal shader projected in sectors) or from
// a picture with see-through (a PNG). A mesh decal sits on its own submesh; the game's world decals cannot,
// so EDGEmat picks the mesh_decal shader that matches and carries the textures and values that shader has.
// Which values carry and how an atlas frame maps to UVOffset and UVScale is read from the shaders'
// parameter names, not checked in the game (unverified until EDGEfab's FMb in-game test).

import * as fs from "node:fs";
import * as path from "node:path";
import { PNG } from "pngjs";
import type { BridgeClient } from "./bridgeClient";
import { writeTexture } from "./apply";
import { jsonValue } from "./library";
import { onDisk, readJson, writeJson } from "./project";

type Json = Record<string, any>;

export const MeshDecal = "base\\materials\\mesh_decal.mt";
const MeshRecolor = "base\\materials\\mesh_decal_gradientmap_recolor.mt";
/** The game's white strip, clear to solid: a recolor decal on it shows a grey picture as see-through under DiffuseColor. */
export const MaskGradient = "base\\surfaces\\textures\\decals\\gradients\\gradient_white_a_g.xbm";

/** Each mesh decal shader EDGEmat writes, with the parameters it takes (from the game's .mt files). */
export const MeshDecalShaders: Record<string, readonly string[]> = {
  [MeshDecal]: [
    "DiffuseTexture", "DiffuseColor", "DiffuseAlpha", "UVOffsetX", "UVOffsetY", "UVRotation", "UVScaleX", "UVScaleY",
    "SecondaryMask", "SecondaryMaskUVScale", "SecondaryMaskInfluence", "NormalTexture", "NormalAlpha", "NormalAlphaTex",
    "UseNormalAlphaTex", "NormalsBlendingMode", "NormalsBlendingModeAlpha", "RoughnessTexture", "RoughnessScale",
    "RoughnessBias", "MetalnessTexture", "MetalnessScale", "MetalnessBias", "AlphaMaskContrast", "RoughnessMetalnessAlpha",
    "AnimationSpeed", "AnimationFramesWidth", "AnimationFramesHeight", "DepthThreshold",
  ],
  "base\\materials\\mesh_decal_gradientmap_recolor.mt": [
    "DiffuseTexture", "MaskTexture", "DiffuseColor", "DiffuseAlpha", "GradientMap", "SecondaryMask", "SecondaryMaskUVScale",
    "SecondaryMaskInfluence", "NormalTexture", "NormalAlpha", "NormalsBlendingMode", "RoughnessTexture", "RoughnessScale",
    "RoughnessBias", "MetalnessTexture", "MetalnessScale", "MetalnessBias", "AlphaMaskContrast", "RoughnessMetalnessAlpha",
    "AnimationSpeed", "AnimationFramesWidth", "AnimationFramesHeight", "DepthThreshold",
  ],
  "base\\materials\\mesh_decal_gradientmap_recolor_emissive.mt": [
    "DiffuseTexture", "MaskTexture", "DiffuseColor", "DiffuseAlpha", "GradientMap", "EmissiveGradientMap", "NormalTexture",
    "NormalAlpha", "NormalsBlendingMode", "AlphaMaskContrast", "EmissiveEV", "AnimationSpeed", "AnimationFramesWidth",
    "AnimationFramesHeight", "DepthThreshold",
  ],
  "base\\materials\\mesh_decal_emissive.mt": [
    "DiffuseTexture", "DiffuseColor", "DiffuseColor2", "DiffuseAlpha", "UVOffsetX", "UVOffsetY", "UVRotation", "UVScaleX",
    "UVScaleY", "EmissiveEV", "AnimationSpeed", "AnimationFramesWidth", "AnimationFramesHeight", "ScrollSpeed",
    "HardOrSoftTransition", "FullVisibilityFactor", "EnableAlternateColor", "EnableAlternateUVcoord", "Preview2ndState", "LayerTile",
  ],
  "base\\materials\\mesh_decal_parallax.mt": [
    "DiffuseTexture", "DiffuseColor", "DiffuseAlpha", "UVOffsetX", "UVOffsetY", "UVRotation", "UVScaleX", "UVScaleY",
    "SecondaryMask", "SecondaryMaskUVScale", "SecondaryMaskInfluence", "NormalTexture", "NormalAlpha", "NormalAlphaTex",
    "UseNormalAlphaTex", "NormalsBlendingMode", "RoughnessTexture", "MetalnessTexture", "AlphaMaskContrast",
    "RoughnessMetalnessAlpha", "AnimationSpeed", "AnimationFramesWidth", "AnimationFramesHeight", "DepthThreshold",
    "HeightTexture", "HeightStrength",
  ],
};

/** A world decal shader and the mesh decal shader EDGEmat writes for it, with values renamed on the way. */
interface DecalMatch {
  shader: string;
  rename?: Record<string, string>;
}

const EmissiveRename = { Emissive: "DiffuseTexture", EmissiveColor: "DiffuseColor" };

/** World decal shaders with a mesh decal of their own; every other base\materials\decal*.mt takes mesh_decal.mt. */
const DecalMatches: Record<string, DecalMatch> = {
  "base\\materials\\decal_gradientmap_recolor.mt": { shader: "base\\materials\\mesh_decal_gradientmap_recolor.mt" },
  "base\\materials\\decal_gradientmap_recolor_emissive.mt": { shader: "base\\materials\\mesh_decal_gradientmap_recolor_emissive.mt" },
  "base\\fx\\_shaders\\decal_glitch.mt": { shader: "base\\materials\\mesh_decal_gradientmap_recolor.mt" },
  "base\\materials\\decal_parallax.mt": { shader: "base\\materials\\mesh_decal_parallax.mt" },
  "base\\materials\\decal_emissive_color.mt": { shader: "base\\materials\\mesh_decal_emissive.mt", rename: EmissiveRename },
  "base\\materials\\decal_emissive_only.mt": { shader: "base\\materials\\mesh_decal_emissive.mt", rename: EmissiveRename },
};

/** World decal shaders with no mesh decal that fits: projected road markings and effects. */
const NoMatch = /^base\\materials\\decal_terrain_projected\.mt$|^base\\fx\\/i;

const lower = (s: string) => s.toLowerCase();

/** The mesh decal shader for a world decal shader, or undefined when none fits. */
export function meshDecalFor(shader: string): DecalMatch | undefined {
  const s = lower(shader);
  const hit = Object.entries(DecalMatches).find(([k]) => lower(k) === s);
  if (hit) return hit[1];
  if (NoMatch.test(shader)) return undefined;
  if (/^base\\materials\\decal[a-z0-9_]*\.(mt|remt)$/i.test(shader)) return { shader: MeshDecal };
  return undefined;
}

/** A mesh decal shader already (a game .mi on one needs nothing carried). */
export const isMeshDecalShader = (shader: string) => /^base\\materials\\mesh_decal[a-z0-9_]*\.mt$/i.test(shader);

export interface MeshDecalRequest {
  /** A game decal's .mi (world or mesh decal), or a picture: a PNG with see-through, and an optional normal map PNG. */
  from: { mi: string } | { picture: string; normal?: string };
  /** The game folder in the project the files go in, such as <mod>\props\<name>\decals. */
  folder: string;
  /** The file name without extension, such as <prop>_<look>_decal_1. */
  name: string;
}

export interface MeshDecalResult {
  /** The .mi written, a game path in the project. */
  mi: string;
  /** The mesh decal shader it is on. */
  shader: string;
  /** The decal's size in texture pixels (the atlas frame's, for a frame of an atlas), for the patch's shape. */
  width: number;
  height: number;
  /** Project files written, relative to the archive folder. */
  written: string[];
  notes: string[];
}

const ref = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });

/** An .mi on `base` with these values, as WolvenKit JSON. */
export function decalMaterialJson(base: string, values: Json[]): Json {
  return {
    Header: { WolvenKitVersion: "9.1.0", WKitJsonVersion: "0.0.9", GameVersion: 2310, DataType: "CR2W" },
    Data: {
      Version: 195,
      BuildVersion: 0,
      RootChunk: {
        $type: "CMaterialInstance",
        audioTag: { $type: "CName", $storage: "string", $value: "None" },
        baseMaterial: ref(base),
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

/** A value entry's name: the one key that is not $type. */
const valueName = (v: Json) => Object.keys(v).find((k) => k !== "$type")!;
const valueOf = (v: Json) => v[valueName(v)];
const texturePath = (v: Json | undefined) => (v ? String(jsonValue(valueOf(v)?.DepotPath) ?? "") : "");

/**
 * An .mi's values down its chain of base materials (an .mi can be on another .mi), the nearest winning,
 * and the shader at the end.
 */
export async function materialChain(bridge: BridgeClient, archive: string | undefined, mi: string): Promise<{ shader: string; values: Json[]; chain: string[] }> {
  const values = new Map<string, Json>();
  const chain: string[] = [];
  let at = mi;
  for (let depth = 0; depth < 12; depth++) {
    chain.push(at);
    const root = (await readJson(bridge, archive, at)).json.Data.RootChunk;
    if (root.$type !== "CMaterialInstance") throw new Error(`${at} is not a material instance (.mi).`);
    for (const v of root.values ?? []) {
      const name = valueName(v);
      if (name && !values.has(name)) values.set(name, v);
    }
    const base = String(jsonValue(root.baseMaterial?.DepotPath) ?? "");
    if (!base) throw new Error(`${at} names no base material.`);
    if (!/\.mi$/i.test(base)) return { shader: base, values: [...values.values()], chain };
    at = base;
  }
  throw new Error(`${mi}: its chain of base materials is longer than 12.`);
}

/** The color and normal textures a textured material draws, through its chain: what a prop's part wore as the model made it, when it wears another material now. */
export async function texturesOf(bridge: BridgeClient, archive: string | undefined, mi: string): Promise<{ color?: string; normal?: string }> {
  const { values } = await materialChain(bridge, archive, mi);
  const at = (names: string[]) => {
    for (const n of names) {
      const p = texturePath(values.find((v) => valueName(v) === n));
      if (p) return p;
    }
    return undefined;
  };
  return { color: at(["BaseColor", "DiffuseTexture", "Albedo", "Diffuse"]), normal: at(["Normal", "NormalTexture", "GlobalNormal"]) };
}

/** A texture's size in pixels, from the project's copy or the game's. */
export async function textureSize(bridge: BridgeClient, archive: string | undefined, xbm: string): Promise<{ width: number; height: number } | undefined> {
  const local = archive ? onDisk(archive, xbm) : undefined;
  let doc: string | undefined;
  try {
    doc = (await bridge.openDocument(local && fs.existsSync(local) ? { file: local } : { path: xbm })).doc;
    const [w, h] = await bridge.getNodes(doc, ["width", "height"]);
    const width = Number(w?.value), height = Number(h?.value);
    return width > 0 && height > 0 ? { width, height } : undefined;
  } catch {
    return undefined;
  } finally {
    if (doc) await bridge.closeDocument(doc).catch(() => undefined);
  }
}

function checkPlace(req: MeshDecalRequest): { folder: string; name: string } {
  const folder = req.folder.replace(/\//g, "\\").replace(/^\\+|\\+$/g, "");
  if (!folder || path.isAbsolute(folder) || folder.split("\\").includes("..")) throw new Error(`The folder is a game folder in the project, such as mymod\\props\\crate\\decals: ${req.folder}`);
  const name = req.name.trim().replace(/\.(mi|xbm|png)$/i, "");
  if (!name || /[\\/:*?"<>|]/.test(name)) throw new Error(`The name is a plain file name: ${req.name}`);
  return { folder, name };
}

/**
 * A mesh decal material written into a project (EDGEmat #23). From a game decal's .mi: a mesh decal's
 * is named as the new .mi's base, nothing carried; a world decal's gets the matching mesh_decal shader
 * with the values that shader takes (the textures stay the game's), and a frame of an atlas as a UV
 * offset and scale. From a picture: the PNG imported as a texture beside the .mi, on mesh_decal.mt, and
 * an optional normal map. The same folder and name again writes over the same files.
 */
export async function meshDecal(bridge: BridgeClient, archive: string, req: MeshDecalRequest): Promise<MeshDecalResult> {
  const { folder, name } = checkPlace(req);
  const mi = `${folder}\\${name}.mi`;
  const notes: string[] = [];
  if ("picture" in req.from) return fromPicture(bridge, archive, mi, `${folder}\\${name}`, req.from, notes);

  const source = req.from.mi.replace(/\//g, "\\");
  if (!/\.mi$/i.test(source)) throw new Error(`A decal material is an .mi: ${req.from.mi}`);
  const { shader, values } = await materialChain(bridge, archive, source);
  const named = (n: string) => values.find((v) => valueName(v) === n);

  if (isMeshDecalShader(shader)) {
    await writeJson(bridge, archive, mi, decalMaterialJson(source, []));
    const size = await sizeOf(bridge, archive, named("DiffuseTexture") ?? named("NormalTexture"), notes);
    notes.push(`${source} is a mesh decal already (${path.basename(shader)}): the new .mi names it as its base, so it looks the same.`);
    return { mi, shader, ...size, written: [mi], notes };
  }

  const found = meshDecalFor(shader);
  if (!found) throw new Error(`${source} is on ${shader}, which no mesh decal matches (road markings and effects are projected only). Pick another decal, or a picture.`);
  // A picture used as a mask (grey, solid everywhere) shows as a grey rectangle on mesh_decal.mt. The game itself
  // puts such pictures on the recolor shader with a white see-through strip (99 of its decals), so EDGEmat does
  // too (EDGEmat #33). That shader has no UV offset, so one frame of an atlas stays on mesh_decal.mt.
  const asMask = Number(valueOf(named("DiffuseTextureAsMaskTexture") ?? { a: 0 })) > 0 && !!named("DiffuseTexture");
  const cut = asMask && !!atlasFrame(values, await sizeOf(bridge, archive, named("DiffuseTexture"), []));
  const stencil = asMask && !cut && found.shader === MeshDecal;
  const match: DecalMatch = stencil ? { shader: MeshRecolor } : found;
  const takes = new Set(MeshDecalShaders[match.shader]);
  const out: Json[] = [];
  const dropped: string[] = [];
  for (const v of values) {
    const from = valueName(v);
    const to = match.rename?.[from] ?? from;
    if (takes.has(to)) out.push(to === from ? v : { $type: v.$type, [to]: v[from] });
    else if (!["DiffuseTextureAsMaskTexture", "SubUVx", "SubUVy", "Frame", "SubRegion", "AtlasSize"].includes(from)) dropped.push(from);
  }
  if (match.rename) notes.push(`Renamed for ${path.basename(match.shader)}: ${Object.entries(match.rename).filter(([k]) => named(k)).map(([k, t]) => `${k} as ${t}`).join(", ")}.`);
  if (dropped.length) notes.push(`Not carried (${path.basename(match.shader)} has no such parameter): ${dropped.join(", ")}.`);
  if (stencil) {
    out.push({ $type: "rRef:ITexture", GradientMap: ref(MaskGradient) });
    notes.push(`Its texture is a mask: the drawing shows in DiffuseColor, see-through where the mask is black (${path.basename(MeshRecolor)} with ${path.win32.basename(MaskGradient)}, as the game does).`);
  } else if (asMask && !takes.has("GradientMap")) {
    notes.push(`Its texture is a mask${cut ? " and shows one frame of an atlas" : ""}, which no mesh decal shader draws as see-through: it will most likely show as a grey rectangle. Pick another decal, or a picture.`);
  }
  // How strongly a decal shows: the world shaders always show in full, the mesh ones start at 0 (their .mt files).
  const full = (value: string, texture: string[]) => {
    const has = (n: string) => out.some((v) => valueName(v) === n);
    if (takes.has(value) && !has(value) && texture.some(has)) out.push({ $type: "Float", [value]: 1 });
  };
  full("DiffuseAlpha", ["DiffuseTexture"]);
  full("NormalAlpha", ["NormalTexture"]);
  full("RoughnessMetalnessAlpha", ["RoughnessTexture", "MetalnessTexture"]);

  const diffuse = out.find((v) => valueName(v) === "DiffuseTexture") ?? out.find((v) => valueName(v) === "NormalTexture");
  let size = await sizeOf(bridge, archive, diffuse, notes);
  const frame = atlasFrame(values, size);
  if (frame) {
    if (takes.has("UVScaleX")) {
      out.push({ $type: "Float", UVScaleX: frame.u1 - frame.u0 }, { $type: "Float", UVScaleY: frame.v1 - frame.v0 });
      out.push({ $type: "Float", UVOffsetX: frame.u0 }, { $type: "Float", UVOffsetY: frame.v0 });
      notes.push(`One frame of an atlas: UV offset ${round(frame.u0)}, ${round(frame.v0)} and scale ${round(frame.u1 - frame.u0)}, ${round(frame.v1 - frame.v0)} (how mesh_decal applies them is unverified).`);
      size = { width: Math.max(1, Math.round(size.width * (frame.u1 - frame.u0))), height: Math.max(1, Math.round(size.height * (frame.v1 - frame.v0))) };
    } else {
      notes.push(`The world decal shows one frame of an atlas, but ${path.basename(match.shader)} has no UV offset: the whole atlas shows.`);
    }
  }
  await writeJson(bridge, archive, mi, decalMaterialJson(match.shader, out));
  return { mi, shader: match.shader, ...size, written: [mi], notes };
}

const round = (n: number) => Math.round(n * 1000) / 1000;

async function sizeOf(bridge: BridgeClient, archive: string, tex: Json | undefined, notes: string[]): Promise<{ width: number; height: number }> {
  const xbm = texturePath(tex);
  const size = xbm ? await textureSize(bridge, archive, xbm) : undefined;
  if (size) return size;
  notes.push(xbm ? `The size of ${xbm} could not be read: 1 by 1.` : "The decal has no color or normal texture: its size is 1 by 1.");
  return { width: 1, height: 1 };
}

/**
 * The part of the texture a world decal shows, as UV 0 to 1: SubRegion (pixels: X, Y, then Z wide and W
 * high), or SubUVx by SubUVy frames counted along rows (Frame). Undefined for the whole texture.
 */
export function atlasFrame(values: Json[], size: { width: number; height: number }): { u0: number; v0: number; u1: number; v1: number } | undefined {
  const get = (n: string) => values.find((v) => valueName(v) === n);
  const region = get("SubRegion");
  if (region) {
    const r = valueOf(region);
    const [x, y, w, h] = [Number(r?.X), Number(r?.Y), Number(r?.Z), Number(r?.W)];
    if ([x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 && size.width > 1 && size.height > 1 && (w < size.width || h < size.height)) {
      return { u0: x / size.width, v0: y / size.height, u1: (x + w) / size.width, v1: (y + h) / size.height };
    }
  }
  const sx = Math.max(1, Math.round(Number(valueOf(get("SubUVx") ?? { a: 1 })) || 1));
  const sy = Math.max(1, Math.round(Number(valueOf(get("SubUVy") ?? { a: 1 })) || 1));
  if (sx === 1 && sy === 1) return undefined;
  const frame = Math.max(0, Math.round(Number(valueOf(get("Frame") ?? { a: 0 })) || 0)) % (sx * sy);
  const col = frame % sx, row = Math.floor(frame / sx);
  return { u0: col / sx, v0: row / sy, u1: (col + 1) / sx, v1: (row + 1) / sy };
}

async function fromPicture(bridge: BridgeClient, archive: string, mi: string, base: string, from: { picture: string; normal?: string }, notes: string[]): Promise<MeshDecalResult> {
  if (!/\.png$/i.test(from.picture)) throw new Error(`The picture is a PNG (with see-through where the surface shows): ${from.picture}`);
  if (!fs.existsSync(from.picture)) throw new Error(`No such picture: ${from.picture}`);
  const bytes = fs.readFileSync(from.picture);
  const png = PNG.sync.read(bytes);
  let clear = 0;
  for (let i = 3; i < png.data.length; i += 4) if (png.data[i] < 255) clear++;
  if (!clear) notes.push("The picture has no see-through pixels: the whole patch shows it, as a rectangle.");
  const written: string[] = [];
  const diffuse = `${base}_d.xbm`;
  written.push(...(await writeTexture(bridge, archive, diffuse, bytes, "color")));
  const values: Json[] = [{ $type: "rRef:ITexture", DiffuseTexture: ref(diffuse) }, { $type: "Float", DiffuseAlpha: 1 }];
  if (from.normal) {
    if (!/\.png$/i.test(from.normal) || !fs.existsSync(from.normal)) throw new Error(`The normal map is a PNG that exists: ${from.normal}`);
    const normal = `${base}_n.xbm`;
    written.push(...(await writeTexture(bridge, archive, normal, fs.readFileSync(from.normal), "normal")));
    values.push({ $type: "rRef:ITexture", NormalTexture: ref(normal) }, { $type: "Float", NormalAlpha: 1 });
  }
  await writeJson(bridge, archive, mi, decalMaterialJson(MeshDecal, values));
  written.push(mi);
  return { mi, shader: MeshDecal, width: png.width, height: png.height, written, notes };
}

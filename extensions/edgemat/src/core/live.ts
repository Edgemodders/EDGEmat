// The live material (M5 step 2; design, "Toward the game's look"; REDcode #43): a layered material as a
// shader the 3D view runs per pixel, in place of the baked maps. It is the bake's math (bake.ts, masks.ts)
// written in GLSL, so the two agree: each layer's mask cut by its microblend, times its opacity, top layer
// first, each taking what the layers above leave; under it the layer's surface tiled and offset, its color
// preset times 2 times the surface's color, its roughness and metal through their In and Out presets, its
// bumps at its normal strength with the microblend's bumps added, laid over the global normal by the
// whiteout blend. What no layer covers is the bake's dark grey, rough and not metal.
//
// Why: a bake has one size for the whole garment, so a finely tiled layer blurs, and every edit bakes again.
// The shader samples each surface at the screen's own resolution, and a change to a number (a tile, an
// offset, a color, a preset, an opacity) is a uniform change (liveUniforms), not a new bake.
//
// The images are the same files the bake reads: the mask set's masks, the surfaces' textures cached by
// loadSurfaceTextures, the microblends cached by loadMicroblends (microblendLive packs each one's normal
// and mask). Nothing here ships with EDGEmat. The baked maps are still sent beside it: older REDcodes,
// glTF exports and pictures use them, and REDcode falls back to them when the shader does not compile.

import * as fs from "node:fs";
import { isFlatNormal, levelPreset, normalStrength, surfaceTextureFile, textureSide, Uncovered } from "./bake";
import { templatesByPath, type Library, type Template } from "./library";
import { CutSoftness } from "./masks";
import { microblendLive, readMicroblend } from "./microblend";
import type { OpenedSetup } from "./openSetup";
import { flatTextureValue } from "./surface";

/**
 * The contract's version (REDcode `LiveVersion`): a REDcode that draws another ignores this and shows the baked maps.
 * Raise it when `edgematSurface`'s name or signature changes: EDGEfab renames that function in `glsl` and calls it
 * from its own, to lay a part's drawings over the material (EDGEmat #34).
 */
export const LiveVersion = 1;

/** REDcode's `LiveMaterial` (REDcode `src/edgemat.ts`, #43). */
export interface LiveMaterial {
  version: number;
  /** GLSL ES 3.0: every uniform it uses, and `void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal)`. */
  glsl: string;
  /** sampler2DArray uniforms by name: one PNG per layer. REDcode scales every layer to the first's size, so the largest comes first. */
  arrays: Record<string, { layers: Uint8Array[]; colour: boolean; repeat: boolean }>;
  /** sampler2D uniforms by name. */
  textures?: Record<string, { png: Uint8Array; colour: boolean; repeat: boolean }>;
  /** float and vec4 array uniforms by name (vec4 arrays as flat numbers, four a layer). */
  uniforms: Record<string, number | number[]>;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

/** One image in an array, by its file, with its pixel count for the ordering. */
interface Slot {
  file: string;
  pixels: number;
}

/** A PNG's width times height (bytes 16 to 23), read without reading the whole file. */
function pixelsOf(file: string): number {
  const head = Buffer.alloc(24);
  const fd = fs.openSync(file, "r");
  try {
    return fs.readSync(fd, head, 0, 24, 0) === 24 ? head.readUInt32BE(16) * head.readUInt32BE(20) : 0;
  } finally {
    fs.closeSync(fd);
  }
}

/** Images for one sampler2DArray, each file once. */
class ArrayOf {
  private slots: Slot[] = [];
  add(file: string): number {
    const at = this.slots.findIndex((s) => s.file === file);
    if (at >= 0) return at;
    this.slots.push({ file, pixels: pixelsOf(file) });
    return this.slots.length - 1;
  }
  get size(): number {
    return this.slots.length;
  }
  /** The files, largest first (REDcode scales the rest to the first's size), and where each old index went. */
  ordered(): { files: string[]; moved: number[] } {
    const order = this.slots.map((s, i) => ({ s, i })).sort((a, b) => b.s.pixels - a.s.pixels || a.i - b.i);
    const moved = new Array<number>(this.slots.length);
    order.forEach((o, k) => (moved[o.i] = k));
    return { files: order.map((o) => o.s.file), moved };
  }
}

/** Per layer, what the shader is given. Indices are into the arrays, -1 for none. */
interface LiveLayer {
  mask: string;
  tiling: number;
  offset: [number, number];
  opacity: number;
  color: [number, number, number];
  colorAt: number;
  rough: { at: number; flat: number; levels: [number, number, number, number] };
  metal: { at: number; flat: number; levels: [number, number, number, number] };
  normal: { at: number; strength: number };
  micro?: { at: number; flat: number; tile: number; offset: [number, number]; strength: number };
}

interface Gathered {
  layers: LiveLayer[];
  arrays: { masks: ArrayOf; color: ArrayOf; rough: ArrayOf; metal: ArrayOf; normal: ArrayOf; micro: ArrayOf };
}

/** The layers that show (shown, with a mask), top first, and the images they need. */
function gather(o: OpenedSetup, lib: Library | undefined, dir: string, size: number): Gathered | undefined {
  const { masks, setup, info } = o;
  if (!masks) return undefined;
  lib ??= o.templates;
  const byPath = templatesByPath(lib);
  const arrays = { masks: new ArrayOf(), color: new ArrayOf(), rough: new ArrayOf(), metal: new ArrayOf(), normal: new ArrayOf(), micro: new ArrayOf() };
  const surface = (into: ArrayOf, texture: string | undefined, side: number) => {
    if (!texture) return -1;
    const fine = surfaceTextureFile(dir, texture, side);
    const file = fs.existsSync(fine) ? fine : surfaceTextureFile(dir, texture);
    return fs.existsSync(file) ? into.add(file) : -1;
  };
  // A grey map: a flat default's value, or the texture; without either, `fallback` (the bake's 0.5 or default).
  const grey = (into: ArrayOf, texture: string | undefined, fallback: number, side: number) => {
    const flat = texture ? flatTextureValue(texture) : fallback;
    const at = flat === undefined ? surface(into, texture, side) : -1;
    return { at, flat: flat ?? 0.5 };
  };
  const levels = (t: Template | undefined, kinds: ["roughLevelsIn", "roughLevelsOut"] | ["metalLevelsIn", "metalLevelsOut"], names: [string, string]): [number, number, number, number] => {
    const a = levelPreset(t, kinds[0], names[0]), b = levelPreset(t, kinds[1], names[1]);
    return [a.scale, a.bias, b.scale, b.bias];
  };
  const layers: LiveLayer[] = [];
  for (let i = info.layers.length - 1; i >= 0; i--) {
    const l = info.layers[i];
    if (!l.shown || i >= masks.files.length) continue;
    const r = setup.layers[i];
    const t = byPath.get(r.material.toLowerCase());
    const mb = readMicroblend(dir, r.microblend);
    const side = textureSide(size, l.tiling);
    const live = mb ? microblendLive(dir, r.microblend) : undefined;
    const normalTexture = isFlatNormal(t?.textures.normal) ? undefined : t?.textures.normal;
    layers.push({
      mask: masks.files[i],
      tiling: l.tiling || 1,
      offset: [r.offsetU, r.offsetV],
      opacity: Math.min(1, Math.max(0, r.opacity)),
      // A color the surface lacks shows white in the game; describeSetup gives it as 1, 1, 1.
      color: (l.color?.rgb ?? [0.5, 0.5, 0.5]).map((c) => Math.max(0, c)) as [number, number, number],
      colorAt: surface(arrays.color, t?.textures.color, side),
      // Without a template the game's defaults: white roughness, black metal.
      rough: { ...grey(arrays.rough, t?.textures.roughness, 1, side), levels: levels(t, ["roughLevelsIn", "roughLevelsOut"], [r.roughLevelsIn, r.roughLevelsOut]) },
      metal: { ...grey(arrays.metal, t?.textures.metalness, 0, side), levels: levels(t, ["metalLevelsIn", "metalLevelsOut"], [r.metalLevelsIn, r.metalLevelsOut]) },
      normal: { at: surface(arrays.normal, normalTexture, side), strength: normalStrength(t, r.normalStrength) },
      micro: mb && {
        // A flat microblend without bumps is one number; the rest are images.
        at: live && (mb.size > 1 || live.bumpy) ? arrays.micro.add(live.file) : -1,
        flat: mb.size > 1 || live?.bumpy ? -1 : mb.alpha[0] / 255,
        tile: r.mbTile,
        offset: [r.microblendOffsetU, r.microblendOffsetV],
        strength: live?.bumpy ? r.microblendNormalStrength : 0,
      },
    });
    arrays.masks.add(masks.files[i]);
  }
  return layers.length ? { layers, arrays } : undefined;
}

/** The uniforms for these layers, with array indices after ordering (`moved`). */
function uniformsOf(layers: LiveLayer[], moved: Record<keyof Gathered["arrays"], number[]>): Record<string, number[]> {
  const at = (kind: keyof Gathered["arrays"], i: number) => (i < 0 ? -1 : moved[kind][i]);
  const flat = (f: (l: LiveLayer, k: number) => number[]) => layers.flatMap(f);
  return {
    // tile, offset U, offset V, opacity
    edgematPlace: flat((l) => [l.tiling, l.offset[0], l.offset[1], l.opacity]),
    // color preset (linear), the color texture's index
    edgematTint: flat((l) => [...l.color, at("color", l.colorAt)]),
    // the mask's index, roughness, metal and normal textures' indices
    edgematMaps: flat((l, k) => [at("masks", k), at("rough", l.rough.at), at("metal", l.metal.at), at("normal", l.normal.at)]),
    // flat roughness, flat metal, normal strength, the microblend's index
    edgematFlat: flat((l) => [l.rough.flat, l.metal.flat, l.normal.strength, l.micro ? at("micro", l.micro.at) : -1]),
    // the microblend's tile, offset U, offset V, normal strength
    edgematMicro: flat((l) => (l.micro ? [l.micro.tile, l.micro.offset[0], l.micro.offset[1], l.micro.strength] : [1, 0, 0, 0])),
    // a flat microblend's mask value (-1: none or an image), unused, unused, unused
    edgematMicroFlat: flat((l) => [l.micro && l.micro.at < 0 ? l.micro.flat : -1, 0, 0, 0]),
    // In scale, In bias, Out scale, Out bias
    edgematRoughLevels: flat((l) => l.rough.levels),
    edgematMetalLevels: flat((l) => l.metal.levels),
  };
}

/** The shader for `n` layers and the samplers it has. */
function glslFor(n: number, has: { color: boolean; rough: boolean; metal: boolean; normal: boolean; micro: boolean; global: boolean }): string {
  const sampler = (on: boolean, name: string, kind = "sampler2DArray") => (on ? `uniform highp ${kind} ${name};\n` : "");
  const read = (on: boolean, expr: string, otherwise: string) => (on ? expr : otherwise);
  return `// EDGEmat's live material, contract version ${LiveVersion}: the bake's math (EDGEmat src/core/live.ts).
#define EDGEMAT_LAYERS ${n}
uniform highp sampler2DArray edgematMasks;
${sampler(has.color, "edgematColor")}${sampler(has.rough, "edgematRough")}${sampler(has.metal, "edgematMetal")}${sampler(has.normal, "edgematNormal")}${sampler(has.micro, "edgematMicroblend")}${sampler(has.global, "edgematGlobal", "sampler2D")}uniform vec4 edgematPlace[EDGEMAT_LAYERS];
uniform vec4 edgematTint[EDGEMAT_LAYERS];
uniform vec4 edgematMaps[EDGEMAT_LAYERS];
uniform vec4 edgematFlat[EDGEMAT_LAYERS];
uniform vec4 edgematMicro[EDGEMAT_LAYERS];
uniform vec4 edgematMicroFlat[EDGEMAT_LAYERS];
uniform vec4 edgematRoughLevels[EDGEMAT_LAYERS];
uniform vec4 edgematMetalLevels[EDGEMAT_LAYERS];

float edgematCut(float m, float a) { return clamp((m + a - 1.0) / ${CutSoftness.toFixed(3)} + m, 0.0, 1.0); }
float edgematThrough(float x, vec4 lv) { return clamp(lv.z * clamp(lv.x * x + lv.y, 0.0, 1.0) + lv.w, 0.0, 1.0); }

void edgematSurface(vec2 uv, inout vec4 color, inout float roughness, inout float metalness, inout vec3 normal) {
  float remain = 1.0;
  vec3 rgb = vec3(0.0);
  float rough = 0.0;
  float metal = 0.0;
  vec2 bump = vec2(0.0);
  for (int i = 0; i < EDGEMAT_LAYERS; i++) {
    vec4 place = edgematPlace[i];
    vec4 tint = edgematTint[i];
    vec4 maps = edgematMaps[i];
    vec4 flat_ = edgematFlat[i];
    vec4 micro = edgematMicro[i];
    vec2 tuv = uv * place.x + place.yz;
    vec2 muv = uv * micro.x + micro.yz;
    float m = texture(edgematMasks, vec3(uv, maps.x)).r;
    // Coverage: the mask, cut by the microblend (mask and microblend add up past 1), times the opacity.
    vec4 mb = ${read(has.micro, "flat_.w >= 0.0 ? texture(edgematMicroblend, vec3(muv, flat_.w)) : vec4(0.5, 0.5, 0.0, 1.0)", "vec4(0.5, 0.5, 0.0, 1.0)")};
    float c = m;
    if (edgematMicroFlat[i].x >= 0.0) c = edgematCut(m, edgematMicroFlat[i].x);
    else if (flat_.w >= 0.0) c = edgematCut(m, mb.b);
    c = m > 0.0 ? c : 0.0;
    float w = c * place.w * remain;
    remain -= w;
    vec3 surface = ${read(has.color, "tint.w >= 0.0 ? texture(edgematColor, vec3(tuv, tint.w)).rgb : vec3(0.5)", "vec3(0.5)")};
    rgb += w * tint.rgb * 2.0 * surface;
    float r = ${read(has.rough, "maps.y >= 0.0 ? texture(edgematRough, vec3(tuv, maps.y)).r : flat_.x", "flat_.x")};
    rough += w * edgematThrough(r, edgematRoughLevels[i]);
    float mt = ${read(has.metal, "maps.z >= 0.0 ? texture(edgematMetal, vec3(tuv, maps.z)).r : flat_.y", "flat_.y")};
    metal += w * edgematThrough(mt, edgematMetalLevels[i]);
    vec2 own = ${read(has.normal, "maps.w >= 0.0 ? texture(edgematNormal, vec3(tuv, maps.w)).rg * 2.0 - 1.0 : vec2(0.0)", "vec2(0.0)")};
    bump += w * (flat_.z * own + micro.w * (mb.rg * 2.0 - 1.0));
  }
  rgb += remain * vec3(${toLinear(Uncovered).toFixed(6)});
  rough += remain;
  color = vec4(min(rgb, vec3(1.0)), color.a);
  roughness = clamp(rough, 0.0, 1.0);
  metalness = clamp(metal, 0.0, 1.0);
  // The layers' bumps, then laid over the folds (whiteout: X and Y added, Z multiplied). The game's maps
  // point green down; three's tangent space points green up, so Y turns over at the end.
  vec3 n = normalize(vec3(bump, 1.0));
${has.global ? `  vec2 g = texture(edgematGlobal, uv).rg * 2.0 - 1.0;
  n = normalize(vec3(n.xy + g, n.z * sqrt(max(0.0, 1.0 - dot(g, g)))));
` : ""}  normal = vec3(n.x, -n.y, n.z);
}
`;
}

/**
 * A layered material as a live shader for REDcode's 3D view, from the same images and numbers the bake
 * uses. `global`: its global normal as a PNG file. `size`: the bake's side beside it; past the usual one, a
 * surface that repeats few times is sent with larger textures (textureSide). Undefined without a mask set or a layer that shows.
 */
export function liveMaterial(o: OpenedSetup, lib: Library | undefined, dir: string, global?: string, size = 0): { material: LiveMaterial; shape: string } | undefined {
  // For tests (REDcode's L4 and L5): EDGEMAT_LIVE=off sends none, =broken a shader that does not compile.
  const mode = process.env.EDGEMAT_LIVE?.toLowerCase();
  if (mode === "off") return undefined;
  const p = plan(o, lib, dir, global, size);
  if (!p) return undefined;
  if (mode === "broken") p.glsl += "\nthis is not GLSL; // EDGEMAT_LIVE=broken\n";
  const read = (f: string) => new Uint8Array(fs.readFileSync(f));
  const arrays: LiveMaterial["arrays"] = {};
  for (const [name, a] of Object.entries(p.arrays)) arrays[name] = { layers: a.files.map(read), colour: a.colour, repeat: a.repeat };
  const textures = p.global ? { edgematGlobal: { png: read(p.global), colour: false, repeat: true } } : undefined;
  return { material: { version: LiveVersion, glsl: p.glsl, arrays, textures, uniforms: p.uniforms }, shape: p.shape };
}

/**
 * The live material's numbers alone, without reading its images, and its shape: when the shape is the one
 * sent before, only the numbers changed (a tile, an offset, a color, a preset, an opacity), and REDcode can be
 * sent `uniforms` in `onDidChangeMaterials` instead of drawing the material again.
 */
export function liveUniforms(o: OpenedSetup, lib: Library | undefined, dir: string, global?: string): { uniforms: Record<string, number[]>; shape: string } | undefined {
  const p = plan(o, lib, dir, global);
  return p && { uniforms: p.uniforms, shape: p.shape };
}

/** Which files go in which sampler, the shader, its numbers, and the shape (shader and files) they make. */
function plan(o: OpenedSetup, lib: Library | undefined, dir: string, global?: string, size = 0) {
  const g = gather(o, lib, dir, size);
  if (!g) return undefined;
  const arrays: Record<string, { files: string[]; colour: boolean; repeat: boolean }> = {};
  const moved = {} as Record<keyof Gathered["arrays"], number[]>;
  const spec: [keyof Gathered["arrays"], string, boolean, boolean][] = [
    // Masks repeat past the UV square as the game's do: half the dumpster's UVs run past 1, and clamped they
    // read the mask's edge, so every layer but the base vanished there (#29, its hinges).
    ["masks", "edgematMasks", false, true],
    ["color", "edgematColor", true, true],
    ["rough", "edgematRough", false, true],
    ["metal", "edgematMetal", false, true],
    ["normal", "edgematNormal", false, true],
    ["micro", "edgematMicroblend", false, true],
  ];
  for (const [kind, name, colour, repeat] of spec) {
    const a = g.arrays[kind].ordered();
    moved[kind] = a.moved;
    if (a.files.length) arrays[name] = { files: a.files, colour, repeat };
  }
  const globalFile = global && fs.existsSync(global) ? global : undefined;
  const glsl = glslFor(g.layers.length, {
    color: g.arrays.color.size > 0,
    rough: g.arrays.rough.size > 0,
    metal: g.arrays.metal.size > 0,
    normal: g.arrays.normal.size > 0,
    micro: g.arrays.micro.size > 0,
    global: !!globalFile,
  });
  const stamp = (f: string) => `${f}:${fs.existsSync(f) ? fs.statSync(f).mtimeMs : ""}`;
  const shape = JSON.stringify([glsl, Object.entries(arrays).map(([k, a]) => [k, a.files.map(stamp)]), globalFile && stamp(globalFile)]);
  return { glsl, arrays, global: globalFile, uniforms: uniformsOf(g.layers, moved), shape };
}

// Renderable materials for REDcode's 3D view (REDcode issue #6; design, "Preview"), marked approximate.
// A multilayered material shows its baked color and shine (bake.ts: each layer's surface through its
// mask and microblend; roughness and metal through its presets); a textured material shows its own color
// texture, tinted by its BaseColorScale, and its Roughness and Metalness maps under their scale and bias.
// Its glow goes to the viewer as `emissive` (REDcode #42, 0.10.18): the Emissive mask times EmissiveColor,
// as bright as its EmissiveEV says; glass as a see-through tint (`opacity`). An older viewer, and pictures,
// get the glow's color painted into the color instead, and no glass (`RenderOptions.basic`). Bumps: a layered material's baked normal (its layers' bumps over its global normal), a textured
// one's own normal map. The game's normal maps point green down (DirectX); REDcode's viewer is three.js
// with glTF's conventions, green up, so green is turned over before sending (viewerNormal).

import * as fs from "node:fs";
import { bakeCoat, bakeColor, bakeNormal, bakeShine, bakeSide, BakeSize, isFlatNormal, loadSurfaceTextures, releaseFineTextures, textureSide, type BakeSide } from "./bake";
import type { BridgeClient } from "./bridgeClient";
import { Desk } from "./desk";
import { isFilePath, namedMaterials, meshMaterials, type HairStop, type MaterialUse } from "./find";
import { wholeTexture } from "./images";
import { liveMaterial, type LiveMaterial } from "./live";
import { readPng, resize, writePng, type Image } from "./maps";
import type { Library } from "./library";
import { openSetup, type OpenedSetup, type SetupSource } from "./openSetup";
import { onDisk, projectArchive } from "./project";

/** The shape REDcode's viewer takes (REDcode `src/edgemat.ts`): PBR maps in the mesh's UV space, as PNG bytes. */
export interface RenderedMaterial {
  baseColor?: Uint8Array;
  normal?: Uint8Array;
  roughness?: Uint8Array;
  metalness?: Uint8Array;
  /** 0 to 1, for glass: see-through, with baseColor as the tint (REDcode #42, REDcode 0.10.18). */
  opacity?: number;
  /** PNG, the glow's color in the mesh's UV space, black where it does not glow (REDcode #42). */
  emissive?: Uint8Array;
  /** How bright the glow is: EmissiveEV under 1 dims it (EV itself), from 1 up 2 ** (EV - 1), so 1 at the dimmest full glow. */
  emissiveIntensity?: number;
  /** PNG, grey, where the material shows: white shows, black is clear (REDcode #48). Left out for a solid material. */
  alphaMap?: Uint8Array;
  /** A mesh decal: a patch drawn over the surface beneath it (REDcode #48). */
  decal?: boolean;
  /** 0 to 1: a clear coat (lacquer) over the paint, for car bodies (REDcode #46, REDcode 0.10.19). */
  clearcoat?: number;
  /** PNG, grey, where the coat is (white): the coated layers' share of each pixel, in the mesh's UV space. */
  clearcoatMap?: Uint8Array;
  /** The lacquer's roughness; REDcode's default (0.03) when left out. */
  clearcoatRoughness?: number;
  /** The paint's color seen facing and at grazing angles (0 to 1 a channel), and where it turns: passed on, not drawn yet (REDcode #46). */
  coatTint?: { facing: [number, number, number]; grazing: [number, number, number]; bias: number };
  /** A layered material as a shader the viewer runs per pixel (live.ts; REDcode #43); the baked maps above stay as the fallback. */
  live?: LiveMaterial;
  fidelity: "approximate" | "checked";
}

export interface RenderOptions {
  /**
   * For a viewer without `opacity` and `emissive` (REDcode before 0.10.18) and for pictures (Reshape's views):
   * a glow's color painted into `baseColor`, and glass left out, as before REDcode #42. By default a glow goes
   * in `emissive` and glass is sent see-through.
   */
  basic?: boolean;
  /**
   * Told of each live shader sent for a setup open in an editor (`live` in renderMaterials): the material's
   * name, that setup as it was drawn, its global normal file, and the shader's shape (liveUniforms). An edit
   * that keeps the shape can then be sent to the view as uniforms alone.
   */
  onLive?: (sent: { material: string; setup: OpenedSetup; global?: string; shape: string }) => void;
}

/**
 * Glass, until it is checked against the game (design, "Toward the game's look", step 1): how much light it
 * lets through, and its finish. Unverified guesses: clear glass mostly see-through and smooth, frosted less so.
 */
const Glass = { clear: { opacity: 0.3, roughness: 0.05 }, frosted: { opacity: 0.7, roughness: 0.45 } };

export interface RenderRequest {
  /** A game path, or a .mesh file on disk (a project's copy). */
  mesh: string;
  /** The mesh appearance shown; its materials are rendered when `materials` is not given. */
  appearance?: string;
  /** The material names to render. */
  materials?: string[];
  /**
   * The largest side of the maps, in pixels: 1024 (the default), 2048 or 4096; another number goes to the next one
   * up. For a part so large that 1024 pixels over its UV square blur the surface (EDGEmat #34). A larger one takes
   * about 4 times as long per step. `live`, where a viewer runs it, is sharp at any size and needs this less.
   */
  size?: number;
}

/**
 * Renders a mesh's materials, by name. A material with nothing to show (no setup, no mask set, no
 * color texture) is left out, so the viewer keeps its flat color for it. Problems go to `log`.
 * `live`: a setup open in an editor, as edited, by the game path a material names, so a 3D view shows
 * edits not saved yet; undefined when no editor has it open. `roots` says which editors count: the folders
 * the mesh's files are read from (undefined for the game's).
 */
export async function renderMaterials(bridge: BridgeClient, lib: Library | undefined, dir: string, req: RenderRequest, log: (line: string) => void = () => {}, live?: (setup: string, roots: (string | undefined)[]) => OpenedSetup | undefined, opts: RenderOptions = {}): Promise<Record<string, RenderedMaterial>> {
  const root = isFilePath(req.mesh) ? projectArchive(req.mesh) : undefined;
  // A game path, or the copy at that path in the mesh's project when there is one. A Desk entry's mesh copy
  // sits in the entry's own project-shaped folder, so its edits are read the same way, then the project it
  // came from, if any (a prop's part materials live there only). A game mesh keeps the game's look.
  const back = new Desk(dir).sourceOf(root);
  const uses = req.materials?.length
    ? await namedMaterials(bridge, req.mesh, req.materials, [root, back])
    : (await meshMaterials(bridge, req.mesh, req.appearance ?? "default", [root, back]))[0]?.materials ?? [];
  const local = (p: string) => [root, back].map((r) => (r ? onDisk(r, p) : "")).find((f) => f && fs.existsSync(f));
  const out: Record<string, RenderedMaterial> = {};
  const size = bakeSide(req.size);
  for (const use of uses) {
    try {
      const editing = use.multilayered && use.setup ? live?.(use.setup, back ? [root, back] : [root]) : undefined;
      let maps: Maps;
      if (editing) {
        const global = await globalNormal(bridge, dir, use, local, log, size);
        await fineTextures(bridge, lib, dir, editing, size);
        const [m, shape] = layeredMaps(editing, lib, dir, global, !!opts.basic, use.coat, size, true);
        maps = m;
        if (m.baseColor && m.live && shape) opts.onLive?.({ material: use.name, setup: editing, global, shape });
      } else maps = await materialMaps(bridge, lib, dir, use, local, log, !!opts.basic, size);
      if (maps.baseColor) out[use.name] = { ...maps, fidelity: "approximate" };
    } catch (e) {
      log(`3D view, ${use.name}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      releaseFineTextures();
    }
  }
  return out;
}

type Maps = Omit<RenderedMaterial, "fidelity">;
const bytes = (png: string | Buffer | Uint8Array | undefined) => (typeof png === "string" ? fs.readFileSync(png) : png);

/**
 * A layered material's baked maps: color (or the flat color map without a mask set), roughness, metal and
 * bumps, and unless `basic` its live shader (live.ts) beside them, with the shader's shape. `global`: its
 * global normal, as a PNG file. `editing`: a setup open in an editor, whose shader keeps the usual textures,
 * so an edit's numbers still fit it (liveUniforms).
 */
function layeredMaps(opened: OpenedSetup, lib: Library | undefined, dir: string, global: string | undefined, basic: boolean, coat: MaterialUse["coat"], size: BakeSide, editing = false): [Maps, string | undefined] {
  const shine = bakeShine(opened, lib, dir, size);
  const normal = bakeNormal(opened, lib, dir, global, size);
  const live = basic ? undefined : liveMaterial(opened, lib, dir, global, editing ? 0 : size);
  return [{
    baseColor: bytes(bakeColor(opened, lib, dir, size) ?? opened.composite?.file),
    normal: normal ? writePng(viewerNormal(readPng(fs.readFileSync(normal)))) : undefined,
    roughness: bytes(shine?.roughness),
    metalness: bytes(shine?.metalness),
    live: live?.material,
    ...(coat && !basic ? coatMaps(opened, dir, coat) : {}),
  }, live?.shape];
}

/**
 * A car body's clear coat for the viewer (REDcode #46): full strength where its layers are, by the coat
 * map, and its tint passed on. Left out when the coat's layers cover nothing (a LOD body's max below its
 * min). The lacquer's roughness is REDcode's default until it is calibrated (M5 step 1).
 */
function coatMaps(opened: OpenedSetup, dir: string, coat: NonNullable<MaterialUse["coat"]>): Partial<Maps> {
  const baked = bakeCoat(opened, dir, coat.layerMin, coat.layerMax);
  if (!baked) return {};
  const unit = (c: [number, number, number]) => c.map((x) => Math.round((x / 255) * 1000) / 1000) as [number, number, number];
  return { clearcoat: 1, clearcoatMap: bytes(baked.file), coatTint: { facing: unit(coat.tintFacing), grazing: unit(coat.tintGrazing), bias: coat.tintBias } };
}

/** For a larger bake: the larger textures of the layers that repeat too few times for the usual ones. */
async function fineTextures(bridge: BridgeClient, lib: Library | undefined, dir: string, opened: OpenedSetup, size: BakeSide): Promise<void> {
  if (size === BakeSize) return;
  const fine = new Map<number, string[]>();
  opened.info.layers.forEach((l, i) => {
    const side = textureSide(size, l.tiling);
    if (l.shown && side !== textureSide(BakeSize, l.tiling)) fine.set(side, [...(fine.get(side) ?? []), opened.setup.layers[i].material]);
  });
  for (const [side, materials] of fine) await loadSurfaceTextures(bridge, lib ?? opened.templates, dir, materials, side);
}

/** A texture as a PNG file, from the mesh's project when it has a copy there, else from the game, at most `size` on its longer side. */
function textureFile(bridge: BridgeClient, dir: string, p: string, local: (p: string) => string | undefined, size: BakeSide): Promise<string> {
  const file = local(p);
  return wholeTexture(bridge, dir, file ? { file } : { gamePath: p }, size);
}

/** A layered material's global normal (a garment's folds) as a PNG file; undefined when it is flat or cannot be read. */
async function globalNormal(bridge: BridgeClient, dir: string, use: MaterialUse, local: (p: string) => string | undefined, log: (line: string) => void, size: BakeSide): Promise<string | undefined> {
  if (isFlatNormal(use.globalNormal)) return undefined;
  try {
    return await textureFile(bridge, dir, use.globalNormal!, local, size);
  } catch (e) {
    log(`3D view, ${use.name}: ${use.globalNormal}: ${e instanceof Error ? e.message : String(e)}`);
    return undefined;
  }
}

/**
 * A game normal map (green down, blue often 0 since the game keeps two channels) as REDcode's viewer reads
 * one: green up, blue rebuilt from red and green.
 */
export function viewerNormal(map: Image): Image {
  const out: Image = { width: map.width, height: map.height, data: new Uint8Array(map.data.length) };
  for (let i = 0; i < map.data.length; i += 4) {
    const x = map.data[i] / 127.5 - 1, y = -(map.data[i + 1] / 127.5 - 1);
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    out.data[i] = map.data[i];
    out.data[i + 1] = 255 - map.data[i + 1];
    out.data[i + 2] = Math.round((z * 0.5 + 0.5) * 255);
    out.data[i + 3] = 255;
  }
  return out;
}

/** The maps that show a material: its colors (undefined when there are none to show) and, when it has them, its shine. */
async function materialMaps(bridge: BridgeClient, lib: Library | undefined, dir: string, use: MaterialUse, local: (p: string) => string | undefined, log: (line: string) => void, basic: boolean, size: BakeSide): Promise<Maps> {
  if (use.multilayered) {
    if (!use.setup) return {};
    const file = local(use.setup);
    const source: SetupSource = file ? { file, gamePath: use.setup } : { gamePath: use.setup };
    const opened = await openSetup(bridge, lib, dir, source, use.mask ? local(use.mask) ?? use.mask : undefined);
    await fineTextures(bridge, lib, dir, opened, size);
    return layeredMaps(opened, lib, dir, await globalNormal(bridge, dir, use, local, log, size), basic, use.coat, size)[0];
  }
  const texture = (p: string) => textureFile(bridge, dir, p, local, size);
  // A map that cannot be read is taken as the default's flat value, so one bad texture leaves the rest.
  const read = async (p: string | undefined): Promise<Image | undefined> => {
    if (!p) return undefined;
    try {
      return readPng(fs.readFileSync(await texture(p)));
    } catch (e) {
      log(`3D view, ${use.name}: ${p}: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  };
  // An eye's maps at the size the game shows its iris (IrisSize).
  const sized = (img: Image | undefined) => (img && use.irisZoom ? zoomIris(img, use.irisZoom) : img);
  const bumps = isFlatNormal(use.normal) ? undefined : sized(await read(use.normal));
  const normal = bumps && writePng(viewerNormal(bumps));
  if (use.decal && !basic) {
    const d = use.decal;
    const diffuse = await read(d.diffuse);
    if (!diffuse) return {};
    const baked = bakeDecal(diffuse, d.gradient ? await read(d.gradient) : undefined, d.mask ? await read(d.mask) : undefined, d.color, d.alpha);
    return { baseColor: writePng(baked.color), alphaMap: baked.alpha && writePng(baked.alpha), decal: true, normal };
  }
  if (use.hair) {
    // Hair strands: colored from the hair profile, see-through by Strand_Alpha. A picture (basic) gets the
    // colors only. Its shine is flat from RoughnessScale and RoughnessBias (unverified).
    const h = use.hair;
    const [id, along, alpha] = [await read(h.id), await read(h.gradient), await read(h.alpha)];
    if (!id && !along) return {};
    const baked = bakeHair(id, along, basic ? undefined : alpha, h.idStops, h.rootToTipStops, h.cutoff);
    const rough = Math.max(0, Math.min(1, (use.shine?.roughnessScale ?? 1) + (use.shine?.roughnessBias ?? 0)));
    return { baseColor: writePng(baked.color), ...(baked.alpha ? { alphaMap: writePng(baked.alpha) } : {}), roughness: writePng(flat(rough)) };
  }
  if (use.eyeShadow) {
    // The eye's wet shadow shell: a soft shadow blended over the eye, drawn as a decal (REDcode #48's fields),
    // so it never covers the eye. A picture (basic) leaves it out.
    if (basic) return {};
    const s = use.eyeShadow;
    const alpha = eyeShadowAlpha(await read(s.mask), s.intensity, s.exponent);
    return { baseColor: writePng(flatColor(s.color)), alphaMap: writePng(alpha), decal: true };
  }
  if (use.glass) {
    if (basic) return {};
    // Glass: its tint (the GlassTint texture times TintColor) as the color, see-through and smooth.
    const g = use.glass;
    const look = g.frosted ? Glass.frosted : Glass.clear;
    return { baseColor: writePng(shade(await read(g.tintTexture), [g.tint[0] / 255, g.tint[1] / 255, g.tint[2] / 255], undefined)), normal, roughness: writePng(flat(look.roughness)), opacity: look.opacity };
  }
  const color = use.baseColor ? await texture(use.baseColor) : undefined;
  // A skin look's tone over its color texture (skin.mt's TintColor at TintScale; unverified).
  // An eye's iris color from its gradient (eye_gradient.mt; unverified).
  let toned = use.skinTone && color ? skinTone(readPng(fs.readFileSync(color)), await read(use.skinTone.mask), use.skinTone.color, use.skinTone.scale) : undefined;
  if (use.iris && color) {
    const mask = await read(use.iris.mask);
    if (mask) toned = irisColor(toned ?? readPng(fs.readFileSync(color)), mask, use.iris.stops);
  }
  if (use.irisZoom && color) toned = sized(toned ?? readPng(fs.readFileSync(color)));
  const glowMask = use.glow?.mask ? await read(use.glow.mask) : undefined;
  // A glow whose mask cannot be read is left out, not spread over the whole part.
  const g = use.glow && (!use.glow.mask || glowMask) ? use.glow : undefined;
  let baseColor: Uint8Array | undefined;
  let glow: Pick<Maps, "emissive" | "emissiveIntensity"> = {};
  if (!use.tint && !g) baseColor = toned ? writePng(toned) : bytes(color);
  else if (color || g) {
    const image = toned ?? (color ? readPng(fs.readFileSync(color)) : undefined);
    if (g && !basic) {
      // The lit color under the glow goes dark where it glows, as before; the glow itself is the viewer's to draw.
      baseColor = writePng(shade(image, use.tint, { mask: glowMask, color: [0, 0, 0], ev: g.ev }));
      const emissive = glowColor(glowMask, g.color);
      glow = { emissive: writePng(emissive), emissiveIntensity: viewerGlow(glowIntensity(g.ev), emissive) };
    } else baseColor = writePng(shade(image, use.tint, g && { mask: glowMask, color: g.color, ev: g.ev }));
  }
  if (!baseColor) return {};
  // A cut-out (enableMask): what its color texture's alpha leaves out is not drawn (REDcode #48's alphaMap).
  const cut = use.cutout && color && !basic ? cutoutMap(readPng(fs.readFileSync(color)), use.cutout.threshold) : undefined;
  const alphaMap = cut && writePng(cut);
  if (!use.shine) return { baseColor, normal, ...glow, ...(alphaMap ? { alphaMap } : {}) };
  const s = use.shine;
  const roughness = scaled(sized(await read(s.roughness)), 1, s.roughnessScale ?? 1, s.roughnessBias ?? 0);
  const metal = scaled(await read(s.metalness), 0, s.metalnessScale ?? 1, s.metalnessBias ?? 0);
  return { baseColor, normal, roughness: writePng(roughness.image), metalness: metal.most >= 0.01 ? writePng(metal.image) : undefined, ...glow, ...(alphaMap ? { alphaMap } : {}) };
}

/**
 * A mesh decal's color and see-through (REDcode #48), read from the game's textures (unverified against the
 * game's shader). Plain (mesh_decal.mt and kin): the picture's color times DiffuseColor, its alpha times
 * DiffuseAlpha. Gradient recolor: the picture's grey picks a color from the gradient strip (its middle row),
 * and the see-through is the strip's alpha there times the mask's grey, the picture's alpha and DiffuseAlpha.
 * The game picks the strip's color per screen pixel from the smoothly filtered grey, so a color's edge is a
 * smooth line; picked per texel, the edges follow the texel grid (#29: the dumpster's graffiti, a 512 × 256
 * grey, showed steps up close). So the grey is enlarged smoothly first, to `DecalGrow` times its size and at
 * least the mask's, at most `DecalMaxSide` a side. `alpha` is left out when every pixel shows.
 */
export function bakeDecal(diffuse: Image, gradient: Image | undefined, mask: Image | undefined, color: [number, number, number] | undefined, diffuseAlpha: number): { color: Image; alpha?: Image } {
  if (gradient) diffuse = decalGrown(diffuse, mask);
  const { width: w, height: h } = diffuse;
  const m = mask && (mask.width !== w || mask.height !== h ? resize(mask, w, h, false) : mask);
  const out = new Uint8Array(w * h * 4), a = new Uint8Array(w * h * 4);
  const tint = color ? color.map((c) => c / 255) : [1, 1, 1];
  const strength = Math.max(0, Math.min(1, diffuseAlpha));
  const row = gradient ? Math.floor(gradient.height / 2) : 0;
  let clear = false;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    let r: number, g: number, b: number, alpha = (diffuse.data[i + 3] / 255) * strength;
    if (gradient) {
      const x = (diffuse.data[i] / 255) * (gradient.width - 1);
      const x0 = Math.floor(x), x1 = Math.min(gradient.width - 1, x0 + 1), t = x - x0;
      const at = (xx: number, k: number) => gradient.data[(row * gradient.width + xx) * 4 + k];
      [r, g, b] = [0, 1, 2].map((k) => (at(x0, k) * (1 - t) + at(x1, k) * t) * tint[k]);
      alpha *= (at(x0, 3) * (1 - t) + at(x1, 3) * t) / 255;
      if (m) alpha *= m.data[i] / 255;
    } else {
      [r, g, b] = [0, 1, 2].map((k) => diffuse.data[i + k] * tint[k]);
    }
    out[i] = Math.round(r);
    out[i + 1] = Math.round(g);
    out[i + 2] = Math.round(b);
    out[i + 3] = 255;
    const v = Math.round(Math.max(0, Math.min(1, alpha)) * 255);
    if (v < 250) clear = true;
    a[i] = a[i + 1] = a[i + 2] = v;
    a[i + 3] = 255;
  }
  return { color: { width: w, height: h, data: out }, alpha: clear ? { width: w, height: h, data: a } : undefined };
}

/** How much a gradient decal's grey is enlarged before its colors are picked, and the largest side it may reach. */
export const DecalGrow = 4;
export const DecalMaxSide = 2048;

/** A gradient decal's grey enlarged smoothly (bilinear) for the color pick: see bakeDecal. */
export function decalGrown(diffuse: Image, mask: Image | undefined): Image {
  const { width: w, height: h } = diffuse;
  let f = Math.max(DecalGrow, mask ? Math.max(mask.width / w, mask.height / h) : 1);
  f = Math.min(f, DecalMaxSide / Math.max(w, h));
  if (f <= 1) return diffuse;
  return resize(diffuse, Math.round(w * f), Math.round(h * f), false);
}

/**
 * A skin look's tone over its color texture (unverified against the game's shader): each texel moves toward
 * itself times the tint color, by `scale` times the mask's red (all of it without a mask). A multiply keeps the
 * six tones in their names' order, pale to dark (the light tints of senna and almond darken a little; a first
 * reading over the texture's mean lightened them past pale, EDGEweb's SK2). The texture's alpha is kept.
 */
export function skinTone(albedo: Image, mask: Image | undefined, tint: [number, number, number], scale: number): Image {
  const { width: w, height: h } = albedo;
  const m = mask && (mask.width !== w || mask.height !== h ? resize(mask, w, h, false) : mask);
  const out = new Uint8Array(albedo.data.length);
  for (let i = 0; i < albedo.data.length; i += 4) {
    const t = Math.max(0, Math.min(1, scale * (m ? m.data[i] / 255 : 1)));
    for (let k = 0; k < 3; k++) {
      const a = albedo.data[i + k];
      const target = (tint[k] * a) / 255;
      out[i + k] = Math.round(a + (target - a) * t);
    }
    out[i + 3] = albedo.data[i + 3];
  }
  return { width: w, height: h, data: out };
}

/**
 * An eye's iris colored from its gradient (unverified against the game's shader): where the iris mask's alpha
 * is, the texture moves toward the gradient's color at the mask's grey. The texture's alpha is kept.
 */
export function irisColor(albedo: Image, mask: Image, stops: HairStop[]): Image {
  const { width: w, height: h } = albedo;
  const m = mask.width !== w || mask.height !== h ? resize(mask, w, h, false) : mask;
  const out = new Uint8Array(albedo.data.length);
  for (let i = 0; i < albedo.data.length; i += 4) {
    const t = m.data[i + 3] / 255;
    const c = hairGradientAt(stops, m.data[i] / 255);
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(albedo.data[i + k] + (c[k] - albedo.data[i + k]) * t);
    out[i + 3] = albedo.data[i + 3];
  }
  return { width: w, height: h, data: out };
}

/**
 * An eye's texture with its iris at the size the game shows it (MaterialUse.irisZoom): inside `radius` of the
 * middle each pixel takes the texture at `scale` times its distance from the middle, fading back to the plain
 * texture over `margin`. Outside them nothing changes.
 */
export function zoomIris(img: Image, zoom: { scale: number; radius: number; margin: number }): Image {
  const { width: w, height: h } = img;
  const out = new Uint8Array(img.data);
  const end = zoom.radius + zoom.margin;
  const reach = Math.ceil(end * w) + 1, reachY = Math.ceil(end * h) + 1;
  const cx = w / 2, cy = h / 2;
  for (let y = Math.max(0, Math.floor(cy - reachY)); y < Math.min(h, cy + reachY); y++) {
    for (let x = Math.max(0, Math.floor(cx - reach)); x < Math.min(w, cx + reach); x++) {
      const dx = (x + 0.5 - cx) / w, dy = (y + 0.5 - cy) / h;
      const r = Math.hypot(dx, dy);
      if (r >= end) continue;
      const share = r <= zoom.radius ? 1 : (end - r) / zoom.margin;
      const sx = Math.max(0, Math.min(w - 1, cx + dx * zoom.scale * w - 0.5)), sy = Math.max(0, Math.min(h - 1, cy + dy * zoom.scale * h - 0.5));
      const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
      const fx = sx - x0, fy = sy - y0;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 4; k++) {
        const at = (xx: number, yy: number) => img.data[(yy * w + xx) * 4 + k];
        const near = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
        out[i + k] = Math.round(img.data[i + k] + (near - img.data[i + k]) * share);
      }
    }
  }
  return { width: w, height: h, data: out };
}

/** A hair profile gradient's color at `t` (0 to 1), straight between its stops; white when it has none. */
export function hairGradientAt(stops: HairStop[], t: number): [number, number, number] {
  if (!stops.length) return [255, 255, 255];
  if (t <= stops[0][0]) return [stops[0][1], stops[0][2], stops[0][3]];
  for (let k = 1; k < stops.length; k++) {
    const [p1, ...c1] = stops[k];
    if (t <= p1) {
      const [p0, ...c0] = stops[k - 1];
      const f = p1 > p0 ? (t - p0) / (p1 - p0) : 1;
      return [0, 1, 2].map((j) => c0[j] + (c1[j] - c0[j]) * f) as [number, number, number];
    }
  }
  const last = stops[stops.length - 1];
  return [last[1], last[2], last[3]];
}

/**
 * Where along the strand the game reads a Strand_Gradient texel, from its value in the PNG REDbridge exports:
 * through the sRGB curve. Fitted 2026-12-18 to the hair check in the game: read as the PNG's value, the root's
 * quarter of a gradient would cover 29% of the strands that show, but the game showed it only as a thin edge
 * at the base; through the curve it covers 1%, with the tip's half over most of the hair, as seen. Why (the
 * texture is linear, isGamma 0; how the PNG is made) is unverified.
 */
export function strandPosition(v: number): number {
  const x = Math.max(0, Math.min(1, v));
  if (hairTuning.active) return Math.max(0, Math.min(1, Math.pow(x, 1 / hairTuning.curve) + hairTuning.shift));
  return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

/**
 * Test values for the Tune Hair panel (a measuring tool, 2026-12-18): while `active`, the strand position is
 * v^(1/curve) + shift, the ID gradient is mixed in by `idMix` (0 none, 1 multiplied in full), and the color is
 * darkened by `darken` (0 to 1). Inactive, bakeHair draws by the measured rule alone.
 */
export const hairTuning = { active: false, curve: 2.2, shift: 0, idMix: 0, darken: 0 };

export function setHairTuning(t: Partial<typeof hairTuning>): void {
  Object.assign(hairTuning, t);
}

/**
 * Hair strands' color and see-through: each texel's color is the root-to-tip gradient at Strand_Gradient's
 * red (read through strandPosition), over the whole lookup; its see-through Strand_Alpha's red, cleared under `cutoff`. Measured in the game
 * 2026-12-18 (testing, "Hair check", sets 1 and 2): the ID gradient does not color hair (pieces whose ID
 * gradient was red, green and blue over a white root-to-tip came out white), and the sample count does not
 * shorten the gradient. `id` and `idStops` are kept for callers and no longer used. The maps are taken at the
 * largest one's size. `alpha` is left out when every pixel shows.
 */
export function bakeHair(_id: Image | undefined, along: Image | undefined, alpha: Image | undefined, _idStops: HairStop[], rootToTip: HairStop[], cutoff: number): { color: Image; alpha?: Image } {
  const maps = [along, alpha].filter((m): m is Image => !!m);
  if (!maps.length) return { color: { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) } };
  const w = Math.max(...maps.map((m) => m.width)), h = Math.max(...maps.map((m) => m.height));
  const fit = (m: Image | undefined) => m && resize(m, w, h, false);
  const [g0, a0] = [fit(along), fit(alpha)];
  // The Tune Hair panel's ID mix and darkening, while it is open (hairTuning).
  const t = hairTuning.active ? hairTuning : undefined;
  const i0 = t && t.idMix > 0 ? fit(_id) : undefined;
  const out = new Uint8Array(w * h * 4), a = new Uint8Array(w * h * 4);
  let clear = false;
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    const c2 = g0 ? hairGradientAt(rootToTip, strandPosition(g0.data[i] / 255)) : [255, 255, 255];
    const c1 = i0 ? hairGradientAt(_idStops, i0.data[i] / 255) : undefined;
    const dark = t ? 1 - t.darken : 1;
    for (let k = 0; k < 3; k++) out[i + k] = Math.round(c2[k] * (c1 ? 1 - t!.idMix + (t!.idMix * c1[k]) / 255 : 1) * dark);
    out[i + 3] = 255;
    let v = a0 ? a0.data[i] : 255;
    if (v / 255 < cutoff) v = 0;
    if (v < 250) clear = true;
    a[i] = a[i + 1] = a[i + 2] = v;
    a[i + 3] = 255;
  }
  return { color: { width: w, height: h, data: out }, alpha: clear ? { width: w, height: h, data: a } : undefined };
}

/**
 * A cut-out's alpha map: white where the color texture's alpha reaches `threshold` (0 to 1), black where it
 * does not. Undefined when nothing is cut. A threshold of 1 keeps only fully solid pixels.
 */
export function cutoutMap(color: Image, threshold: number): Image | undefined {
  const t = Math.max(0, Math.min(1, threshold)) * 255;
  const out = new Uint8Array(color.width * color.height * 4);
  let cut = false;
  for (let i = 0; i < out.length; i += 4) {
    const show = color.data[i + 3] >= t - 0.5 && color.data[i + 3] > 0;
    if (!show) cut = true;
    out[i] = out[i + 1] = out[i + 2] = show ? 255 : 0;
    out[i + 3] = 255;
  }
  return cut ? { width: color.width, height: color.height, data: out } : undefined;
}

/**
 * An eye shadow shell's see-through (unverified against the game's shader): its mask's alpha to the power
 * `exponent`, times `intensity`; all clear without a mask.
 */
export function eyeShadowAlpha(mask: Image | undefined, intensity: number, exponent: number): Image {
  if (!mask) return flat(0);
  const out = new Uint8Array(mask.width * mask.height * 4);
  for (let i = 0; i < out.length; i += 4) {
    const v = Math.max(0, Math.min(1, Math.pow(mask.data[i + 3] / 255, Math.max(0.01, exponent)) * intensity));
    out[i] = out[i + 1] = out[i + 2] = Math.round(v * 255);
    out[i + 3] = 255;
  }
  return { width: mask.width, height: mask.height, data: out };
}

/** A small flat color map (0 to 255 a channel). */
function flatColor(c: [number, number, number]): Image {
  return { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : c[i % 4])) };
}

/** A small flat grey map. */
function flat(v: number): Image {
  const b = Math.round(Math.max(0, Math.min(1, v)) * 255);
  return { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4).map((_, i) => (i % 4 === 3 ? 255 : b)) };
}

/** EmissiveEV as a viewer's glow strength: off at 0 or below, dimming under 1 (design, "How glow works in the game"), 2 ** (EV - 1) from 1 up. */
export function glowIntensity(ev: number): number {
  return ev <= 0 ? 0 : ev < 1 ? ev : 2 ** (ev - 1);
}

/**
 * The most a viewer's glow is sent at: its brightest channel times the strength. REDcode's view has no bloom
 * or exposure of its own (the game has both), so a stronger glow only clips to flat white and loses its color
 * (EDGEweb's run of 2026-12-03: the vending machine's cyan back, EV about 4.2, came out white, 248, 253, 253;
 * through three.js's ACES curve at Light 1x, 1.5 gives a pale 201, 232, 231 and 1 a cyan 175, 218, 218). Capped, a glow
 * keeps its color and stays the brightest thing in view; above the cap the view cannot tell glows apart.
 * How the view's light and exposure should match the game is M5's step 3 (design, "Toward the game's look").
 */
export const ViewerGlowMost = 1;

/** A glow's strength for the viewer: the game's, capped so the glow's brightest channel stays under ViewerGlowMost. */
export function viewerGlow(intensity: number, emissive: Image): number {
  let most = 0;
  for (let i = 0; i < emissive.data.length; i += 4) most = Math.max(most, emissive.data[i], emissive.data[i + 1], emissive.data[i + 2]);
  return most ? Math.min(intensity, ViewerGlowMost / (most / 255)) : intensity;
}

/** The glow's color through its Emissive mask (each channel), black where the mask is; the color all over without a mask. */
export function glowColor(mask: Image | undefined, color: [number, number, number]): Image {
  const src = mask ?? { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4).fill(255) };
  const out: Image = { width: src.width, height: src.height, data: new Uint8Array(src.data.length) };
  for (let i = 0; i < src.data.length; i += 4) {
    for (let c = 0; c < 3; c++) out.data[i + c] = Math.round((color[c] * src.data[i + c]) / 255);
    out.data[i + 3] = 255;
  }
  return out;
}

/**
 * A grey map as the game reads it: scale × map + bias, clamped to 0 to 1, from the map's red channel (a flat
 * `flat` without one). `most`: the highest value, so a metal map with no metal can be left out.
 */
export function scaled(map: Image | undefined, flat: number, scale: number, bias: number): { image: Image; most: number } {
  const src = map ?? { width: 1, height: 1, data: new Uint8Array([flat * 255, flat * 255, flat * 255, 255]) };
  const image: Image = { width: src.width, height: src.height, data: new Uint8Array(src.width * src.height * 4) };
  let most = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.max(0, Math.min(1, scale * (src.data[i] / 255) + bias));
    most = Math.max(most, v);
    const b = Math.round(v * 255);
    image.data[i] = image.data[i + 1] = image.data[i + 2] = b;
    image.data[i + 3] = 255;
  }
  return { image, most };
}

/**
 * The color texture (white without one) times the tint, then the glow's color laid over it by the mask's
 * brightness (all of it without a mask), fully from EmissiveEV 1 and fading out towards 0. An approximation
 * until the viewer draws glow itself: it shows the glow's color, not its light.
 */
export function shade(color: Image | undefined, tint: [number, number, number] | undefined, glow: { mask?: Image; color: [number, number, number]; ev: number } | undefined): Image {
  const size = color ?? glow?.mask ?? { width: 1, height: 1 };
  const out: Image = { width: size.width, height: size.height, data: new Uint8Array(size.width * size.height * 4) };
  if (color) out.data.set(color.data);
  else out.data.fill(255);
  const t = tint ?? [1, 1, 1];
  const mask = glow?.mask && (glow.mask.width !== out.width || glow.mask.height !== out.height) ? resize(glow.mask, out.width, out.height) : glow?.mask;
  const strength = glow ? Math.min(1, Math.max(0, glow.ev)) : 0;
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  for (let i = 0; i < out.data.length; i += 4) {
    const m = glow ? strength * (mask ? (0.2126 * mask.data[i] + 0.7152 * mask.data[i + 1] + 0.0722 * mask.data[i + 2]) / 255 : 1) : 0;
    for (let c = 0; c < 3; c++) out.data[i + c] = clamp(out.data[i + c] * t[c] * (1 - m) + (glow ? glow.color[c] * (mask ? mask.data[i + c] / 255 : 1) : 0) * m);
  }
  return out;
}

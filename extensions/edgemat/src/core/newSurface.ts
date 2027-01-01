// New surfaces (design, "Match a picture", T3): a surface made from a picture, for when no game surface fits.
// Written into the project as an .mltemplate of its own with three textures beside it (color, bumps, shine),
// at a path the game does not have, so no game file is replaced. Layers use it as they use the game's.
// The file is written from scratch: no presets or textures of a game surface are in it.
//
// The name carries a short hash of the picture and its settings: the same picture makes the same surface, two
// mods' surfaces do not collide, and an image cached by game path never goes stale.

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { writeTexture } from "./apply";
import type { BridgeClient } from "./bridgeClient";
import { addOwnTemplate, parseTemplate, type Template } from "./library";
import { makeSeamless, normalMap, readPng, resize, roughnessMap, squareCrop, tiling, writePng } from "./maps";
import { setSurfaceMean } from "./surface";
import { materialSlug, ShineValues, type MadeBy, type Shine } from "./material";
import { readOwnTemplates } from "./newColor";
import { onDisk, writeJson } from "./project";

type Json = Record<string, any>;

/** Where made surfaces go. The last folder is New colors' `edgemat`, so a new color is added to the file itself. */
export const MadeSurfaces = "base\\surfaces\\materials\\made\\edgemat";

/** A flat metal map, all 0: the metal presets below give the value. One of the game's own files, named only. */
const BlackMap = "base\\surfaces\\materials\\default\\black.xbm";

/** The color preset that shows the picture's own colors: the game draws a layer as preset × 2 × texture. */
export const AsPicture = "null_null";

export interface NewSurface {
  /** In a few words; made into the file name (`old planks` → `old_planks_1a2b3c`). */
  name: string;
  /** The picture, as PNG. Cropped square and made seamless where it does not tile. */
  image: Buffer;
  /** Bumps read from the picture: 0 flat, 1 moderate, 2 strong. Default 1. */
  bumps?: number;
  shine?: Shine;
  metal?: boolean;
  /** How many times it repeats for each repeat of a layer (the surface's own multiplier). Default 1. */
  tiling?: number;
  made?: MadeBy;
}

export interface NewSurfaceResult {
  /** The surface's game path: a layer's surface. */
  surface: string;
  template: Template;
  /** Files written into source\archive, as game paths; empty when the project had this surface already. */
  written: string[];
  /** Files written into source\raw (the textures' pictures and the record), as paths on disk. */
  raw: string[];
  /** The directions the picture's edges were blended in to tile; none when it tiled already. */
  blended: ("across" | "down")[];
  /** The project had this very surface already, so nothing was written. */
  existed: boolean;
}

const cname = (s: string) => ({ $type: "CName", $storage: "string", $value: s });
const file = (p: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: p }, Flags: "Default" });
const level = (n: string, scale: number, bias: number) => ({ $type: "Multilayer_LayerTemplateOverridesLevels", n: cname(n), v: { Elements: [scale, bias] } });
const strength = (n: string, v: number) => ({ $type: "Multilayer_LayerTemplateOverridesNormalStrength", n: cname(n), v });

/** A surface's file as WolvenKit JSON. `null` is each list's default, as in the game's own surfaces. */
export function surfaceJson(textures: { color: string; normal: string; roughness: string }, opts: { bumps?: number; shine?: Shine; metal?: boolean; tiling?: number } = {}): Json {
  const shine = ShineValues[opts.shine ?? "satin"];
  return {
    Header: { WolvenKitVersion: "9.1.0", WKitJsonVersion: "0.0.9", GameVersion: 2310, DataType: "CR2W" },
    Data: {
      Version: 195,
      BuildVersion: 0,
      RootChunk: {
        $type: "Multilayer_LayerTemplate",
        colorMaskLevelsIn: { Elements: [1, 0] },
        colorMaskLevelsOut: { Elements: [0, 0] },
        colorTexture: file(textures.color),
        cookingPlatform: "PLATFORM_PC",
        defaultOverrides: {
          $type: "Multilayer_LayerOverrideSelection",
          colorScale: cname(AsPicture),
          metalLevelsIn: cname("null"),
          metalLevelsOut: cname("null"),
          normalStrength: cname("null"),
          roughLevelsIn: cname("null"),
          roughLevelsOut: cname("null"),
        },
        metalnessTexture: file(BlackMap),
        normalTexture: file(textures.normal),
        overrides: {
          $type: "Multilayer_LayerTemplateOverrides",
          colorScale: [{ $type: "Multilayer_LayerTemplateOverridesColor", n: cname(AsPicture), v: { Elements: [0.5, 0.5, 0.5] } }],
          metalLevelsIn: [level("null", 1, 0)],
          metalLevelsOut: [level("null", 0, opts.metal ? 1 : 0), level("not_metal", 0, 0), level("metal", 0, 1)],
          normalStrength: [strength("null", (opts.bumps ?? 1) > 0 ? 1 : 0), ...[0, 0.25, 0.5, 0.75, 1, 1.5, 2].map((v) => strength(`bumps_${Math.round(v * 100)}`, v))],
          roughLevelsIn: [level("null", 1, 0)],
          roughLevelsOut: [
            level("null", shine.scale, shine.bias),
            // The derived map averages mid grey, so each averages the number it is named for.
            ...[10, 20, 30, 40, 50, 60, 70, 80, 90].map((v) => {
              const scale = Math.min(0.3, (2 * Math.min(v, 100 - v)) / 100);
              return level(`rough_${v}`, scale, Math.round((v / 100 - scale / 2) * 1000) / 1000);
            }),
          ],
        },
        roughnessTexture: file(textures.roughness),
        tilingMultiplier: opts.tiling ?? 1,
      },
      EmbeddedFiles: [],
    },
  };
}

/**
 * Makes a surface from a picture, in a project's (or a Desk entry's) source\archive. The surface is added to
 * the library's lookups, so it can go on a part or a layer at once.
 */
export async function writeSurface(bridge: BridgeClient, archive: string, s: NewSurface): Promise<NewSurfaceResult> {
  const bumps = Math.max(0, Math.min(2, s.bumps ?? 1)), shine = s.shine ?? "satin", repeats = Math.max(0.1, Math.min(100, s.tiling ?? 1));
  const id = crypto.createHash("sha1").update(s.image).update(JSON.stringify([1, bumps, shine, !!s.metal, repeats])).digest("hex").slice(0, 6);
  const base = `${MadeSurfaces}\\${materialSlug(s.name)}_${id}`;
  const surface = `${base}.mltemplate`;
  const textures = { color: `${base}_d.xbm`, normal: `${base}_n.xbm`, roughness: `${base}_r.xbm` };
  const json = surfaceJson(textures, { bumps, shine, metal: s.metal, tiling: repeats });

  if ([surface, ...Object.values(textures)].every((p) => fs.existsSync(onDisk(archive, p)))) {
    // It may carry colors added since: read as it is on disk.
    const template = (await readOwnTemplates(bridge, archive, [surface]))[0] ?? parseTemplate(surface, json);
    addOwnTemplate(template, archive);
    return { surface, template, written: [], raw: [], blended: [], existed: true };
  }

  const square = squareCrop(readPng(s.image));
  const tiles = tiling(square);
  const blended = [...(tiles.across ? [] : ["across" as const]), ...(tiles.down ? [] : ["down" as const])];
  const seamless = blended.length ? makeSeamless(square, undefined, { across: !tiles.across, down: !tiles.down }) : square;
  // No larger than the picture calls for: a small patch gains nothing at 1024.
  const side = Math.min(1024, Math.max(256, 2 ** Math.ceil(Math.log2(square.width))));
  const map = resize(seamless, side, side);
  const mean = [0, 0, 0];
  for (let i = 0; i < side * side; i++) for (let k = 0; k < 3; k++) { const c = map.data[i * 4 + k] / 255; mean[k] += c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  for (let k = 0; k < 3; k++) mean[k] = Math.round((mean[k] / (side * side)) * 1e5) / 1e5;
  setSurfaceMean(textures.color, mean as [number, number, number]);
  const written: string[] = [];
  written.push(...(await writeTexture(bridge, archive, textures.color, writePng(map), "surfaceColor")));
  written.push(...(await writeTexture(bridge, archive, textures.normal, writePng(normalMap(map, bumps || 1)), "surfaceNormal")));
  written.push(...(await writeTexture(bridge, archive, textures.roughness, writePng(roughnessMap(map)), "surfaceRough")));
  await writeJson(bridge, archive, surface, json);
  written.push(surface);

  const rawBase = onDisk(path.resolve(archive, "..", "raw"), base);
  const record = `${rawBase}.edgemat.json`;
  fs.writeFileSync(record, JSON.stringify({ made: new Date().toISOString(), tool: "EDGEmat", name: s.name, ...s.made, bumps, shine, metal: !!s.metal, tiling: repeats, blended, mean, surface, files: written }, null, 2));
  const template = parseTemplate(surface, json);
  addOwnTemplate(template, archive);
  return { surface, template, written, raw: [`${rawBase}_d.png`, `${rawBase}_n.png`, `${rawBase}_r.png`, record], blended, existed: false };
}

/** A surface made from a picture, by its path: EDGEmat's own, not a game surface with a color added. */
export const isMadeSurface = (p: string) => p.replace(/\//g, "\\").toLowerCase().startsWith(`${MadeSurfaces}\\`);

/** The surfaces made from a picture that a project (or a Desk entry) has, read and added to the library's lookups. */
export async function madeSurfaces(bridge: BridgeClient, archive: string): Promise<Template[]> {
  let names: string[] = [];
  try {
    names = fs.readdirSync(onDisk(archive, MadeSurfaces)).filter((f) => /\.mltemplate$/i.test(f));
  } catch {
    return [];
  }
  return readOwnTemplates(bridge, archive, names.sort().map((n) => `${MadeSurfaces}\\${n}`));
}

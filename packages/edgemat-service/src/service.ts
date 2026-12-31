// EDGEmat's Match a picture as a REDnode service (design, "Match a picture", T4), so another package can hand
// over a picture of a texture and get the game's materials for it. It has no window. Assistants in the game are
// not its callers: REDnode runs EDGEmat's MCP server for them, with mat_match and mat_match_build, so no
// function here is a @tool, or they would see each twice.
//
// The JSDoc below is what callers read: after changing it, `npm run describe` writes service.json (a bundle
// has no comments left).

import * as fs from "node:fs";
import * as path from "node:path";
import { kernel, service } from "rednode";
import type { BridgeClient } from "../../../extensions/edgemat/src/core/bridgeClient";
import { buildFromPicture, type BuildRequest } from "../../../extensions/edgemat/src/core/buildPicture";
import { defaultCacheDir } from "../../../extensions/edgemat/src/core/config";
import { bridgeOver } from "../../../extensions/edgemat/src/core/kernelBridge";
import { buildLibrary, isCurrent, loadLibrary, type Library } from "../../../extensions/edgemat/src/core/library";
import { loadSurfaceMeans, matchPicture, type MatchRequest, type MatchResult } from "../../../extensions/edgemat/src/core/match";
import { projectAt } from "../../../extensions/edgemat/src/core/project";

// EDGEmat's own cache, so what EDGEmat read from the game in VS Code is used again.
const dir = defaultCacheDir();

let bridge: Promise<BridgeClient> | undefined;
const getBridge = () =>
  (bridge ??= kernel.bridge().then((b) => bridgeOver((method, params) => b.call(method, params))).catch((e) => {
    bridge = undefined;
    throw e;
  }));

let library: Promise<Library> | undefined;
const getLibrary = () =>
  (library ??= (async () => {
    const b = await getBridge();
    try {
      loadSurfaceMeans(dir);
    } catch {
      // None measured yet: the first match does.
    }
    const had = loadLibrary(dir);
    return had && (await isCurrent(had, b)) ? had : buildLibrary(b, dir);
  })().catch((e) => {
    library = undefined;
    throw e;
  }));

/** One job at a time: each reads whole textures, while the game runs. */
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: (stopped: () => void) => Promise<T>): Promise<T> {
  const signal = service.signal();
  const stopped = () => {
    if (signal?.aborted) throw new Error("The caller gave up.");
  };
  const run = last.then(() => {
    stopped();
    return job(stopped);
  });
  last = run.catch(() => undefined);
  return run;
}

function filesThere(req: { file?: unknown; normal?: unknown; used?: unknown; given?: { mask?: unknown }[] }): void {
  if (typeof req?.file !== "string" || !req.file) throw new Error("Name the picture: file, a full path on disk.");
  for (const f of [req.file, req.normal, req.used, ...(req.given ?? []).map((g) => g?.mask)]) {
    if (f === undefined) continue;
    if (typeof f !== "string" || !path.isAbsolute(f)) throw new Error(`${String(f)} is not a full path on disk.`);
    if (!fs.existsSync(f)) throw new Error(`No file at ${f}.`);
  }
}

/** A match as plain values: regions numbered from 1, as `choices` and `regionWords` name them. */
const matchOut = (m: MatchResult) => ({
  regions: m.regions.map((r) => ({
    region: r.index + 1,
    share: r.share,
    color: { hex: r.color.hex, plain: r.color.plain },
    surfaces: r.candidates.map((c) => ({
      surface: c.surface, title: c.title, category: c.category,
      color: { name: c.color.name, plain: c.color.plain, hex: c.color.hex, distance: c.color.distance },
      ...(c.newColor ? { newColor: true } : {}),
      roughness: c.roughness, metal: c.metal, score: c.score, why: c.why,
    })),
    ...(r.strip ? { strip: r.strip } : {}),
  })),
  ...(m.regionMap ? { regionMap: m.regionMap } : {}),
  notes: m.notes,
});

// JSON between packages: undefined members do not cross.
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Matches a picture of a texture to the game's surfaces. The picture is split into its main colors, and each
 * color gets the surfaces that look most like it, the best first. It writes nothing into a project. The first
 * call after a game update reads every surface's textures: a minute or two.
 * @readonly
 * @param {{ file: string, words?: string, regionWords?: { region: number, words: string }[], normal?: string, used?: string, given?: { mask: string, words?: string, kind?: 'paint' | 'wear' }[], regions?: integer, candidates?: integer, roughness?: number, metal?: number, tile?: number, pictures?: boolean }} request file: the picture's full path (PNG, JPG, TGA or DDS). words: what it is made of, such as "metal painted". regionWords: words for one color, such as rust. normal: the texture's own normal map. used: a PNG, white where the picture is used. given: regions you found yourself, each a PNG mask, the base first. regions: the most colors, 1 to 6. candidates: surfaces per color, 1 to 12. roughness, metal: the model's own, 0 to 1. tile: how often a surface repeats across the picture. pictures: also write pictures to compare.
 * @returns {{ regions: object[], regionMap?: string, notes: string[] }} Each color with its share (0 to 1) and its surfaces: a game path, a color preset, roughness, metal, a score (lower is closer) and why. With pictures, the paths of a map of the colors and a strip per color.
 * @timeout 300000
 */
export async function match(request: MatchRequest) {
  filesThere(request);
  return inTurn(async (stopped) => {
    const { labels: _, ...req } = request;
    const m = await matchPicture(await getBridge(), await getLibrary(), dir, req, stopped);
    return plain(matchOut(m));
  });
}

/**
 * Builds a layered material from a picture and puts it on one part of a mesh in a mod project: matches the
 * picture, makes a layer of each color with the picture's shapes as masks, and writes the setup, its masks and
 * the material into the project. Nothing in the game changes until the project is packed and installed.
 * @param {{ project: string, mesh: string, part: string, file: string, onPart?: boolean, appearance?: string, from?: string, words?: string, regionWords?: { region: number, words: string }[], choices?: object[], normal?: string, used?: string, given?: { mask: string, words?: string, kind?: 'paint' | 'wear' }[], regions?: integer, roughness?: number, metal?: number, newColors?: boolean, tile?: number, tries?: integer, layout?: 'mesh' | 'tile' }} request project: a WolvenKit project's folder. mesh: the mesh's game path. part: the material entry it wears now. file: the picture, laid out for the part (layout mesh, the default) or one that repeats (layout tile). onPart: change the part in every look that wears it; else name appearance, a new look, copied from from. choices: { region, surface, color } to take another surface than the best, as match numbers and names them. newColors: false keeps to the game's own colors. tries: surfaces tried for a color that comes out far off, 1 to 4 (3 when left out). The rest as for match.
 * @returns {{ setup?: string, mask?: string, material: string, entry: string, appearance?: string, written: string[], layers: object[], difference?: object, compare?: string, notes: string[] }} The files written, as game paths; each layer's surface and color; how far the result is from the picture (under 0.02 looks the same, over 0.1 clearly differs); compare, a picture of both side by side.
 * @timeout 600000
 */
export async function build(request: BuildRequest & { project: string }) {
  filesThere(request);
  for (const k of ["project", "mesh", "part"] as const) if (typeof request[k] !== "string" || !request[k]) throw new Error(`Name the ${k}.`);
  const project = path.isAbsolute(request.project) ? projectAt(request.project) : undefined;
  if (!project) throw new Error(`${request.project} is not a WolvenKit project's folder.`);
  return inTurn(async (stopped) => {
    const { project: _, labels: __, ...req } = request;
    const r = await buildFromPicture(await getBridge(), await getLibrary(), dir, project.archive, { ...req, tries: req.tries ?? 3 }, undefined, stopped);
    return plain({
      setup: r.setup || undefined, mask: r.mask || undefined, material: r.mi, entry: r.materialEntry, appearance: r.appearance, written: r.written,
      layers: r.layerList.map((l) => ({ layer: l.index, region: l.region, share: l.share, surface: l.surface, color: l.color, newColor: l.newColor, microblend: l.microblend })),
      difference: r.difference, compare: r.compare, notes: r.notes,
    });
  });
}

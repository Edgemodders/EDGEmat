// EDGEmat as an MCP server over stdio: the material library built from the user's game, surfaces, setups
// and finding an item's materials, for AI assistants such as Claude Code and REDagent. It shares the
// library cache with the extension; every tool is the twin of a part of the extension's UI.
//
//   edgemat-mcp [--bridge <REDbridge.exe or its folder>] [--game <Cyberpunk 2077 folder>] [--cache <dir>]
//
// Options win, then the variables EDGEMAT_GAME_PATH, REDBRIDGE_EXE, EDGEMAT_CACHE (EDGEchat passes these); without them
// (or with empty ones) it finds the game and REDbridge as the extension does, from the VS Code settings (edgemat.*, then
// redcode.*). Keys: GEMINI_API_KEY, OPENAI_API_KEY, TRIPO_API_KEY from the environment, else the EDGE tools' shared key store (REDcode's
// Keys), read at each call through a REDbridge of its own started with --keys (EDGEmat #18). The bridge starts only when a tool needs it; inside REDnode
// (REDNODE_BRIDGE_URL and REDNODE_BRIDGE_TOKEN set) it uses REDnode's REDbridge instead of starting its own.
// stdout is the MCP channel; logs go to stderr.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { z } from "zod";
import {
  addSurfaceColor, CloseColor, composeMaterial, findTemplate, addToInventory, applyLayerEdit, BridgeClient, buildLibrary, defaultCacheDir, Desk, deskLabel, describeSurface, findSurface, gamePathInProject, isGameFile, itemMaterials, itemsWearing, loadItems, meshesToPoint, meshesUsing, meshMaterials, newPathFor, openSetup, patchFromWords, projectAt,
  saveToProject, searchItems, isCurrent, isGameFolder, loadLibrary, loadMicroblends, nearestColors, parseColor, plainColorName, resolveBridge, resolveGame, searchMicroblends, searchTemplates, suffixFor, vscodeUserSettings, withSetup,
  readOwnTemplates, writeSurface, answerFree, IdleMs, applyMaterial, materialsFromModel, applyPatterns, applyRecipe, describeLook, RestyleBrief, generateTexture, envKey, imageAsPng, keysBridgeExe, KeysBridge, McpKeyCaller, type KeyService, freeMaterialName, makeMaterial, materialSlug, texturePrompt, Services,
  bridgeOver, loadReshape, readPng, reshapeBack, reshapeChange, reshapeFit, reshapeModel, reshapeViews, resize, Tripo, writePng,
  addLook, changedLooks, hidePart, ownMaterial, readLooks, removeLook, renameLook, setLookMaterial, type LookResult,
  backToGame, backToModel, deskPartFolder, dropPartFiles, gameMaterials, layerPart, partFit, partsOf, searchGameMaterials, useGameMaterial, useSurface, meshDecal, matchPicture, loadSurfaceMeans, buildFromPicture, packCube, packMesh, readSetup, surfaceSetup, type Preview, projectArchive, inOwnArchive,
  type ColorInfo, type DeskEntry, type LayerInfo, type Library, type MaterialResult, type PatternImage, type MaterialUse, type MeshLook, type MeshSearch, type ServiceId, type SettingsReader, type Template,
} from "../../../extensions/edgemat/src/core";

declare const __VERSION__: string;

// An empty option or variable counts as unset: a Claude Code plugin passes an unset optional setting
// as an empty string, which must not hide the VS Code settings behind it.
const set = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? set(process.argv[i + 1]) : undefined;
};
const env = (name: string) => set(process.env[name]);
const log = (line: string) => process.stderr.write(`[edgemat-mcp] ${line}\n`);

const fromVsCode = vscodeUserSettings();
const settings: SettingsReader = (key) =>
  key === "edgemat.gamePath" ? arg("--game") ?? env("EDGEMAT_GAME_PATH") ?? fromVsCode(key)
  : key === "edgemat.bridgePath" ? arg("--bridge") ?? env("REDBRIDGE_EXE") ?? fromVsCode(key)
  : fromVsCode(key);
const cacheDir = arg("--cache") ?? env("EDGEMAT_CACHE") ?? defaultCacheDir();
const desk = new Desk(cacheDir);

let bridge: BridgeClient | undefined;

/**
 * REDnode's shared REDbridge, when REDnode started this server and offers it (REDNODE_BRIDGE_URL and
 * REDNODE_BRIDGE_TOKEN): calls go to the host, which runs one REDbridge for the game, so no second
 * REDbridge runs beside it while the player plays. A POST of { method, params } answers { result } or
 * { error }. Undefined elsewhere (Claude Code, VS Code), where this server starts its own.
 */
function rednodeBridge(): BridgeClient | undefined {
  const url = env("REDNODE_BRIDGE_URL"), token = env("REDNODE_BRIDGE_TOKEN");
  if (!url || !token) return undefined;
  log(`using REDnode's REDbridge (${url})`);
  return bridgeOver(async (method, params) => {
    const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ method, params }) });
    const answer = (await res.json().catch(() => ({ error: `REDnode's REDbridge answered HTTP ${res.status}` }))) as { result?: unknown; error?: string | { message?: string } };
    if (!res.ok || answer.error) throw new Error(typeof answer.error === "string" ? answer.error : answer.error?.message ?? `REDnode's REDbridge answered HTTP ${res.status}`);
    return answer.result;
  });
}
const shared = rednodeBridge();
// REDcode's Stop REDbridge (#38): only this server's own; REDnode's is REDnode's to answer for.
if (!shared) answerFree(() => bridge, () => "assistant");

async function getBridge(): Promise<BridgeClient> {
  if (shared) return shared;
  if (bridge?.running) return bridge;
  // Two tools called at once get one process, not two.
  return (bridgeStarting ??= startBridge().finally(() => (bridgeStarting = undefined)));
}
let bridgeStarting: Promise<BridgeClient> | undefined;

async function startBridge(): Promise<BridgeClient> {
  const game = await resolveGame(settings, {}, true);
  if (!game || !isGameFolder(game.path)) throw new Error("No Cyberpunk 2077 folder found. Pass --game, or set edgemat.gamePath or redcode.gamePath in VS Code.");
  const choice = resolveBridge(settings);
  if (!choice) throw new Error("REDbridge.exe not found. Pass --bridge, or set edgemat.bridgePath or redcode.bridgePath in VS Code.");
  log(`starting ${choice.exe} for ${game.path}`);
  const b = new BridgeClient({ exe: choice.exe, gamePath: game.path, dotnetRoot: choice.dotnetRoot, idleMs: IdleMs.assistant });
  b.on("log", (line) => log(`bridge | ${line}`));
  b.on("exit", () => (bridge = undefined));
  b.on("error", (e) => {
    log(`REDbridge could not start: ${e.message}`);
    bridge = undefined;
  });
  b.start();
  try {
    const info = await b.info();
    if (!info.gameLoaded) await b.load(game.path);
  } catch (e) {
    b.stop();
    throw e;
  }
  bridge = b;
  return b;
}

/** The cached library; built first when there is none. */
let meansLoaded = false;
async function library(): Promise<Library> {
  // Surface texture means measured so far (mat_match), so colors read as the game draws them on each surface.
  if (!meansLoaded) { meansLoaded = true; try { loadSurfaceMeans(cacheDir); } catch { /* none yet */ } }
  const cached = loadLibrary(cacheDir);
  if (cached) return cached;
  log("no library yet: building it from the game");
  return buildLibrary(await getBridge(), cacheDir, (m, d, t) => t && d && d % 100 === 0 && log(`${m} ${d}/${t}`));
}

const text = (value: unknown): CallToolResult => ({ content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] });
const failure = (e: unknown): CallToolResult => ({ isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] });

/** A surface in plain words with its key numbers; the raw presets stay out unless asked for. */
function describe(t: Template) {
  const def = t.colors.find((c) => c.name === t.defaults.colorScale);
  return {
    title: t.title,
    category: t.category,
    group: t.group || undefined,
    path: t.path,
    colors: t.colors.length,
    defaultColor: def ? { name: def.name, plain: plainColorName(def.rgb), rgb: def.rgb.map((v) => Math.round(v * 1000) / 1000) } : t.defaults.colorScale,
    tiling: t.tiling,
    ownMetalMap: !!t.textures.metalness && !t.textures.metalness.includes("\\default\\"),
  };
}

const server = new McpServer({ name: "edgemat", version: __VERSION__ });

/**
 * MCP tool annotations (#24), which some clients (Codex) read to decide whether to ask before a call. One set
 * per tool, the strongest of its actions. Reads change nothing. Local writes go to the modder's project, the
 * Desk or EDGEmat's own cache, never the game folder. Destructive: removes work (the Desk's remove and clear).
 * Outside: calls an AI service on the user's key.
 */
const Annotations = {
  read: { readOnlyHint: true, openWorldHint: false },
  local: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  destructive: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
  outside: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
} as const;

server.registerTool(
  "mat_library",
  {
    annotations: Annotations.local,
    description:
      "EDGEmat's Game Materials, built from the user's own Cyberpunk 2077 install (not the EDGE Library, the folder of a modder's own work): every surface template (.mltemplate) with its color, normal, roughness and metal presets, and every microblend. " +
      "action 'status' says whether it exists, when it was built and whether it still matches the game; 'build' builds or rebuilds it (about a minute or two, once per game version).",
    inputSchema: { action: z.enum(["status", "build"]).default("status") },
  },
  async ({ action }) => {
    try {
      if (action === "build") {
        const lib = await buildLibrary(await getBridge(), cacheDir, (m, d, t) => t && d && d % 100 === 0 && log(`${m} ${d}/${t}`));
        return text({ built: true, seconds: lib.seconds, counts: lib.counts, failed: lib.failed });
      }
      const lib = loadLibrary(cacheDir);
      if (!lib) return text({ exists: false, cache: cacheDir, hint: "Call mat_library with action 'build'." });
      const current = bridge?.running ? await isCurrent(lib, bridge) : undefined;
      return text({ exists: true, builtAt: lib.builtAt, counts: lib.counts, matchesGame: current ?? "not checked (the bridge is not running)", cache: cacheDir });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_templates",
  {
    annotations: Annotations.read,
    description:
      "Searches the surfaces (multilayered material templates) by plain words, such as 'leather', 'denim' or 'metal painted'. Every word must match the template's path or name. " +
      "Returns each surface's category, path, number of color presets, default color (RGB, values can go up to 2) and tiling. A layer's color must be one of its template's presets.",
    inputSchema: { query: z.string().default(""), limit: z.number().int().min(1).max(500).default(50) },
  },
  async ({ query, limit }) => {
    try {
      const found = searchTemplates(await library(), query);
      return text({ total: found.length, surfaces: found.slice(0, limit).map(describe) });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_microblends",
  {
    annotations: Annotations.read,
    description: "Searches the microblends (small detail textures that break up a layer's edges, or prints when tiled large) by plain words, such as 'dirt', 'scratches' or 'logos'.",
    inputSchema: { query: z.string().default(""), limit: z.number().int().min(1).max(500).default(50) },
  },
  async ({ query, limit }) => {
    try {
      const found = searchMicroblends(await library(), query);
      return text({ total: found.length, microblends: found.slice(0, limit).map((m) => ({ name: m.name, path: m.path })) });
    } catch (e) {
      return failure(e);
    }
  },
);

const color = (c: ColorInfo & { distance?: number }) => ({
  name: c.name, plain: c.plain, rgb: c.rgb.map((v) => Math.round(v * 1000) / 1000), swatch: c.hex,
  ...(c.bright ? { bright: true } : {}), ...(c.isDefault ? { default: true } : {}), ...(c.distance !== undefined ? { distance: c.distance } : {}),
});

server.registerTool(
  "mat_colors",
  {
    annotations: Annotations.read,
    description:
      "One surface (template) in plain words, as EDGEmat's surface page shows it: its color presets with plain names ('dark muted blue'), and its roughness, metal and bump presets in words. " +
      "surface: a game path, a template name, or plain words that fit one surface (else the candidates are returned). " +
      "near: a color to find the closest presets to, as words ('dark red', 'pale muted blue'), #rrggbb, or 'r g b'; the closest come first with their distance (OKLab; under 0.02 looks the same, over 0.1 clearly differs). " +
      "Without near, colors come in swatch order (greys, then by hue). A layer can only use its surface's presets; preset names are what a .mlsetup stores. " +
      "Preset RGB runs 0 to 2; whether the game reads it as sRGB or linear is unverified.",
    inputSchema: { surface: z.string(), near: z.string().optional(), limit: z.number().int().min(1).max(1100).default(40) },
  },
  async ({ surface, near, limit }) => {
    try {
      const found = findSurface(await library(), surface);
      if (!found.template) {
        return text({ found: false, matches: found.candidates.length, candidates: found.candidates.slice(0, 20).map(describe), hint: found.candidates.length ? "Several surfaces fit: pass one path." : "No surface fits: try mat_templates." });
      }
      const info = describeSurface(found.template);
      const target = near ? parseColor(near) : undefined;
      if (near && !target) return failure(new Error(`"${near}" is not a color EDGEmat reads. Use words such as 'dark red', #rrggbb, or 'r g b'.`));
      const presets = (list: typeof info.roughness) => list.map((p) => ({ name: p.name, plain: p.plain, raw: p.raw, ...(p.isDefault ? { default: true } : {}) }));
      return text({
        title: info.title, path: info.path, category: info.category, group: info.group || undefined, tiling: info.tiling,
        defaultColor: info.defaultColor ? color(info.defaultColor) : undefined,
        totalColors: info.colors.length,
        colors: (target ? nearestColors(info, target, limit) : info.colors.slice(0, limit)).map(color),
        roughness: presets(info.roughness), roughnessContrast: presets(info.roughnessContrast), metal: presets(info.metal), bumps: presets(info.bumps),
        textures: info.textures.map((t) => ({ kind: t.kind, path: t.path, ownMap: !t.isDefault })),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

const isFilePath = (p: string) => /^[a-z]:[\\/]|^\\\\|^\//i.test(p);
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const preset = (p?: { plain: string; name: string }) => (p ? `${p.plain} (${p.name})` : undefined);

/** One layer in plain words, as mat_describe and mat_edit give it. */
const layerOut = (l: LayerInfo) => ({
  index: l.index,
  ...(l.shown ? {} : { hidden: l.hidden }),
  surface: l.surface.title,
  surfacePath: l.surface.path,
  color: l.color ? { name: l.color.name, plain: l.color.plain, rgb: l.color.rgb.map(r3) } : undefined,
  roughness: preset(l.roughness),
  metal: preset(l.metal),
  bumps: preset(l.bumps),
  tiling: l.tiling,
  opacity: l.opacity,
  microblend: l.microblend.plain ? "plain (default)" : { name: l.microblend.name, path: l.microblend.path, tile: r3(l.microblend.tile), contrast: r3(l.microblend.contrast) },
  share: l.share !== undefined ? `${(l.share * 100).toFixed(1)}%` : undefined,
  warnings: l.warnings.length ? l.warnings : undefined,
});

server.registerTool(
  "mat_describe",
  {
    annotations: Annotations.read,
    description:
      "Describes a multilayered setup (.mlsetup) in plain words, layer by layer, as EDGEmat's setup editor shows it: each layer's surface, color (preset name and a plain name), " +
      "roughness, metal and bumps, tiling, opacity and microblend; whether it shows, and why not; its share of the texture (from the mask set); and anything that looks wrong, " +
      "such as a color name the surface lacks (the game draws that white). Layer 0 is the base; mask i belongs to layer i. " +
      "setup: a game path (base\\...\\x.mlsetup) or a file on disk (.mlsetup or WolvenKit .mlsetup.json). " +
      "mask: the .mlmask to use, a game path or a file; without it the best match beside the setup is used, and the others are listed. " +
      "colorMap is a PNG of the setup's flat colors in texture space (where each layer goes, not the in-game look).",
    inputSchema: { setup: z.string(), mask: z.string().optional(), hideUnused: z.boolean().default(true) },
  },
  async ({ setup, mask, hideUnused }) => {
    try {
      const b = await getBridge();
      const o = await openSetup(b, await library(), cacheDir, isFilePath(setup) ? { file: setup } : { gamePath: setup }, mask);
      return text({
        setup,
        layers: o.info.layers.length,
        shown: o.info.shownCount,
        ratio: o.info.ratio,
        warnings: o.info.warnings.length ? o.info.warnings : undefined,
        mask: o.masks ? { name: o.masks.name, from: o.maskFrom, count: o.masks.count } : { error: o.maskError },
        otherMasks: o.maskChoices.length > 1 ? o.maskChoices.slice(1) : undefined,
        colorMap: o.composite?.file,
        layerList: o.info.layers.filter((l) => !(hideUnused && (l.surface.unused || !l.surface.path))).map(layerOut),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

const LayerEditSchema = z.object({
  layer: z.number().int().min(0).describe("The layer's index, as mat_describe lists it (0 is the base)"),
  surface: z.string().optional().describe("A new surface: a game path, a template name, or words that fit one surface. Its presets reset to the new surface's defaults unless given too"),
  color: z.string().optional().describe("A color preset name, or a color as words ('dark red'), #rrggbb or 'r g b': the surface's closest preset is used, and how close it is comes back in notes"),
  newColor: z
    .boolean()
    .optional()
    .describe(
      "With color: when the surface has nothing close (notes say 'clearly different'), copy the surface into the project (or the Desk entry) with this exact color added, and point the layer at the copy, keeping its grain, finish and wear. Needs project or save 'desk'; not with preview",
    ),
  roughness: z.string().optional().describe("A roughness preset name, or words from its plain description ('glossy', 'matte')"),
  roughnessContrast: z.string().optional(),
  metal: z.string().optional().describe("A metal preset name, or words ('not metal', 'fully metal')"),
  metalContrast: z.string().optional(),
  bumps: z.string().optional().describe("A bumps preset name, or words ('faint bumps', 'flat')"),
  tile: z.number().optional().describe("The layer's own tiling (matTile, 0 to 1000); the surface multiplies it by its own factor"),
  offsetU: z.number().optional(),
  offsetV: z.number().optional(),
  opacity: z.number().optional().describe("0 hides the layer, 1 is full; the game uses up to 4"),
  microblend: z.string().optional().describe("A microblend's game path, name or words; 'plain' for the default"),
  microblendTile: z.number().optional(),
  microblendContrast: z.number().optional(),
  microblendNormalStrength: z.number().optional(),
});

server.registerTool(
  "mat_edit",
  {
    annotations: Annotations.local,
    description:
      "Edits a multilayered setup (.mlsetup) and saves it into a WolvenKit project, as EDGEmat's setup editor does. A recolor: change layers' surfaces, colors (words such as 'dark red' pick the surface's closest preset), finish, tiling, opacity and microblend. " +
      "Use mat_find to find a garment's setup and mat_describe to see its layers first. Edits are checked: a layer can only use its surface's own presets. " +
      "save 'new' (the default) writes the setup beside the original under a new name and copies every mesh that uses it into the project, pointed at the new setup: it shows in the game with no other mod, once the project is packed and installed (REDcode: Pack and Play). " +
      "save 'inPlace' writes it at its own game path, which replaces the game's setup and shows in the game only with the Material Texture Override mod. " +
      "save 'desk' saves it on EDGEmat's Desk (see mat_desk) instead of a project: in the Desk entry desk_id (a mesh on the Desk whose material uses this setup, or a setup entry), else in a setup entry of its own; a setup edited on an entry is read from there next time. " +
      "preview true describes the result without writing anything. project: the project folder, its .cpmodproj, or its source\\archive folder.",
    inputSchema: {
      setup: z.string().describe("A game path (base\\...\\x.mlsetup), or a file on disk"),
      edits: z.array(LayerEditSchema).min(1),
      project: z.string().optional(),
      save: z.enum(["new", "inPlace", "desk"]).default("new"),
      target: z.string().optional().describe("The game path for the new setup; default: beside the original, named with the project's name"),
      mask: z.string().optional(),
      preview: z.boolean().default(false),
      desk_id: z.string().optional().describe("For save 'desk': the Desk entry to save in, from mat_desk's list"),
    },
  },
  async ({ setup, edits, project, save, target, mask, preview, desk_id }) => {
    try {
      const b = await getBridge();
      const lib = await library();
      // On the Desk: the entry asked for, or the setup's own entry; its copy there once edited.
      const entry = save !== "desk" || isFilePath(setup) ? undefined : desk_id ? desk.get(desk_id) : desk.matching(setup, "setup")[0];
      if (save === "desk" && desk_id && !entry) return failure(new Error(`No Desk entry ${desk_id}: mat_desk 'list' shows the ids.`));
      const deskCopy = entry ? desk.copyOf(entry, setup) : undefined;
      const source = isFilePath(setup) ? { file: setup, gamePath: gamePathInProject(setup) } : deskCopy ? { file: deskCopy, gamePath: setup } : { gamePath: setup };
      const o = await openSetup(b, lib, cacheDir, source, mask);
      let edited = o.setup;
      const notes: string[] = [];
      for (const e of edits) {
        const { layer, newColor, ...words } = e;
        // A surface of the project's own (mat_surface made it, or it has colors added), by its path.
        const home = save === "desk" ? entry && desk.archiveOf(entry) : project ? projectAt(project)?.archive : undefined;
        if (home && words.surface && !findTemplate(lib, words.surface)) await readOwnTemplates(b, home, [words.surface]);
        if (newColor && words.color !== undefined) {
          // New colors: the layer's surface (or the one asked for) copied with the exact color, when it has nothing close.
          if (preview) return failure(new Error("newColor writes a copy of the surface into the project or the Desk: run it without preview."));
          const archive =
            save === "desk" ? (source.gamePath ? desk.archiveOf(entry ?? desk.open("setup", source.gamePath).entry) : undefined)
            : project ? projectAt(project)?.archive : undefined;
          if (!archive) return failure(new Error("newColor needs somewhere to write the surface's copy: pass project, or save 'desk' for a setup with a game path."));
          const surface = words.surface !== undefined ? patchFromWords(edited, layer, { surface: words.surface }, lib).patch.material : edited.layers[layer]?.material;
          const t = surface ? findTemplate(lib, surface) : undefined;
          const target = parseColor(words.color);
          const info = t && describeSurface(t);
          const exact = info?.colors.find((c) => c.name.toLowerCase() === words.color!.trim().toLowerCase());
          const near = info && target && !exact ? nearestColors(info, target, 1)[0] : undefined;
          if (t && target && !exact && (!near || near.distance > CloseColor)) {
            const made = await addSurfaceColor(b, lib, cacheDir, archive, t.path, words.color);
            notes.push(...made.notes.map((n) => `Layer ${layer}: ${n}`));
            const r = applyLayerEdit(edited, layer, { material: made.surface, colorScale: made.name }, lib);
            edited = r.setup;
            notes.push(...r.notes.map((n) => `Layer ${layer}: ${n}`));
            delete words.color;
            delete words.surface;
          } else if (near) {
            notes.push(`Layer ${layer}: ${t!.title} has ${near.plain} (${near.name}) close enough to "${words.color}" (distance ${near.distance}), so no new color was made.`);
          }
        }
        const w = patchFromWords(edited, layer, words, lib);
        const r = applyLayerEdit(edited, layer, w.patch, lib);
        edited = r.setup;
        notes.push(...w.notes, ...r.notes.map((n) => `Layer ${layer}: ${n}`));
      }
      if (b && o.masks) await loadMicroblends(b, cacheDir, edited.layers.map((l) => l.microblend));
      const after = withSetup(o, edited, lib, cacheDir);
      const changed = [...new Set(edits.map((e) => e.layer))].map((i) => layerOut(after.info.layers[i]));
      const result = { layers: changed, colorMap: after.composite?.file, warnings: after.info.warnings.length ? after.info.warnings : undefined };
      if (preview) return text({ preview: true, ...result, notes: notes.length ? notes : undefined });
      if (save === "desk") {
        if (!source.gamePath) return failure(new Error("The Desk keeps setups by game path, and this file has none: open it from the game or from a project's source\\archive."));
        const into = entry ?? desk.open("setup", source.gamePath).entry;
        const file = await desk.saveSetup(b, into, source.gamePath, edited);
        return text({ saved: { desk: file, desk_id: into.id, entry: deskLabel(into) }, next: "mat_desk with action 'to_project' (ids [desk_id]) puts it into a project; EDGEmat's Desk view shows it.", ...result, notes: notes.length ? notes : undefined });
      }

      if (!project) return failure(new Error("Pass project: the WolvenKit project folder to save into (or preview: true to only see the result)."));
      const p = projectAt(project);
      if (!p) return failure(new Error(`${project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`));
      const from = source.gamePath;
      const suffix = suffixFor(p.name);
      let saved;
      if (save === "inPlace") {
        const to = target ?? from;
        if (!to) return failure(new Error("This file has no game path to save in place: pass target, the game path to save it at."));
        saved = await saveToProject(b, { setup: edited, archive: p.archive, target: to });
        if (await isGameFile(b, to)) notes.push("Saved in place of the game's own setup: it shows in the game only with the Material Texture Override mod installed.");
      } else {
        const to = target ?? (from ? newPathFor(from, suffix) : undefined);
        if (!to) return failure(new Error("This file has no game path: pass target, the game path to save it at."));
        const search: MeshSearch = { folder: "", read: 0, skipped: [] };
        const found = from ? await meshesUsing(b, from, p.archive, 60, true, search, [to]) : [];
        // The project's own meshes when any use the setup; the game's others are named, not changed.
        const meshes = meshesToPoint(found);
        if (from && !found.length) notes.push(`No mesh in the project or in ${search.folder} uses ${from} (${search.read} read), so nothing points at the new setup yet.`);
        const left = found.filter((m) => !meshes.includes(m));
        if (left.length) notes.push(`Pointed only the project's own meshes at the new setup. These game meshes use it too, left as they are: ${left.map((m) => m.mesh).join(", ")}.`);
        for (const s of search.skipped) notes.push(`Could not read ${s.mesh}: ${s.reason}`);
        saved = await saveToProject(b, { setup: edited, archive: p.archive, target: to, from, meshes: meshes.map((m) => m.mesh), suffix });
      }
      notes.push(...saved.notes);
      return text({
        saved: { project: p.dir, setup: saved.written[0], meshes: saved.meshes, written: saved.written },
        next: "Pack the project and install it (REDcode: Pack and Play), then look at the garment in the game.",
        ...result,
        notes: notes.length ? notes : undefined,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_restyle",
  {
    annotations: Annotations.outside,
    description:
      "Restyles a clothing item, as EDGEmat's Wardrobe Designer does in the game: one call from the item to a project. Without materials, returns the item's look (its meshes and each layered material's shown layers in plain words), which is what to plan on. " +
      "With materials (a recipe: for each setup, the layer changes in words, as mat_edit takes them), applies it with mat_edit's checks: each changed setup is saved beside the game's under a new name, and the look's meshes are copied into the project and pointed at it, so it shows in the game with no other mod once packed and installed (REDcode: Pack and Play). " +
      "A layer change that cannot be made is skipped and said in notes; the rest go in. Run it again on the same project and it starts from the restyled copy. body: the look for one body; default every body's look. " +
      "patterns (prints such as polka dots, stripes or camo): each makes a texture from its words through the user's AI image service and puts it over that whole material, as mat_generate does; it spends their credits with their own key (from REDcode's Keys, shared by the EDGE tools, or GEMINI_API_KEY or OPENAI_API_KEY in this server's environment). How to plan:\n" +
      RestyleBrief,
    inputSchema: {
      item: z.string().describe("A clothing record id (Items.Q001_Pants), or words matching one item"),
      body: z.enum(["masculine", "feminine", "all"]).default("all"),
      materials: z.array(z.object({ setup: z.string().describe("The game's setup, as the look names it"), edits: z.array(LayerEditSchema).min(1) })).optional(),
      patterns: z
        .array(
          z.object({
            setup: z.string().describe("The game's setup, as the look names it"),
            words: z.string().describe("The pattern and its colors, for the image service: 'bright yellow with large black polka dots'"),
            repeat: z.number().int().min(1).max(32).optional().describe("How many times it repeats across the garment; fewer is larger. Default 4"),
            shine: z.enum(["matte", "satin", "glossy"]).optional(),
          }),
        )
        .optional(),
      project: z.string().optional().describe("The project folder, its .cpmodproj, or its source\\archive folder: needed with materials, and read for an earlier restyle"),
    },
  },
  async ({ item, body, materials, patterns, project }) => {
    try {
      const b = await getBridge();
      const lib = await library();
      const items = await loadItems(b, cacheDir);
      const exact = items.find((i) => i.id.toLowerCase() === item.toLowerCase());
      const found = exact ? [exact] : searchItems(items, item);
      if (found.length !== 1 && !(found.length && found.every((i) => i.entityName === found[0].entityName && i.appearanceName === found[0].appearanceName))) {
        return text({ found: false, matches: found.length, candidates: found.slice(0, 30).map((i) => ({ id: i.id, name: i.name, slot: i.slot })), hint: found.length ? "Several items fit: pass one id." : "No item fits: try mat_find with query." });
      }
      const p = project ? projectAt(project) : undefined;
      if (project && !p) return failure(new Error(`${project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`));
      const suffix = suffixFor(p?.name ?? "restyle");
      const look = await describeLook(b, lib, cacheDir, found[0], body, { archive: p?.archive, suffix });
      if (!materials && !patterns) return text({ look, next: "Plan the layer changes and patterns, then call mat_restyle again with materials or patterns, and project." });
      if (!p) return failure(new Error("Pass project: the WolvenKit project folder to save the restyle into."));
      // The key first, so a missing one changes nothing.
      const image = patterns?.length ? await imageKey() : undefined;
      const r = await applyRecipe(b, lib, look, { materials: materials ?? [], patterns }, p.archive, suffix);
      const made = image && patterns ? await applyPatterns(b, look, patterns, p.archive, patternImage(b, image.service, image.key)) : undefined;
      const changed = r.changed.length + (made?.applied.length ?? 0);
      const notes = [...r.notes, ...(made?.notes ?? [])];
      return text({
        item: look.item,
        saved: changed ? { project: p.dir, changed: r.changed.length ? r.changed : undefined, patterns: made?.applied.length ? made.applied : undefined, written: [...new Set([...r.written, ...(made?.written ?? [])])] } : undefined,
        next: changed ? "Pack the project and install it (REDcode: Pack and Play), then look at the item in the game." : "Nothing changed: see notes.",
        notes: notes.length ? notes : undefined,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

// ---- Reshape (design, "Reshape"; Wardrobe Designer's twin) ------------------------------------------------

/** A picture for the assistant to look at: a PNG file scaled to `side` pixels across. */
function picture(file: string, side = 768): { type: "image"; data: string; mimeType: string } {
  const img = readPng(fs.readFileSync(file));
  const small = img.width > side ? resize(img, side, Math.round((img.height * side) / img.width), false) : img;
  return { type: "image", data: writePng(small).toString("base64"), mimeType: "image/png" };
}

server.registerTool(
  "mat_reshape",
  {
    annotations: Annotations.outside,
    description:
      "Changes a clothing item's shape by words, as Wardrobe Designer's Reshape does, a step at a time into a WolvenKit project. step views: draws the item's look from four sides (front, left, back, right) as one picture and says whether it can be fitted yet " +
      "(garments that move with one bone, such as hats, helmets and glasses, for now). step change: an AI image service changes that picture by words ('make the brim twice as wide'); OpenAI's GPT Image by default, with the user's OpenAI or Gemini key (from REDcode's Keys, or OPENAI_API_KEY or GEMINI_API_KEY in this server's environment), spending the user's credits " +
      "(a few tens of US cents); each change builds on the last unless from is 'game'. Look at the picture it returns before going on: Tripo and the fit follow it faithfully, mistakes included (an old part kept beside the new one). step back: takes the last change away. " +
      "step make: Tripo makes a 3D model from the last change's four views and brings it to a game's face count (about 60 Tripo credits and 4 minutes, the user's Tripo key, from REDcode's Keys or TRIPO_API_KEY in this server's environment), then fits it onto the garment and imports it over the look's mesh in the project. By default (wears 'game') the made piece keeps the game's own materials: the game mesh's UVs are carried onto the new shape, so every look of the item keeps its colors and Restyle still works on it; small parts lying over the garment (a hat's band, its buckle) stay the game's own, bent onto the new shape. wears 'tripo' puts Tripo's painted texture on it instead (one look only, colors taken from the pictures). " +
      "Pack and install the project afterwards (REDcode: Pack and Play), or let Wardrobe Designer swap it in. Only the chosen body's mesh and its look's material are changed.",
    inputSchema: {
      item: z.string().describe("A clothing record id (Items.Hat_02_basic_01), or words matching one item"),
      body: z.enum(["masculine", "feminine"]).default("feminine"),
      project: z.string().describe("The project folder, its .cpmodproj, or its source\\archive folder: the pictures and the model are kept in its source\\raw\\edgemat\\reshape folder"),
      step: z.enum(["views", "change", "back", "make"]),
      words: z.string().optional().describe("For change: what to change, in plain words"),
      what: z.string().optional().describe("What the garment is, for the image service ('cowboy hat'); default its in-game name"),
      from: z.enum(["last", "game"]).default("last").describe("For change: build on the last change, or change the game's look"),
      service: z.enum(["openai", "gemini"]).default("openai"),
      task: z.string().optional().describe("For make: a finished Tripo multiview task to reuse instead of paying for a new one"),
      wears: z.enum(["game", "tripo"]).default("game").describe("For make: keep the game's materials on the new shape (default), or wear Tripo's painted texture"),
    },
  },
  async ({ item, body, project, step, words, what, from, service, task, wears }) => {
    try {
      const b = await getBridge();
      const items = await loadItems(b, cacheDir);
      const exact = items.find((i) => i.id.toLowerCase() === item.toLowerCase());
      const found = exact ? [exact] : searchItems(items, item);
      if (found.length !== 1 && !(found.length && found.every((i) => i.entityName === found[0].entityName && i.appearanceName === found[0].appearanceName))) {
        return text({ found: false, matches: found.length, candidates: found.slice(0, 30).map((i) => ({ id: i.id, name: i.name, slot: i.slot })), hint: found.length ? "Several items fit: pass one id." : "No item fits: try mat_find with query." });
      }
      const it = found[0];
      const p = projectFor(project);
      const raw = path.join(path.dirname(p.archive), "raw");
      const look = (await itemMaterials(b, it)).looks.find((l) => l.body === body) ?? (await itemMaterials(b, it)).looks.find((l) => l.body === "any");
      if (!look) return failure(new Error(`${it.name ?? it.id} has no ${body} look.`));
      const work = path.join(raw, "edgemat", "reshape", materialSlug(`${it.id} ${look.body}`));
      const proj = { archive: p.archive, raw };
      let v = step === "views" ? undefined : loadReshape(work);
      if (!v) v = await reshapeViews(b, await library(), cacheDir, look.meshes.map((m) => ({ mesh: m.mesh, appearance: m.appearance })), proj, work, { log });
      const fit = v.fit.ok ? { canFit: true, bone: v.fit.bone } : { canFit: false, why: v.fit.why };
      if (step === "views") {
        return { content: [text({ item: { id: it.id, name: it.name }, body: look.body, picture: v.sheet, ...fit, next: "Call again with step change and words." }).content[0], picture(v.sheet)] };
      }
      if (step === "back") {
        const gone = reshapeBack(v);
        const now = v.changes.at(-1);
        return { content: [text({ removed: gone?.words ?? null, now: now ? { words: now.words, picture: now.sheet } : "the game's look" }).content[0], picture(now?.sheet ?? v.sheet)] };
      }
      if (step === "change") {
        if (!words?.trim()) return failure(new Error("Pass words: what to change."));
        const { key } = await imageKey(service);
        const c = await reshapeChange(b, v, words, { key, what: what ?? it.name ?? "garment", service, from, log });
        return {
          content: [
            text({ words: c.words, model: c.model, picture: c.sheet, builtOn: c.from ?? "the game's look", outline: c.outline, ...fit, next: fit.canFit ? "Look at it: change again, step back, or step make (about 60 Tripo credits)." : "It cannot be fitted yet, so make is refused; the picture is kept." }).content[0],
            picture(c.sheet),
          ],
        };
      }
      // make
      const change = v.changes.at(-1);
      if (!change) return failure(new Error("No change yet: call step change with words first."));
      if (!v.fit.ok) return failure(new Error(`${it.name ?? it.id} cannot be fitted yet: ${v.fit.why}. Tripo was not asked.`));
      const tripoKey = await serviceKey("tripo");
      if (!tripoKey) return failure(new Error("No Tripo key. In VS Code: REDcode's Keys view, Set Key on Tripo (every EDGE tool shares it), or set TRIPO_API_KEY in this server's environment. Tripo was not asked."));
      const made = await reshapeModel(new Tripo(tripoKey, { log }), v, change, { task, log });
      const r = await reshapeFit(b, v, change, made, proj, { folder: `edgemat\\reshape\\${materialSlug(change.words)}`, wears, lib: loadLibrary(cacheDir), cacheDir, log });
      return {
        content: [
          text({ saved: { project: p.dir, mesh: r.mesh, wears: r.wears, material: r.material, written: r.written }, tripo: { task: made.task, credits: made.credits }, notes: r.notes.length ? r.notes : undefined, next: "Pack the project and install it (REDcode: Pack and Play), then wear the item in the game." }).content[0],
          picture(r.sheet),
        ],
      };
    } catch (e) {
      return failure(e);
    }
  },
);

const materialOut = (m: MaterialUse) =>
  m.multilayered
    ? { name: m.name, multilayered: true, setup: m.setup, mask: m.mask, chunks: m.chunks, ...(m.instances.length ? { via: m.instances } : {}) }
    : { name: m.name, base: m.base, chunks: m.chunks, ...(m.instances.length ? { via: m.instances } : {}) };
const meshOut = (l: MeshLook) => ({ mesh: l.mesh, appearance: l.appearance, ...(l.component ? { component: l.component } : {}), materials: l.materials.map(materialOut) });

server.registerTool(
  "mat_find",
  {
    annotations: Annotations.read,
    description:
      "Finds what to recolor. query: words that match clothing items by in-game name or record id ('punk jeans', 'Sunny Ammo', 'CasualShoes_01') and meshes by path ('s1_055'); returns both lists. " +
      "item: a clothing record id (Items.Pants_03_basic_01), or words matching one item: walks item > clothing.csv > root entity > .app appearance (one per body type: masculine, feminine) > mesh and mesh appearance > materials, " +
      "and for each multilayered material its setup (.mlsetup) and the mask set (.mlmask) it names. The two bodies can use different meshes. " +
      "mesh (with optional appearance): a mesh's materials, in one appearance or all, and for each appearance the game's clothing items that wear it (worn_by: id, name, body, and rednode, the command for REDnode's Console that gives V the item: " +
      "a mesh a project changes shows on those items, so the modder can try it in the game). Pass a found setup and its mask to mat_describe. Items from mods (ArchiveXL) are not followed yet.",
    inputSchema: { query: z.string().optional(), item: z.string().optional(), mesh: z.string().optional(), appearance: z.string().optional(), limit: z.number().int().min(1).max(500).default(30) },
  },
  async ({ query, item, mesh, appearance, limit }) => {
    try {
      const b = await getBridge();
      if (mesh) {
        const looks = await meshMaterials(b, mesh, appearance);
        const worn = await itemsWearing(b, cacheDir, mesh);
        const wornBy = (a: string) => (worn.find((w) => w.appearance.toLowerCase() === a.toLowerCase())?.items ?? []).map((w) => ({ id: w.id, name: w.name, body: w.body, rednode: addToInventory(w.id) }));
        return text({ mesh, appearances: looks.map((l) => ({ ...meshOut(l), worn_by: wornBy(l.appearance) })) });
      }
      const items = await loadItems(b, cacheDir);
      if (item) {
        const exact = items.find((i) => i.id.toLowerCase() === item.toLowerCase());
        const found = exact ? [exact] : searchItems(items, item);
        // Records that share an entity and appearance (an item and its crafting or test copies) are one garment.
        const sameLook = found.length > 0 && found.every((i) => i.entityName === found[0].entityName && i.appearanceName === found[0].appearanceName);
        if (!sameLook) {
          return text({ found: false, matches: found.length, candidates: found.slice(0, limit).map((i) => ({ id: i.id, name: i.name, slot: i.slot })), hint: found.length ? "Several items fit: pass one id." : "No item fits: try mat_find with query." });
        }
        const m = await itemMaterials(b, found[0]);
        return text({
          item: { id: m.item.id, name: m.item.name, slot: m.item.slot, rednode: addToInventory(m.item.id) },
          root: m.root,
          looks: m.looks.map((l) => ({ body: l.body, app: l.app, appearance: l.appAppearance, meshes: l.meshes.map(meshOut) })),
          warnings: m.warnings.length ? m.warnings : undefined,
        });
      }
      if (!query) return failure(new Error("Pass query, item or mesh."));
      const foundItems = searchItems(items, query);
      const words = query.toLowerCase().replace(/[.]/g, " ").split(/\s+/).filter(Boolean);
      const longest = [...words].sort((a, c) => c.length - a.length)[0];
      const meshes = (await b.search(longest, 20000)).items
        .map((i) => i.name)
        .filter((n) => n.toLowerCase().endsWith(".mesh") && !/\\shadow_meshes\\|_shadow\.mesh$/i.test(n) && words.every((w) => n.toLowerCase().includes(w)));
      return text({
        items: { total: foundItems.length, list: foundItems.slice(0, limit).map((i) => ({ id: i.id, name: i.name, slot: i.slot })) },
        meshes: { total: meshes.length, list: meshes.slice(0, limit) },
      });
    } catch (e) {
      return failure(e);
    }
  },
);

// ---- Generate a material (design, "Generate a material"; the New Material page's twin) ------------------

const TargetSchema = z.object({
  mesh: z.string().describe("A mesh's game path, as mat_find lists it"),
  material: z.string().describe("The material entry's name in that mesh, as mat_find lists it"),
});
const MaterialOptions = {
  name: z.string().optional().describe("The material's name, made into file names ('brown leather' > brown_leather); default from the words or the file"),
  repeat: z.number().int().min(1).max(32).default(4).describe("How many times it repeats across the garment or object; more is finer"),
  bumps: z.number().min(0).max(2).default(1).describe("0 flat, 0.5 light, 1 moderate, 2 strong; made from the image's light and dark"),
  shine: z.enum(["matte", "satin", "glossy"]).default("satin"),
  metal: z.boolean().default(false),
  replace: z.boolean().default(false).describe("When the project has a material of this name made from another picture: true replaces it, on every part that wears it; otherwise this one gets the next free name (leather_2)"),
  targets: z.array(TargetSchema).optional().describe("Mesh materials to put it on. For a garment, list the same material on each body's mesh (mat_find's looks). On a garment the repeat is baked into the texture and the garment keeps its own folds"),
};

function projectFor(project: string | undefined) {
  if (!project) throw new Error("Pass project: the WolvenKit project folder to write into.");
  const p = projectAt(project);
  if (!p) throw new Error(`${project} is not a WolvenKit project: it has no .cpmodproj and no source\\archive folder.`);
  return p;
}

const materialOutResult = (r: MaterialResult, project: string) => ({
  saved: { project, material: r.mi, folder: r.folder, applied: r.applied, ...(r.others.length ? { alsoChanged: r.others } : {}), ...(r.unread.length ? { unreadMeshes: r.unread } : {}), files: r.written, image: r.raw[0], record: r.raw[1] },
  next: r.applied.length
    ? "Pack the project and install it (REDcode: Pack and Play, or Pack and Install with the game closed), then look at the garment in the game."
    : "Not put on any mesh: pass targets (mat_find lists meshes and material names), or mat_apply the .mi later.",
});

const HowToSetKey = "In VS Code: REDcode's Keys view, Set Key on the service (every EDGE tool shares it), or EDGEmat: Set Image Service Key. Or set GEMINI_API_KEY or OPENAI_API_KEY in this server's environment.";
const KeyNames: Record<KeyService, string> = { gemini: Services.gemini.name, openai: Services.openai.name, tripo: "Tripo" };

/** REDbridge for the key store, started on a key read and ended a minute after the last one. */
let keysBridge: KeysBridge | undefined;

/**
 * A service's key: its environment variable when set, else the shared key store (REDcode's Keys) through
 * REDbridge, read at each call so a key set, changed or removed in REDcode's Keys view counts at once.
 * Undefined when there is none; throws in words when the store cannot be read.
 */
async function serviceKey(s: KeyService): Promise<string | undefined> {
  const fromEnv = envKey(s);
  if (fromEnv) return fromEnv;
  if (!keysBridge) {
    const exe = keysBridgeExe(settings);
    if (!exe) throw new Error(`No ${KeyNames[s]} key: EDGEmat reads it from REDcode's Keys through REDbridge, and REDbridge.exe was not found (in VS Code: REDcode: Install REDbridge). Or set ${s.toUpperCase()}_API_KEY in this server's environment.`);
    keysBridge = new KeysBridge(exe);
  }
  const r = await keysBridge.get(s, McpKeyCaller);
  if (r.key) return r.key;
  if (r.unreadable) throw new Error(`The ${KeyNames[s]} key in REDcode's Keys was saved by another Windows user, so it cannot be read here. Set it again in VS Code: REDcode's Keys view, Set Key.`);
  return undefined;
}

/** The image service to use (the one asked for, else the first with a key) and its key; throws in words when there is none. */
async function imageKey(service?: ServiceId): Promise<{ service: ServiceId; key: string }> {
  const order: ServiceId[] = service ? [service] : envKey("gemini") ? ["gemini"] : envKey("openai") ? ["openai"] : ["gemini", "openai"];
  for (const s of order) {
    const key = await serviceKey(s);
    if (key) return { service: s, key };
  }
  throw new Error(service ? `No ${Services[service].name} key. ${HowToSetKey}` : `No image service key. ${HowToSetKey}`);
}

/** A pattern's image: a seamless texture from its words, as PNG. */
const patternImage = (b: BridgeClient, service: ServiceId, key: string): PatternImage => async (words) => {
  const started = Date.now();
  const img = await generateTexture(service, words, { key });
  log(`${Services[service].name} ${img.model} made a pattern in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  const png = await imageAsPng(b, img.bytes, img.mime.includes("jpeg") ? ".jpg" : ".png");
  return { png, made: { service: Services[service].name, model: img.model, prompt: img.prompt, words } };
};

server.registerTool(
  "mat_generate",
  {
    annotations: Annotations.outside,
    description:
      "Makes a new material from words through an AI image service, as EDGEmat's New Material page does: the image is made seamless, bumps and shine are derived, and it is written into a WolvenKit project " +
      "as textures and a textured .mi (metal_base), and put on the target mesh materials. Spends the user's credits with their own key, from REDcode's Keys (shared by the EDGE tools) or this server's environment: GEMINI_API_KEY (service gemini) or OPENAI_API_KEY (service openai). " +
      "words: the material, such as 'worn brown leather with fine creases'; EDGEmat adds a prefix asking for a seamless texture in flat light with no text. " +
      "imageOnly true makes only the image and returns its file, to look at before using it with mat_from_image. A generated material replaces a whole material: on a garment it covers every part that material paints.",
    inputSchema: {
      words: z.string(),
      detail: z.enum(["fine", "medium", "coarse"]).default("medium"),
      service: z.enum(["gemini", "openai"]).optional().describe("Default: the first with a key set"),
      model: z.string().optional().describe("Default: the newest image model the key can use"),
      quality: z.enum(["low", "medium", "high"]).default("medium").describe("OpenAI only"),
      prompt: z.string().optional().describe("The whole prompt, instead of the prefix plus words"),
      imageOnly: z.boolean().default(false),
      project: z.string().optional(),
      ...MaterialOptions,
    },
  },
  async ({ words, detail, service, model, quality, prompt, imageOnly, project, name, repeat, bumps, shine, metal, replace, targets }) => {
    try {
      const { service: s, key } = await imageKey(service);
      const p = imageOnly ? undefined : projectFor(project);
      const fullPrompt = prompt ?? texturePrompt(words, detail);
      const started = Date.now();
      const img = await generateTexture(s, words, { key, model, prompt: fullPrompt, quality });
      const chosen = img.model;
      log(`${Services[s].name} ${chosen} made an image in ${((Date.now() - started) / 1000).toFixed(1)} s`);
      const b = await getBridge();
      const png = await imageAsPng(b, img.bytes, img.mime.includes("jpeg") ? ".jpg" : ".png");
      const made = { service: Services[s].name, model: chosen, prompt: fullPrompt, words };
      if (!p) {
        const dir = path.join(cacheDir, "generated");
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `${materialSlug(name ?? words)}-${new Date().toISOString().replace(/[:.]/g, "-")}.png`);
        fs.writeFileSync(file, png);
        fs.writeFileSync(file.replace(/\.png$/, ".json"), JSON.stringify({ made: new Date().toISOString(), ...made }, null, 2));
        return text({ image: file, ...made, next: "Look at the image; then mat_from_image with this file, a project and targets." });
      }
      const asked = name ?? words;
      const r = await makeMaterial(b, p.archive, { name: replace ? asked : freeMaterialName(p.archive, asked, png), image: png, repeat, bumps, shine, metal, made }, targets ?? []);
      return text({ ...made, ...materialOutResult(r, p.dir) });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_from_image",
  {
    annotations: Annotations.local,
    description:
      "Makes a new material from an image file (a photo or texture: PNG, JPG, TGA, DDS, BMP or TIFF), with no AI service: made square and seamless, bumps and shine derived, written into a WolvenKit project " +
      "as textures and a textured .mi (metal_base), and put on the target mesh materials. Also the second step after mat_generate with imageOnly.",
    inputSchema: { file: z.string(), project: z.string(), ...MaterialOptions },
  },
  async ({ file, project, name, repeat, bumps, shine, metal, replace, targets }) => {
    try {
      if (!fs.existsSync(file)) return failure(new Error(`No file at ${file}.`));
      const p = projectFor(project);
      const b = await getBridge();
      const png = await imageAsPng(b, fs.readFileSync(file), path.extname(file));
      // An image from mat_generate keeps its record.
      const record = file.replace(/\.[^.]+$/, ".json");
      const made = fs.existsSync(record) ? { ...JSON.parse(fs.readFileSync(record, "utf8")), file } : { file };
      const asked = name ?? path.basename(file, path.extname(file)).replace(/-\d{4}-\d\d-\d\dT.*$/, "").replace(/[_-]+/g, " ");
      const r = await makeMaterial(b, p.archive, { name: replace ? asked : freeMaterialName(p.archive, asked, png), image: png, repeat, bumps, shine, metal, made }, targets ?? []);
      return text(materialOutResult(r, p.dir));
    } catch (e) {
      return failure(e);
    }
  },
);

/** Where a part changes: a project's source\archive, or a game mesh's Desk entry (its own copy of the mesh). */
async function partPlace(project: string | undefined, deskId: string | undefined, b: BridgeClient): Promise<{ archive: string; entry?: DeskEntry; where: string }> {
  if (!!project === !!deskId) throw new Error("Give one of project (a WolvenKit project) or desk_id (a game mesh on the Desk: mat_desk list shows the ids).");
  if (project) {
    const p = projectFor(project);
    return { archive: p.archive, where: p.dir };
  }
  const entry = desk.get(deskId);
  if (!entry) throw new Error(`No Desk entry ${deskId}: mat_desk list shows the ids.`);
  return { archive: await desk.partArchive(b, entry), entry, where: `the Desk, ${deskLabel(entry)}` };
}

server.registerTool(
  "mat_apply",
  {
    annotations: Annotations.local,
    description:
      "Puts a material on mesh materials (each mesh copied into the project, or its copy there changed; the named material entry changes, in every appearance that uses it). One of: " +
      "mi: an existing .mi as it is (a game path, or one mat_from_image wrote); a game .mi that does not suit any shape (a decal, a layered material with its mask painted for another mesh, textures painted for one mesh) is refused unless force. " +
      "surface (with color, tile, roughness, metal, bumps, microblend in words, as mat_edit takes them): a game surface (mat_templates) as a one-layer setup and its .mi, written beside the mesh in a materials folder, one per material entry; tile defaults to one repeat a metre of the part. " +
      "model: true puts the part back on the model's own texture (a prop EDGEfab made: the .mi EDGEfab keeps for it). For a prop's parts (one material entry per part), mat_parts lists them and mat_materials finds game materials that suit any shape. " +
      "desk_id in place of project: a game mesh on the Desk (mat_desk) changes in that entry's own copy, its surface files in <mesh folder>\\edgemat\\<mesh name>; game: true puts a material back as the game's mesh has it; mat_desk to_project then carries the changed mesh and its files into a project. " +
      "Unlike mat_generate and mat_from_image it does not bake a repeat for a garment; to put a new material on a garment, make it with targets instead.",
    inputSchema: {
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project: each target's mesh is that entry's mesh"),
      targets: z.array(TargetSchema).min(1),
      mi: z.string().optional(),
      surface: z.string().optional().describe("A game surface: its path, name or words ('car paint metallic', 'concrete')"),
      color: z.string().optional().describe("With surface: a color preset name or words ('dark red', #rrggbb), the surface's closest preset; default the surface's own"),
      newColor: z.boolean().optional().describe("With color: when the surface has nothing close, add this exact color to a copy of the surface (in the project or Desk entry) instead of taking the closest"),
      tile: z.number().min(0.01).max(1000).optional().describe("With surface: repeats across the UV square"),
      roughness: z.string().optional(),
      metal: z.string().optional(),
      bumps: z.string().optional(),
      microblend: z.string().optional(),
      model: z.boolean().optional().describe("Back to the model's own texture (an EDGEfab prop)"),
      game: z.boolean().optional().describe("With desk_id: back to the game's own material for that mesh"),
      force: z.boolean().default(false).describe("With mi: use a game material even when it does not suit any shape"),
    },
  },
  async ({ project, desk_id, targets, mi, surface, color, newColor, tile, roughness, metal, bumps, microblend, model, game, force }) => {
    try {
      const chosen = [mi !== undefined, surface !== undefined, !!model, !!game].filter(Boolean).length;
      if (chosen !== 1) throw new Error("Give one of mi, surface, model: true or game: true.");
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      const onDesk = p.entry;
      if (onDesk) {
        const other = targets.find((t) => t.mesh.toLowerCase() !== onDesk.path.toLowerCase());
        if (other) throw new Error(`Desk entry ${onDesk.id} is ${onDesk.path}, not ${other.mesh}.`);
        if (model) throw new Error("model: true is for a prop EDGEfab made, in a project; on the Desk, game: true puts the game's material back.");
      } else if (game) throw new Error("game: true is for a game mesh on the Desk (desk_id).");
      const written: string[] = [];
      const done: Record<string, unknown>[] = [];
      const add = (fs: string[]) => {
        for (const f of fs) if (!written.includes(f)) written.push(f);
      };
      for (const t of targets) {
        if (surface !== undefined) {
          const r = await useSurface(b, await library(), p.archive, t.mesh, t.material, { surface, color, newColor, tile, roughness, metal, bumps, microblend }, onDesk ? deskPartFolder(t.mesh) : undefined, cacheDir);
          add(r.written);
          done.push({ ...t, surface: r.surface?.path, color: r.color, tile: r.tile, setup: r.setup, mi: r.mi, notes: r.notes.length ? r.notes : undefined });
        } else if (model) {
          const r = await backToModel(b, p.archive, t.mesh, t.material);
          add(r.written);
          done.push({ ...t, mi: r.mi });
        } else if (game) {
          const r = await backToGame(b, p.archive, t.mesh, t.material);
          add(r.written);
          done.push({ ...t, mi: r.mi, notes: r.notes.length ? r.notes : undefined });
        } else if (/\.mi$/i.test(mi!) && !(await isGameFile(b, mi!))) {
          // A project's own .mi (one mat_from_image wrote): as it is.
          add(await applyMaterial(b, p.archive, t.mesh, t.material, mi!));
          done.push({ ...t, mi });
        } else {
          const r = await useGameMaterial(b, p.archive, t.mesh, t.material, mi!, { force });
          add(r.written);
          // On the Desk a surface it wore before is gone with it, so it does not go into a project.
          const dropped = onDesk ? dropPartFiles(p.archive, t.material, deskPartFolder(t.mesh)) : [];
          done.push({ ...t, mi, fits: r.fit.fits, why: r.fit.why, ...(dropped.length ? { deleted: dropped } : {}) });
        }
        if (onDesk) desk.markPart(onDesk.id, t.material, !game);
      }
      if (onDesk)
        return text({ saved: { desk: onDesk.id, where: p.where, folder: p.archive, applied: done, files: written }, next: "It changed on the Desk only: mat_desk to_project with this id puts the changed mesh and its files in a project. A surface's setup edits with mat_edit save 'desk' and this desk_id." });
      return text({ saved: { project: p.where, applied: done, files: written }, next: "Pack the project and install it (REDcode: Pack and Play), then look in the game. A surface's setup opens in EDGEmat's setup editor (mat_edit) for its color, tiling and the rest." });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_surface",
  {
    annotations: Annotations.local,
    description:
      "Makes a new surface from a picture, for a material the game has none like (old planks, a weave, a tile pattern): the picture cropped square and made seamless, its bumps and shine derived, written into the project (or a Desk entry) as an .mltemplate of its own with three textures. " +
      "It is then a surface like the game's: give its path as `surface` to mat_apply, mat_edit, mat_compose, mat_layer_part or mat_match_build, in the same project or Desk entry; its default color shows the picture as it is, and newColor tints it. " +
      "Look with mat_match first: a game surface in the right color is smaller and matches the game's look; make one when mat_match says ownPattern, or its strips show nothing alike. " +
      "With mesh and part it also goes on that part, as one layer (tile: repeats across the part's UV square, default one a metre). " +
      "A pattern with a direction (planks, brick) breaks up on a part whose UVs are cut into many small pieces at different angles, as on a generated model; an even one (rust, plaster, leather) does not. " +
      "A picture of a flat piece of the material in even light works best; the same picture with the same settings is the same surface, not written twice. For one color region of a texture laid out for a mesh, use make in mat_match_build's choices instead.",
    inputSchema: {
      file: z.string().describe("The picture: PNG, JPG, TGA, DDS, BMP or TIFF"),
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      name: z.string().optional().describe("In a few words ('old planks'); default from the file's name"),
      bumps: z.number().min(0).max(2).default(1).describe("Read from the picture's light and dark: 0 flat, 1 moderate, 2 strong"),
      shine: z.enum(["matte", "satin", "glossy"]).default("satin"),
      metal: z.boolean().default(false),
      mesh: z.string().optional().describe("With part: the mesh to put it on, a game path"),
      part: z.string().optional().describe("With mesh: the material entry (mat_parts)"),
      tile: z.number().min(0.01).max(1000).optional().describe("With mesh: repeats across the part's UV square"),
    },
  },
  async ({ file, project, desk_id, name, bumps, shine, metal, mesh, part, tile }) => {
    try {
      if (!fs.existsSync(file)) throw new Error(`No file at ${file}.`);
      if (!mesh !== !part) throw new Error("Give mesh and part together, or neither.");
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      if (mesh && p.entry && p.entry.path.toLowerCase() !== mesh.toLowerCase()) throw new Error(`Desk entry ${p.entry.id} is ${p.entry.path}, not ${mesh}.`);
      const s = await writeSurface(b, p.archive, { name: name ?? path.basename(file, path.extname(file)).replace(/[_-]+/g, " "), image: await imageAsPng(b, fs.readFileSync(file), path.extname(file)), bumps, shine, metal, made: { file } });
      const on = mesh && part ? await useSurface(b, await library(), p.archive, mesh, part, { surface: s.surface, tile }, p.entry ? deskPartFolder(mesh) : undefined, cacheDir) : undefined;
      if (on && p.entry) desk.markPart(p.entry.id, part!, true);
      return text({
        surface: s.surface,
        saved: { ...(p.entry ? { desk: p.entry.id } : {}), where: p.where, files: on ? [...new Set([...s.written, ...on.written])] : s.written, ...(s.existed ? { already: "this picture was made into this surface before" } : {}) },
        ...(s.blended.length ? { seamless: `the picture did not repeat ${s.blended.join(" and ")}: its edges were blended` } : {}),
        presets: { color: s.template.colors.map((c) => c.name), roughness: s.template.roughLevelsOut.map((c) => c.name), metal: s.template.metalLevelsOut.map((c) => c.name), bumps: s.template.normalStrength.map((c) => c.name) },
        ...(on ? { on: { mesh, part, setup: on.setup, mi: on.mi, tile: on.tile, notes: on.notes } } : {}),
        next: on ? "View in 3D shows it; pack the project to see it in the game." : "Put it on with mat_apply (surface: this path), or on a layer with mat_edit or mat_compose.",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

const PartLayerSchema = z.object({
  surface: z.string().describe("A game surface: its path, name or words ('rust thick flaky', 'dirt universal')"),
  color: z.string().optional().describe("A color preset name or words; default the surface's own"),
  opacity: z.number().min(0).max(1).optional().describe("How much of it shows where its mask is white; default 1"),
  tile: z.number().min(0.01).max(1000).optional().describe("Repeats across the UV square; default the base's (layer 0's)"),
  roughness: z.string().optional(),
  metal: z.string().optional(),
  bumps: z.string().optional(),
  microblend: z.string().optional(),
});

server.registerTool(
  "mat_layer_part",
  {
    annotations: Annotations.local,
    description:
      "A prop's part as several layers, each cut by a mask, as a new appearance (EDGEmat #22, for weathering: a base, then rust, dirt...). " +
      "Writes a setup (base, then layers in the mask's order) and its .mi over multilayered.mt naming the setup and the mask, beside the mesh in a materials folder; adds a material entry for it; and adds an appearance copied from `from` (default the mesh's first) with the part's submeshes on the new entry. Every other appearance and entry stays as it was. The same appearance name again replaces it. " +
      "base defaults to the game surface the part wears now (mat_apply surface). The mask is an .mlmask in the project (EDGEfab's weathering writes one): its layer 0 is the base, layer i + 1 shows layers[i]. A layer's tiling defaults to the base's. " +
      "keep true (in place of base) keeps a part that is already layered (most game props' bodies) with every one of its own N layers as they are, then layers on top: the mask holds the part's N masks first, then one per added layer, every layer scaled to one size (the .mlmask import mixes up layers of different sizes); the result says kept (N) and keptMask (the part's own .mlmask, to copy its masks from). " +
      "desk_id in place of project: a game mesh on the Desk, in that entry's own copy (the mask must be in that entry's folder too). mat_parts then lists the new entry (wears: layers) and each part's appearances; REDcode's 3D view shows the appearance.",
    inputSchema: {
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      mesh: z.string().describe("The mesh's game path"),
      part: z.string().describe("The material entry the part uses now (mat_parts)"),
      appearance: z.string().describe("The new appearance's name, such as crate_weathered"),
      from: z.string().optional().describe("The appearance to copy; default the mesh's first"),
      base: PartLayerSchema.optional().describe("Layer 0; default the surface the part wears now"),
      layers: z.array(PartLayerSchema).min(1).max(19).describe("Layer 1 and up, in the mask's order (with keep: layer N and up)"),
      mask: z.string().describe("The .mlmask's game path in the project"),
      keep: z.boolean().optional().describe("Keep the part's own layers under the new ones (a layered part); not with base"),
    },
  },
  async ({ project, desk_id, mesh, part, appearance, from, base, layers, mask, keep }) => {
    try {
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      if (p.entry && p.entry.path.toLowerCase() !== mesh.toLowerCase()) throw new Error(`Desk entry ${p.entry.id} is ${p.entry.path}, not ${mesh}.`);
      const r = await layerPart(b, await library(), p.archive, { mesh, part, appearance, from, base, layers, mask, keep }, p.entry ? deskPartFolder(mesh) : undefined);
      if (p.entry) desk.markPart(p.entry.id, r.materialEntry, true);
      return text({
        saved: { ...(p.entry ? { desk: p.entry.id } : {}), where: p.where, appearance: r.appearance, materialEntry: r.materialEntry, setup: r.setup, mi: r.mi, ...(r.kept !== undefined ? { kept: r.kept, keptMask: r.keptMask } : {}), files: r.written, notes: r.notes.length ? r.notes : undefined },
        next: p.entry
          ? "It changed on the Desk only: mat_desk to_project with this id puts the changed mesh and its files in a project."
          : "Pack the project and install it (REDcode: Pack and Play), then switch the prop to the new appearance in the game. The setup opens in EDGEmat's setup editor (mat_edit) for each layer's color, tiling and the rest.",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

const ComposeLayerSchema = PartLayerSchema.extend({
  coverage: z
    .union([z.string(), z.number()])
    .optional()
    .describe("How much of the part it covers: all (default), most, half, patches, light wear, scratches, specks, a share 0 to 1, or '30%'. Short of all needs a microblend, which places it"),
  microblend: z.string().optional().describe("Where a partial layer shows: a microblend's path, name or words (mat_microblends): scratches_random_01, paint_chips, edgewear_01, dirt_stains, dust_fine..."),
  microblendTile: z.number().min(0.01).max(1000).optional().describe("How many times the microblend repeats: a larger number makes smaller wear"),
});

server.registerTool(
  "mat_compose",
  {
    annotations: Annotations.local,
    description:
      "Composes a whole layered material for a prop's part from a recipe, as a new appearance, or on the part itself with onPart: true (every appearance that uses the part wears it; again replaces it; mat_apply puts something else back on): a base surface and color, then layers of wear, rust, dirt or paint, each with a coverage in words. " +
      "No painted mask is needed: each layer's mask is one flat value for the whole part, chosen so its microblend lets through the share asked ('light wear' about 15%, 'patches' 30%), as the game cuts a layer where its mask and microblend add up past 1 (seen on a composed prop in the game; dirt came out lighter there than in View in 3D). A partial layer therefore needs a microblend. " +
      "A color no surface has close (beige on painted metal) is added to a copy of the surface in the project (New colors), unless newColors is false. " +
      "Plan the recipe from the words or a picture: game surfaces first (mat_templates; mat_colors for a surface's colors), wear as a surface plus a microblend (mat_microblends), and say where the result falls short. " +
      "Writes the masks (.mlmask, through the project's source\\raw), the setup, its .mi, a material entry and the appearance copied from `from`; mat_layer_part's rules apply. desk_id in place of project: a game mesh on the Desk. " +
      "Returns each layer's share asked and what its microblend lets through. REDcode's 3D view (View in 3D) shows the appearance.",
    inputSchema: {
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      mesh: z.string().describe("The mesh's game path"),
      part: z.string().describe("The material entry the part uses now (mat_parts)"),
      appearance: z.string().optional().describe("The new appearance's name, such as crate_beige_weathered; or onPart"),
      onPart: z.boolean().optional().describe("Compose on the part itself, in place of a new appearance"),
      from: z.string().optional().describe("The appearance to copy; default the mesh's first"),
      base: PartLayerSchema.describe("Layer 0, over the whole part: a surface and its color"),
      layers: z.array(ComposeLayerSchema).min(1).max(19).describe("The layers over the base, bottom first"),
      newColors: z.boolean().optional().describe("Add a color no surface has close to a copy of the surface; default true"),
    },
  },
  async ({ project, desk_id, mesh, part, appearance, onPart, from, base, layers, newColors }) => {
    try {
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      if (p.entry && p.entry.path.toLowerCase() !== mesh.toLowerCase()) throw new Error(`Desk entry ${p.entry.id} is ${p.entry.path}, not ${mesh}.`);
      const raw = path.join(path.dirname(p.archive), "raw");
      const r = await composeMaterial(b, await library(), cacheDir, p.archive, raw, { mesh, part, appearance, onPart, from, base, layers, newColors }, p.entry ? deskPartFolder(mesh) : undefined);
      if (p.entry) desk.markPart(p.entry.id, r.materialEntry, true);
      return text({
        saved: { ...(p.entry ? { desk: p.entry.id } : {}), where: p.where, appearance: r.appearance, materialEntry: r.materialEntry, setup: r.setup, mi: r.mi, mask: r.mask, files: r.written },
        layers: r.layerList.map((l) => ({ layer: l.index, surface: l.surface, color: l.color, asked: `${Math.round(l.asked * 100)}%`, covers: `${Math.round(l.covers * 100)}%`, microblend: l.microblend })),
        notes: r.notes.length ? r.notes : undefined,
        next: p.entry
          ? "It changed on the Desk only: mat_desk to_project with this id puts the changed mesh and its files in a project. View in 3D shows it."
          : "View it in REDcode's 3D view (on the new appearance, when one was made); adjust a layer with mat_edit on the setup. Pack the project and install it (REDcode: Pack and Play) to see it in the game.",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

const GivenSchema = z.array(z.object({
  mask: z.string().describe("A PNG laid out as the picture, white where this region is painted, grey where it fades"),
  words: z.string().optional().describe("What it is made of, such as rust"),
  kind: z.enum(["paint", "wear"]).optional().describe("wear: rust, grime, mold, chipped paint; its surface keeps its own hues, bumps and shine. Default paint"),
})).min(1).max(6).optional().describe("Regions you found yourself, in place of the picture's own split: the first is the base (matched from its mask's pixels, it covers the whole part), each next a layer over it cut by its mask. Used pixels no mask covers (a drawing that becomes a decal, mat_mesh_decal) take the base and are not counted");

server.registerTool(
  "mat_match",
  {
    annotations: Annotations.read,
    description:
      "Matches a picture of a texture to the game's surfaces (EDGEmat's Match a Picture...): splits it into its main color regions and, per region, ranks the surfaces that fit best by color, by look and, when given, by shine. " +
      "It suggests and writes no game files; put a choice on a part with mat_apply (surface, color) or mat_compose, or let EDGEfab's fab_material set it. " +
      "Colors are compared as the game draws them (a preset times its surface texture, in linear light), so a surface's `color.hex` here can differ from mat_colors' swatch. newColor: no preset is close (over 0.03); mat_apply's newColor adds the region's color to a copy of the surface. " +
      "Look compares how strong, how fine and how directional the detail is, at three scales; it is rough on a texture laid out for a mesh (Tripo's), where the islands' painted shading counts as detail, so pass `words` for the material (a category such as 'metal', 'fabric', 'concrete' keeps to it) and the model's own roughness and metal (0 to 1) when known. " +
      "Pure black over 5% of the picture is taken as the padding between a texture's islands and left out; `used` (a PNG, white where the picture is used) says it exactly. " +
      "For a picture laid out for a mesh's part (a generated model's texture, often half empty), give mesh, part and project (or desk_id): only the texels the part shows count, at the tiling it will wear, and the regions then have mat_match_build's numbers. " +
      "With pictures (default true): the regions painted in their colors, then one strip per region: the region's own sample first, then each surface in its chosen color, in rank order. Look at them before choosing. " +
      "The first call reads every surface's textures through REDbridge (a minute or two, kept after).",
    inputSchema: {
      file: z.string().describe("The picture: a PNG, JPG, TGA or DDS file"),
      given: GivenSchema,
      normal: z.string().optional().describe("The part's own normal map (PNG or JPG, laid out as the picture is), when it has one: a flat part then gets a flat surface, each surface with a bumps preset, and bumps the part lacks cost more than a color miss"),
      words: z.string().optional().describe("Words for the material, such as 'metal painted', 'leather', 'concrete'; a category word keeps to that category"),
      region_words: z.array(z.object({ region: z.number().int().min(1), words: z.string() })).optional().describe("Words for single regions in place of words there, such as rust for the brown in painted metal"),
      roughness: z.number().min(0).max(1).optional().describe("The picture's roughness, 0 smooth to 1 rough (a model's own)"),
      metal: z.number().min(0).max(1).optional().describe("The picture's metalness, 0 to 1 (a model's own)"),
      regions: z.number().int().min(1).max(6).optional().describe("Most regions; default 6. 1 for one material"),
      candidates: z.number().int().min(1).max(12).optional().describe("Surfaces kept per region; default 5"),
      tile: z.number().positive().optional().describe("The tiling the part will wear (about its width in metres across the picture): each surface's detail is then compared at that size. Default: at the size that fits best. mat_match_build reads it from the part"),
      used: z.string().optional().describe("A PNG, white where the picture is used (a part's UV islands); read from the part when mesh and part are given"),
      project: z.string().optional().describe("With mesh and part: the WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("With mesh and part: a Desk entry (mat_desk list), in place of project"),
      mesh: z.string().optional().describe("The mesh the picture is laid out for, a game path, as mat_match_build takes it"),
      part: z.string().optional().describe("With mesh: the material entry (mat_parts)"),
      pictures: z.boolean().optional().describe("Return the region map and a strip per region; default true"),
    },
  },
  async ({ file, given, normal, words, region_words, roughness, metal, regions, candidates, tile, used, project, desk_id, mesh, part, pictures }) => {
    try {
      const withPictures = pictures !== false;
      if (!mesh !== !part) throw new Error("Give mesh and part together, or neither.");
      const b = await getBridge();
      const fit = mesh && part ? await partFit(b, cacheDir, (await partPlace(project, desk_id, b)).archive, mesh, part) : {};
      const r = await matchPicture(b, await library(), cacheDir, { file, given, normal, words, regionWords: region_words, roughness, metal, regions, candidates, tile: tile ?? fit.tile, used: used ?? fit.used, pictures: withPictures }, (m, d, t) => t && d && d % 100 === 0 && log(`${m} ${d}/${t}`));
      const answer = text({
        picture: r.picture,
        surfacesScored: r.surfaces,
        regions: r.regions.map((g) => ({
          region: g.index + 1, share: `${Math.round(g.share * 100)}%`, color: g.color.plain, hex: g.color.hex, look: g.look, ...(g.kind ? { kind: g.kind } : {}), ...(g.ownPattern ? { ownPattern: "it has a pattern no surface here has (planks, a weave): a surface gives its color without the pattern; make one from the picture (mat_surface, or make in mat_match_build's choices)" } : {}), ...(g.bumps ? { bumps: g.bumps } : {}), ...(g.alsoCovers ? { alsoCovers: g.alsoCovers } : {}),
          surfaces: g.candidates.map((c) => ({
            surface: c.surface, title: c.title, category: c.category, color: { name: c.color.name, plain: c.color.plain, hex: c.color.hex, distance: c.color.distance },
            newColor: c.newColor || undefined, ...(c.newColorReached === false ? { newColorReached: false } : {}),
            roughness: c.roughness, metal: c.metal, bumps: c.bumps, lookDistance: c.lookDistance, score: c.score, why: c.why,
          })),
        })),
        notes: r.notes.length ? r.notes : undefined,
        next: "Choose per region from the strips (left: the picture's own sample). Put it on with mat_apply surface and color (newColor for a color no preset has), or a worn material with mat_compose.",
      });
      if (!withPictures) return answer;
      const images = [r.regionMap, ...r.regions.map((g) => g.strip)].filter((f): f is string => !!f && fs.existsSync(f)).map((f) => picture(f, 768));
      return { content: [...answer.content, ...images] };
    } catch (e) {
      return failure(e);
    }
  },
);

const ChoiceSchema = z.object({
  region: z.number().int().min(1).describe("The region, as mat_match numbers them when given the same mesh and part (1 the largest)"),
  surface: z.string().optional().describe("The surface: a path from mat_match, or words. Or make"),
  make: z.boolean().optional().describe("In place of surface: make a surface from this region of the picture (its largest piece, evened out and made seamless), for a pattern no game surface has (mat_match's ownPattern); its colors are the picture's. Not with layout tile"),
  color: z.string().optional().describe("A preset's name, words or #rrggbb; default the match's color for that region on that surface"),
  roughness: z.string().optional(),
  metal: z.string().optional(),
  bumps: z.string().optional(),
});

server.registerTool(
  "mat_match_build",
  {
    annotations: Annotations.local,
    description:
      "Builds a prop part's layered material from a picture of its texture (EDGEmat's Match a Picture... on a part): the picture is matched as mat_match does, each region takes its surface (your choices, else the best), the regions become the layers' masks, " +
      "a color no preset has the same is made on a copy of the surface (New colors, unless newColors is false), and the setup, its mask set, its .mi and the part's entry are written (mat_layer_part's rules). " +
      "The picture must be laid out for the part's UVs, as a Tripo model's texture is: its regions are placed where its colors are. One region puts one surface on the part (onPart only). " +
      "Call mat_match first, look at its strips, and say what each region is made of with `region_words` (the brown in painted metal: rust), or pass `choices` where the best is still wrong; pass `words` and the model's roughness and metal as for mat_match. " +
      "Returns the layers, how far the result's bake is from the picture (mean OKLab distance: under 0.02 looks the same, over 0.1 clearly differs, overall and per region; with normal, also the tilt the surface adds in degrees) and a picture: the original left, the bake right. " +
      "desk_id in place of project: a game mesh on the Desk. REDcode's 3D view (View in 3D) shows it; REDnode's Shadow Box shows it in the game's light once packed.",
    inputSchema: {
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      mesh: z.string().describe("The mesh's game path"),
      part: z.string().describe("The material entry the part uses now (mat_parts)"),
      file: z.string().describe("The picture: a PNG, JPG, TGA or DDS laid out for the part's UVs"),
      given: GivenSchema,
      normal: z.string().optional().describe("The part's own normal map (PNG or JPG, laid out as the picture is), when it has one: a flat part then gets a flat surface, each surface with a bumps preset, and bumps the part lacks cost more than a color miss"),
      onPart: z.boolean().optional().describe("On the part itself, in every appearance that uses it; else give appearance"),
      appearance: z.string().optional().describe("A new appearance's name, copied from `from`"),
      from: z.string().optional(),
      choices: z.array(ChoiceSchema).optional().describe("Per region, a surface other than the best, or make: one made from the picture"),
      words: z.string().optional(),
      region_words: z.array(z.object({ region: z.number().int().min(1), words: z.string() })).optional().describe("Words for single regions in place of words there, such as rust for the brown in painted metal"),
      roughness: z.number().min(0).max(1).optional(),
      metal: z.number().min(0).max(1).optional(),
      regions: z.number().int().min(1).max(6).optional(),
      used: z.string().optional().describe("A PNG, white where the picture is used; default: read from the part's UVs"),
      newColors: z.boolean().optional().describe("Make a color no preset has close on a copy of the surface; default true"),
      tile: z.number().positive().optional().describe("Repeats of each surface across the part's UV square; default from the part's size"),
      tries: z.number().int().min(1).max(4).optional().describe("Surfaces tried per region that comes out far from the picture (over 0.06), the closest kept; default 3. 1 builds the best only (quicker)"),
      layout: z.enum(["mesh", "tile"]).optional().describe("mesh (default): the picture is laid out for the part's UVs, its regions become masks. tile: a picture that repeats (a photo of a surface): the layers above the base are scattered by the microblends whose patterns look most like the regions, at their shares, as mat_compose does; not compared with the picture"),
    },
  },
  async ({ project, desk_id, mesh, part, file, given, normal, onPart, appearance, from, choices, words, region_words, roughness, metal, regions, used, newColors, tile, tries, layout }) => {
    try {
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      if (p.entry && p.entry.path.toLowerCase() !== mesh.toLowerCase()) throw new Error(`Desk entry ${p.entry.id} is ${p.entry.path}, not ${mesh}.`);
      const r = await buildFromPicture(b, await library(), cacheDir, p.archive, { file, given, normal, mesh, part, onPart, appearance, from, choices, words, regionWords: region_words, roughness, metal, regions, used, newColors, tile, tries: tries ?? 3, layout }, p.entry ? deskPartFolder(mesh) : undefined, (m, d, t) => t && d && d % 100 === 0 && log(`${m} ${d}/${t}`));
      if (p.entry) desk.markPart(p.entry.id, r.materialEntry, true);
      const answer = text({
        saved: { ...(p.entry ? { desk: p.entry.id } : {}), where: p.where, ...(r.appearance ? { appearance: r.appearance } : {}), materialEntry: r.materialEntry, setup: r.setup, mi: r.mi, mask: r.mask || undefined, files: r.written },
        layers: r.layerList.map((l) => ({ layer: l.index, region: l.region, share: `${Math.round(l.share * 100)}%`, surface: l.surface, color: l.color, newColor: l.newColor, madeFromPicture: l.made, microblend: l.microblend })),
        difference: r.difference,
        notes: r.notes.length ? r.notes : undefined,
        next: "Look at the picture (left the original, right the bake). A region far off: call again with a choice for it (mat_match lists more), or words. View in 3D shows it; pack the project to see it in the game.",
      });
      return r.compare && fs.existsSync(r.compare) ? { content: [...answer.content, picture(r.compare, 768)] } : answer;
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_preview",
  {
    annotations: Annotations.local,
    description:
      "Packs a preview for the game's Shadow Box, to see a material as the game draws it (EDGEmat's View in Shadow Box): one game surface (surface, with color and finish in words) on a plain 1 m cube, the light on its sides at different angles; or a mesh in its materials (mesh, look), a game mesh or one in a project or Desk entry, with a setup saved elsewhere shown in place of the one it names if given (setup, in_place_of); a setup without a mesh goes on the cube. " +
      "No project needed; each preview replaces the last. It only packs: then call REDnode's shadow_box tools with the values returned, which installs it as edgemat_preview.archive (the player is asked in the game). " +
      "A surface covers every side at the size it has on a part. On the cube a setup's masks, laid out for its mesh, show unwrapped: give the mesh.",
    inputSchema: {
      surface: z.string().optional().describe("A game surface: its path, name, or words that fit one (mat_templates)"),
      color: z.string().optional().describe("With surface: a preset's name, words or #rrggbb (the closest preset); default its own"),
      roughness: z.string().optional(),
      metal: z.string().optional(),
      bumps: z.string().optional(),
      setup: z.string().optional().describe("A .mlsetup: a game path, or a file (a project's or a Desk entry's)"),
      mesh: z.string().optional().describe("A mesh: a game path (mat_find gives one)"),
      look: z.string().optional().describe("With mesh: its appearance; default the first that wears the setup, else the first"),
      project: z.string().optional().describe("With mesh: a WolvenKit project folder whose own copies are used before the game's"),
      desk_id: z.string().optional().describe("With mesh: a Desk entry (mat_desk) whose copies are used"),
      in_place_of: z.string().optional().describe("With mesh and setup: the setup the mesh's material names, which setup is shown in place of; default setup's own game path"),
      mask: z.string().optional().describe("With setup and no mesh, its mask set: a game path or an .mlmask file; default one beside it"),
    },
  },
  async ({ surface, color, roughness, metal, bumps, setup, mesh, look, project, desk_id, in_place_of, mask }) => {
    try {
      if (surface ? setup || mesh : !setup && !mesh) throw new Error("Give surface, or mesh, or setup.");
      const b = await getBridge();
      const answer = (r: Preview, title: string) => text({
        show: { objects: [{ mesh: r.mesh, appearance: r.appearance, title, key: r.key, at: r.at, size: r.size }], options: { files: [r.archive] } },
        light: r.light, look: r.look, notes: r.notes.length ? r.notes : undefined,
        next: "shadow_box__show with show, shadow_box__light with light as lamp, shadow_box__look with look as view, then game_image.",
      });
      if (surface) return answer(await packCube(b, cacheDir, { setup: surfaceSetup(await library(), { surface, color, roughness, metal, bumps }) }), [surface, color].filter(Boolean).join(", "));
      if (mesh) {
        const entry = desk_id ? desk.get(desk_id) : undefined;
        if (desk_id && !entry) throw new Error(`No Desk entry ${desk_id} (mat_desk lists them).`);
        const own = setup && isFilePath(setup) ? projectArchive(setup) : undefined;
        const roots = [entry && desk.archiveOf(entry), entry?.root, project ? projectFor(project).archive : undefined, own].filter((r): r is string => !!r);
        const named = in_place_of ?? (setup && isFilePath(setup) ? gamePathInProject(setup) : setup);
        if (setup && !named) throw new Error(`${setup} is not in a project's source\\archive: say which setup of the mesh it goes in place of (in_place_of).`);
        const edits = setup ? [{ named: [named!], setup: await readSetup(b, isFilePath(setup) ? { file: setup } : { gamePath: setup }) }] : [];
        const on = await packMesh(b, cacheDir, { mesh, look, roots, edits });
        if (setup && !on.wears) throw new Error(`No material of ${mesh} uses ${named}.`);
        return answer(on, [mesh.split("\\").pop(), on.appearance].filter(Boolean).join(", "));
      }
      if (!setup) throw new Error("Give surface, or mesh, or setup.");
      const source = isFilePath(setup) ? { file: setup } : { gamePath: setup };
      const o = await openSetup(b, await library(), cacheDir, source, mask && inOwnArchive(source, mask));
      const masks = o.masks?.source;
      const r = await packCube(b, cacheDir, { setup: o.setup, mask: masks ? ("file" in masks ? masks.file : masks.gamePath) : undefined, archive: isFilePath(setup) ? projectArchive(setup) : undefined });
      return answer(r, setup.split(/[\\/]/).pop()!);
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_mesh_decal",
  {
    annotations: Annotations.local,
    description:
      "Writes a mesh decal material (.mi) into a project, for a decal patch on a mesh: its own submesh wearing it (EDGEmat #23, for EDGEfab's decals). " +
      "From a game decal's .mi (mi): a mesh decal's is named as the new .mi's base; a world decal's (graffiti, signs, stains, projected in sectors) gets the matching mesh_decal shader with the textures and values that shader takes, and a frame of an atlas as a UV offset and scale. Road markings and effects have no match and are refused. " +
      "Or from a picture (picture): a PNG with see-through, imported as a texture beside the .mi, on mesh_decal.mt, with an optional normal map PNG. " +
      "Returns the .mi, its shader, the decal's size in texture pixels (width, height: the patch's shape) and notes on what was not carried. The decal patch's material entry then points at the .mi (EDGEfab's decals do this; mat_apply mi with force does it on any mesh's entry, since a decal does not suit a whole part). " +
      "Unverified in the game: how mesh_decal applies the atlas offset and scale.",
    inputSchema: {
      project: z.string().describe("The WolvenKit project folder"),
      mi: z.string().optional().describe("A game decal's .mi path (world or mesh decal); or picture"),
      picture: z.string().optional().describe("A PNG file with see-through, in place of mi"),
      normal: z.string().optional().describe("With picture: a normal map PNG (green down, as the game reads it)"),
      folder: z.string().describe("The game folder in the project for the files, such as mymod\\props\\crate\\decals"),
      name: z.string().describe("The file name without extension, such as crate_rusty_decal_1"),
    },
  },
  async ({ project, mi, picture, normal, folder, name }) => {
    try {
      if (!!mi === !!picture) throw new Error("Give one of mi (a game decal's .mi) or picture (a PNG with see-through).");
      const b = await getBridge();
      const p = projectFor(project);
      const r = await meshDecal(b, p.archive, { from: mi ? { mi } : { picture: picture!, normal }, folder, name });
      return text({
        saved: { where: p.dir, mi: r.mi, shader: r.shader, width: r.width, height: r.height, files: r.written, notes: r.notes.length ? r.notes : undefined },
        next: "Point the decal patch's material entry at the .mi (EDGEfab's decals do; or mat_apply mi with force), then pack the project and install it (REDcode: Pack and Play).",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_parts",
  {
    annotations: Annotations.read,
    description:
      "A prop's parts in a project (its material entries: an EDGEfab prop has one per part), what each wears (the model's own texture, a game surface and its color, layers through a mask from mat_layer_part, a game material, or one made in the project) and the appearances that use each. " +
      "Change one with mat_apply (mi, surface, or model: true). desk_id in place of project: a game mesh on the Desk, as its entry's copy has it.",
    inputSchema: {
      project: z.string().optional(),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      mesh: z.string().optional().describe("The mesh's game path in the project; with desk_id, the entry's mesh"),
    },
  },
  async ({ project, desk_id, mesh }) => {
    try {
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      const m = mesh ?? p.entry?.path;
      if (!m) throw new Error("Pass mesh: the mesh's game path in the project.");
      const { parts, record } = await partsOf(b, await library(), p.archive, m);
      const changed = p.entry?.parts ?? [];
      return text({
        mesh: m,
        ...(p.entry ? { desk: p.entry.id } : {}),
        edgefab: record && project ? path.relative(projectFor(project).dir, record.file) : undefined,
        parts: parts.map((x) => ({ material: x.name, wears: x.wears.kind, plain: x.wears.plain, mi: x.wears.mi, setup: x.wears.setup, layers: x.wears.layers, mask: x.wears.mask, model: x.model, appearances: x.appearances, ...(p.entry ? { changedOnDesk: changed.some((c) => c.toLowerCase() === x.name.toLowerCase()) } : {}) })),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_looks",
  {
    annotations: Annotations.local,
    description:
      "A mesh's looks (the game's appearances): for each submesh, which of the mesh's materials it wears. action 'list' (the default, writes nothing): each look with its parts (a part is every submesh, near and far, wearing one material), what each material wears in words, and which looks share it. " +
      "'add': a new look copied from `look` (default the first), named `name`. 'rename' (look, name) and 'remove' (look): added looks only; the game's own are found by name in the game, so they stay. " +
      "'wear': a part of a look wears another of the mesh's materials (look, part, material). 'hide': a part is not drawn in that look (look, part), as the game's meshes do it. " +
      "'own': gives the look its own copy of a part's material (look, part), a layered one with its own setup, so that mat_apply, mat_compose or mat_edit on the new material name changes this look alone; do this first when a part's material is shared. " +
      "part is the material the part wears now; submeshes (indexes from list) in its place picks single ones, but the far versions (distance 2 and up) are submeshes of their own. " +
      "project: the mesh in a WolvenKit project (it must be there, or the game's is copied in when a change is made); desk_id in its place: a game mesh on the Desk. " +
      "A changed game look shows on what wears it in the game; an added one shows where something names it (a placed object, an item made for it).",
    inputSchema: {
      action: z.enum(["list", "add", "rename", "remove", "wear", "hide", "own"]).default("list"),
      project: z.string().optional().describe("The WolvenKit project folder; or desk_id"),
      desk_id: z.string().optional().describe("A game mesh's Desk entry (mat_desk list), in place of project"),
      mesh: z.string().optional().describe("The mesh's game path; with desk_id, the entry's mesh"),
      look: z.string().optional().describe("The look to change; for add, the one to copy"),
      name: z.string().optional().describe("add and rename: the new name (letters, digits and _)"),
      part: z.string().optional().describe("wear, hide, own: the material the part wears now (list)"),
      submeshes: z.array(z.number().int().min(0)).optional().describe("wear, hide, own: single submeshes, in place of part"),
      material: z.string().optional().describe("wear: the material to put on, by its name in the mesh (list)"),
    },
  },
  async ({ action, project, desk_id, mesh, look, name, part, submeshes, material }) => {
    try {
      const b = await getBridge();
      const p = await partPlace(project, desk_id, b);
      const m = mesh ?? p.entry?.path;
      if (!m) throw new Error("Pass mesh: the mesh's game path.");
      if (p.entry && p.entry.path.toLowerCase() !== m.toLowerCase()) throw new Error(`Desk entry ${p.entry.id} is ${p.entry.path}, not ${m}.`);
      const need = (v: string | undefined, what: string) => {
        if (!v?.trim()) throw new Error(`${action} needs ${what}.`);
        return v;
      };
      let done: LookResult | undefined;
      if (action === "add") done = await addLook(b, p.archive, m, need(name, "name, the new look's"), look);
      else if (action === "rename") done = await renameLook(b, p.archive, m, need(look, "look"), need(name, "name, the new one"));
      else if (action === "remove") done = await removeLook(b, p.archive, m, need(look, "look"));
      else if (action !== "list") {
        const at = { look: need(look, "look"), part, submeshes };
        done = action === "wear" ? await setLookMaterial(b, p.archive, m, at, need(material, "material"))
          : action === "hide" ? await hidePart(b, p.archive, m, at)
          : await ownMaterial(b, p.archive, m, at, p.entry ? deskPartFolder(m) : undefined);
      }
      if (done && p.entry) desk.markLooks(p.entry.id, await changedLooks(b, p.archive, m));
      const read = await readLooks(b, await library(), p.archive, m);
      const shown = done ? read.looks.filter((l) => l.name === done.look) : read.looks;
      return text({
        mesh: m,
        ...(p.entry ? { desk: p.entry.id } : {}),
        ...(done ? { done: { action, look: done.look, material: done.material, files: done.written, deleted: done.deleted?.length ? done.deleted : undefined, notes: done.notes.length ? done.notes : undefined } } : {}),
        looks: shown.map((l) => ({
          look: l.name, ...(l.game ? {} : { added: true }),
          parts: l.parts.map((x) => ({ part: x.material, wears: read.materials.find((y) => y.name === x.material)?.plain, submeshes: x.submeshes, ...(x.hidden ? { hidden: true } : {}), ...(x.sharedWith.length ? { sharedWith: x.sharedWith } : {}) })),
        })),
        ...(done ? {} : { materials: read.materials.map((x) => ({ name: x.name, wears: x.plain, setup: x.setup, mi: x.mi })), submeshes: read.submeshes.map((x) => ({ index: x.index, distances: x.lods, triangles: x.triangles })) }),
        ...(done ? { next: p.entry ? "It changed on the Desk only: mat_desk to_project with this id puts the changed mesh and its files in a project." : "Pack the project and install it (REDcode: Pack and Play) to see it in the game." } : {}),
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_materials",
  {
    annotations: Annotations.read,
    description:
      "Finds the game's materials (.mi) that suit any shape, for a prop's part: plain, tiling ones (their textures from the game's surfaces or plain engine maps), glass and glowing ones; not decals or layered materials with masks painted for one mesh. " +
      "The list is read from the game once (under a minute) and kept. query: words matching the name or path ('glass', 'glow blue', 'wood', 'metal'); empty lists the first ones. Put one on a part with mat_apply mi.",
    inputSchema: { query: z.string().default(""), limit: z.number().int().min(1).max(500).default(40) },
  },
  async ({ query, limit }) => {
    try {
      const list = await gameMaterials(await getBridge(), cacheDir, (done, of) => done % 2000 === 0 && log(`game materials: ${done}/${of}`));
      const found = searchGameMaterials(list, query, limit);
      return text({ total: list.materials.length, found: found.length, materials: found.map((m) => ({ mi: m.path, name: m.name, glass: m.glass || undefined, glow: m.glow || undefined, base: m.base })) });
    } catch (e) {
      return failure(e);
    }
  },
);

const Rgb01 = z.tuple([z.number().min(0), z.number().min(0), z.number().min(0)]);

server.registerTool(
  "mat_from_model",
  {
    annotations: Annotations.local,
    description:
      "Makes game materials from a textured model (EDGEfab's Add to Project, or any GLB): per material, its textures as .xbm files and a .mi on metal_base, written into a WolvenKit project " +
      "and put on the mesh's material entry of the same name. The model's UVs place the textures (no repeat). Reads a .glb's materials and images (color, metal and roughness, normal, glow), " +
      "or texture files per material (materials), or both (files replace the model's). glow makes parts light up (glTF's emissive): a color, a strength and an optional map; without a map the whole part glows. " +
      "Says per material what the game's material could not take (transparency, ambient occlusion, a second UV set). Pack and look in the game after.",
    inputSchema: {
      project: z.string().describe("The WolvenKit project folder"),
      model: z.string().optional().describe("A .glb file on disk"),
      materials: z
        .array(
          z.object({
            name: z.string().describe("The material name: the model's, and the mesh's material entry"),
            baseColor: z.string().optional().describe("Color image file"),
            orm: z.string().optional().describe("glTF's packed map: green roughness, blue metalness"),
            normal: z.string().optional().describe("Normal map file (glTF's green-up)"),
            color: Rgb01.optional().describe("Linear color 0 to 1: the color without a map, or its factor"),
            metallic: z.number().min(0).max(1).optional(),
            roughness: z.number().min(0).max(1).optional(),
          }),
        )
        .optional()
        .describe("Texture files per material, instead of the model's own"),
      mesh: z.string().optional().describe("The mesh's game path (in the project, or the game's): each material entry named as a model material takes its .mi"),
      folder: z.string().optional().describe("Where the textures and .mi files go, a game path; default beside the mesh"),
      glow: z
        .array(
          z.object({
            material: z.string(),
            color: Rgb01.describe("glTF's emissiveFactor: linear 0 to 1"),
            strength: z.number().min(0).describe("glTF's emissive strength: 1 is a soft glow for small lit details, still visible in daylight; 8 is white-hot with a wide bloom; each doubling is twice as bright. Below 1 the color dims instead, which holds the color best (0.25 is a saturated glow); below about 0.125 it is too dim to see"),
            texture: z.string().optional().describe("The glow map, an image file; without it the whole part glows"),
          }),
        )
        .optional()
        .describe("Glow per material; replaces the model's own for the materials it names"),
      made: z.record(z.unknown()).optional().describe("Where the model came from (a Tripo task, a file) and its license, kept in the record"),
      flip_normal_green: z.boolean().optional().describe("Flip the normal maps' green from glTF's green up to the game's green down (DirectX). Default true, settled in the game; false only for maps that are green down already"),
      keep: z.record(z.string(), z.array(z.enum(["baseColor", "roughness", "metal", "normal", "glow"]))).optional()
        .describe("Per material name, the texture slots whose source did not change since the last run into the same folder: their .xbm files are kept and only the .mi and the rest are written (a glow strength change then writes only the .mi). Leave out normal when flip_normal_green changed"),
    },
  },
  async ({ project, model, materials, mesh, folder, glow, made, flip_normal_green, keep }) => {
    try {
      const p = projectFor(project);
      const b = await getBridge();
      const r = await materialsFromModel(b, {
        project: { archive: p.archive, raw: path.join(p.dir, "source", "raw") },
        model, materials, mesh, folder, glow, made, flipNormalGreen: flip_normal_green, keep, log,
      });
      return text({
        saved: { project: p.dir, materials: r.materials, files: r.files, record: r.record },
        notes: r.notes,
        next: r.materials.some((m) => m.applied)
          ? "Pack the project and install it (REDcode: Pack and Play), then look at the model in the game."
          : "Nothing was put on a mesh: pass mesh (its material entries named as the model's materials), or mat_apply each .mi.",
      });
    } catch (e) {
      return failure(e);
    }
  },
);

server.registerTool(
  "mat_desk",
  {
    annotations: Annotations.destructive,
    description:
      "EDGEmat's Desk: the meshes and setups a modder works on before they go into a project, kept across restarts and shown in the extension's Desk view. " +
      "Each entry has an id and its own edits, so one mesh can be on the Desk more than once as variations (variation 2, 3, or a name). " +
      "action 'list' shows the entries with their ids and edited setups. 'add' puts a mesh (.mesh) or a setup (.mlsetup) on it: a game path, or a file in a project's source\\archive; a copy there with no edits is reused, else a new variation starts. " +
      "'remove' takes entries off (ids), with their edits. 'rename' names an entry (id, name). 'clear' empties the Desk, edits included. " +
      "'to_project' puts entries (ids, else all) in a WolvenKit project: each setup edited on a mesh entry is saved as a new setup with that mesh copied in and pointed at it (no other mod needed), the other meshes as they are; a game mesh whose materials changed on the Desk (mat_apply desk_id; its parts) goes in as its changed copy, with the files written for them. " +
      "One variation of each file can go in: with several and no ids, to_project writes nothing and lists them; ask the modder which, then pass ids. " +
      "When the project already has its own copy of a mesh that no longer uses a setup edited on its entry, to_project writes nothing and lists the conflicts: ask the modder, then call again with replace true (the project's copy becomes the Desk's mesh) or false (the project keeps its copy; that entry stays on the Desk). " +
      "clear true with to_project then removes from the Desk what went into the project. " +
      "To edit a setup on the Desk, use mat_edit with save 'desk' and desk_id; mat_find lists a mesh's materials and their setups.",
    inputSchema: {
      action: z.enum(["list", "add", "remove", "rename", "clear", "to_project"]),
      path: z.string().optional().describe("For add: a game path or a file"),
      ids: z.array(z.string()).optional().describe("For remove and to_project: entry ids from 'list'"),
      id: z.string().optional().describe("For rename: the entry id"),
      name: z.string().optional().describe("For rename: the name; empty clears it"),
      project: z.string().optional().describe("For to_project: the project folder, its .cpmodproj, or its source\\archive folder"),
      replace: z.boolean().optional().describe("For to_project, when it reported conflicts: true replaces the project's copies with the Desk's meshes, false keeps them"),
      clear: z.boolean().optional().describe("For to_project: afterwards, remove from the Desk what went into the project"),
    },
  },
  async ({ action, path: p, ids, id, name, project, replace, clear }) => {
    try {
      const list = () => ({
        entries: desk.entries().map((e) => ({ id: e.id, kind: e.kind, path: e.path, label: deskLabel(e), ...(e.root ? { project: e.root } : {}), edited: desk.edited(e), ...(e.looks?.length ? { changedLooks: e.looks } : {}), ...(e.parts?.length ? { parts: e.parts, partFiles: desk.partFiles(e) } : {}) })),
        folder: desk.dir,
      });
      if (action === "list") return text(list());
      if (action === "clear") {
        desk.clear();
        return text(list());
      }
      if (action === "add") {
        if (!p) return failure(new Error("Pass path: a mesh or setup, as a game path or a file."));
        const kind = /\.mesh$/i.test(p) ? "mesh" : /\.mlsetup$/i.test(p) ? "setup" : undefined;
        if (!kind) return failure(new Error("The Desk holds meshes (.mesh) and setups (.mlsetup)."));
        const { entry, created } = desk.open(kind, p);
        return text({ added: { id: entry.id, label: deskLabel(entry), new: created }, ...list() });
      }
      if (action === "remove") {
        if (!ids?.length) return failure(new Error("Pass ids: the entries to remove, from 'list'."));
        const unknown = ids.filter((x) => !desk.get(x));
        if (unknown.length) return failure(new Error(`Not on the Desk: ${unknown.join(", ")}.`));
        desk.remove(ids);
        return text(list());
      }
      if (action === "rename") {
        if (!id || !desk.get(id)) return failure(new Error("Pass id: an entry from 'list'."));
        desk.rename(id, name);
        return text(list());
      }
      const pr = projectFor(project);
      const b = await getBridge();
      const twice = desk.duplicates(ids);
      if (twice.length)
        return text({
          written: [],
          variations: twice.map((g) => g.map((e) => ({ id: e.id, label: deskLabel(e), edited: desk.edited(e) }))),
          next: "Nothing written. In the game one mesh wears one variation: ask the modder which of each goes in, then call to_project with ids (the chosen ones, plus the other entries to add).",
        });
      if (replace === undefined) {
        const conflicts = await desk.conflicts(b, pr, suffixFor(pr.name), ids);
        if (conflicts.length)
          return text({
            written: [],
            conflicts,
            next: "Nothing written. The project already has its own copy of these Desk meshes, and it no longer uses the setups edited on their entries, or has other materials on the parts changed there. Ask the modder: replace the project's copies with the Desk's (replace true; what the copies had is lost), or keep them (replace false; those entries stay on the Desk). Then call to_project again.",
          });
      }
      const r = await desk.toProject(b, pr, suffixFor(pr.name), { replace, ids });
      if (clear) desk.remove(r.added.filter((x) => !r.kept.includes(x)));
      return text({
        saved: { project: pr.dir, written: r.written, setups: r.setups },
        kept: r.kept.length ? r.kept : undefined,
        notes: r.notes.length ? r.notes : undefined,
        next: `Pack the project and install it (REDcode: Pack and Play), then look in the game. ${clear ? "What went in is removed from the Desk." : "The Desk is left as it was: to_project with clear true, or 'remove', removes entries."}`,
      });
    } catch (e) {
      return failure(e);
    }
  },
);

process.on("exit", () => {
  bridge?.stop();
  keysBridge?.close();
});
server.connect(new StdioServerTransport()).then(
  () => log(`ready; library cache ${cacheDir}`),
  (e) => {
    log(`could not start: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  },
);

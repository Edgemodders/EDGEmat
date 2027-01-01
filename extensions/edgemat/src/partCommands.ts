// A prop's parts in EDGEmat's Find and Desk views (EDGEmat #12): on a material of a mesh in a project
// (each part of a prop EDGEfab made is one), Use a Game Surface..., Use a Game Material... and Back to the
// Model's Texture. On a material of a game mesh on the Desk the same, in the entry's own copy of the mesh,
// with Back to the Game's Material; Add to Project carries the changed mesh. New Material Here (Generate) is
// the material page's. The work is the core's (parts.ts, desk.ts), which mat_apply, mat_parts and
// mat_materials run too.

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { AnyMask, backToGame, backToModel, buildFromPicture, composeMaterial, deskPartFolder, describeSurface, dropPartFiles, gameMaterials, isMadeSurface, materialFit, matchPicture, partFit, surfacesFor, texturesOf, onDisk, parseColor, searchGameMaterials, useGameMaterial, useSurface, type BridgeClient, type ComposeLayer, type Desk, type GameMaterialList, type Library, type PartResult, type RegionChoice, type Template } from "./core";
import { FindView } from "./findView";
import { makeSurface, surfaceItems } from "./makeSurface";

export interface PartHost {
  bridge(): Promise<BridgeClient | undefined>;
  library(): Library | undefined;
  cacheDir(): string;
  log(line: string): void;
  desk: Desk;
  /** After a part changed: the trees and REDcode's 3D view draw it again (`desk`: the Desk entry it changed on). */
  changed(archive: string, mesh: string, material: string, desk?: string): void;
  /** After the mesh got a new look (Compose as a new look), before `changed`. */
  looksChanged(archive: string, mesh: string): void;
  /** Shows a project file in REDcode's Project view (#15); undefined when REDcode cannot. */
  reveal?: (file: string) => Promise<void>;
  /** Whether REDcode can reveal a file (0.10.10 and later, active). */
  canReveal?: () => boolean;
}

type Part = NonNullable<ReturnType<typeof FindView.partOf>>;

const file = (p: string) => p.split("\\").pop() ?? p;

type MaterialItem = vscode.QuickPickItem & { mi?: string };

/**
 * A game material picked by words as you type, each word in its name or path, "glow" for one that glows,
 * "glass" for glass: the same search as mat_materials (searchGameMaterials). The quick pick's own filter
 * wants the words together in one field, so "glow blue" found nothing; these items are always shown.
 */
function pickGameMaterial(l: GameMaterialList, material: string): Promise<MaterialItem | undefined> {
  const qp = vscode.window.createQuickPick<MaterialItem>();
  qp.title = `Use a Game Material on ${material} (${l.materials.length} suit any shape)`;
  qp.placeholder = "Search: glass, glow blue, metal, wood...";
  const byPath: MaterialItem = { label: "$(edit) A game path...", description: "any .mi, such as one from REDcode's Game Assets", alwaysShow: true };
  const show = (value: string) => {
    const found = searchGameMaterials(l, value, Infinity);
    const matches = found.map((m): MaterialItem => ({ label: m.name, description: [m.glass ? "glass" : "", m.glow ? "glows" : "", file(m.base)].filter(Boolean).join(" · "), detail: m.path, mi: m.path, alwaysShow: true }));
    // New items make the first one active, so after a search with matches the first match comes first and the
    // path box last: Enter takes the first match. Setting activeItems after the items left a gap of 15 to
    // 30 ms after each key where the path box was active (EDGEweb's scripted run, 2026-11-28).
    // The typed words stay out of the no-match row's label: the quick pick puts rows whose label matches the
    // text first, which put this row above the path box (EDGEweb's scripted run, 2026-11-29).
    const none = { label: "$(circle-slash) Nothing found", description: `for "${value.trim()}": try fewer words, or a game path`, alwaysShow: true };
    qp.items = value.trim() && matches.length ? [...matches, byPath] : [byPath, ...matches, ...(found.length ? [] : [none])];
  };
  show("");
  qp.onDidChangeValue(show);
  return new Promise((resolve) => {
    qp.onDidAccept(() => {
      const it = qp.selectedItems[0];
      if (!it || (!it.mi && it !== byPath)) return;
      resolve(it);
      qp.hide();
    });
    qp.onDidHide(() => {
      resolve(undefined);
      qp.dispose();
    });
    qp.show();
  });
}

const fail = (e: unknown) => void vscode.window.showErrorMessage(`EDGEmat: ${e instanceof Error ? e.message : String(e)}`);

export function registerPartCommands(host: PartHost): vscode.Disposable[] {
  let list: Promise<GameMaterialList> | undefined;

  const ready = async (node: unknown): Promise<{ part: Part; bridge: BridgeClient } | undefined> => {
    const part = FindView.partOf(node);
    if (!part) {
      void vscode.window.showInformationMessage("EDGEmat: this works on a material of a mesh on the Desk or in a project. Put the mesh on the Desk (right-click it in REDcode's Game Assets or Project view › Open in EDGEmat), then right-click one of its materials there.");
      return undefined;
    }
    const bridge = await host.bridge();
    if (!bridge) {
      void vscode.window.showErrorMessage("EDGEmat: this needs the game folder and REDbridge.");
      return undefined;
    }
    if (!part.onDesk) return { part, bridge };
    // A game mesh on the Desk changes in the entry's own copy of it.
    const entry = host.desk.get(part.desk);
    if (!entry) {
      void vscode.window.showInformationMessage("EDGEmat: this mesh is no longer on the Desk.");
      return undefined;
    }
    try {
      return { part: { ...part, archive: await host.desk.partArchive(bridge, entry) }, bridge };
    } catch (e) {
      fail(e);
      return undefined;
    }
  };

  /** Says what was done, with Open Setup for a surface. `changed`: on the Desk, whether the part now differs from the game's. */
  const done = async (part: Part, what: string, r: PartResult, changed = true) => {
    for (const n of r.notes) host.log(`  ${n}`);
    host.log(`${part.material} on ${file(part.mesh)}${part.onDesk ? " (on the Desk)" : ""}: ${what}; wrote ${r.written.join(", ")}`);
    if (part.onDesk && part.desk) host.desk.markPart(part.desk, part.material, changed);
    host.changed(part.archive, part.mesh, part.material, part.onDesk ? part.desk : undefined);
    const tile = r.tile !== undefined ? ` Tiling ${r.tile}.` : "";
    // Back to the game's material on the Desk is no change any more (the EDGEweb run of 2026-11-27 found it said so).
    const next = !part.onDesk ? "Pack the project to see it in the game." : changed ? "It changed on the Desk: + on the Desk line puts the mesh in a project." : "On this Desk entry it is as the game made it again.";
    // In a project, Reveal in REDcode shows the part's new .mi, else the mesh (#15).
    const shown = [r.mi, part.mesh].map((f) => onDisk(part.archive, f)).find((f) => fs.existsSync(f));
    const reveal = !part.onDesk && shown && host.canReveal?.() ? host.reveal : undefined;
    const pick = await vscode.window.showInformationMessage(`EDGEmat: ${part.material} now wears ${what}.${tile} ${next}`, ...(r.setup ? ["Open Setup"] : []), ...(reveal ? ["Reveal in REDcode"] : []));
    if (pick === "Reveal in REDcode" && reveal && shown) await reveal(shown);
    // On the Desk the setup opens from the entry, and Ctrl+S saves it there.
    if (pick === "Open Setup" && r.setup) await vscode.commands.executeCommand("edgemat.openFoundSetup", r.setup, AnyMask, part.via, part.onDesk ? undefined : part.archive, part.onDesk ? part.desk : undefined, part.mesh, part.look);
  };

  /** A color for a surface: its own, one of its presets, or a new one (words, #rrggbb), added to a copy of it. Undefined when cancelled. */
  const pickColor = async (t: Template, title: string): Promise<{ color?: string; label: string; made?: boolean } | undefined> => {
    type ColorItem = vscode.QuickPickItem & { name?: string; make?: boolean };
    const made = isMadeSurface(t.path);
    const presets: ColorItem[] = describeSurface(t).colors.map((c) => ({ label: made && c.isDefault ? "The picture's own colors" : c.plain, description: `${c.name}${c.isDefault ? " · the surface's own" : ""}`, name: c.name }));
    presets.sort((a, b) => Number(b.description!.includes("own")) - Number(a.description!.includes("own")));
    const items: ColorItem[] = [{ label: "$(add) New Color...", detail: `A color the surface does not offer: added to ${made ? "it" : "a copy of it"}`, make: true }, ...presets];
    const c = await vscode.window.showQuickPick(items, { title, placeHolder: "Search its colors: red, dark grey, gold... or New Color...", matchOnDescription: true });
    if (!c) return undefined;
    if (!c.make) return { color: c.name, label: c.label };
    const typed = (await vscode.window.showInputBox({ title, prompt: "As you want it to look: words (beige), #rrggbb, or r g b from 0 to 255", validateInput: (v) => (parseColor(v) ? undefined : "Not a color EDGEmat reads: try beige, #d8c8a0 or 216 200 160.") }))?.trim();
    return typed ? { color: typed, label: typed, made: true } : undefined;
  };

  /** A surface made from a picture (`picture`, or one asked for), on the part. */
  async function putMade(part: Part, bridge: BridgeClient, lib: Library, picture?: string): Promise<void> {
    try {
      const made = await makeSurface(bridge, part.archive, host.log, picture);
      if (!made) return;
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: ${made.template.title} on ${part.material}...` }, () =>
        useSurface(bridge, lib, part.archive, part.mesh, part.material, { surface: made.surface }, part.onDesk ? deskPartFolder(part.mesh) : undefined, host.cacheDir()));
      await done(part, `${made.template.title}, a surface made from the picture`, r);
    } catch (e) {
      fail(e);
    }
  }

  /** Make a Surface from a Picture... on a part. */
  async function makeSurfaceHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const lib = host.library();
    if (!lib) return void vscode.window.showInformationMessage("EDGEmat: Game Materials is still being built from your game. Try again in a moment.");
    await putMade(got.part, got.bridge, lib);
  }

  async function useGameSurface(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const lib = host.library();
    if (!lib) return void vscode.window.showInformationMessage("EDGEmat: Game Materials is still being built from your game. Try again in a moment.");
    const { part, bridge } = got;
    const s = await vscode.window.showQuickPick(surfaceItems(lib, bridge, part.archive), { title: `Use a Game Surface on ${part.material}`, placeHolder: "Search the game's surfaces: car paint, concrete, leather, wood...", matchOnDescription: true, matchOnDetail: true });
    if (s?.make) return putMade(part, bridge, lib);
    const t = s?.template;
    if (!t) return;
    const c = await pickColor(t, `${t.title}: its color`);
    if (!c) return;
    try {
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: ${t.title} on ${part.material}...` }, () =>
        useSurface(bridge, lib, part.archive, part.mesh, part.material, { surface: t.path, color: c.color, newColor: c.made }, part.onDesk ? deskPartFolder(part.mesh) : undefined, host.cacheDir()));
      await done(part, `${t.title}, ${c.label}`, r);
    } catch (e) {
      fail(e);
    }
  }

  async function useGameMaterialHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const { part, bridge } = got;
    try {
      list ??= Promise.resolve(vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: "EDGEmat: finding the game's materials that suit any shape (once per game version)..." }, (p) =>
        gameMaterials(bridge, host.cacheDir(), (d, of) => p.report({ message: `${d} of ${of}` }))));
      const l = await list.catch((e: unknown) => {
        list = undefined;
        throw e;
      });
      const pick = await pickGameMaterial(l, part.material);
      if (!pick) return;
      let mi = pick.mi;
      if (!mi) {
        mi = (await vscode.window.showInputBox({ title: "A game material's path", prompt: "A .mi game path, such as base\\environment\\architecture\\common\\shop\\textures\\z_emissive_blue.mi", validateInput: (v) => (/\.mi$/i.test(v.trim()) ? undefined : "A material's game path ends in .mi") }))?.trim();
        if (!mi) return;
      }
      let force = false;
      const fit = await materialFit(bridge, mi, part.archive);
      if (!fit.fits) {
        const go = await vscode.window.showWarningMessage(`EDGEmat: ${file(mi)} may not suit this part: ${fit.why}. Use it anyway?`, { modal: true }, "Use Anyway");
        if (go !== "Use Anyway") return;
        force = true;
      }
      const r = await useGameMaterial(bridge, part.archive, part.mesh, part.material, mi, { force });
      // On the Desk a surface it wore before is gone with it, so it does not go into a project.
      if (part.onDesk) r.notes.push(...dropPartFiles(part.archive, part.material, deskPartFolder(part.mesh)).map((f) => `Deleted ${f}.`));
      await done(part, file(mi), r);
    } catch (e) {
      fail(e);
    }
  }

  async function backToModelHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const { part, bridge } = got;
    try {
      const r = await backToModel(bridge, part.archive, part.mesh, part.material);
      await done(part, `the model's own texture (${path.basename(r.mi)})`, r);
    } catch (e) {
      fail(e);
    }
  }

  async function backToGameHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const { part, bridge } = got;
    if (!part.onDesk) return void vscode.window.showInformationMessage("EDGEmat: Back to the Game's Material works on a game mesh on the Desk.");
    try {
      const r = await backToGame(bridge, part.archive, part.mesh, part.material);
      await done(part, `the game's material (${path.basename(r.mi)})`, r, false);
    } catch (e) {
      fail(e);
    }
  }

  /**
   * Compose a Material...: a whole layered material, on the part itself or as a new look, from plain pickers (the
   * core's composeMaterial; mat_compose for assistants). A base surface and color (a color it lacks made with New
   * colors), then layers, each a surface, a color, a coverage and, short of all, a microblend that places it.
   */
  async function composeHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const lib = host.library();
    if (!lib) return void vscode.window.showInformationMessage("EDGEmat: Game Materials is still being built from your game. Try again in a moment.");
    const { part, bridge } = got;
    type SurfaceItem = vscode.QuickPickItem & { template: Template };
    const surfaces: SurfaceItem[] = [...lib.templates]
      .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title))
      .map((t) => ({ label: t.title, description: `${t.category}${t.group && t.group !== t.category ? ` › ${t.group}` : ""}`, detail: t.path, template: t }));
    const pickSurface = (title: string, placeHolder: string) => vscode.window.showQuickPick(surfaces, { title, placeHolder, matchOnDescription: true, matchOnDetail: true });
    const base = await pickSurface(`Compose a Material on ${part.material}: the base, over the whole part`, "Search the game's surfaces: painted metal, concrete, plastic...");
    if (!base) return;
    const baseColor = await pickColor(base.template, `${base.template.title}: its color`);
    if (!baseColor) return;
    const layers: ComposeLayer[] = [];
    const said: string[] = [`${base.template.title}, ${baseColor.label}`];
    const coverages: (vscode.QuickPickItem & { value: string })[] = [
      { label: "All", detail: "The whole part", value: "all" },
      { label: "Most", detail: "About 70%", value: "most" },
      { label: "Half", value: "half" },
      { label: "Patches", detail: "About 30%", value: "patches" },
      { label: "Light wear", detail: "About 15%", value: "light wear" },
      { label: "Scratches", detail: "About 8%", value: "scratches" },
      { label: "Specks", detail: "About 4%", value: "specks" },
    ];
    // Microblends that fit a coverage word come first.
    const hints: Record<string, RegExp> = { scratches: /scratch|flake/i, "light wear": /wear|chip|edge|scratch/i, patches: /dirt|stain|wear|rust|grime/i, half: /dirt|stain|wear|concrete/i, most: /dirt|stain|wear|concrete/i, specks: /dust|speck|fine|filth/i };
    let appearance: string | undefined;
    for (;;) {
      const next = await vscode.window.showQuickPick(
        [
          { label: "$(add) Add a layer over it...", detail: "Rust, dirt, dust, paint, worn metal...", go: "add" },
          ...(layers.length
            ? [
                { label: `$(check) Compose it on the part (${layers.length + 1} layers)`, detail: "The part wears it in every look that uses it", go: "part" },
                { label: `$(check) Compose it as a new look... (${layers.length + 1} layers)`, detail: "The mesh's other looks stay as they are", go: "look" },
              ]
            : []),
        ],
        { title: `Compose a Material: ${said.join(" · ")}`, placeHolder: layers.length ? "Another layer, or compose" : "At least one layer over the base" },
      );
      if (!next) return;
      if (next.go === "part") break;
      if (next.go === "look") {
        appearance = (await vscode.window.showInputBox({
          title: "The new look's name",
          prompt: "The material goes on a new look of the mesh; the others stay as they are.",
          value: "composed",
          validateInput: (v) => (/^[a-z0-9_]+$/i.test(v.trim()) ? undefined : "Letters, digits and _ only."),
        }))?.trim();
        if (appearance) break;
        continue;
      }
      const s = await pickSurface(`Layer ${layers.length + 1}: its surface`, "Search: rust, dirt, dust, paint, scratched metal...");
      if (!s) continue;
      const color = await pickColor(s.template, `${s.template.title}: its color`);
      if (!color) continue;
      const cov = await vscode.window.showQuickPick(coverages, { title: `Layer ${layers.length + 1}, ${s.template.title}: how much it covers` });
      if (!cov) continue;
      let microblend: string | undefined;
      if (cov.value !== "all") {
        const hint = hints[cov.value];
        const mbs = [...lib.microblends].sort((a, b) => Number(hint?.test(b.name) ?? 0) - Number(hint?.test(a.name) ?? 0) || a.name.localeCompare(b.name));
        const mb = await vscode.window.showQuickPick(
          mbs.map((m) => ({ label: m.name.replace(/_/g, " "), description: hint?.test(m.name) ? "fits" : undefined, detail: m.path })),
          { title: `Layer ${layers.length + 1}: where it shows`, placeHolder: "A microblend places the layer: scratches, chips, dirt stains, dust...", matchOnDetail: true },
        );
        if (!mb) continue;
        microblend = mb.detail;
      }
      layers.push({ surface: s.template.path, color: color.color, coverage: cov.value, microblend });
      said.push(`${s.template.title}${color.color ? `, ${color.label}` : ""}, ${cov.label.toLowerCase()}`);
    }
    try {
      const raw = path.join(path.dirname(part.archive), "raw");
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: composing a material on ${part.material}...` }, () =>
        composeMaterial(bridge, lib, host.cacheDir(), part.archive, raw, { mesh: part.mesh, part: part.material, ...(appearance ? { appearance, from: part.look } : { onPart: true }), base: { surface: base.template.path, color: baseColor.color }, layers }, part.onDesk ? deskPartFolder(part.mesh) : undefined),
      );
      for (const n of r.notes) host.log(`  ${n}`);
      for (const l of r.layerList) host.log(`  layer ${l.index}: ${path.win32.basename(l.surface, ".mltemplate")}${l.color ? ` ${l.color}` : ""}, covers ${Math.round(l.covers * 100)}% (asked ${Math.round(l.asked * 100)}%, mask ${l.mask})`);
      host.log(`${part.material} on ${file(part.mesh)}${part.onDesk ? " (on the Desk)" : ""}: composed ${r.appearance ? `as the look ${r.appearance}` : "on the part"}; wrote ${r.written.join(", ")}`);
      if (part.onDesk && part.desk) host.desk.markPart(part.desk, r.materialEntry, true);
      if (r.appearance) host.looksChanged(part.archive, part.mesh);
      host.changed(part.archive, part.mesh, r.materialEntry, part.onDesk ? part.desk : undefined);
      const where = part.onDesk ? "It changed on the Desk: + on the Desk line puts the mesh in a project." : "Pack the project to see it in the game.";
      const what = r.appearance ? `${file(part.mesh)} has a new look, ${r.appearance}: ${said.join(" · ")}. View in 3D on that look shows it.` : `${part.material} now wears ${said.join(" · ")}.`;
      const pick = await vscode.window.showInformationMessage(`EDGEmat: ${what} ${where}`, "Open Setup");
      if (pick === "Open Setup") await vscode.commands.executeCommand("edgemat.openFoundSetup", r.setup, r.mask, undefined, part.onDesk ? undefined : part.archive, part.onDesk ? part.desk : undefined, part.mesh, r.appearance ?? part.look);
    } catch (e) {
      fail(e);
    }
  }

  /**
   * Match a Picture... on a part (design, "Match a picture", T2): its layered material built from a picture of
   * its texture: the part's own (a made prop's model texture) or one chosen. buildFromPicture; mat_match_build
   * for assistants.
   */
  async function matchHere(node: unknown): Promise<void> {
    const got = await ready(node);
    if (!got) return;
    const lib = host.library();
    if (!lib) return void vscode.window.showInformationMessage("EDGEmat: Game Materials is still being built from your game. Try again in a moment.");
    const { part, bridge } = got;
    let { wears, normal: wearsNormal, model, offModel } = FindView.wearsOf(node) ?? { offModel: false };
    // Matched once already, or on another material: the texture the model came with is still the one to match.
    const back = offModel && !!model;
    if (back) {
      const own = await texturesOf(bridge, part.archive, model!).catch(() => undefined);
      if (own?.color) ({ color: wears, normal: wearsNormal } = own);
    }
    type Source = vscode.QuickPickItem & { go: "own" | "file" };
    const sources: Source[] = [
      ...(wears ? [{ label: back ? "$(file-media) The model's own texture" : "$(file-media) Its own texture", detail: file(wears), go: "own" as const }] : []),
      { label: "$(folder-opened) Choose a picture...", detail: "A PNG, JPG, TGA or DDS laid out for this part's UVs (or a texture that tiles)", go: "file" },
    ];
    /** One of the part's textures as a PNG: its project copy when there is one, else the game's. */
    const asPng = async (texture: string): Promise<string> => {
      const png = path.join(host.cacheDir(), "match", `own-${path.win32.basename(texture, ".xbm")}.png`);
      fs.mkdirSync(path.dirname(png), { recursive: true });
      const own = onDisk(part.archive, texture);
      if (fs.existsSync(own)) await bridge.fileToPng(own, png);
      else await bridge.toPng(texture, png);
      return png;
    };
    const source = sources.length === 1 ? sources[0] : await vscode.window.showQuickPick(sources, { title: `Match a Picture on ${part.material}: the picture` });
    if (!source) return;
    let picture: string | undefined;
    let layout: "mesh" | "tile" = "mesh";
    if (source.go === "file") {
      const uris = await vscode.window.showOpenDialog({ title: "Match a Picture: the texture to match", canSelectMany: false, filters: { Pictures: ["png", "jpg", "jpeg", "tga", "dds", "bmp", "tif", "tiff"] } });
      picture = uris?.[0]?.fsPath;
      if (!picture) return;
      type Layout = vscode.QuickPickItem & { layout: "mesh" | "tile" | "surface" };
      const how = await vscode.window.showQuickPick<Layout>([
        { label: "$(symbol-structure) Laid out for this part", detail: "A texture made for this mesh (a generated model's own): its colors land where they are in the picture", layout: "mesh" },
        { label: "$(symbol-misc) A texture that repeats", detail: "A photo of a surface, such as rusty metal: the other colors are scattered over the base by the game's wear patterns", layout: "tile" },
        { label: "$(file-media) A texture that repeats, to use as it is", detail: "For a pattern the game has no surface for, such as planks or a weave: the picture itself becomes a surface, repeated over the part", layout: "surface" },
      ], { title: "Match a Picture: what kind of picture is it?" });
      if (!how) return;
      if (how.layout === "surface") return putMade(part, bridge, lib, picture);
      layout = how.layout;
    } else if (wears) {
      picture = await asPng(wears);
    }
    if (!picture) return;
    // The part's own normal map says how flat or bumpy it is; without one, or when it cannot be read, the surfaces keep their own bumps.
    const normal = layout === "mesh" && wearsNormal ? await asPng(wearsNormal).catch(() => undefined) : undefined;
    const words = await vscode.window.showInputBox({
      title: "Match a Picture: what is it made of? (optional)",
      prompt: "Words for the material help the most, such as metal painted, leather or concrete. A category word (metal, fabric, plastic...) keeps to that category.",
    });
    if (words === undefined) return;
    try {
      const said = await nameRegions(bridge, lib, part, picture, words.trim() || undefined, normal, layout === "mesh");
      if (!said) return;
      const { regionWords, choices } = said;
      const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: Match a Picture on ${part.material}` }, (progress) =>
        buildFromPicture(bridge, lib, host.cacheDir(), part.archive, { file: picture!, normal, words: words.trim() || undefined, regionWords, choices, mesh: part.mesh, part: part.material, onPart: true, tries: 3, layout }, part.onDesk ? deskPartFolder(part.mesh) : undefined, (message, done, total) => progress.report({ message: total ? `${message} (${done} of ${total}; the first time only)` : message })),
      );
      for (const n of r.notes) host.log(`  ${n}`);
      for (const l of r.layerList) host.log(`  layer ${l.index}: region ${l.region} (${Math.round(l.share * 100)}%), ${path.win32.basename(l.surface, ".mltemplate")} ${l.color ?? ""}${l.newColor ? " (a new color)" : ""}${l.made ? " (made from the picture)" : ""}`);
      host.log(`${part.material} on ${file(part.mesh)}${part.onDesk ? " (on the Desk)" : ""}: built from ${picture}; wrote ${r.written.join(", ")}`);
      if (part.onDesk && part.desk) host.desk.markPart(part.desk, r.materialEntry, true);
      host.changed(part.archive, part.mesh, r.materialEntry, part.onDesk ? part.desk : undefined);
      const worn = r.layerList.map((l) => (l.made ? "a surface made from the picture" : path.win32.basename(l.surface, ".mltemplate").replace(/_/g, " "))).join(" · ");
      // A color can be right where the pattern (planks, a weave) is missing: say so, not "very close".
      const plain = r.layerList.filter((l) => !l.made && r.match.regions[l.region - 1]?.ownPattern).map((l) => r.match.regions[l.region - 1].color.plain);
      const close = plain.length && layout === "mesh" ? `close in color, but no game surface has the pattern of the ${plain.join(" and the ")}: run it again and choose that color to make a surface from the picture` : r.difference ? (r.difference.overall < 0.04 ? "very close to the picture" : r.difference.overall < 0.08 ? "close to the picture" : "not close to the picture: try words for what it is made of") : "";
      const actions = [...(r.compare ? ["Show the Comparison"] : []), ...(r.setup ? ["Open Setup"] : [])];
      const pick = await vscode.window.showInformationMessage(`EDGEmat: ${part.material} now wears ${worn}${close ? `, ${close}` : ""}.`, ...actions);
      if (pick === "Show the Comparison" && r.compare) await vscode.commands.executeCommand("vscode.open", vscode.Uri.file(r.compare));
      if (pick === "Open Setup") await vscode.commands.executeCommand("edgemat.openFoundSetup", r.setup, r.mask || undefined, undefined, part.onDesk ? undefined : part.archive, part.onDesk ? part.desk : undefined, part.mesh, part.look);
    } catch (e) {
      fail(e);
    }
  }

  /**
   * The picture's colors, each with the surface it would get, to say what single ones are made of: rust for the
   * brown in painted metal. Each answer matches again. With `laidOut` (the picture is laid out
   * for the part), only what the part shows of it counts, and a color can be a surface made from that part of the picture instead. Undefined when the modder leaves; a picture of one color skips it, unless no game surface has its pattern.
   */
  async function nameRegions(bridge: BridgeClient, lib: Library, part: Part, picture: string, words: string | undefined, normal?: string, laidOut = false): Promise<{ regionWords: { region: number; words: string }[]; choices?: RegionChoice[] } | undefined> {
    const material = part.material, canMake = laidOut;
    const fit = laidOut ? await partFit(bridge, host.cacheDir(), part.archive, part.mesh, part.material) : {};
    const named = new Map<number, string>();
    const made = new Set<number>();
    type Item = vscode.QuickPickItem & { region?: number; iconPath?: vscode.Uri };
    for (;;) {
      const regionWords = [...named].map(([region, w]) => ({ region, words: w }));
      const match = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: Match a Picture on ${material}` }, (progress) =>
        matchPicture(bridge, lib, host.cacheDir(), { file: picture, normal, words, regionWords, ...fit, candidates: 1 }, (message, done, total) => progress.report({ message: total ? `${message} (${done} of ${total}; the first time only)` : message })),
      );
      const answer = () => ({ regionWords, ...(made.size ? { choices: [...made].map((region) => ({ region, make: true })) } : {}) });
      if (match.regions.length < 2 && !(canMake && match.regions[0]?.ownPattern) && !made.size) return answer();
      const items: Item[] = [
        { label: "$(check) Build it", detail: "Each color below becomes a layer: the surface named beside it, or its next best when that comes out closer." },
        { label: "The picture's colors: choose one to say what it is made of", kind: vscode.QuickPickItemKind.Separator },
        ...match.regions.map((r): Item => ({
          label: `${r.color.plain}, ${Math.round(r.share * 100)}%`,
          description: made.has(r.index + 1) ? "a surface made from this part of the picture" : `${r.candidates[0]?.title ?? "no surface"}${canMake && r.ownPattern ? " · no game surface has its pattern" : ""}${named.has(r.index + 1) ? ` · from your words: ${named.get(r.index + 1)}` : ""}`,
          region: r.index + 1,
          iconPath: swatchFile(r.color.hex),
        })),
      ];
      const pick = await vscode.window.showQuickPick(items, { title: `Match a Picture on ${material}: ${match.regions.length === 1 ? "one color" : `${match.regions.length} colors`}`, placeHolder: "Build it, or choose a color to say what it is made of, such as rust" });
      if (!pick) return undefined;
      if (!pick.region) return answer();
      if (canMake) {
        type How = vscode.QuickPickItem & { how: "words" | "make" | "game" };
        const region = pick.region, own = made.has(region);
        const how = await vscode.window.showQuickPick<How>([
          { label: "$(edit) Say what it is made of...", detail: "Words pick the game surface: rust, bare steel, rubber", how: "words" },
          own
            ? { label: "$(discard) Use a game surface", detail: "The one that fits best", how: "game" }
            : { label: "$(file-media) Make a surface from this part of the picture", detail: "Its own colors and pattern, repeated: for planks, a weave or a print no game surface has", how: "make" },
        ], { title: `The ${pick.label.replace(/, \d+%$/, "")}` });
        if (!how) continue;
        if (how.how === "make") { made.add(region); continue; }
        made.delete(region);
        if (how.how === "game") continue;
      }
      const said = await vscode.window.showInputBox({
        title: `What is the ${pick.label.replace(/, \d+%$/, "")} made of?`,
        prompt: `Words for this color only, such as rust, bare steel or rubber. Leave empty to use ${words ? `"${words}"` : "every surface"}.`,
        value: named.get(pick.region) ?? "",
        validateInput: (v) => (v.trim() && !surfacesFor(lib, v).length ? "No game surface matches these words. Try fewer or simpler ones." : undefined),
      });
      if (said === undefined) continue;
      if (said.trim()) named.set(pick.region, said.trim());
      else named.delete(pick.region);
    }
  }

  /** A small square of a color, for a list's icon. */
  function swatchFile(hex: string): vscode.Uri {
    const f = path.join(host.cacheDir(), "match", `swatch-${hex.slice(1)}.svg`);
    if (!fs.existsSync(f)) {
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="${hex}"/></svg>`);
    }
    return vscode.Uri.file(f);
  }

  /** A click on a material with no layers: there is no setup to open, so a menu of what can go on it, and where that is written. */
  async function plainPart(node: unknown): Promise<void> {
    if (FindView.plainOf(node)) await changePart(node);
  }

  /** What can go on a material, layered or not: that menu, and the Looks editor's Change... */
  async function changePart(node: unknown): Promise<void> {
    const plain = FindView.wearsOf(node);
    if (!plain) return;
    const part = FindView.partOf(node);
    type Choice = vscode.QuickPickItem & { command?: string; args?: unknown[] };
    const choices: Choice[] = [];
    if (part) {
      const where = part.onDesk ? "Changes this Desk entry" : `Changes the project ${path.basename(path.resolve(part.archive, "..", ".."))}`;
      choices.push(
        { label: where, kind: vscode.QuickPickItemKind.Separator },
        ...(plain.setup ? [{ label: "$(edit) Edit Its Layers", detail: "Opens its setup: each layer's surface, color and finish.", command: "edgemat.openFoundSetup", args: plain.setup }] : []),
        { label: "$(symbol-color) Use a Game Surface...", detail: "In a color you pick. Then a click opens its setup.", command: "edgemat.useGameSurface" },
        { label: "$(library) Use a Game Material...", detail: "One of the game's own materials, as it is.", command: "edgemat.useGameMaterial" },
        { label: "$(layers) Compose a Material...", detail: "A base surface, then rust, dirt or wear over it.", command: "edgemat.composeMaterial" },
        { label: "$(file-media) Make a Surface from a Picture...", detail: "For a material the game does not have: the picture, repeated over the part.", command: "edgemat.makeSurface" },
        { label: "$(color-mode) Match a Picture...", detail: plain.wears ? "Game surfaces in layers that look like its own texture, or a picture." : "Game surfaces in layers that look like a picture of its texture.", command: "edgemat.matchPicturePart" },
      );
      if (plain.offModel) choices.push({ label: "$(discard) Back to the Model's Texture", detail: "As the prop was made.", command: "edgemat.backToModel" });
      if (plain.changed) choices.push({ label: "$(discard) Back to the Game's Material", detail: "As the game has it.", command: "edgemat.backToGame" });
    }
    // New Material Here goes into a project: a material made for one look on the Desk is not in a project's mesh yet.
    if (!(plain.added && part?.onDesk)) {
      choices.push(
        { label: "With an image service, or from a picture", kind: vscode.QuickPickItemKind.Separator },
        { label: "$(sparkle) New Material Here...", detail: "A new textured material from words or a picture.", command: "edgemat.newMaterialHere" },
      );
    }
    const pick = await vscode.window.showQuickPick(choices, {
      title: `${plain.material}: ${plain.setup ? `layers, ${file(String(plain.setup[0]))}` : plain.wears ? `a plain texture, ${file(plain.wears)}` : "a plain material"}`,
      // A game mesh that Find shows has no copy to change, so the surface and material rows are missing: say how to get them.
      placeHolder: plain.setup ? "What should it wear?" : part ? "It has no layers, so there is no setup to open. What should go on it?" : "No layers, so no setup to open. For a game surface or material, put the mesh on the Desk first.",
    });
    if (pick?.command) await vscode.commands.executeCommand(pick.command, ...(pick.args ?? [node]));
  }

  return [
    vscode.commands.registerCommand("edgemat.plainPart", plainPart),
    vscode.commands.registerCommand("edgemat.changePart", changePart),
    vscode.commands.registerCommand("edgemat.backToGame", backToGameHere),
    vscode.commands.registerCommand("edgemat.useGameSurface", useGameSurface),
    vscode.commands.registerCommand("edgemat.makeSurface", makeSurfaceHere),
    vscode.commands.registerCommand("edgemat.useGameMaterial", useGameMaterialHere),
    vscode.commands.registerCommand("edgemat.composeMaterial", composeHere),
    vscode.commands.registerCommand("edgemat.matchPicturePart", matchHere),
    vscode.commands.registerCommand("edgemat.backToModel", backToModelHere),
  ];
}

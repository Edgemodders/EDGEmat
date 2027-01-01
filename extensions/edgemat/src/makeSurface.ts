// A surface made from a picture, in the editor (design, "Match a picture", T3; the core's writeSurface,
// mat_surface for assistants): the questions it asks, and a list of surfaces with the project's own made ones
// and the way to make another at its top. Used on a part (Use a Game Surface..., Match a Picture...) and on a
// setup's layer (Change...).

import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { describeSurface, imageAsPng, madeSurfaces, writeSurface, type BridgeClient, type Library, type NewSurfaceResult, type Shine, type Template } from "./core";

type Log = (line: string) => void;

/** Asks for the picture (unless given), its finish, its bumps and a name, and makes the surface in `archive`. Undefined when left. */
export async function makeSurface(bridge: BridgeClient, archive: string, log: Log, picture?: string): Promise<NewSurfaceResult | undefined> {
  const title = "Make a Surface from a Picture";
  const file = picture ?? (await vscode.window.showOpenDialog({ title: `${title}: a photo or texture of the material`, canSelectMany: false, filters: { Pictures: ["png", "jpg", "jpeg", "tga", "dds", "bmp", "tif", "tiff"] } }))?.[0]?.fsPath;
  if (!file) return undefined;
  type Finish = vscode.QuickPickItem & { shine: Shine; metal?: boolean };
  const finish = await vscode.window.showQuickPick<Finish>([
    { label: "Matte", detail: "Concrete, raw wood, cloth, rust", shine: "matte" },
    { label: "Satin", detail: "Painted metal, varnished wood, plastic, leather", shine: "satin" },
    { label: "Glossy", detail: "Polished stone, lacquer, tiles", shine: "glossy" },
    { label: "Metal, satin", detail: "Bare steel, brushed aluminium", shine: "satin", metal: true },
    { label: "Metal, glossy", detail: "Chrome, polished brass", shine: "glossy", metal: true },
  ], { title: `${title}: its finish`, placeHolder: "A picture does not say how it shines. Each can be changed later in the setup editor." });
  if (!finish) return undefined;
  type Bumps = vscode.QuickPickItem & { bumps: number };
  const bumps = await vscode.window.showQuickPick<Bumps>([
    { label: "Moderate", detail: "Read from the picture: its light parts raised, its dark parts sunk", bumps: 1 },
    { label: "Strong", detail: "The same, twice as deep", bumps: 2 },
    { label: "Flat", detail: "A printed or painted pattern", bumps: 0 },
  ], { title: `${title}: its bumps` });
  if (!bumps) return undefined;
  const name = (await vscode.window.showInputBox({
    title: `${title}: its name`,
    prompt: "In a few words, such as old planks.",
    value: path.basename(file, path.extname(file)).replace(/[_-]+/g, " ").trim().slice(0, 40),
    validateInput: (v) => (/[a-z0-9]/i.test(v) ? undefined : "A name with letters or digits."),
  }))?.trim();
  if (!name) return undefined;
  const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: making the surface ${name}...` }, async () =>
    writeSurface(bridge, archive, { name, image: await imageAsPng(bridge, fs.readFileSync(file), path.extname(file)), shine: finish.shine, metal: finish.metal, bumps: bumps.bumps, made: { file } }));
  log(`Surface ${r.surface} ${r.existed ? "was made from this picture already" : `made from ${file}; wrote ${r.written.join(", ")}`}`);
  if (r.blended.length) log(`  The picture did not repeat ${r.blended.join(" and ")}, so its edges were blended.`);
  return r;
}

export type SurfaceItem = vscode.QuickPickItem & { template?: Template; make?: boolean };

/** The game's surfaces to pick from; before them the ones made in this project or Desk entry (`archive`), and a row to make another. */
export async function surfaceItems(lib: Library, bridge: BridgeClient | undefined, archive: string | undefined, current?: string): Promise<SurfaceItem[]> {
  const inUse = (t: Template) => (t.path.toLowerCase() === current?.toLowerCase() ? " · in use" : "");
  const game = [...lib.templates]
    .sort((a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title))
    .map((t): SurfaceItem => ({ label: t.title, description: `${t.category}${t.group && t.group !== t.category ? ` › ${t.group}` : ""}${inUse(t)}`, detail: t.path, template: t }));
  if (!bridge || !archive) return game;
  const made = await madeSurfaces(bridge, archive);
  return [
    { label: "$(file-media) Make a surface from a picture...", detail: "For a material the game does not have: a photo or texture, repeated over the surface", make: true },
    ...(made.length ? [{ label: "Made from pictures, here", kind: vscode.QuickPickItemKind.Separator }, ...made.map((t): SurfaceItem => ({ label: t.title, description: `${describeSurface(t).defaultColor?.plain ?? ""} · made from a picture${inUse(t)}`, detail: t.path, template: t }))] : []),
    { label: "The game's surfaces", kind: vscode.QuickPickItemKind.Separator },
    ...game,
  ];
}

// Match a Picture... (design, "Match a picture", T1 Suggest): a picture of a texture matched to the game's
// surfaces, region by region, in a list with a small picture of each surface in its chosen color. Choosing
// one opens its surface page. mat_match is its twin for assistants.

import * as vscode from "vscode";
import { findTemplate, matchPicture, type BridgeClient, type Library, type MatchCandidate } from "./core";
import type { Template } from "./core";

interface Deps {
  bridge: () => Promise<BridgeClient | undefined>;
  library: () => Library | undefined;
  cacheDir: () => string;
  showSurface: (template: Template) => void;
  log: (line: string) => void;
}

// iconPath on a quick pick item is VS Code 1.81's; EDGEmat's types are 1.70's, and an older editor shows the list without the pictures.
type Pick = vscode.QuickPickItem & { candidate?: MatchCandidate; iconPath?: vscode.Uri };

export async function matchPictureCommand(deps: Deps, file?: vscode.Uri): Promise<void> {
  const lib = deps.library();
  if (!lib) {
    void vscode.window.showWarningMessage("EDGEmat: Game Materials is not built yet. Open EDGEmat's side bar to build it from your game, then try again.");
    return;
  }
  const picked = file ? [file] : await vscode.window.showOpenDialog({
    title: "Match a Picture: the texture to match",
    canSelectMany: false,
    filters: { Pictures: ["png", "jpg", "jpeg", "tga", "dds", "bmp", "tif", "tiff"] },
  });
  if (!picked?.length) return;
  const words = await vscode.window.showInputBox({
    title: "Match a Picture: what is it made of? (optional)",
    prompt: "Words for the material help the most, such as metal painted, leather or concrete. A category word (metal, fabric, plastic, concrete...) keeps to that category. Leave empty to search every surface.",
  });
  if (words === undefined) return;
  const bridge = await deps.bridge();
  if (!bridge) {
    void vscode.window.showWarningMessage("EDGEmat: REDbridge is not running, so the game's surfaces cannot be read. Set the game folder (EDGEmat: Set Game Folder) and try again.");
    return;
  }
  try {
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: "EDGEmat: Match a Picture", cancellable: false },
      (progress) => matchPicture(bridge, lib, deps.cacheDir(), { file: picked[0].fsPath, words: words.trim() || undefined, pictures: true }, (message, done, total) => {
        progress.report({ message: total ? `${message} (${done} of ${total}; the first time only)` : message });
      }),
    );
    const items: Pick[] = [];
    for (const r of result.regions) {
      items.push({ label: `Region ${r.index + 1}: ${Math.round(r.share * 100)}% of the picture, ${r.color.plain} ${r.color.hex}`, kind: vscode.QuickPickItemKind.Separator });
      for (const c of r.candidates) {
        items.push({
          label: c.title,
          description: `${c.color.plain} ${c.color.hex}${c.newColor ? ", a new color" : ""} · ${c.category}`,
          detail: c.why,
          iconPath: c.picture ? vscode.Uri.file(c.picture) : undefined,
          candidate: c,
        });
      }
    }
    for (const n of result.notes) deps.log(`Match a Picture: ${n}`);
    const choice = await vscode.window.showQuickPick(items, {
      title: `Match a Picture: ${result.regions.length === 1 ? "one region" : `${result.regions.length} regions`}, the best surfaces first`,
      placeHolder: "Choose a surface to open its page. The small picture shows it in the color chosen for that region.",
      matchOnDescription: true,
      matchOnDetail: true,
    });
    const c = choice?.candidate;
    if (!c) return;
    const template = findTemplate(lib, c.surface);
    if (template) deps.showSurface(template);
    void vscode.window.showInformationMessage(
      c.newColor
        ? `EDGEmat: ${c.title} has no color close to this region; its nearest is ${c.color.name} (${c.color.plain}). New Color... in the setup editor adds the exact one.`
        : `EDGEmat: ${c.title} in ${c.color.name} (${c.color.plain}, ${c.color.hex} as the game draws it).`,
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    deps.log(`Match a Picture failed: ${message}`);
    void vscode.window.showErrorMessage(message.startsWith("EDGEmat:") ? message : `EDGEmat: Match a Picture failed: ${message}`);
  }
}

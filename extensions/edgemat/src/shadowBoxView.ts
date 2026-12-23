// View in Shadow Box (the owner's ask, 2026-12-23): a surface on a plain cube, or a mesh in its materials, unsaved
// edits included, in the running game's Shadow Box (EDGEfab docs/shadow-box.md), drawn by the game itself. Pressed
// again after an edit it changes in place, from the view the player turned it to. mat_preview is its twin for
// assistants. shadowBox.ts is EDGEfab's client, copied unchanged: change it there.

import * as vscode from "vscode";
import type { BridgeClient, Preview } from "./core";
import { callShadowBox, gameIsThere, NoGame, shadowBoxState, showInShadowBox } from "./shadowBox";

const Tool = "EDGEmat";

interface Host {
  bridge(): Promise<BridgeClient | undefined>;
  cacheDir(): string;
  log(line: string): void;
}

/** One at a time: the preview is one set of files. */
let busy = false;

/** Packs a preview with `pack` and shows it. `on`: what it is on, in words ("a cube"); undefined for a mesh, which is itself. */
export async function viewInShadowBox(host: Host, title: string, on: string | undefined, pack: (bridge: BridgeClient, dir: string) => Promise<Preview>): Promise<void> {
  const refuse = (say: string) => void vscode.window.showWarningMessage(`EDGEmat: ${say}`);
  // Asked before packing: that would be for nothing without a game.
  if (!gameIsThere()) return refuse(NoGame);
  if (busy) return;
  busy = true;
  try {
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: ${title} in the Shadow Box` }, async (progress) => {
      progress.report({ message: on ? `packing it on ${on}` : "packing it" });
      const bridge = await host.bridge();
      if (!bridge) return undefined;
      const p = await pack(bridge, host.cacheDir());
      for (const n of p.notes) host.log(`View in Shadow Box: ${n}`);
      progress.report({ message: "showing it; the first time, press Allow in the game (F10)" });
      const before = await shadowBoxState(Tool);
      if (!before.ok) return { answer: before, notes: p.notes };
      const again = before.result.open && before.result.objects.some((o) => o.key === p.key);
      const answer = await showInShadowBox(Tool, { mesh: p.mesh, appearance: p.appearance, title, key: p.key, at: p.at, size: p.size }, { title: on ? `${title}, on ${on}` : title, files: [p.archive] });
      if (answer.ok && !again) {
        await callShadowBox(Tool, "light", p.light);
        await callShadowBox(Tool, "look", p.look);
      } else if (answer.ok) {
        // The lamp as the player had it: a Shadow Box before 0.1.10 moves it for each object shown.
        const lamp = (before.result as { light?: unknown }).light;
        if (lamp) await callShadowBox(Tool, "light", lamp);
      }
      return { answer, notes: p.notes };
    });
    if (!r) return refuse("REDbridge is not running, so the material cannot be packed. Set the game folder (EDGEmat: Set Game Folder) and try again.");
    if (!r.answer.ok) return refuse(r.answer.say);
    const s = r.answer.result;
    const how = s.mouse || s.takes ? "In the game, drag to turn it; Esc leaves." : s.note && /couldn't take the mouse/.test(s.note) ? s.note : "In the game, press F10 once for the mouse, then drag to turn it. Esc leaves.";
    void vscode.window.showInformationMessage(`EDGEmat: ${title} is${on ? ` on ${on}` : ""} in the Shadow Box. ${how}${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    host.log(`View in Shadow Box failed: ${m}`);
    void vscode.window.showErrorMessage(m.startsWith("EDGEmat:") ? m : `EDGEmat: View in Shadow Box failed: ${m}`);
  } finally {
    busy = false;
  }
}

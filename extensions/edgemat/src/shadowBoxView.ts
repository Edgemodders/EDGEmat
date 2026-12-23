// View in Shadow Box (the owner's ask, 2026-12-23): the material on a setup editor's tab, unsaved edits included, on
// a plain cube in the running game's Shadow Box (EDGEfab docs/shadow-box.md), drawn by the game itself. Pressed
// again after an edit it changes the cube in place, from the view the player turned it to. mat_cube is its twin
// for assistants. shadowBox.ts is EDGEfab's client, copied unchanged: change it there.

import * as vscode from "vscode";
import { packCube, type BridgeClient, type CubeRequest } from "./core";
import { callShadowBox, gameIsThere, NoGame, shadowBoxState, showInShadowBox } from "./shadowBox";

const Tool = "EDGEmat";
const Key = "edgemat-cube";

interface Host {
  bridge(): Promise<BridgeClient | undefined>;
  cacheDir(): string;
  log(line: string): void;
}

/** One at a time: the preview is one set of files. */
let busy = false;

export async function cubeInShadowBox(host: Host, req: CubeRequest, title: string): Promise<void> {
  const refuse = (say: string) => void vscode.window.showWarningMessage(`EDGEmat: ${say}`);
  // Asked before packing: that would be for nothing without a game.
  if (!gameIsThere()) return refuse(NoGame);
  if (busy) return;
  busy = true;
  try {
    const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `EDGEmat: ${title} in the Shadow Box` }, async (progress) => {
      progress.report({ message: "packing it on a cube" });
      const bridge = await host.bridge();
      if (!bridge) return undefined;
      const cube = await packCube(bridge, host.cacheDir(), req);
      for (const n of cube.notes) host.log(`View in Shadow Box: ${n}`);
      progress.report({ message: "showing it; the first time, press Allow in the game (F10)" });
      const before = await shadowBoxState(Tool);
      if (!before.ok) return { answer: before, notes: cube.notes };
      const again = before.result.open && before.result.objects.some((o) => o.key === Key);
      const answer = await showInShadowBox(Tool, { mesh: cube.mesh, title, key: Key, at: { x: 0, y: 0, z: 0.5 }, size: { height: 1, width: 1.4 } }, { title: `${title}, on a cube`, files: [cube.archive] });
      if (answer.ok && !again) {
        // The first time from a corner, a little above, the lamp off to one side: three sides, each at its own angle to it.
        await callShadowBox(Tool, "light", { around: 75, above: 50, distance: 4, brightness: 2500 });
        await callShadowBox(Tool, "look", { around: 45, above: 25, distance: 2.7, height: 0.5 });
      } else if (answer.ok) {
        // The lamp as the player had it: a Shadow Box before 0.1.10 moves it for each object shown.
        const lamp = (before.result as { light?: unknown }).light;
        if (lamp) await callShadowBox(Tool, "light", lamp);
      }
      return { answer, notes: cube.notes };
    });
    if (!r) return refuse("REDbridge is not running, so the material cannot be packed. Set the game folder (EDGEmat: Set Game Folder) and try again.");
    if (!r.answer.ok) return refuse(r.answer.say);
    const s = r.answer.result;
    const how = s.mouse || s.takes ? "In the game, drag to turn it; Esc leaves." : s.note && /couldn't take the mouse/.test(s.note) ? s.note : "In the game, press F10 once for the mouse, then drag to turn it. Esc leaves.";
    void vscode.window.showInformationMessage(`EDGEmat: ${title} is on a cube in the Shadow Box. ${how}${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`);
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    host.log(`View in Shadow Box failed: ${m}`);
    void vscode.window.showErrorMessage(m.startsWith("EDGEmat:") ? m : `EDGEmat: View in Shadow Box failed: ${m}`);
  } finally {
    busy = false;
  }
}

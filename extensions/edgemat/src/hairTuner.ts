// Tune Hair Colors (a measuring tool, 2026-12-18): a small panel of sliders for how EDGEmat draws hair, so the
// owner can match REDcode's 3D view to the game by eye. Each change sets the core's hairTuning and asks every
// 3D view to draw again. What the match needs says where the gap is: the strand position (curve, shift) or the
// ID gradient (mix) are EDGEmat's color rule; Darken alone is shading REDcode's view does not draw. Values found
// are checked on a second hair before EDGEmat adopts any. Closing the panel puts the measured rule back.

import * as vscode from "vscode";
import { hairTuning, setHairTuning } from "./core";
import ButtonCss from "../media/buttons.css";

let panel: vscode.WebviewPanel | undefined;

export function openHairTuner(redraw: () => void, log: (line: string) => void): void {
  if (panel) return panel.reveal();
  panel = vscode.window.createWebviewPanel("edgemat.hairTuner", "Tune Hair Colors (test)", vscode.ViewColumn.Beside, { enableScripts: true });
  setHairTuning({ active: true });
  let timer: NodeJS.Timeout | undefined;
  const later = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(redraw, 250);
  };
  const nonce = [...Array(24)].map(() => Math.floor(Math.random() * 36).toString(36)).join("");
  const start = { curve: hairTuning.curve, shift: hairTuning.shift, idMix: hairTuning.idMix, darken: hairTuning.darken };
  panel.webview.html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<style>
body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 12px; max-width: 520px; }
label { display: grid; grid-template-columns: 11em 1fr 4em; gap: 8px; align-items: center; margin: 10px 0; }
output { text-align: right; font-variant-numeric: tabular-nums; }
p { opacity: .8; font-size: 12px; line-height: 1.45; }
button { margin-right: 6px; }
${ButtonCss}</style></head><body>
<h3>Tune Hair Colors (test)</h3>
<p>Every 3D view draws hair again with these values. Open a hair in REDcode's 3D view beside the game and move the sliders until it matches. Then press Copy Values and paste them in EDGEmat's chat. Closing this panel puts EDGEmat's measured rule back.</p>
<label>Strand position curve <input id="curve" type="range" min="0.5" max="6" step="0.05"><output id="curveOut"></output></label>
<p>1 is the texture as it is; higher moves every texel toward the tip's color. 2.2 is about what EDGEmat uses now.</p>
<label>Strand position shift <input id="shift" type="range" min="-0.5" max="0.5" step="0.01"><output id="shiftOut"></output></label>
<label>Per-strand color mix <input id="idMix" type="range" min="0" max="1" step="0.05"><output id="idMixOut"></output></label>
<p>0: the per-strand colors (ID gradient) never tint, as the test hair showed. 1: multiplied in full, EDGEmat's old rule.</p>
<label>Darken <input id="darken" type="range" min="0" max="0.95" step="0.01"><output id="darkenOut"></output></label>
<p>A plain multiplier, standing in for shading REDcode's view does not draw (hair self-shadow).</p>
<button id="reset">Reset</button><button id="copy">Copy Values</button>
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
const start = ${JSON.stringify(start)};
const keys = ["curve", "shift", "idMix", "darken"];
const show = () => keys.forEach((k) => (document.getElementById(k + "Out").textContent = Number(document.getElementById(k).value).toFixed(2)));
const set = (v) => { keys.forEach((k) => (document.getElementById(k).value = v[k])); show(); };
const send = () => { const v = {}; keys.forEach((k) => (v[k] = Number(document.getElementById(k).value))); vscode.postMessage({ type: "set", v }); show(); };
keys.forEach((k) => document.getElementById(k).addEventListener("input", send));
document.getElementById("reset").onclick = () => { set({ curve: 2.2, shift: 0, idMix: 0, darken: 0 }); send(); };
document.getElementById("copy").onclick = () => { const v = {}; keys.forEach((k) => (v[k] = Number(document.getElementById(k).value))); vscode.postMessage({ type: "copy", v }); };
set(start);
</script></body></html>`;
  panel.webview.onDidReceiveMessage(async (m: { type: string; v?: Partial<typeof hairTuning> }) => {
    if (!m.v) return;
    if (m.type === "set") {
      setHairTuning({ ...m.v, active: true });
      later();
    } else if (m.type === "copy") {
      const text = `Hair tuning: curve ${m.v.curve}, shift ${m.v.shift}, per-strand mix ${m.v.idMix}, darken ${m.v.darken}`;
      await vscode.env.clipboard.writeText(text);
      log(text);
      vscode.window.setStatusBarMessage("EDGEmat: hair values copied", 2500);
    }
  });
  panel.onDidDispose(() => {
    panel = undefined;
    setHairTuning({ active: false });
    redraw();
  });
  redraw();
}

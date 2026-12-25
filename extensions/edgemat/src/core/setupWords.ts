// What the setup editor's page says about a setup another tool opened (EDGEmat #30, for EDGEfab's Edit on a
// prop's part): a small JSON file beside the setup, `<setup file>.edgemat.json`. A file rather than a call, so
// the words are still there when VS Code restores the tab with its window.

import * as fs from "node:fs";

export interface SetupWords {
  /** Whose material it is, in place of the file's name: "Neon Vending Box2: body". */
  title?: string;
  /** What a save does, in place of the page's own line: "Ctrl+S puts it on the prop". */
  saveLabel?: string;
  /** The tool that opened it keeps the file: Save in place of Save to Project, and no path shown. */
  owned?: boolean;
}

/** The file of a setup's words: beside it, its whole name kept (`body.mlsetup.edgemat.json`). */
export const setupWordsFile = (setupFile: string) => `${setupFile}.edgemat.json`;

/** The words beside a setup; empty when there are none, or the file does not read. */
export function readSetupWords(setupFile: string): SetupWords {
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(fs.readFileSync(setupWordsFile(setupFile), "utf8").replace(/^\uFEFF/, ""));
  } catch {
    return {};
  }
  if (!j || typeof j !== "object") return {};
  // One line each, short enough for the page's header.
  const line = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 160) || undefined : undefined);
  const title = line(j.title), saveLabel = line(j.saveLabel)?.replace(/[.;]$/, "");
  return { ...(title ? { title } : {}), ...(saveLabel ? { saveLabel } : {}), ...(j.owned === true ? { owned: true } : {}) };
}

/** Writes the words beside a setup, before it is opened in the setup editor. */
export function writeSetupWords(setupFile: string, words: SetupWords): void {
  fs.writeFileSync(setupWordsFile(setupFile), JSON.stringify(words, null, 2) + "\n");
}

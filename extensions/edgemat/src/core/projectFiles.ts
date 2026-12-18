// What a WolvenKit project holds for EDGEmat, for the Project view: its meshes, setups, materials and mask
// sets under source\archive. Textures and everything else are left out: the project's whole tree is REDcode's.

import * as fs from "node:fs";
import * as path from "node:path";
import { asGamePath } from "./project";

export type ProjectFileKind = "mesh" | "setup" | "material" | "mask";

export interface ProjectFile {
  kind: ProjectFileKind;
  /** The file on disk. */
  file: string;
  /** Its game path: the part after source\archive\. */
  rel: string;
}

/** The kinds in the order the view shows them, with their group names and file extensions. */
export const ProjectFileKinds: { kind: ProjectFileKind; group: string; ext: string }[] = [
  { kind: "mesh", group: "Meshes", ext: ".mesh" },
  { kind: "setup", group: "Setups", ext: ".mlsetup" },
  { kind: "material", group: "Materials", ext: ".mi" },
  { kind: "mask", group: "Mask sets", ext: ".mlmask" },
];

const kindOf = (name: string): ProjectFileKind | undefined => {
  const lower = name.toLowerCase();
  return ProjectFileKinds.find((k) => lower.endsWith(k.ext))?.kind;
};

/**
 * The project's files EDGEmat works with, under `archive` (a project's source\archive), sorted by game path.
 * Folders starting with a dot are skipped; at most `most` files are listed.
 */
export function projectMaterialFiles(archive: string, most = 5000): ProjectFile[] {
  const out: ProjectFile[] = [];
  const walk = (dir: string, depth: number) => {
    if (out.length >= most || depth > 24) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= most) return;
      if (e.name.startsWith(".")) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (e.isFile()) {
        const kind = kindOf(e.name);
        if (kind) out.push({ kind, file: p, rel: asGamePath(path.relative(archive, p)) });
      }
    }
  };
  walk(archive, 0);
  return out.sort((a, b) => a.rel.toLowerCase().localeCompare(b.rel.toLowerCase()));
}

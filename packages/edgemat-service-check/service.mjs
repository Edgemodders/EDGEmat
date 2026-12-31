// The caller's half of the Match service test in the game (docs/testing.md, "Match service"). It asks for no
// permission. The project it builds into is made first, outside the game:
//   node scripts/service-check.mjs --project "E:\\Modding\\Cyberpunk 2077\\Projects\\EDGEmat_ServiceCheck"   (in packages/edgemat-service)

import * as path from "node:path";
import { pkg, service } from "rednode";

const project = path.resolve(pkg.dir, "..", "..", "..", "Projects", "EDGEmat_ServiceCheck");
const file = path.join(project, "picture.png");
const mesh = "edgemat\\tests\\service\\dumpster.mesh";
const part = "ml_medium_dumpster_masksset_a_appearance_1";

/**
 * Runs the EDGEmat Match test: a picture matched, a material built into the test project EDGEmat_ServiceCheck, and a wrong path refused.
 * @tool
 * @returns {{ ok: boolean, match: object, build: object, refused: string }} What came back, and ok when all three went as expected.
 * @timeout 600000
 */
export async function run() {
  const edgemat = (await service.connect("edgemat-match")).$with({ timeoutMs: 540000 });
  let t = Date.now();
  const m = await edgemat.match({ file, words: "metal painted", candidates: 3 });
  const match = { seconds: (Date.now() - t) / 1000, colors: m.regions.map((r) => ({ color: r.color.plain, share: r.share, best: r.surfaces[0]?.title, surfaces: r.surfaces.length })) };
  t = Date.now();
  const b = await edgemat.build({ project, mesh, part, file, words: "metal painted", onPart: true, tries: 1 });
  const build = { seconds: (Date.now() - t) / 1000, layers: b.layers.map((l) => l.surface), written: b.written, difference: b.difference?.overall };
  const refused = await edgemat.match({ file: "picture.png" }).then(() => "", (e) => String(e?.message ?? e));
  const ok = match.colors.length === 2 && build.layers.length === 2 && build.written.length > 0 && /not a full path/.test(refused);
  console.log(`EDGEmat Match check: ${ok ? "ok" : "NOT as expected"} ${JSON.stringify({ match, build, refused })}`);
  return { ok, match, build, refused };
}

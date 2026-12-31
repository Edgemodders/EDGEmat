// Bundles the service, with EDGEmat's core, into dist/service.mjs. REDnode gives the "rednode" package at
// run time. The core's dependencies are CommonJS, so the bundle gets a require of its own.

import * as esbuild from "esbuild";

await esbuild.build({
  entryPoints: ["src/service.ts"],
  outfile: "dist/service.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  sourcemap: true,
  external: ["rednode"],
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  logLevel: "info",
});

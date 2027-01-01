// The source's package.json has nothing only EDGEkit takes: VS Code shows an error for it at every F5, and the
// Marketplace refuses enabledApiProposals. tools/package-extension.mjs puts EDGEkit's header book into its own copy.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));

test("no proposed menu or API in the source", () => {
  assert.equal(pkg.contributes.menus["viewContainer/title"], undefined);
  assert.equal(pkg.enabledApiProposals, undefined);
});

test("the command EDGEkit's header book runs is there", () => {
  assert.ok(pkg.contributes.commands.some((c) => c.command === "edgemat.wiki"));
});

// REDcode's open contract (its API page, "Opening game files in your tool"; EDGEmat #39).
test("the game files EDGEmat opens are declared, with a command it has", () => {
  const [claim, ...more] = pkg.edgemodders.opens;
  assert.equal(more.length, 0);
  assert.deepEqual(claim.files, { ext: ["mlsetup", "mltemplate"], also: ["mesh"] });
  assert.equal(claim.arg, undefined, "the command takes the game path itself");
  assert.ok(pkg.contributes.commands.some((c) => c.command === claim.command));
  assert.ok(pkg.activationEvents.includes(`onCommand:${claim.command}`));
});

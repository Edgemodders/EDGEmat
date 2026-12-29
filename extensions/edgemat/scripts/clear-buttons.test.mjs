// One Clear button (the EDGE tools' rule, 2026-12-23): every Clear of a filter or a search wears $(clear-all),
// nothing else in a view's title bar does, and a view shows one at a time, the filter's first.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";

const { commands, menus, icons } = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).contributes;
const clears = commands.filter((c) => /^Clear the (Filter|Search)$/.test(c.title));

test("every Clear wears clear-all, and only they do", () => {
  assert.equal(clears.length, 5);
  assert.deepEqual(commands.filter((c) => c.icon === "$(clear-all)"), clears);
});

test("Find shows the filter's Clear first, then the search's, in one slot", () => {
  const at = (id) => menus["view/title"].find((m) => m.command === id);
  const search = at("edgemat.clearFind"), filter = at("edgemat.clearFindFilter");
  assert.equal(search.group, filter.group);
  assert.match(filter.when, /&& edgemat\.findFiltered$/);
  assert.match(search.when, /edgemat\.findActive && !edgemat\.findFiltered$/);
});

test("a search that is on fills its magnifier, in the same place", () => {
  const plain = commands.filter((c) => c.icon === "$(search)");
  assert.ok(plain.length);
  for (const c of plain) {
    const filled = commands.find((x) => x.command === `${c.command}Change`);
    assert.deepEqual([filled.icon, filled.title], ["$(edgemat-search-filled)", c.title]);
    const [off, on] = [c, filled].map((x) => menus["view/title"].find((m) => m.command === x.command));
    assert.equal(on.group, off.group);
    assert.equal(on.when, off.when.replace("!", ""));
    assert.equal(menus.commandPalette.find((m) => m.command === filled.command).when, "false");
  }
  const icon = icons["edgemat-search-filled"].default;
  assert.ok(fs.existsSync(new URL(`../${icon.fontPath}`, import.meta.url)));
  assert.match(fs.readFileSync(new URL("../.vscodeignore", import.meta.url), "utf8"), /^!media\/edge-search-filled\.ttf$/m);
});

test("a filter that is on fills its funnel, in the same place", () => {
  const plain = commands.filter((c) => c.icon === "$(filter)");
  assert.equal(plain.length, 4);
  for (const c of plain) {
    const filled = commands.find((x) => x.command === `${c.command}Change`);
    assert.deepEqual([filled.icon, filled.title], ["$(filter-filled)", c.title]);
    const [off, on] = [c, filled].map((x) => menus["view/title"].find((m) => m.command === x.command));
    assert.equal(on.group, off.group);
    assert.equal(on.when, off.when.replace("!", ""));
    assert.match(off.when, /&& !edgemat\.\w*[fF]iltered$/);
    assert.equal(menus.commandPalette.find((m) => m.command === filled.command).when, "false");
  }
});

test("each Clear is in the command palette while there is something to clear", () => {
  for (const c of clears) assert.match(menus.commandPalette.find((m) => m.command === c.command).when, /^edgemat\.\w+$/, c.command);
});

// Which page of the EDGE wiki covers which part of EDGEmat (no VS Code imports; #26, as REDcode's wikiPages.ts).
// Pages are relative to the wiki's root, https://edgemodders.ai/wiki/; anchors are the wiki's own heading ids, so
// keep those headings' names. `npm run check:wiki` fetches each one from the live wiki.

/**
 * Each view's wiki page, by the end of its view id (`edgemat.<view>`); each has a command `edgemat.wiki.<view>` in
 * package.json, shown on that view's title bar. The Project view's section is on the Desk's page (since the wiki
 * followed 0.4.0, as EDGEhack and EDGEwave keep theirs).
 */
export const WikiPages: Record<string, string> = {
  desk: "edgemat/desk.html",
  project: "edgemat/desk.html#the-project-view",
  library: "edgemat/game-materials.html",
  // Game Items (called Find until 2026-12-26): the wiki moves the page at the next release and keeps this address going to it.
  find: "edgemat/find.html",
};

export const WikiHome = "edgemat/index.html";

/** Each editor tab's page, by its view type (the setup editor's, or a panel's). */
const ByViewType: Record<string, string> = {
  "edgemat.setup": "edgemat/setup-editor.html",
  "edgemat.material": "edgemat/new-material.html",
  "edgemat.surface": "edgemat/surfaces.html",
  // Until the wiki has a page on the Looks editor (it follows releases).
  "edgemat.looks": "edgemat/desk.html",
};

/** The wiki page for an editor tab, by its view type (VS Code may prefix a panel's, as `mainThreadWebview-<type>`); EDGEmat's front page for anything else. */
export function wikiPageForTab(viewType: string | undefined): string {
  const type = viewType?.replace(/^.*?(edgemat\.)/, "$1") ?? "";
  return ByViewType[type] ?? WikiHome;
}

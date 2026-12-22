// The EDGE wiki's pages on EDGEmat, in an editor tab (#26, as REDcode has): a book button on each EDGEmat view opens
// that view's page, one on EDGEmat's editor tabs opens the page on what the tab shows, and EDGEmat: Open the Wiki
// opens EDGEmat's front page. The pages show in the editor's integrated browser, in a tab (the owner's word for every
// EDGE tool, 2026-12-22); in an editor without it, in the older Simple Browser; without that, in the system's browser.

import * as vscode from "vscode";
import { WikiHome, WikiPages, wikiPageForTab } from "./wikiPages";

export const WikiBase = "https://edgemodders.ai/wiki/";

/** Opens a wiki page (relative to the wiki's root) in an editor tab, or in the browser when that cannot be done. */
export async function openWiki(page: string): Promise<void> {
  const url = WikiBase + page;
  for (const command of ["workbench.action.browser.open", "simpleBrowser.show"]) {
    try {
      await vscode.commands.executeCommand(command, url);
      return;
    } catch {
      // Not in this editor: the next way.
    }
  }
  await vscode.env.openExternal(vscode.Uri.parse(url));
}

/** The active tab's view type, for its wiki page. */
function activeViewType(): string | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  if (input instanceof vscode.TabInputCustom) return input.viewType;
  if (input instanceof vscode.TabInputWebview) return input.viewType;
  return undefined;
}

export function registerWiki(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand("edgemat.wiki", () => openWiki(WikiHome)));
  for (const [view, page] of Object.entries(WikiPages)) context.subscriptions.push(vscode.commands.registerCommand(`edgemat.wiki.${view}`, () => openWiki(page)));
  context.subscriptions.push(vscode.commands.registerCommand("edgemat.wiki.editor", () => openWiki(wikiPageForTab(activeViewType()))));
}

// Which lines of a side bar view are open, kept by the view itself. VS Code forgets a line's open or closed
// state once a Filter or a search has hidden it, so after Clear the Filter an open folder came back folded
// (EDGEfx's finding, efccda6; EDGEweb's run of 2026-12-21). Each view records the opens and closes it is told
// of, by a key that stays the same while the line is hidden, and gives a line its state back when it shows again.

import * as vscode from "vscode";

export class Folding<T> {
  private readonly open = new Map<string, boolean>();
  /** The folders folded by hand while a filter had opened them. */
  private readonly foundFolded = new Set<string>();

  /**
   * `opensFound`: true while a filter is on in a view that opens its folders on what the filter found. Those
   * folders open whatever they were before it, until folded by hand under a filter: that fold stays, through
   * other filters and after them (the owner's word for every EDGE tool, 2026-12-25), until the folder is opened.
   */
  constructor(private readonly keyOf: (node: T) => string | undefined, private readonly opensFound: () => boolean = () => false) {}

  /** Follows a tree's opens and closes. */
  watch(view: vscode.TreeView<T>): vscode.Disposable[] {
    const set = (node: T, open: boolean) => {
      const k = this.keyOf(node);
      if (!k) return;
      this.open.set(k, open);
      if (open) this.foundFolded.delete(k);
      else if (this.opensFound()) this.foundFolded.add(k);
    };
    return [view.onDidExpandElement((e) => set(e.element, true)), view.onDidCollapseElement((e) => set(e.element, false))];
  }

  /** Forgets the lines whose key `gone` holds for: they show as the view asks again, until next opened or closed. */
  forget(gone: (key: string) => boolean): void {
    for (const k of [...this.open.keys()]) if (gone(k)) this.open.delete(k);
  }

  /** A folder line's item with the state it last had, when the modder opened or closed it; else as it is. */
  apply(node: T, item: vscode.TreeItem): vscode.TreeItem {
    if (item.collapsibleState === undefined || item.collapsibleState === vscode.TreeItemCollapsibleState.None) return item;
    const k = this.keyOf(node);
    const open = !k ? undefined : this.opensFound() ? !this.foundFolded.has(k) : this.open.get(k);
    if (open !== undefined) item.collapsibleState = open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
    return item;
  }
}

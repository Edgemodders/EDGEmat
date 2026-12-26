// Which lines of a side bar view are open, kept by the view itself. VS Code forgets a line's open or closed
// state once a Filter or a search has hidden it, so after Clear the Filter an open folder came back folded
// (EDGEfx's finding, efccda6; EDGEweb's run of 2026-12-21). Each view records the opens and closes it is told
// of, by a key that stays the same while the line is hidden, and gives a line its state back when it shows again.

import * as vscode from "vscode";

/** A view's filter, as its folders follow it. */
export interface FilterFolds<T> {
  /** Whether the filter is on. */
  on(): boolean;
  /** Whether the filter found something inside this folder, not only the folder's own name. */
  inside(node: T): boolean;
}

export class Folding<T> {
  private readonly open = new Map<string, boolean>();
  /** The folders folded by hand under the filter that is on now. */
  private readonly foundFolded = new Set<string>();

  /**
   * `filter`: a folder it found something inside opens, whatever it was before. One folded by hand while the
   * filter is on stays folded, also when the filter's words change and once it is cleared, until a new filter
   * finds something inside it (the owner's word for every EDGE tool, 2026-12-25). The view calls
   * `filterCleared` when its filter goes off.
   */
  constructor(private readonly keyOf: (node: T) => string | undefined, private readonly filter: FilterFolds<T>) {}

  /** Follows a tree's opens and closes. */
  watch(view: vscode.TreeView<T>): vscode.Disposable[] {
    const set = (node: T, open: boolean) => {
      const k = this.keyOf(node);
      if (!k) return;
      this.open.set(k, open);
      if (open) this.foundFolded.delete(k);
      else if (this.filter.on()) this.foundFolded.add(k);
    };
    return [view.onDidExpandElement((e) => set(e.element, true)), view.onDidCollapseElement((e) => set(e.element, false))];
  }

  /** The filter went off: the next one opens what it finds again. What was folded under it stays folded till then. */
  filterCleared(): void {
    this.foundFolded.clear();
  }

  /** Forgets the lines whose key `gone` holds for: they show as the view asks again, until next opened or closed. */
  forget(gone: (key: string) => boolean): void {
    for (const kept of [this.open, this.foundFolded]) for (const k of [...kept.keys()]) if (gone(k)) kept.delete(k);
  }

  /** A folder line's item with the state it last had, when the modder opened or closed it; else as it is. */
  apply(node: T, item: vscode.TreeItem): vscode.TreeItem {
    if (item.collapsibleState === undefined || item.collapsibleState === vscode.TreeItemCollapsibleState.None) return item;
    const k = this.keyOf(node);
    const open = !k ? undefined : this.filter.on() && this.filter.inside(node) ? !this.foundFolded.has(k) : this.open.get(k);
    if (open !== undefined) item.collapsibleState = open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
    return item;
  }
}

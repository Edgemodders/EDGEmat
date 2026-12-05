// Reveal in File Explorer (EDGEmat #21): opens Windows' File Explorer on a file's folder with the file
// selected. VS Code's own `revealFileInOS` command reveals the focused list's selection when a list has
// the focus (the Explorer, Open Editors), not the file it is given: EDGEweb's run of 2026-12-04 saw it open
// an open tab's folder after a pick from a view's menu. So on Windows EDGEmat starts explorer.exe itself,
// as VS Code does underneath; elsewhere it keeps the command.

import { spawn } from "node:child_process";
import * as vscode from "vscode";

export async function revealInFileExplorer(file: string): Promise<void> {
  if (process.platform !== "win32") {
    await vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
    return;
  }
  // explorer.exe reads `/select,"<path>"` as one argument, quotes after the comma; Node's own quoting would
  // wrap the whole argument, so it is passed verbatim. explorer.exe exits 1 even when it worked.
  const child = spawn("explorer.exe", [`/select,"${file}"`], { windowsVerbatimArguments: true, detached: true, stdio: "ignore" });
  child.on("error", (e) => void vscode.window.showErrorMessage(`EDGEmat: File Explorer did not open: ${e.message}`));
  child.unref();
}

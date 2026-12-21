// The Filter of EDGEmat's side bar views (the EDGE tools' rule of 2026-12-20, EDGEweb's CLAUDE.md, Conventions):
// it narrows what a view shows, matching exactly what was typed in a line's name or path, every typed word
// required, in any order. It never adds lines. Search, which decides what is in a view, is the views' own.

/** A filter's words, as typed: in lower case, split at spaces. */
export function filterWords(text: string): string[] {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether every word is in one of the texts (a name, a path, an id), as typed; / and \ count as one. */
export function filterMatches(words: string[], ...texts: (string | undefined)[]): boolean {
  if (!words.length) return true;
  const slash = (s: string) => s.replace(/\//g, "\\");
  const hay = slash(texts.filter((t): t is string => !!t).join("\n").toLowerCase());
  return words.every((w) => hay.includes(slash(w)));
}

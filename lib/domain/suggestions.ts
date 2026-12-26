export type SuggestionEntry = {
  label: string;
  aliases: readonly string[];
};

function normalise(text: string): string {
  return text.trim().toLowerCase().replaceAll("-", " ").replace(/\s+/g, " ");
}

function compact(text: string): string {
  return text.replaceAll(" ", "");
}

function matchesFromWord(phrase: string, query: string): number | null {
  const words = phrase.split(" ");
  for (let index = 0; index < words.length; index++) {
    const rest = words.slice(index).join(" ");
    if (rest.startsWith(query) || compact(rest).startsWith(compact(query))) {
      return index;
    }
  }
  return null;
}

function matchPosition(entry: SuggestionEntry, query: string): number | null {
  const fromLabel = matchesFromWord(normalise(entry.label), query);
  if (fromLabel !== null) return fromLabel;
  for (const alias of entry.aliases) {
    if (matchesFromWord(normalise(alias), query) !== null) return 1;
  }
  return null;
}

export function suggestFrom(
  entries: readonly SuggestionEntry[],
  typed: string,
  chosen: readonly string[],
  limit: number,
): string[] {
  const query = normalise(typed);
  if (!query) return [];
  const taken = new Set<string>();
  for (const item of chosen) taken.add(normalise(item));

  const leading: string[] = [];
  const others: string[] = [];
  for (const entry of entries) {
    if (taken.has(normalise(entry.label))) continue;
    const position = matchPosition(entry, query);
    if (position === 0) leading.push(entry.label);
    if (position !== null && position > 0) others.push(entry.label);
  }
  return [...leading, ...others].slice(0, limit);
}

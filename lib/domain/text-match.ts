import { escapeRegExp } from "./escape-regexp";

export function phrasePattern(phrase: string): RegExp {
  const escaped = escapeRegExp(phrase);
  return new RegExp(`(?<![\\p{L}\\p{N}+#])${escaped}(?![\\p{L}\\p{N}+#])`, "u");
}

export function containsPhrase(text: string, phrase: string): boolean {
  return phrasePattern(phrase).test(text);
}

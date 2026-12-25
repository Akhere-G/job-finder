import { MAX_CV_TEXT_CHARS, MIN_CV_TEXT_CHARS } from "./cv-limits";

export type CvText = { ok: true; text: string; truncated: boolean };

const LINE_BREAK = /\r\n?/g;
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b-\u001f\u007f]/g;
const SPACE_RUN = /[ \t]+/g;
const BLANK_LINE_RUN = /\n{3,}/g;
const WHITESPACE = /\s/g;
const PARAGRAPH_BREAK = "\n\n";

function cleanLines(text: string): string {
  const lines: string[] = [];
  for (const line of text.split("\n")) {
    lines.push(line.replace(SPACE_RUN, " ").trim());
  }
  return lines.join("\n");
}

export function normaliseCvText(raw: string): CvText | null {
  const text = cleanLines(
    raw.replace(LINE_BREAK, "\n").replace(CONTROL_CHARACTERS, ""),
  )
    .replace(BLANK_LINE_RUN, PARAGRAPH_BREAK)
    .trim();
  if (text.replace(WHITESPACE, "").length < MIN_CV_TEXT_CHARS) return null;
  if (text.length <= MAX_CV_TEXT_CHARS)
    return { ok: true, text, truncated: false };

  return {
    ok: true,
    text: text.slice(0, MAX_CV_TEXT_CHARS).trimEnd(),
    truncated: true,
  };
}

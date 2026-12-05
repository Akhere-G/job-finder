import { convert, type HtmlToTextOptions } from "html-to-text";

const HEADING_SELECTORS = ["h1", "h2", "h3", "h4", "h5", "h6"];
const NON_BREAKING_SPACE = / /g;
const EXTRA_BLANK_LINES = /\n{3,}/g;

const CONVERT_OPTIONS: HtmlToTextOptions = {
  wordwrap: false,
  selectors: [
    { selector: "a", options: { ignoreHref: true } },
    { selector: "img", format: "skip" },
    { selector: "noscript", format: "skip" },
    { selector: "ul", options: { itemPrefix: "- " } },
    ...HEADING_SELECTORS.map((selector) => ({
      selector,
      options: { uppercase: false },
    })),
  ],
};

export function htmlToPlainText(html: string): string {
  return convert(html, CONVERT_OPTIONS)
    .replace(NON_BREAKING_SPACE, " ")
    .replace(EXTRA_BLANK_LINES, "\n\n");
}

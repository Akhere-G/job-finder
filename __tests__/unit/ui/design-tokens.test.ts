import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const GLOBALS_CSS = readFileSync(
  join(process.cwd(), "app/globals.css"),
  "utf8",
);
const NORMAL_TEXT_MINIMUM = 4.5;
const NON_TEXT_MINIMUM = 3;
const WHITE = "#ffffff";
const GREY_BADGE_TEXT = "#4a4237";
const GREY_BADGE_BACKGROUND = "#ebe5d8";
const HEX_CHANNEL_LENGTH = 2;
const HEX_RADIX = 16;
const CHANNEL_MAX = 255;
const SRGB_LINEAR_THRESHOLD = 0.04045;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_GAMMA_OFFSET = 0.055;
const SRGB_GAMMA_DIVISOR = 1.055;
const SRGB_GAMMA = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
const CONTRAST_FLARE = 0.05;

const MOCKUP_TOKENS = [
  "background",
  "surface",
  "foreground",
  "muted",
  "border",
  "divider",
  "divider-strong",
  "primary",
  "primary-hover",
  "primary-soft",
  "primary-wash",
  "primary-border",
  "accent",
  "sage",
  "sage-ink",
  "focus",
  "error",
  "error-wash",
  "hill",
  "hill2",
];

const THEME_COLOURS: Record<string, string> = {
  divider: "var(--divider-strong)",
  "divider-soft": "var(--divider)",
  "primary-soft": "var(--primary-soft)",
  "primary-wash": "var(--primary-wash)",
  "primary-border": "var(--primary-border)",
  sage: "var(--sage)",
  "sage-ink": "var(--sage-ink)",
  focus: "var(--focus)",
  error: "var(--error)",
  "error-wash": "var(--error-wash)",
  hill: "var(--hill)",
  hill2: "var(--hill2)",
};

const TYPE_SCALE: Record<string, string> = {
  display: "3.75rem",
  title: "2.25rem",
  section: "1.375rem",
  "row-title": "1.25rem",
};

function blockBody(css: string, opening: RegExp): string {
  const bodies: string[] = [];
  for (const match of css.matchAll(new RegExp(opening.source, "g"))) {
    const start = (match.index ?? 0) + match[0].length;
    bodies.push(css.slice(start, css.indexOf("}", start)));
  }
  return bodies.join("\n");
}

function declarations(body: string): Map<string, string> {
  const values = new Map<string, string>();
  for (const match of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    values.set(match[1], match[2].trim());
  }
  return values;
}

const ROOT_TOKENS = declarations(blockBody(GLOBALS_CSS, /:root\s*\{/));
const THEME_VALUES = declarations(blockBody(GLOBALS_CSS, /@theme[^{]*\{/));

function token(name: string): string {
  const value = ROOT_TOKENS.get(name);
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new Error(`--${name} is not a six-digit hex colour in :root`);
  }
  return value;
}

function channel(hex: string, index: number): number {
  const start = 1 + index * HEX_CHANNEL_LENGTH;
  const value =
    parseInt(hex.slice(start, start + HEX_CHANNEL_LENGTH), HEX_RADIX) /
    CHANNEL_MAX;
  return value <= SRGB_LINEAR_THRESHOLD
    ? value / SRGB_LINEAR_DIVISOR
    : ((value + SRGB_GAMMA_OFFSET) / SRGB_GAMMA_DIVISOR) ** SRGB_GAMMA;
}

function luminance(hex: string): number {
  return (
    RED_WEIGHT * channel(hex, 0) +
    GREEN_WEIGHT * channel(hex, 1) +
    BLUE_WEIGHT * channel(hex, 2)
  );
}

function contrast(first: string, second: string): number {
  const lighter = Math.max(luminance(first), luminance(second));
  const darker = Math.min(luminance(first), luminance(second));
  return (lighter + CONTRAST_FLARE) / (darker + CONTRAST_FLARE);
}

type ColourPair = {
  label: string;
  text: () => string;
  background: () => string;
};

function tokenPair(text: string, background: string): ColourPair {
  return {
    label: `${text} on ${background}`,
    text: () => token(text),
    background: () => token(background),
  };
}

const TEXT_PAIRS: ColourPair[] = [
  tokenPair("foreground", "background"),
  tokenPair("foreground", "surface"),
  tokenPair("foreground", "primary"),
  tokenPair("foreground", "primary-hover"),
  tokenPair("foreground", "primary-soft"),
  tokenPair("foreground", "primary-wash"),
  tokenPair("foreground", "accent"),
  tokenPair("muted", "background"),
  tokenPair("muted", "surface"),
  tokenPair("sage-ink", "sage"),
  tokenPair("sage-ink", "accent"),
  tokenPair("error", "error-wash"),
  tokenPair("error", "background"),
  {
    label: "white on error",
    text: () => WHITE,
    background: () => token("error"),
  },
  {
    label: "grey badge text on grey badge background",
    text: () => GREY_BADGE_TEXT,
    background: () => GREY_BADGE_BACKGROUND,
  },
];

describe("design tokens in app/globals.css", () => {
  it("defines every mockup token as a hex colour in :root", () => {
    const missing: string[] = [];
    for (const name of MOCKUP_TOKENS) {
      if (!/^#[0-9a-f]{6}$/i.test(ROOT_TOKENS.get(name) ?? "")) {
        missing.push(name);
      }
    }

    expect(missing).toEqual([]);
  });

  it("maps the new colours to Tailwind theme values", () => {
    const mapped: Record<string, string | undefined> = {};
    for (const name of Object.keys(THEME_COLOURS)) {
      mapped[name] = THEME_VALUES.get(`color-${name}`);
    }

    expect(mapped).toEqual(THEME_COLOURS);
  });

  it("defines the mockup type scale", () => {
    const scale: Record<string, string | undefined> = {};
    for (const name of Object.keys(TYPE_SCALE)) {
      scale[name] = THEME_VALUES.get(`text-${name}`);
    }

    expect(scale).toEqual(TYPE_SCALE);
  });

  it.each(TEXT_PAIRS)(
    "$label meets WCAG AA contrast for normal text",
    ({ text, background }) => {
      expect(contrast(text(), background())).toBeGreaterThanOrEqual(
        NORMAL_TEXT_MINIMUM,
      );
    },
  );

  it("the focus colour stands out from the background as a non-text indicator", () => {
    expect(
      contrast(token("focus"), token("background")),
    ).toBeGreaterThanOrEqual(NON_TEXT_MINIMUM);
  });
});

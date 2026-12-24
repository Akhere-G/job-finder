import { escapeRegExp } from "@/lib/domain/escape-regexp";
import {
  AUSTRALIAN_STATE_CODES,
  AUSTRALIAN_STATES,
  CANADIAN_PROVINCE_CODES,
  CANADIAN_PROVINCES,
  FOREIGN_QUALIFIER_COUNTRIES,
  NON_UK_CITIES,
  NON_UK_CITY_ABBREVIATIONS,
  NON_UK_COUNTRIES,
  NON_UK_COUNTRY_CODES,
  NON_UK_REGIONS,
  NON_UK_TERMS_CONTAINING_UK_PLACES,
  UK_POSTCODE_AREA_CODES,
  US_STATE_CODES,
  US_STATES,
} from "@/lib/domain/non-uk-locations";
import { UK_PLACES } from "@/lib/domain/uk-locations";
import { buildWordMatcher, matchesAnyWord } from "@/lib/domain/word-matcher";

export type LocationScope = "uk" | "remote_uk_eligible" | "non_uk" | "unknown";

export type LocationClassification = {
  scope: LocationScope;
  places: string[];
};

const UK_COUNTRY_TERMS = ["uk", "united kingdom", "great britain", "gb"];
const REMOTE_TERMS = ["remote", "home based", "home-based"];
const UK_ELIGIBLE_REGION_TERMS = ["emea", "europe"];
const OPEN_ENDED_TERMS = ["worldwide", "anywhere"];
const NON_UK_TERMS = [
  ...NON_UK_COUNTRIES,
  ...NON_UK_REGIONS,
  ...US_STATES,
  ...CANADIAN_PROVINCES,
  ...NON_UK_TERMS_CONTAINING_UK_PLACES,
  ...NON_UK_CITIES,
  ...NON_UK_CITY_ABBREVIATIONS,
];
const FOREIGN_QUALIFIER_CODES = [
  ...US_STATE_CODES,
  ...CANADIAN_PROVINCE_CODES,
  ...AUSTRALIAN_STATE_CODES,
].filter((code) => !UK_POSTCODE_AREA_CODES.includes(code));
const FOREIGN_QUALIFIER_NAMES = [
  ...US_STATES,
  ...CANADIAN_PROVINCES,
  ...AUSTRALIAN_STATES,
  ...FOREIGN_QUALIFIER_COUNTRIES,
];
const CITY_SUFFIX_CODES = [
  ...US_STATE_CODES,
  ...CANADIAN_PROVINCE_CODES,
].filter((code) => !UK_POSTCODE_AREA_CODES.includes(code));
const HINT_SEPARATOR = "; ";
const HINT_PART_SEPARATOR = /[,;]/;

const UK_PLACE_MATCHER = buildWordMatcher(UK_PLACES);
const UK_COUNTRY_MATCHER = buildWordMatcher(UK_COUNTRY_TERMS);
const REMOTE_MATCHER = buildWordMatcher(REMOTE_TERMS);
const UK_ELIGIBLE_REGION_MATCHER = buildWordMatcher(UK_ELIGIBLE_REGION_TERMS);
const OPEN_ENDED_MATCHER = buildWordMatcher(OPEN_ENDED_TERMS);
const NON_UK_MATCHER = buildWordMatcher(NON_UK_TERMS);
const MASKED_NON_UK_MATCHER = buildWordMatcher(
  NON_UK_TERMS_CONTAINING_UK_PLACES,
);
const CITY_SUFFIX = new RegExp(
  `,\\s*(?:${CITY_SUFFIX_CODES.join("|")})(?=\\s*(?:$|[/;,|()&-]))`,
  "u",
);
const FOREIGN_QUALIFIER_CODE_PREFIX = qualifierPrefix(
  FOREIGN_QUALIFIER_CODES,
  "u",
);
const FOREIGN_QUALIFIER_NAME_PREFIX = qualifierPrefix(
  FOREIGN_QUALIFIER_NAMES.map(escapeRegExp),
  "iu",
);
const NON_UK_COUNTRY_CODE_SET = new Set<string>(NON_UK_COUNTRY_CODES);

function qualifierPrefix(alternatives: readonly string[], flags: string) {
  return new RegExp(
    `^\\s*,\\s*(?:${alternatives.join("|")})(?![\\p{L}\\p{N}])`,
    flags,
  );
}

function canonicalPlace(matchedText: string): string {
  const lowered = matchedText.toLowerCase();
  for (const place of UK_PLACES) {
    if (place.toLowerCase() === lowered) return place;
  }
  return matchedText;
}

function isForeignQualified(textAfterPlace: string): boolean {
  return (
    FOREIGN_QUALIFIER_CODE_PREFIX.test(textAfterPlace) ||
    FOREIGN_QUALIFIER_NAME_PREFIX.test(textAfterPlace)
  );
}

function findUkPlaces(text: string) {
  const places: string[] = [];
  let hasForeignNamesake = false;
  for (const match of text.matchAll(UK_PLACE_MATCHER)) {
    const textAfterPlace = text.slice(match.index + match[0].length);
    if (isForeignQualified(textAfterPlace)) {
      hasForeignNamesake = true;
      continue;
    }
    const place = canonicalPlace(match[0]);
    if (!places.includes(place)) places.push(place);
  }
  return { places, hasForeignNamesake };
}

function isNonUk(text: string): boolean {
  return matchesAnyWord(NON_UK_MATCHER, text) || CITY_SUFFIX.test(text);
}

function classifyText(text: string): LocationClassification {
  const trimmed = text.trim();
  const masked = trimmed.replace(MASKED_NON_UK_MATCHER, " ");
  const { places, hasForeignNamesake } = findUkPlaces(masked);
  const withoutUkPlaces = masked.replace(UK_PLACE_MATCHER, " ");

  if (
    places.length > 0 ||
    matchesAnyWord(UK_COUNTRY_MATCHER, withoutUkPlaces)
  ) {
    return { scope: "uk", places };
  }
  const nonUk = hasForeignNamesake || isNonUk(trimmed);
  const isRemoteInRegion =
    matchesAnyWord(UK_ELIGIBLE_REGION_MATCHER, trimmed) &&
    matchesAnyWord(REMOTE_MATCHER, trimmed);
  const isOpenEnded = !nonUk && matchesAnyWord(OPEN_ENDED_MATCHER, trimmed);
  if (isRemoteInRegion || isOpenEnded) {
    return { scope: "remote_uk_eligible", places: [] };
  }
  if (nonUk) {
    return { scope: "non_uk", places: [] };
  }
  return { scope: "unknown", places: [] };
}

function hasNonUkCountryCode(hints: readonly string[]): boolean {
  return hints.some((hint) =>
    hint
      .split(HINT_PART_SEPARATOR)
      .map((part) => part.trim().toLowerCase())
      .some((part) => NON_UK_COUNTRY_CODE_SET.has(part)),
  );
}

export function classifyLocation(
  text: string,
  hints: readonly string[] = [],
): LocationClassification {
  const fromText = classifyText(text);
  if (fromText.scope !== "unknown" || hints.length === 0) return fromText;
  const withHints = classifyText([text, ...hints].join(HINT_SEPARATOR));
  if (withHints.scope !== "unknown") return withHints;
  return hasNonUkCountryCode(hints)
    ? { scope: "non_uk", places: [] }
    : withHints;
}

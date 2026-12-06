import { UK_PLACES } from "@/lib/domain/uk-locations";

export type LocationScope = "uk" | "remote_uk_eligible" | "non_uk" | "unknown";

export type LocationClassification = {
  scope: LocationScope;
  places: string[];
};

const UK_COUNTRY_TERMS = ["uk", "united kingdom", "great britain", "gb"];
const REMOTE_TERMS = ["remote"];
const UK_ELIGIBLE_REGION_TERMS = ["emea", "europe", "worldwide", "anywhere"];
const NON_UK_TERMS = [
  "us",
  "usa",
  "united states",
  "canada",
  "germany",
  "france",
  "spain",
  "portugal",
  "netherlands",
  "ireland",
  "poland",
  "india",
  "australia",
  "singapore",
  "brazil",
  "berlin",
  "paris",
  "madrid",
  "lisbon",
  "amsterdam",
  "dublin",
  "warsaw",
  "new york",
  "san francisco",
  "seattle",
  "austin",
  "toronto",
  "sydney",
];

function escapeRegExp(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildWordMatcher(terms: readonly string[]): RegExp {
  const longestFirst = [...terms].sort((a, b) => b.length - a.length);
  const alternation = longestFirst.map(escapeRegExp).join("|");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternation})(?![\\p{L}\\p{N}])`,
    "giu",
  );
}

const UK_PLACE_MATCHER = buildWordMatcher(UK_PLACES);
const UK_COUNTRY_MATCHER = buildWordMatcher(UK_COUNTRY_TERMS);
const REMOTE_MATCHER = buildWordMatcher(REMOTE_TERMS);
const UK_ELIGIBLE_REGION_MATCHER = buildWordMatcher(UK_ELIGIBLE_REGION_TERMS);
const NON_UK_MATCHER = buildWordMatcher(NON_UK_TERMS);

function canonicalPlace(matchedText: string): string {
  const lowered = matchedText.toLowerCase();
  for (const place of UK_PLACES) {
    if (place.toLowerCase() === lowered) return place;
  }
  return matchedText;
}

function findUkPlaces(text: string): string[] {
  const places: string[] = [];
  for (const match of text.matchAll(UK_PLACE_MATCHER)) {
    const place = canonicalPlace(match[0]);
    if (!places.includes(place)) places.push(place);
  }
  return places;
}

function matches(matcher: RegExp, text: string): boolean {
  return text.search(matcher) !== -1;
}

export function classifyLocation(text: string): LocationClassification {
  const trimmed = text.trim();
  const places = findUkPlaces(trimmed);
  const withoutUkPlaces = trimmed.replace(UK_PLACE_MATCHER, " ");

  if (places.length > 0 || matches(UK_COUNTRY_MATCHER, withoutUkPlaces)) {
    return { scope: "uk", places };
  }
  if (matches(UK_ELIGIBLE_REGION_MATCHER, trimmed)) {
    const isRemote = matches(REMOTE_MATCHER, trimmed);
    const isOpenEnded = /anywhere|worldwide/i.test(trimmed);
    if (isRemote || isOpenEnded) {
      return { scope: "remote_uk_eligible", places: [] };
    }
  }
  if (matches(NON_UK_MATCHER, trimmed)) {
    return { scope: "non_uk", places: [] };
  }
  return { scope: "unknown", places: [] };
}

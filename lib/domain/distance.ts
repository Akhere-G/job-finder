import * as z from "zod";
import { type LocationClassification } from "@/lib/domain/classify-location";
import gazetteerJson from "@/lib/domain/uk-gazetteer.json";
import { type ApiWorkMode } from "@/lib/domain/work-mode";

export type GazetteerPlace = {
  key: string;
  name: string;
  county: string;
  lat: number;
  lng: number;
  rank: number;
};

export type Coordinates = { lat: number; lng: number };

export type NearestJobPlace = { key: string; miles: number };

export type DistanceWarningInput = {
  homeKey: string;
  maxMiles: number;
  locationScope: LocationClassification["scope"];
  workMode: ApiWorkMode;
  jobLocationKeys: readonly string[];
};

const EARTH_RADIUS_MILES = 3958.8;
const DEGREES_TO_RADIANS = Math.PI / 180;
const DISTANCE_TOLERANCE = 1.1;
const MAX_JOB_LOCATION_KEYS = 10;
const DISTANCE_SCOPES: ReadonlySet<LocationClassification["scope"]> = new Set([
  "uk",
  "remote_uk_eligible",
]);
const LOCATION_SEGMENT_SEPARATOR = /[;|/\n]|\bor\b/u;
const LOCATION_PART_SEPARATOR = ",";
const PARENTHESISED = /\([^)]*\)/gu;
const WORK_MODE_WORDS =
  /\b(?:remote|hybrid|on[- ]?site|in[- ]office|office|home[- ]based|flexible)\b/giu;
const UK_QUALIFIERS: ReadonlySet<string> = new Set([
  "uk",
  "gb",
  "united kingdom",
  "great britain",
  "england",
  "scotland",
  "wales",
  "northern ireland",
]);

const PLACE_ALIASES: ReadonlyMap<string, string> = new Map([
  ["newcastle", "newcastle upon tyne"],
  ["hull", "kingston upon hull"],
  ["brighton", "brighton and hove"],
  ["londonderry", "derry"],
  ["southend", "southend on sea"],
  ["leamington spa", "royal leamington spa"],
  ["leamington", "royal leamington spa"],
  ["tunbridge wells", "royal tunbridge wells"],
  ["abingdon", "abingdon on thames"],
  ["stoke", "stoke on trent"],
  ["city of london", "london"],
  ["greater london", "london"],
  ["central london", "london"],
]);

const gazetteerSchema = z.object({
  places: z.array(
    z.tuple([
      z.string(),
      z.string(),
      z.string(),
      z.number(),
      z.number(),
      z.number().int(),
    ]),
  ),
});

const GAZETTEER: readonly GazetteerPlace[] = gazetteerSchema
  .parse(gazetteerJson)
  .places.map(([key, name, county, lat, lng, rank]) => ({
    key,
    name,
    county,
    lat,
    lng,
    rank,
  }));

const PLACES_BY_KEY: ReadonlyMap<string, GazetteerPlace> = new Map(
  GAZETTEER.map((place) => [place.key, place]),
);

const PLACES_BY_NAME: ReadonlyMap<string, readonly GazetteerPlace[]> =
  indexByName(GAZETTEER);

const COUNTY_NAMES: ReadonlySet<string> = new Set(
  GAZETTEER.map((place) => normalisePlaceName(place.county)),
);

function normalisePlaceName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/&/gu, " and ")
    .replace(/['’.]/gu, "")
    .replace(/[-_]/gu, " ")
    .replace(/\bsaint\b/gu, "st")
    .replace(/\s+/gu, " ")
    .trim();
}

function indexByName(
  places: readonly GazetteerPlace[],
): Map<string, GazetteerPlace[]> {
  const byName = new Map<string, GazetteerPlace[]>();
  for (const place of places) {
    const name = normalisePlaceName(place.name);
    const group = byName.get(name);
    if (group) {
      group.push(place);
    } else {
      byName.set(name, [place]);
    }
  }
  for (const group of byName.values()) {
    group.sort((a, b) => b.rank - a.rank);
  }
  return byName;
}

function toRadians(degrees: number): number {
  return degrees * DEGREES_TO_RADIANS;
}

export function distanceMiles(from: Coordinates, to: Coordinates): number {
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(from.lat)) *
      Math.cos(toRadians(to.lat)) *
      Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MILES * Math.asin(Math.sqrt(haversine));
}

export function findGazetteerPlace(key: string): GazetteerPlace | null {
  return PLACES_BY_KEY.get(key) ?? null;
}

function placesNamed(name: string): readonly GazetteerPlace[] {
  const normalised = normalisePlaceName(name);
  const canonical = PLACE_ALIASES.get(normalised) ?? normalised;
  return PLACES_BY_NAME.get(canonical) ?? [];
}

function resolveQualified(name: string, county: string): string | null {
  const normalisedCounty = normalisePlaceName(county);
  for (const place of placesNamed(name)) {
    if (normalisePlaceName(place.county) === normalisedCounty) return place.key;
  }
  return null;
}

export function resolvePlaceName(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (PLACES_BY_KEY.has(trimmed)) return trimmed;
  const separator = trimmed.lastIndexOf(LOCATION_PART_SEPARATOR);
  if (separator !== -1) {
    return resolveQualified(
      trimmed.slice(0, separator),
      trimmed.slice(separator + 1),
    );
  }
  return placesNamed(trimmed)[0]?.key ?? null;
}

export function nearestPlaceKey(point: Coordinates): string {
  let nearest = GAZETTEER[0];
  let nearestMiles = distanceMiles(point, nearest);
  for (const place of GAZETTEER) {
    const miles = distanceMiles(point, place);
    if (miles < nearestMiles) {
      nearest = place;
      nearestMiles = miles;
    }
  }
  return nearest.key;
}

function isUkQualifier(part: string): boolean {
  const normalised = normalisePlaceName(part);
  return UK_QUALIFIERS.has(normalised) || COUNTY_NAMES.has(normalised);
}

function cleanSegment(segment: string): string {
  return segment.replace(PARENTHESISED, " ").replace(WORK_MODE_WORDS, " ");
}

function resolveSegment(segment: string): string | null {
  const parts = cleanSegment(segment)
    .split(LOCATION_PART_SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part !== "");
  if (parts.length === 0) return null;
  const [name, ...qualifiers] = parts;
  if (qualifiers.length === 0) return resolvePlaceName(name);
  if (!qualifiers.every(isUkQualifier)) return null;
  const [firstQualifier] = qualifiers;
  return (
    resolveQualified(name, firstQualifier) ?? placesNamed(name)[0]?.key ?? null
  );
}

export function toJobLocationKeys(
  classification: LocationClassification,
  locationText: string,
): string[] {
  if (!DISTANCE_SCOPES.has(classification.scope)) return [];
  const keys: string[] = [];
  const candidates: (string | null)[] = [];
  for (const place of classification.places) {
    candidates.push(resolvePlaceName(place));
  }
  for (const segment of locationText.split(LOCATION_SEGMENT_SEPARATOR)) {
    candidates.push(resolveSegment(segment));
  }
  for (const key of candidates) {
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys.slice(0, MAX_JOB_LOCATION_KEYS);
}

export function nearestJobPlace(
  homeKey: string,
  jobLocationKeys: readonly string[],
): NearestJobPlace | null {
  const home = findGazetteerPlace(homeKey);
  if (!home) return null;
  let nearest: NearestJobPlace | null = null;
  for (const key of jobLocationKeys) {
    const place = findGazetteerPlace(key);
    if (!place) continue;
    const miles = Math.round(distanceMiles(home, place));
    if (!nearest || miles < nearest.miles) nearest = { key, miles };
  }
  return nearest;
}

export function isRemoteFriendly(
  locationScope: LocationClassification["scope"],
  workMode: ApiWorkMode,
): boolean {
  return locationScope === "remote_uk_eligible" || workMode === "remote";
}

export function hasDistanceWarning(input: DistanceWarningInput): boolean {
  if (isRemoteFriendly(input.locationScope, input.workMode)) return false;
  const nearest = nearestJobPlace(input.homeKey, input.jobLocationKeys);
  if (!nearest) return false;
  return nearest.miles > input.maxMiles * DISTANCE_TOLERANCE;
}

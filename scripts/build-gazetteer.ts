import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { format } from "prettier";

const SOURCE_NAME = "ONS Index of Place Names in Great Britain (July 2024)";
const SOURCE_URL =
  "https://www.arcgis.com/sharing/rest/content/items/208d9884575647c29f0dd5a1184e711a/data";
const SOURCE_RETRIEVED_ON = "2026-12-25";
const SOURCE_ENCODING = "windows-1252";
const OUTPUT_PATH = resolve(__dirname, "../lib/domain/uk-gazetteer.json");
const COORDINATE_DECIMALS = 4;
const SAME_TOWN_RADIUS_KM = 5;
const MERGE_RADIUS_KM = 15;
const WARD_RADIUS_KM = 20;
const SCOTLAND = "Scotland";
const MIN_NAMED_WARDS = 1;
const MIN_NAMED_WARDS_SCOTLAND = 1;
const EARTH_DIAMETER_KM = 12742;

const RANK_CITY = 5;
const RANK_DISTRICT_TOWN = 4;
const RANK_BOROUGH = 3;
const RANK_TOWN = 2;

const HISTORIC_DISTRICT_RANKS: ReadonlyMap<string, number> = new Map([
  ["CB", RANK_CITY],
  ["CC", RANK_CITY],
  ["MB", RANK_BOROUGH],
  ["UD", RANK_TOWN],
]);

const ALWAYS_INCLUDED: readonly {
  name: string;
  county: string;
  descnm: string;
  rank: number;
  matchCounty?: boolean;
}[] = [
  { name: "London", county: "Greater London", descnm: "LOC", rank: RANK_CITY },
  included("Abingdon-on-Thames", "Oxfordshire"),
  included("Oban", "Argyll and Bute"),
  included("Fort William", "Inverness"),
  included("Stornoway", "Western Isles"),
  included("Wick", "Caithness"),
];

function included(name: string, county: string) {
  return { name, county, descnm: "LOC", rank: RANK_TOWN, matchCounty: true };
}

const SETTLEMENT_TYPES = new Set(["LOC", "BUA"]);
const LOCALITY_TYPE = "LOC";

const NORTHERN_IRELAND_PLACES: readonly GazetteerPlace[] = [
  place("Belfast", "County Antrim", 54.5973, -5.9301, RANK_CITY),
  place("Derry", "County Londonderry", 54.9966, -7.3086, RANK_DISTRICT_TOWN),
  place("Lisburn", "County Antrim", 54.5162, -6.058, RANK_DISTRICT_TOWN),
  place("Newry", "County Down", 54.1751, -6.3402, RANK_DISTRICT_TOWN),
  place("Armagh", "County Armagh", 54.3503, -6.6528, RANK_DISTRICT_TOWN),
  place("Bangor", "County Down", 54.66, -5.6689, RANK_BOROUGH),
  place("Newtownabbey", "County Antrim", 54.6592, -5.9089, RANK_BOROUGH),
  place("Craigavon", "County Armagh", 54.4471, -6.387, RANK_BOROUGH),
  place("Ballymena", "County Antrim", 54.8636, -6.2763, RANK_BOROUGH),
  place("Coleraine", "County Londonderry", 55.1326, -6.6646, RANK_BOROUGH),
  place("Omagh", "County Tyrone", 54.5977, -7.31, RANK_BOROUGH),
  place("Enniskillen", "County Fermanagh", 54.3438, -7.6315, RANK_BOROUGH),
  place("Newtownards", "County Down", 54.5918, -5.6918, RANK_TOWN),
  place("Carrickfergus", "County Antrim", 54.7158, -5.8058, RANK_TOWN),
  place("Antrim", "County Antrim", 54.7195, -6.2072, RANK_TOWN),
  place("Larne", "County Antrim", 54.8578, -5.8236, RANK_TOWN),
  place("Dungannon", "County Tyrone", 54.5032, -6.7672, RANK_TOWN),
  place("Holywood", "County Down", 54.6383, -5.8241, RANK_TOWN),
];

type GazetteerPlace = {
  name: string;
  county: string;
  lat: number;
  lng: number;
  rank: number;
  isLocality?: boolean;
};

type IpnRow = Record<string, string>;

function place(
  name: string,
  county: string,
  lat: number,
  lng: number,
  rank: number,
): GazetteerPlace {
  return { name, county, lat, lng, rank };
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (quoted && character === '"' && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      fields.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  fields.push(current);
  return fields;
}

function readRows(path: string): IpnRow[] {
  const text = new TextDecoder(SOURCE_ENCODING).decode(readFileSync(path));
  const lines = text.split(/\r?\n/u).filter((line) => line.trim() !== "");
  const header = parseCsvLine(lines[0]);
  const rows: IpnRow[] = [];
  for (const line of lines.slice(1)) {
    const fields = parseCsvLine(line);
    const row: IpnRow = {};
    header.forEach((column, index) => {
      row[column] = fields[index] ?? "";
    });
    rows.push(row);
  }
  return rows;
}

function normaliseName(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/gu, " and ")
    .replace(/\./gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function historicDistrictName(value: string): string {
  return normaliseName(value.split(",")[0]);
}

function containsWord(haystack: string, word: string): boolean {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  return new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "u").test(haystack);
}

function distanceKm(
  latA: number,
  lngA: number,
  latB: number,
  lngB: number,
): number {
  const toRadians = Math.PI / 180;
  const deltaLat = (latB - latA) * toRadians;
  const deltaLng = (lngB - lngA) * toRadians;
  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(latA * toRadians) *
      Math.cos(latB * toRadians) *
      Math.sin(deltaLng / 2) ** 2;
  return EARTH_DIAMETER_KM * Math.asin(Math.sqrt(haversine));
}

function appendTo(
  groups: Map<string, IpnRow[]>,
  key: string,
  row: IpnRow,
): void {
  const group = groups.get(key);
  if (group) {
    group.push(row);
  } else {
    groups.set(key, [row]);
  }
}

function indexBuiltUpAreas(rows: readonly IpnRow[]): Map<string, IpnRow[]> {
  const byName = new Map<string, IpnRow[]>();
  for (const row of rows) {
    if (row.descnm !== "BUA") continue;
    const key = normaliseName(row.place23nm);
    appendTo(byName, key, row);
  }
  return byName;
}

function firstWord(name: string): string {
  return name.split(" ")[0];
}

function isNamedAfter(wardName: string, town: string): boolean {
  return wardName === town || wardName.startsWith(`${town} `);
}

function minimumNamedWards(row: IpnRow): number {
  return row.ctry23nm === SCOTLAND ? MIN_NAMED_WARDS_SCOTLAND : MIN_NAMED_WARDS;
}

function indexWardTowns(rows: readonly IpnRow[]): Set<string> {
  const wardsByFirstWord = new Map<string, IpnRow[]>();
  for (const row of rows) {
    if (row.descnm !== "WD") continue;
    const key = firstWord(normaliseName(row.place23nm));
    appendTo(wardsByFirstWord, key, row);
  }
  const towns = new Set<string>();
  for (const row of rows) {
    if (row.descnm !== "BUA") continue;
    const town = normaliseName(row.place23nm);
    const wardNames = new Set<string>();
    for (const ward of wardsByFirstWord.get(firstWord(town)) ?? []) {
      const wardName = normaliseName(ward.place23nm);
      const nearby =
        distanceKm(
          Number(row.lat),
          Number(row.long),
          Number(ward.lat),
          Number(ward.long),
        ) <= WARD_RADIUS_KM;
      if (nearby && isNamedAfter(wardName, town)) wardNames.add(wardName);
    }
    if (wardNames.size >= minimumNamedWards(row)) towns.add(row.placeid);
  }
  return towns;
}

function nearbyBuiltUpRows(
  row: IpnRow,
  builtUpAreas: Map<string, IpnRow[]>,
): IpnRow[] {
  const candidates = builtUpAreas.get(normaliseName(row.place23nm)) ?? [];
  const lat = Number(row.lat);
  const lng = Number(row.long);
  return candidates.filter(
    (candidate) =>
      distanceKm(lat, lng, Number(candidate.lat), Number(candidate.long)) <=
      SAME_TOWN_RADIUS_KM,
  );
}

function rankLocality(
  row: IpnRow,
  builtUpAreas: Map<string, IpnRow[]>,
  wardTowns: Set<string>,
): number | null {
  const name = normaliseName(row.place23nm);
  const historicRank = HISTORIC_DISTRICT_RANKS.get(row.lad61desc);
  if (historicRank && historicDistrictName(row.lad61nm) === name) {
    return historicRank;
  }
  if (nearbyBuiltUpRows(row, builtUpAreas).length === 0) return null;
  const district = historicDistrictName(row.lad23nm);
  if (district === name) return RANK_CITY;
  if (containsWord(district, name)) return RANK_DISTRICT_TOWN;
  if (wardTowns.has(row.placeid)) return RANK_TOWN;
  if (containsWord(normaliseName(row.pcon23nm), name)) return RANK_TOWN;
  return null;
}

function averagePoint(rows: readonly IpnRow[]): { lat: number; lng: number } {
  let lat = 0;
  let lng = 0;
  for (const row of rows) {
    lat += Number(row.lat);
    lng += Number(row.long);
  }
  return { lat: lat / rows.length, lng: lng / rows.length };
}

function alwaysIncludedPlaces(rows: readonly IpnRow[]): GazetteerPlace[] {
  const places: GazetteerPlace[] = [];
  for (const entry of ALWAYS_INCLUDED) {
    const matches = rows.filter(
      (row) =>
        row.place23nm === entry.name &&
        row.descnm === entry.descnm &&
        (!entry.matchCounty || row.ctyltnm === entry.county),
    );
    if (matches.length === 0) {
      throw new Error(`Missing ${entry.descnm} rows for ${entry.name}.`);
    }
    const point = averagePoint(matches);
    places.push(
      place(entry.name, entry.county, point.lat, point.lng, entry.rank),
    );
  }
  return places;
}

function historicTownPlaces(rows: readonly IpnRow[]): GazetteerPlace[] {
  const localitiesByTown = new Map<string, IpnRow[]>();
  for (const row of rows) {
    const rank = HISTORIC_DISTRICT_RANKS.get(row.lad61desc);
    if (!rank || row.descnm !== LOCALITY_TYPE) continue;
    const town = historicDistrictName(row.lad61nm);
    if (town !== historicDistrictName(row.lad23nm)) continue;
    appendTo(localitiesByTown, town, row);
  }
  const places: GazetteerPlace[] = [];
  for (const localities of localitiesByTown.values()) {
    const first = localities[0];
    const point = averagePoint(localities);
    places.push({
      name: first.lad23nm.split(",")[0].trim(),
      county: first.ctyltnm,
      lat: point.lat,
      lng: point.lng,
      rank: HISTORIC_DISTRICT_RANKS.get(first.lad61desc) ?? RANK_TOWN,
    });
  }
  return places;
}

function builtUpAreaRepresentatives(rows: readonly IpnRow[]): Set<IpnRow> {
  const byCode = new Map<string, IpnRow[]>();
  for (const row of rows) {
    if (row.descnm === "BUA") appendTo(byCode, row.bua22cd, row);
  }
  const representatives = new Set<IpnRow>();
  for (const group of byCode.values()) {
    const historic = group.find(
      (row) =>
        historicDistrictName(row.lad61nm) === normaliseName(row.place23nm),
    );
    const named = group.find((row) =>
      containsWord(
        historicDistrictName(row.lad23nm),
        normaliseName(row.place23nm),
      ),
    );
    representatives.add(historic ?? named ?? group[0]);
  }
  return representatives;
}

function selectPlaces(rows: readonly IpnRow[]): GazetteerPlace[] {
  const builtUpAreas = indexBuiltUpAreas(rows);
  const wardTowns = indexWardTowns(rows);
  const selected: GazetteerPlace[] = [
    ...alwaysIncludedPlaces(rows),
    ...historicTownPlaces(rows),
  ];
  const representatives = builtUpAreaRepresentatives(rows);
  for (const row of rows) {
    if (!SETTLEMENT_TYPES.has(row.descnm)) continue;
    if (row.descnm === "BUA" && !representatives.has(row)) continue;
    const rank = rankLocality(row, builtUpAreas, wardTowns);
    if (rank === null) continue;
    const spansDistricts = nearbyBuiltUpRows(row, builtUpAreas).length > 1;
    selected.push({
      name: row.place23nm,
      county: row.ctyltnm,
      lat: Number(row.lat),
      lng: Number(row.long),
      rank: spansDistricts ? Math.min(RANK_CITY, rank + 1) : rank,
      isLocality: row.descnm === LOCALITY_TYPE,
    });
  }
  return selected;
}

function slug(value: string): string {
  return normaliseName(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");
}

function isBetter(candidate: GazetteerPlace, current: GazetteerPlace): boolean {
  if (candidate.rank !== current.rank) return candidate.rank > current.rank;
  return Boolean(candidate.isLocality) && !current.isLocality;
}

function isNearby(a: GazetteerPlace, b: GazetteerPlace): boolean {
  return distanceKm(a.lat, a.lng, b.lat, b.lng) <= MERGE_RADIUS_KM;
}

function mergeInto(kept: GazetteerPlace[], candidate: GazetteerPlace): void {
  const index = kept.findIndex((existing) => isNearby(existing, candidate));
  if (index === -1) {
    kept.push(candidate);
    return;
  }
  const existing = kept[index];
  const winner = isBetter(candidate, existing) ? candidate : existing;
  kept[index] = { ...winner, rank: Math.max(candidate.rank, existing.rank) };
}

function mergeSameTowns(places: readonly GazetteerPlace[]): GazetteerPlace[] {
  const byName = new Map<string, GazetteerPlace[]>();
  for (const candidate of places) {
    const key = slug(candidate.name);
    const kept = byName.get(key) ?? [];
    mergeInto(kept, candidate);
    byName.set(key, kept);
  }
  return [...byName.values()].flat();
}

function keepOnePerNameAndCounty(
  places: readonly GazetteerPlace[],
): GazetteerPlace[] {
  const best = new Map<string, GazetteerPlace>();
  for (const candidate of places) {
    const key = `${slug(candidate.name)}|${slug(candidate.county)}`;
    const current = best.get(key);
    if (!current || isBetter(candidate, current)) best.set(key, candidate);
  }
  return [...best.values()];
}

function roundCoordinate(value: number): number {
  const factor = 10 ** COORDINATE_DECIMALS;
  return Math.round(value * factor) / factor;
}

function toRows(
  places: readonly GazetteerPlace[],
): [string, string, string, number, number, number][] {
  const nameCounts = new Map<string, number>();
  for (const entry of places) {
    const nameKey = slug(entry.name);
    nameCounts.set(nameKey, (nameCounts.get(nameKey) ?? 0) + 1);
  }
  const rows: [string, string, string, number, number, number][] = [];
  for (const entry of places) {
    const nameKey = slug(entry.name);
    const key =
      (nameCounts.get(nameKey) ?? 0) > 1
        ? `${nameKey}-${slug(entry.county)}`
        : nameKey;
    rows.push([
      key,
      entry.name,
      entry.county,
      roundCoordinate(entry.lat),
      roundCoordinate(entry.lng),
      entry.rank,
    ]);
  }
  rows.sort((a, b) => a[0].localeCompare(b[0]));
  return rows;
}

async function main() {
  const inputPath = process.argv[2];
  if (!inputPath) {
    throw new Error("Usage: tsx scripts/build-gazetteer.ts <IPN_GB_2024.csv>");
  }
  const places = keepOnePerNameAndCounty(
    mergeSameTowns([
      ...selectPlaces(readRows(inputPath)),
      ...NORTHERN_IRELAND_PLACES,
    ]),
  );
  const gazetteer = {
    source: SOURCE_NAME,
    sourceUrl: SOURCE_URL,
    retrievedOn: SOURCE_RETRIEVED_ON,
    licence:
      "Contains public sector information licensed under the Open Government Licence v3.0. Source: Office for National Statistics.",
    northernIreland:
      "Northern Ireland is not in the GB index; its towns are approximate town-centre points added by hand.",
    columns: ["key", "name", "county", "lat", "lng", "rank"],
    places: toRows(places),
  };
  writeFileSync(
    OUTPUT_PATH,
    await format(JSON.stringify(gazetteer), { parser: "json" }),
  );
  console.log(JSON.stringify({ places: gazetteer.places.length }));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

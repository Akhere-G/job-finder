export const UK_CITIES = [
  "London",
  "Manchester",
  "Birmingham",
  "Leeds",
  "Bristol",
  "Edinburgh",
  "Glasgow",
  "Cardiff",
  "Belfast",
  "Cambridge",
  "Oxford",
  "Newcastle",
  "Liverpool",
  "Sheffield",
  "Nottingham",
  "Brighton",
  "Reading",
] as const;

export const UK_NATIONS = [
  "England",
  "Scotland",
  "Wales",
  "Northern Ireland",
] as const;

export const UK_PLACES: readonly string[] = [...UK_CITIES, ...UK_NATIONS];

const NATION_LOCATION_KEYS = [
  "england",
  "scotland",
  "wales",
  "northern-ireland",
] as const;

const CITY_LOCATION_KEYS = [
  "london",
  "manchester",
  "birmingham",
  "leeds",
  "bristol",
  "edinburgh",
  "glasgow",
  "cardiff",
  "belfast",
  "cambridge",
  "oxford",
  "newcastle",
  "liverpool",
  "sheffield",
  "nottingham",
  "brighton",
  "reading",
] as const;

export const UK_LOCATION_KEYS = [
  "uk",
  ...NATION_LOCATION_KEYS,
  ...CITY_LOCATION_KEYS,
] as const;

export type UkLocationKey = (typeof UK_LOCATION_KEYS)[number];

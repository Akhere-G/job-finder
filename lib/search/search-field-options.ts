import { UK_CITIES, UK_NATIONS } from "@/lib/domain/uk-locations";
import type { SearchCriteria } from "./criteria";

export const locationLabels: Record<string, string> = {
  uk: "Anywhere in the UK",
  ...Object.fromEntries(
    [...UK_NATIONS, ...UK_CITIES].map((place) => [
      place.toLowerCase().replaceAll(" ", "-"),
      place,
    ]),
  ),
};

export const workModeLabels = {
  unspecified: "No preference",
  remote: "Remote",
  hybrid: "Hybrid",
  "in-office": "In-office",
} satisfies Record<SearchCriteria["workMode"], string>;

export function tokensWithDraft({
  tokens,
  draft,
}: {
  tokens: string[];
  draft: string;
}) {
  const token = draft.trim();
  return token ? [...tokens, token] : tokens;
}

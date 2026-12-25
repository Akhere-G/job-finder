import * as z from "zod";
import { homeTownLabel } from "./profile-form-values";

export type HomeTownOption = { key: string; label: string };

const placesSchema = z.object({
  places: z.array(
    z.tuple([z.string(), z.string(), z.string()]).rest(z.unknown()),
  ),
});

export async function loadHomeTownOptions(): Promise<HomeTownOption[]> {
  const gazetteer = await import("@/lib/domain/uk-gazetteer.json");
  const { places } = placesSchema.parse(gazetteer.default);
  const options: HomeTownOption[] = [];
  for (const [key, name, county] of places) {
    options.push({ key, label: homeTownLabel({ name, county }) });
  }
  return options;
}

import { describe, expect, it } from "vitest";
import {
  distanceMiles,
  findGazetteerPlace,
  hasDistanceWarning,
  nearestJobPlace,
  nearestPlaceKey,
  resolvePlaceName,
  toJobLocationKeys,
} from "@/lib/domain/distance";

function placeOf(key: string) {
  const place = findGazetteerPlace(key);
  if (!place) throw new Error(`Missing gazetteer place ${key}`);
  return place;
}

describe("distanceMiles", () => {
  it("measures Reading to London as about 38 miles", () => {
    const miles = distanceMiles(placeOf("reading"), placeOf("london"));

    expect(miles).toBeGreaterThan(36);
    expect(miles).toBeLessThan(40);
  });

  it("is zero for the same point and symmetric", () => {
    const leeds = placeOf("leeds");
    const york = placeOf("york");

    expect(distanceMiles(leeds, leeds)).toBe(0);
    expect(distanceMiles(leeds, york)).toBeCloseTo(distanceMiles(york, leeds));
  });
});

describe("resolvePlaceName", () => {
  it("resolves names case- and punctuation-insensitively", () => {
    expect(resolvePlaceName("reading")).toBe("reading");
    expect(resolvePlaceName("  LONDON ")).toBe("london");
    expect(resolvePlaceName("St Albans")).toBe(resolvePlaceName("St. Albans"));
    expect(resolvePlaceName("Kings Lynn")).toBe(
      resolvePlaceName("King's Lynn"),
    );
  });

  it("prefers the larger settlement for an ambiguous name", () => {
    const newport = resolvePlaceName("Newport");

    expect(newport).not.toBeNull();
    expect(placeOf(newport ?? "").county).toBe("Gwent");
  });

  it("accepts a county qualifier to pick a smaller namesake", () => {
    const newport = resolvePlaceName("Newport, Isle of Wight");

    expect(placeOf(newport ?? "").county).toBe("Isle of Wight");
    expect(resolvePlaceName("Bangor, Gwynedd")).not.toBe(
      resolvePlaceName("Bangor, County Down"),
    );
  });

  it("knows the common short names of cities", () => {
    expect(resolvePlaceName("Newcastle")).toBe("newcastle-upon-tyne");
    expect(resolvePlaceName("Hull")).toBe("kingston-upon-hull");
    expect(resolvePlaceName("Brighton")).toBe("brighton-and-hove");
    expect(resolvePlaceName("Londonderry")).toBe("derry");
    expect(resolvePlaceName("Tunbridge Wells")).toBe("royal-tunbridge-wells");
  });

  it("accepts a gazetteer key and returns null for unknown places", () => {
    expect(resolvePlaceName("milton-keynes")).toBe("milton-keynes");
    expect(resolvePlaceName("Atlantis")).toBeNull();
    expect(resolvePlaceName("")).toBeNull();
  });
});

describe("nearestPlaceKey", () => {
  it("finds the closest gazetteer place to a point", () => {
    expect(nearestPlaceKey({ lat: 51.455, lng: -0.97 })).toBe("reading");
  });
});

describe("toJobLocationKeys", () => {
  it("resolves the places a UK job lists", () => {
    expect(
      toJobLocationKeys(
        { scope: "uk", places: ["London"] },
        "London or Manchester, UK",
      ),
    ).toEqual(["london", "manchester"]);
  });

  it("resolves towns the classifier does not list", () => {
    expect(
      toJobLocationKeys(
        { scope: "uk", places: [] },
        "Guildford, United Kingdom",
      ),
    ).toEqual(["guildford"]);
  });

  it("never resolves a foreign namesake", () => {
    expect(
      toJobLocationKeys(
        { scope: "uk", places: ["London"] },
        "Cambridge, MA; London",
      ),
    ).toEqual(["london"]);
    expect(
      toJobLocationKeys(
        { scope: "non_uk", places: [] },
        "Boston, Lincolnshire",
      ),
    ).toEqual([]);
    expect(
      toJobLocationKeys({ scope: "unknown", places: [] }, "Perth"),
    ).toEqual([]);
  });
});

describe("nearestJobPlace and hasDistanceWarning", () => {
  it("picks the job place closest to home", () => {
    const nearest = nearestJobPlace("reading", ["manchester", "london"]);

    expect(nearest?.key).toBe("london");
    expect(nearest?.miles).toBe(37);
  });

  it("warns only when every listed place is beyond the limit plus tolerance", () => {
    const base = {
      homeKey: "reading",
      locationScope: "uk" as const,
      workMode: "in-office" as const,
    };

    expect(
      hasDistanceWarning({
        ...base,
        jobLocationKeys: ["manchester"],
        maxMiles: 50,
      }),
    ).toBe(true);
    expect(
      hasDistanceWarning({
        ...base,
        jobLocationKeys: ["manchester", "london"],
        maxMiles: 50,
      }),
    ).toBe(false);
    expect(
      hasDistanceWarning({
        ...base,
        jobLocationKeys: ["london"],
        maxMiles: 35,
      }),
    ).toBe(false);
    expect(
      hasDistanceWarning({ ...base, jobLocationKeys: [], maxMiles: 10 }),
    ).toBe(false);
  });

  it("never warns for remote-UK-eligible or remote jobs", () => {
    expect(
      hasDistanceWarning({
        homeKey: "reading",
        locationScope: "remote_uk_eligible",
        workMode: "unspecified",
        jobLocationKeys: ["glasgow"],
        maxMiles: 10,
      }),
    ).toBe(false);
    expect(
      hasDistanceWarning({
        homeKey: "reading",
        locationScope: "uk",
        workMode: "remote",
        jobLocationKeys: ["glasgow"],
        maxMiles: 10,
      }),
    ).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { classifyLocation } from "@/lib/domain/classify-location";

describe("classifyLocation", () => {
  it.each([
    ["London", "uk", ["London"]],
    ["London, UK", "uk", ["London"]],
    ["Remote - UK", "uk", []],
    ["Remote (EMEA)", "remote_uk_eligible", []],
    ["Remote - US", "non_uk", []],
    ["Berlin, Germany", "non_uk", []],
    ["Hybrid – Manchester or London", "uk", ["Manchester", "London"]],
    ["Edinburgh", "uk", ["Edinburgh"]],
    ["Belfast", "uk", ["Belfast"]],
    ["Newcastle, NE", "uk", ["Newcastle"]],
    ["", "unknown", []],
    ["   ", "unknown", []],
    ["Anywhere", "remote_uk_eligible", []],
    ["Remote", "unknown", []],
    ["Dublin, Ireland", "non_uk", []],
    ["Belfast, Northern Ireland", "uk", ["Belfast", "Northern Ireland"]],
    ["Brighton or New York", "uk", ["Brighton"]],
  ])("classifies %j as %s", (text, scope, places) => {
    expect(classifyLocation(text)).toEqual({ scope, places });
  });

  it.each([
    ["Home based - EMEA", "remote_uk_eligible"],
    ["Home-based, EMEA", "remote_uk_eligible"],
    ["Home Based - Americas; Home based - EMEA", "remote_uk_eligible"],
    ["Home Based - Americas", "non_uk"],
    ["Home Based - APAC", "non_uk"],
    ["AMER", "non_uk"],
    ["LATAM", "non_uk"],
    ["Washington, D.C.", "non_uk"],
    ["Washington DC", "non_uk"],
    ["DC", "non_uk"],
    ["Palo Alto, CA", "non_uk"],
    ["Chicago, IL", "non_uk"],
    ["Kitsap, WA", "unknown"],
    ["Boulder,CO / Remote", "non_uk"],
    ["Chicago, Illinois", "non_uk"],
    ["Texas", "non_uk"],
    ["Milan", "non_uk"],
    ["Tokyo, Japan", "non_uk"],
    ["Remote, Japan", "non_uk"],
    ["Bengaluru", "non_uk"],
    ["Office Based - Taipei, Taiwan", "non_uk"],
    ["Barcelona", "non_uk"],
    ["São Paulo", "non_uk"],
    ["Bulgaria", "non_uk"],
    ["Lithuania", "non_uk"],
    ["Riga, Latvia", "non_uk"],
    ["Sweden (Remote)", "non_uk"],
    ["Remote - Colombia", "non_uk"],
    ["Remote, KSA", "non_uk"],
    ["Dubai, United Arab Emirates", "non_uk"],
    ["Seoul, South Korea", "non_uk"],
    ["Tel Aviv, Israel", "non_uk"],
    ["Mexico City", "non_uk"],
    ["Auckland, New Zealand", "non_uk"],
    ["NYC-Privy", "non_uk"],
    ["SF, SEA, NYC", "non_uk"],
    ["NYC, SF, Chi, Remote", "non_uk"],
    ["Cambridge, MA", "non_uk"],
    ["London, ON", "non_uk"],
    ["Manchester, NH", "non_uk"],
    ["Newcastle, NSW, Australia", "non_uk"],
    ["Sydney, New South Wales", "non_uk"],
    ["Remote - New England", "non_uk"],
    ["Anywhere in the United States", "non_uk"],
    ["Remote - Anywhere in Canada", "non_uk"],
    ["Europe", "unknown"],
    ["EU Remote", "unknown"],
    ["N/A", "unknown"],
    ["Remote OR Hybrid", "unknown"],
  ])("classifies %j as %s", (text, scope) => {
    expect(classifyLocation(text).scope).toBe(scope);
  });

  it.each([
    ["Southend-on-Sea"],
    ["Washington, Tyne and Wear"],
    ["Remote, NA"],
    ["Co. Durham"],
    ["Co. Down"],
    ["Co. Antrim"],
    ["Remote (co-working)"],
    ["Hybrid - co-located"],
    ["Remote, NE"],
    ["Sunderland, NE"],
    ["Warrington, WA"],
    ["Canterbury, CT"],
    ["Derby, DE"],
    ["Remote - PT"],
  ])("leaves the UK-compatible %j unknown rather than non-UK", (text) => {
    expect(classifyLocation(text).scope).toBe("unknown");
  });

  it.each([
    ["Remote", ["GB"], "uk", []],
    ["N/A", ["United Kingdom"], "uk", []],
    ["", ["London", "London, United Kingdom"], "uk", ["London"]],
    ["London", ["US"], "uk", ["London"]],
    ["Remote", ["US"], "non_uk", []],
    ["Remote", ["DE"], "non_uk", []],
    ["Berlin", ["GB"], "non_uk", []],
    ["Remote", ["Cambridge, MA"], "non_uk", []],
    ["Remote", ["EMEA"], "remote_uk_eligible", []],
    ["Remote", ["PT"], "non_uk", []],
    ["Remote", ["gb"], "uk", []],
    ["N/A", ["DE", "London"], "uk", ["London"]],
    ["", [], "unknown", []],
    ["N/A", ["European Union"], "unknown", []],
  ])("classifies %j with hints %j as %s", (text, hints, scope, places) => {
    expect(classifyLocation(text, hints)).toEqual({ scope, places });
  });

  it("matches whole words only", () => {
    expect(classifyLocation("Cambridgeshire")).toEqual({
      scope: "unknown",
      places: [],
    });
  });
});

import { describe, expect, it } from "vitest";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";

const NO_KNOWN_NAMES = { knownNames: [] };

describe("redactContactDetails", () => {
  it.each([
    ["an email address", "Email me at jane.doe+jobs@example.co.uk please."],
    ["an email address in capitals", "Email JANE.DOE@EXAMPLE.COM please."],
  ])("removes %s", (_label, text) => {
    const result = redactContactDetails(text, NO_KNOWN_NAMES);

    expect(result).not.toContain("@");
    expect(result).not.toMatch(/jane/i);
    expect(result).not.toMatch(/example/i);
    expect(result).toMatch(/please\./);
  });

  it.each([
    ["a UK mobile number", "Call 07700 900123 today."],
    ["a UK mobile number without spaces", "Call 07700900123 today."],
    ["a UK mobile number in international form", "Call +44 7700 900123 today."],
    ["a UK landline with a trunk prefix", "Call +44 (0)20 7946 0958 today."],
    ["a UK landline", "Call 020 7946 0958 today."],
    ["a US number", "Call +1 (415) 555-0132 today."],
    ["a French number", "Call +33 1 23 45 67 89 today."],
    ["a number with dots", "Call 415.555.0132 today."],
    ["a UK landline with a bracketed area code", "Call (020) 7946 0958 today."],
    ["a UK landline with a long area code", "Call (0161) 496 0000 today."],
    ["a UK number with the 00 prefix", "Call 0044 20 7946 0958 today."],
    [
      "a UK number with the country code and no plus",
      "Call 447700900123 today.",
    ],
    ["a US number with a leading 1", "Call 1 415 555 0132 today."],
  ])("removes %s", (_label, text) => {
    const result = redactContactDetails(text, NO_KNOWN_NAMES);

    expect(result).not.toMatch(/\d/);
    expect(result).toContain("Call");
    expect(result).toContain("today.");
  });

  it.each([
    ["an https URL", "Profile: https://linkedin.com/in/janedoe", "linkedin"],
    ["a www address", "Site: www.janedoe.dev", "janedoe"],
    ["a bare domain with a path", "Code: github.com/janedoe", "janedoe"],
    ["a social handle", "Follow @janedoe for more", "janedoe"],
    ["a URL with a query string", "See http://example.org/cv?id=42", "example"],
    ["a mixed-case social domain", "Find LinkedIn.com/in/jane", "LinkedIn"],
    ["a mixed-case code host", "Code: Github.com/jane", "Github"],
    ["a bare domain with no path", "Visit Example.com", "Example"],
    ["a bare personal domain", "Portfolio: janedoe.dev", "janedoe"],
    ["a domain with an uncommon ending", "cv: janedoe.xyz/cv", "janedoe"],
    ["a short link", "Apply via bit.ly/abc", "bit.ly"],
  ])("removes %s", (_label, text, leaked) => {
    const result = redactContactDetails(text, NO_KNOWN_NAMES);

    expect(result).not.toContain(leaked);
  });

  it("removes known names as whole words, ignoring case", () => {
    const result = redactContactDetails(
      "Jane Doe is a developer. JANE built Samsung apps. janedoe wrote this.",
      { knownNames: ["Jane Doe", "Jane", "janedoe"] },
    );

    expect(result).not.toMatch(/jane/i);
    expect(result).not.toMatch(/\bdoe\b/i);
    expect(result).toContain("is a developer.");
    expect(result).toContain("Samsung apps.");
  });

  it("keeps words that only contain a known name", () => {
    const result = redactContactDetails("Sam works at Samsung on Sampling.", {
      knownNames: ["Sam"],
    });

    expect(result).not.toMatch(/\bSam\b/);
    expect(result).toContain("Samsung");
    expect(result).toContain("Sampling");
  });

  it("treats a known name as plain text, not a pattern", () => {
    const result = redactContactDetails("Reach me as j.doe (or any name).", {
      knownNames: [".*", "j.doe"],
    });

    expect(result).not.toContain("j.doe");
    expect(result).toContain("or any name");
  });

  it.each([
    ["a dotted handle", "Follow @jane.doe for more"],
    ["a hyphenated handle", "Follow @jane-doe for more"],
  ])("removes %s without leaving part of it behind", (_label, text) => {
    const result = redactContactDetails(text, NO_KNOWN_NAMES);

    expect(result).not.toMatch(/jane|doe/i);
    expect(result).toContain("for more");
  });

  it("leaves ordinary skills, technology names, versions, years, amounts and scoped packages untouched", () => {
    const text =
      "Built C++ and C# services with Node.js, Node.js/Express, Next.js, Vue.js, Nuxt.js, Express.js, Three.js, D3.js, Chart.js, Socket.io and ASP.NET, e.g. Go, using @angular/core and @types/node from 2019 2020 2021 and 2019-2022, 5 years in total, paid £50,000-£60,000, handling 1,250,000 requests a day on AWS S3 with Python 3.12.";

    expect(redactContactDetails(text, NO_KNOWN_NAMES)).toBe(text);
  });

  it("returns text with nothing to remove unchanged", () => {
    expect(redactContactDetails("", NO_KNOWN_NAMES)).toBe("");
    expect(redactContactDetails("TypeScript", { knownNames: [] })).toBe(
      "TypeScript",
    );
  });
});

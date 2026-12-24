import { describe, expect, it } from "vitest";
import { isTechJobTitle } from "@/lib/domain/tech-job-title";

describe("isTechJobTitle", () => {
  it.each([
    "Senior Software Engineer",
    "Front-End Developer",
    "ML Ops Engineer",
    "Head of AI",
    "Product Manager, Payments",
    "UX Researcher",
    "IT Support Analyst",
    "Data Entry Clerk",
    "ＳＯＦＴＷＡＲＥ ＥＮＧＩＮＥＥＲ",
    "Technical Programme Manager",
    "Head of Product",
    "VP Product",
    "Chief Technology Officer",
    "Head of IT",
    "CISO",
    "Technical Writer",
    "Scrum Master",
    "Dev Ops Lead",
  ])("keeps %j", (title) => {
    expect(isTechJobTitle(title)).toBe(true);
  });

  it.each([
    "Business Development Manager",
    "Account Executive",
    "Legal Counsel",
    "Financial Controller",
    "Thai Chef",
    "Office Manager",
    "Talent Partner",
    "Build Lead",
    "Mail Room Assistant",
    "",
  ])("drops %j", (title) => {
    expect(isTechJobTitle(title)).toBe(false);
  });
});

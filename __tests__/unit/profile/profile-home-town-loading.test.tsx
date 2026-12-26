import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ProfileEditor from "@/components/profile/ProfileEditor";

vi.mock("@/components/profile/home-town-options", () => ({
  loadHomeTownOptions: () => new Promise(() => undefined),
}));

const storedProfile = {
  summary: "Frontend engineer",
  targetRoles: ["Frontend Engineer"],
  minimumPay: { amount: 50000, currency: "GBP", period: "year" },
  homeTownKey: "reading",
  homeTown: { key: "reading", name: "Reading", county: "Berkshire" },
  maxDistanceMiles: 50,
  willingToRelocate: false,
  workModes: ["remote"],
  experiences: [],
  projects: [],
  extraSkills: [],
  experience: { totalMonths: 0, totalYears: 0, band: "entry", roleYears: [] },
  version: 2,
  onboardedAt: null,
};

function profileResponse() {
  return Response.json({
    data: { profile: storedProfile, searchRunIds: [] },
    meta: { requestId: "request-1" },
  });
}

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps the saved home town when the place list has not loaded yet", async () => {
  fetchMock
    .mockResolvedValueOnce(profileResponse())
    .mockResolvedValueOnce(profileResponse());
  render(<ProfileEditor />);

  fireEvent.click(await screen.findByRole("button", { name: "Save profile" }));

  await screen.findByText("Profile saved");
  const [, init] = fetchMock.mock.calls[1];
  expect(JSON.parse(String(init?.body)).homeTownKey).toBe("reading");
});

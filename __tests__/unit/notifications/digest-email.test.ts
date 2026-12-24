// @vitest-environment node
import { describe, expect, it } from "vitest";
import { digestEmail } from "@/lib/notifications/digest-email";

const LINKS = {
  searchUrl: "https://buzzscout.example/searches/search-1",
  settingsUrl: "https://buzzscout.example/settings",
  unsubscribeUrl: "https://buzzscout.example/api/unsubscribe?token=tok-1",
};

describe("digest email", () => {
  it("lists the search name, new job titles and employers with links to BuzzScout", () => {
    expect(
      digestEmail({
        searchName: "Backend roles",
        jobs: [
          {
            title: "Backend Engineer",
            employerName: "Acme",
            url: "https://buzzscout.example/jobs/job-1",
          },
          {
            title: "Platform Engineer",
            employerName: "Globex",
            url: "https://buzzscout.example/jobs/job-2",
          },
        ],
        ...LINKS,
      }),
    ).toMatchSnapshot();
  });

  it("escapes job text in the HTML part", () => {
    const email = digestEmail({
      searchName: "<b>Search</b>",
      jobs: [
        {
          title: '<img src=x onerror="alert(1)">',
          employerName: "A & B",
          url: "https://buzzscout.example/jobs/job-1",
        },
      ],
      ...LINKS,
    });

    expect(email.html).not.toContain("<img");
    expect(email.html).not.toContain("<b>Search</b>");
    expect(email.html).toContain(
      "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;",
    );
    expect(email.html).toContain("A &amp; B");
  });

  it("names one new role in the singular", () => {
    const email = digestEmail({
      searchName: "Backend roles",
      jobs: [
        {
          title: "Backend Engineer",
          employerName: "Acme",
          url: "https://buzzscout.example/jobs/job-1",
        },
      ],
      ...LINKS,
    });

    expect(email.subject).toBe("1 new role for Backend roles");
  });
});

import type { Job } from "@/db/job-schema";

const PROVIDER_APPLY_HOSTS: Record<Job["externalSource"], readonly string[]> = {
  greenhouse: [
    "boards.greenhouse.io",
    "job-boards.greenhouse.io",
    "boards.eu.greenhouse.io",
    "job-boards.eu.greenhouse.io",
  ],
  lever: ["jobs.lever.co", "jobs.eu.lever.co"],
  ashby: ["jobs.ashbyhq.com"],
};

export function approvedApplyUrl(
  applyUrl: string,
  source: Job["externalSource"],
  employerWebsite: string | null,
): string | undefined {
  const url = URL.parse(applyUrl);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  ) {
    return;
  }

  const employerUrl = employerWebsite ? URL.parse(employerWebsite) : null;
  const isEmployerHost =
    employerUrl?.protocol === "https:" && employerUrl.hostname === url.hostname;
  if (PROVIDER_APPLY_HOSTS[source].includes(url.hostname) || isEmployerHost) {
    return url.href;
  }
}

export type DigestEmailJob = {
  title: string;
  employerName: string;
  url: string;
};

export type DigestEmailInput = {
  searchName: string;
  jobs: DigestEmailJob[];
  searchUrl: string;
  settingsUrl: string;
  unsubscribeUrl: string;
};

export type DigestEmailContent = {
  subject: string;
  text: string;
  html: string;
};

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

function roleCount(count: number): string {
  return count === 1 ? "1 new role" : `${count} new roles`;
}

function textBody(input: DigestEmailInput, heading: string): string {
  const lines = [heading, ""];
  for (const job of input.jobs) {
    lines.push(`${job.title} at ${job.employerName}`, job.url, "");
  }
  lines.push(
    `See this search on BuzzScout: ${input.searchUrl}`,
    "",
    "You get this email because you turned on email alerts for this search.",
    `Stop emails for this search: ${input.unsubscribeUrl}`,
    `Manage email settings: ${input.settingsUrl}`,
  );
  return lines.join("\n");
}

function htmlJob(job: DigestEmailJob): string {
  return `<li><a href="${escapeHtml(job.url)}">${escapeHtml(job.title)}</a> at ${escapeHtml(job.employerName)}</li>`;
}

function htmlBody(input: DigestEmailInput, heading: string): string {
  const items: string[] = [];
  for (const job of input.jobs) items.push(htmlJob(job));
  return [
    '<!doctype html><html lang="en"><body>',
    `<h1>${escapeHtml(heading)}</h1>`,
    `<ul>${items.join("")}</ul>`,
    `<p><a href="${escapeHtml(input.searchUrl)}">See this search on BuzzScout</a></p>`,
    "<p>You get this email because you turned on email alerts for this search.</p>",
    `<p><a href="${escapeHtml(input.unsubscribeUrl)}">Stop emails for this search</a> · <a href="${escapeHtml(input.settingsUrl)}">Manage email settings</a></p>`,
    "</body></html>",
  ].join("");
}

export function digestEmail(input: DigestEmailInput): DigestEmailContent {
  const subject = `${roleCount(input.jobs.length)} for ${input.searchName}`;
  const heading = `${roleCount(input.jobs.length)} for your search “${input.searchName}”`;
  return {
    subject,
    text: textBody(input, heading),
    html: htmlBody(input, heading),
  };
}

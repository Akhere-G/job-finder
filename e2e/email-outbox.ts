import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const EMAIL_OUTBOX_PATH = join(tmpdir(), "buzzscout-e2e-emails.jsonl");

export type SentEmail = {
  from: string;
  to: string[];
  subject: string;
  text: string;
};

export function emailsSentTo(address: string): SentEmail[] {
  if (!existsSync(EMAIL_OUTBOX_PATH)) return [];
  const emails: SentEmail[] = [];
  for (const line of readFileSync(EMAIL_OUTBOX_PATH, "utf8").split("\n")) {
    if (!line) continue;
    const email: SentEmail = JSON.parse(line);
    if (email.to.includes(address)) emails.push(email);
  }
  return emails;
}

export function linkIn(email: SentEmail): string {
  const link = email.text.match(/https?:\/\/\S+/);
  if (!link) throw new Error("The email contains no link.");
  return link[0];
}

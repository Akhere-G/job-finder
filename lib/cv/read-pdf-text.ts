import "server-only";
import { Worker } from "node:worker_threads";
import {
  CV_PARSE_TIMEOUT_MS,
  MAX_CV_PARSE_HEAP_MB,
  MAX_PDF_PAGES,
} from "./cv-limits";

export type PdfText =
  { ok: true; text: string } | { ok: false; code: "encrypted" | "unreadable" };

const UNREADABLE: PdfText = { ok: false, code: "unreadable" };

export function readPdfText(bytes: Uint8Array): Promise<PdfText> {
  return new Promise((resolve) => {
    const worker = new Worker(
      new URL("./pdf-text-worker.ts", import.meta.url),
      {
        workerData: { bytes, maxPages: MAX_PDF_PAGES },
        resourceLimits: { maxOldGenerationSizeMb: MAX_CV_PARSE_HEAP_MB },
        stdout: true,
        stderr: true,
      },
    );
    let settled = false;
    const finish = (result: PdfText) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
      void worker.terminate();
    };
    const timer = setTimeout(() => finish(UNREADABLE), CV_PARSE_TIMEOUT_MS);

    worker.once("message", (result: PdfText) => finish(result));
    worker.once("error", () => finish(UNREADABLE));
    worker.once("exit", () => finish(UNREADABLE));
  });
}

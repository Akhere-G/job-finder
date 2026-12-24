import { parentPort, workerData } from "node:worker_threads";
import { extractText, getDocumentProxy } from "unpdf";

type PdfWorkerInput = { bytes: Uint8Array; maxPages: number };
type PdfWorkerOutput =
  { ok: true; text: string } | { ok: false; code: "encrypted" | "unreadable" };

const PDF_PASSWORD_ERROR = "PasswordException";
const PDF_ERRORS_ONLY = 0;

async function readPdf({
  bytes,
  maxPages,
}: PdfWorkerInput): Promise<PdfWorkerOutput> {
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes, { verbosity: PDF_ERRORS_ONLY });
  } catch (error) {
    const encrypted =
      error instanceof Error && error.name === PDF_PASSWORD_ERROR;
    return { ok: false, code: encrypted ? "encrypted" : "unreadable" };
  }

  try {
    if (pdf.numPages > maxPages) return { ok: false, code: "unreadable" };
    const { text } = await extractText(pdf, { mergePages: true });
    return { ok: true, text };
  } catch {
    return { ok: false, code: "unreadable" };
  } finally {
    await pdf.loadingTask.destroy();
  }
}

const input: PdfWorkerInput = workerData;
void readPdf(input).then((output) => parentPort?.postMessage(output));

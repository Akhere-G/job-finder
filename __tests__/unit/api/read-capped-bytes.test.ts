// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readCappedBytes } from "@/lib/api/read-capped-bytes";

const CHUNK_BYTES = 4;
const CAP_BYTES = 10;
const REQUEST_URL = "https://buzzscout.example/api/cv-imports";

type StreamingRequestInit = RequestInit & { duplex: "half" };

type ChunkedBody = {
  request: Request;
  pulls: () => number;
  cancelled: () => boolean;
};

function chunkedRequest(chunkCount: number): ChunkedBody {
  let pulled = 0;
  let wasCancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled === chunkCount) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(CHUNK_BYTES).fill(pulled + 1));
      pulled += 1;
    },
    cancel() {
      wasCancelled = true;
    },
  });
  const init: StreamingRequestInit = { method: "POST", body, duplex: "half" };
  const request = new Request(REQUEST_URL, init);
  return { request, pulls: () => pulled, cancelled: () => wasCancelled };
}

describe("readCappedBytes", () => {
  it("joins every chunk of a body within the cap", async () => {
    const { request } = chunkedRequest(2);

    const bytes = await readCappedBytes(request, CAP_BYTES);

    expect(bytes).toEqual(new Uint8Array([1, 1, 1, 1, 2, 2, 2, 2]));
  });

  it("accepts a body of exactly the cap", async () => {
    const request = new Request(REQUEST_URL, {
      method: "POST",
      body: new Uint8Array(CAP_BYTES).fill(7),
    });

    await expect(readCappedBytes(request, CAP_BYTES)).resolves.toEqual(
      new Uint8Array(CAP_BYTES).fill(7),
    );
  });

  it("returns empty bytes for a request with no body", async () => {
    const request = new Request(REQUEST_URL, { method: "POST" });

    await expect(readCappedBytes(request, CAP_BYTES)).resolves.toEqual(
      new Uint8Array(),
    );
  });

  it("stops reading and cancels the stream once the cap is passed", async () => {
    const body = chunkedRequest(100);

    await expect(readCappedBytes(body.request, CAP_BYTES)).resolves.toBeNull();

    expect(body.cancelled()).toBe(true);
    expect(body.pulls()).toBeLessThan(10);
  });
});

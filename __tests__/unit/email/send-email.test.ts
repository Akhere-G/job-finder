// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abortableNeverResolvingFetch } from "../ats/provider-test-helpers";
import { createEmailSender, EmailSendError } from "@/lib/email/send-email";

const RESEND_EMAILS_URL = "https://api.resend.com/emails";
const ATTEMPT_TIMEOUT_MS = 10_000;
const JUST_BEFORE_TIMEOUT_MS = ATTEMPT_TIMEOUT_MS - 1;

const API_KEY = "re_fake_key_9d2f71c4";
const FROM = "BuzzScout <hello@buzzscout.example>";
const RECIPIENT = "jordan.fakeperson.4417@mailbox.example";
const RESPONSE_BODY = "provider-detail-zk83-do-not-leak";

const MESSAGE = {
  to: RECIPIENT,
  subject: "Reset your password",
  text: "Use this link: https://buzzscout.example/reset?token=abc",
};

const fetchMock = vi.fn<typeof fetch>();
const consoleSpies = [
  vi.spyOn(console, "log"),
  vi.spyOn(console, "info"),
  vi.spyOn(console, "warn"),
  vi.spyOn(console, "error"),
];

function resendResponse(status: number, body = "{}"): Response {
  return new Response(body, { status });
}

function sendMessage(): Promise<void> {
  return createEmailSender({ apiKey: API_KEY, from: FROM }).send(MESSAGE);
}

function requestInitOfCall(callIndex: number): RequestInit {
  const init = fetchMock.mock.calls[callIndex][1];
  if (!init) throw new Error(`fetch call ${callIndex} had no request options`);
  return init;
}

async function failureOf(sending: Promise<void>): Promise<EmailSendError> {
  const outcome = sending.then(
    () => undefined,
    (error: unknown) => error,
  );
  await vi.advanceTimersByTimeAsync(ATTEMPT_TIMEOUT_MS * 2);
  const error = await outcome;
  if (!(error instanceof EmailSendError)) {
    throw new Error(`Expected an EmailSendError but got ${String(error)}`);
  }
  return error;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  for (const spy of consoleSpies) spy.mockClear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("email sender", () => {
  it("posts the message to Resend with the key and resolves on success", async () => {
    fetchMock.mockResolvedValueOnce(resendResponse(200));

    await expect(sendMessage()).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(RESEND_EMAILS_URL);
    const init = requestInitOfCall(0);
    const headers = new Headers(init.headers);
    expect(init.method).toBe("POST");
    expect(headers.get("authorization")).toBe(`Bearer ${API_KEY}`);
    expect(headers.get("content-type")).toBe("application/json");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init.body))).toEqual({
      from: FROM,
      to: [RECIPIENT],
      subject: MESSAGE.subject,
      text: MESSAGE.text,
    });
  });

  it("retries once after a 5xx and resolves when the retry succeeds", async () => {
    fetchMock
      .mockResolvedValueOnce(resendResponse(503))
      .mockResolvedValueOnce(resendResponse(200));

    await expect(sendMessage()).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("aborts an attempt after 10 seconds and resolves when the retry succeeds", async () => {
    fetchMock
      .mockImplementationOnce(abortableNeverResolvingFetch)
      .mockResolvedValueOnce(resendResponse(200));

    const sending = sendMessage();
    await vi.advanceTimersByTimeAsync(JUST_BEFORE_TIMEOUT_MS);
    const firstSignal = requestInitOfCall(0).signal;
    expect(firstSignal?.aborted).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    await expect(sending).resolves.toBeUndefined();
    expect(firstSignal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry a 4xx", async () => {
    fetchMock.mockImplementation(async () =>
      resendResponse(422, RESPONSE_BODY),
    );

    await failureOf(sendMessage());

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not retry a network error that is not a timeout", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    await failureOf(sendMessage());

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails with the status after a 5xx on the retry", async () => {
    fetchMock.mockImplementation(async () =>
      resendResponse(502, RESPONSE_BODY),
    );

    const error = await failureOf(sendMessage());

    expect(error.message).toContain("502");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("fails clearly when the retry also times out", async () => {
    fetchMock.mockImplementation(abortableNeverResolvingFetch);

    const error = await failureOf(sendMessage());

    expect(error.message).toMatch(/timeout|timed out/i);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reports the status of a 4xx in the error", async () => {
    fetchMock.mockImplementation(async () =>
      resendResponse(422, RESPONSE_BODY),
    );

    const error = await failureOf(sendMessage());

    expect(error.message).toContain("422");
  });

  describe.each([
    [
      "a 4xx",
      () =>
        fetchMock.mockImplementation(async () =>
          resendResponse(401, RESPONSE_BODY),
        ),
    ],
    [
      "repeated 5xx",
      () =>
        fetchMock.mockImplementation(async () =>
          resendResponse(500, RESPONSE_BODY),
        ),
    ],
    [
      "repeated timeouts",
      () => fetchMock.mockImplementation(abortableNeverResolvingFetch),
    ],
    [
      "a network error",
      () => fetchMock.mockRejectedValue(new TypeError("fetch failed")),
    ],
  ])("after %s", (_name, arrange) => {
    it("keeps the address, key and response body out of the error and the console", async () => {
      arrange();

      const error = await failureOf(sendMessage());

      const { message } = error;
      expect(message).not.toContain(RECIPIENT);
      expect(message).not.toContain(API_KEY);
      expect(message).not.toContain(RESPONSE_BODY);
      for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    });
  });

  it("writes nothing to the console when sending succeeds", async () => {
    fetchMock.mockResolvedValueOnce(resendResponse(200));

    await sendMessage();

    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("keyed email delivery", () => {
  const IDEMPOTENCY_KEY = "digest/7b2e1d7f-4a1b-4e4f-8b66-9e4c1e2d8b02";
  const PROVIDER_ID = "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794";
  const KEYED_MESSAGE = {
    ...MESSAGE,
    html: "<p>New roles</p>",
    headers: { "List-Unsubscribe": "<https://buzzscout.example/u>" },
    idempotencyKey: IDEMPOTENCY_KEY,
  };

  function deliverMessage() {
    return createEmailSender({ apiKey: API_KEY, from: FROM }).deliver(
      KEYED_MESSAGE,
    );
  }

  it("sends the idempotency key, html and headers and returns the provider id", async () => {
    fetchMock.mockResolvedValueOnce(
      resendResponse(200, JSON.stringify({ id: PROVIDER_ID })),
    );

    await expect(deliverMessage()).resolves.toEqual({
      providerMessageId: PROVIDER_ID,
    });

    const init = requestInitOfCall(0);
    expect(new Headers(init.headers).get("idempotency-key")).toBe(
      IDEMPOTENCY_KEY,
    );
    expect(JSON.parse(String(init.body))).toEqual({
      from: FROM,
      to: [RECIPIENT],
      subject: MESSAGE.subject,
      text: MESSAGE.text,
      html: KEYED_MESSAGE.html,
      headers: KEYED_MESSAGE.headers,
    });
  });

  it("reuses the same key when retrying after a timeout", async () => {
    fetchMock
      .mockImplementationOnce(abortableNeverResolvingFetch)
      .mockResolvedValueOnce(
        resendResponse(200, JSON.stringify({ id: PROVIDER_ID })),
      );

    const delivering = deliverMessage();
    await vi.advanceTimersByTimeAsync(ATTEMPT_TIMEOUT_MS);

    await expect(delivering).resolves.toEqual({
      providerMessageId: PROVIDER_ID,
    });
    expect(
      new Headers(requestInitOfCall(0).headers).get("idempotency-key"),
    ).toBe(IDEMPOTENCY_KEY);
    expect(
      new Headers(requestInitOfCall(1).headers).get("idempotency-key"),
    ).toBe(IDEMPOTENCY_KEY);
  });

  it.each([
    [
      "http_409",
      () => fetchMock.mockImplementation(async () => resendResponse(409)),
    ],
    [
      "timeout",
      () => fetchMock.mockImplementation(abortableNeverResolvingFetch),
    ],
    [
      "network",
      () => fetchMock.mockRejectedValue(new TypeError("fetch failed")),
    ],
  ])("fails with the sanitised code %s", async (code, arrange) => {
    arrange();

    const failing = deliverMessage().then(
      () => undefined,
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(ATTEMPT_TIMEOUT_MS * 2);

    expect(await failing).toMatchObject({ name: "EmailSendError", code });
  });
});

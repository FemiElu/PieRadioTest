import { recordDataTiming } from "./diagnostics";

export const READ_TIMEOUT_MS = 12_000;

export class ReadTimeoutError extends Error {
  constructor() {
    super("Taking longer than expected. Check your connection and try again.");
    this.name = "ReadTimeoutError";
  }
}

export function abortError() {
  const error = new Error("Request cancelled");
  error.name = "AbortError";
  return error;
}

// The deadline includes SDK session/token preflight, not only native fetch.
export function withDeadline<T>(
  operation: string,
  run: (signal: AbortSignal) => PromiseLike<T>,
  options: {
    timeoutMs?: number;
    signal?: AbortSignal;
    stage?: "session" | "profile" | "content" | "transport" | "cache";
  } = {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const controller = new AbortController();
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (failed: boolean, error?: unknown, value?: T) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      options.signal?.removeEventListener("abort", cancel);
      recordDataTiming(
        options.stage ?? "content",
        operation,
        started,
        failed ? (error instanceof Error ? error.name : "error") : "success",
      );
      if (failed) reject(error);
      else resolve(value as T);
    };
    const cancel = () => {
      finish(true, abortError());
      controller.abort();
    };
    if (options.signal?.aborted) {
      cancel();
      return;
    }
    options.signal?.addEventListener("abort", cancel);
    timer = setTimeout(() => {
      finish(true, new ReadTimeoutError());
      controller.abort();
    }, options.timeoutMs ?? READ_TIMEOUT_MS);
    Promise.resolve()
      .then(() => run(controller.signal))
      .then(
        (value) => finish(false, undefined, value),
        (error) => finish(true, error),
      );
  });
}

export class ContentReadError extends Error {
  constructor(
    subject: string,
    public readonly retryable: boolean,
  ) {
    super(`Unable to load ${subject}. Check your connection and try again.`);
    this.name = "ContentReadError";
  }
}

export function unwrapRead<T>(
  result: {
    data: T | null;
    error: { message: string } | null;
    status?: number;
  },
  subject: string,
): T {
  if (result.error)
    throw new ContentReadError(
      subject,
      result.status === 0 || (result.status ?? 0) >= 500,
    );
  return result.data as T;
}

export function readPublic<T>(
  operation: string,
  run: (signal: AbortSignal) => PromiseLike<T>,
  signal?: AbortSignal,
) {
  return withDeadline(
    operation,
    async (requestSignal) => {
      try {
        return await run(requestSignal);
      } catch (error) {
        if (
          !requestSignal.aborted &&
          (error instanceof TypeError ||
            (error instanceof ContentReadError && error.retryable))
        ) {
          return await run(requestSignal); // One transient retry within the same total deadline.
        }
        throw error;
      }
    },
    { signal },
  );
}

export const boundedFetch: typeof fetch = (input, init) => {
  let operation = "supabase";
  let isAuth = false;
  try {
    const pathname = new URL(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    ).pathname;
    if (pathname.startsWith("/auth/")) {
      operation = "auth";
      isAuth = true;
    }
    else if (pathname.startsWith("/rest/v1/schedules")) operation = "schedule";
    else if (pathname.startsWith("/rest/v1/news_articles")) operation = "news";
    else if (pathname.startsWith("/rest/v1/events")) operation = "events";
    else if (pathname.startsWith("/rest/v1/profiles")) operation = "profiles";
  } catch {
    /* Keep a fixed label when the request URL cannot be parsed. */
  }
  const request = typeof input === "object" && "method" in input ? input : undefined;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  // Keep existing upload/mutation behavior: this policy bounds reads and auth.
  if (method !== "GET" && method !== "HEAD" && !isAuth) return fetch(input, init);
  return withDeadline(
    operation,
    (signal) => fetch(input, { ...init, signal }),
    { signal: init?.signal ?? request?.signal ?? undefined, stage: "transport" },
  );
};

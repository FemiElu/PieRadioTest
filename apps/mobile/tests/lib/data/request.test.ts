import {
  readPublic,
  withDeadline,
  ReadTimeoutError,
  ContentReadError,
  boundedFetch,
} from "@/lib/data/request";

it("bounds SDK preflight and aborts its transport signal even when the operation never resolves", async () => {
  jest.useFakeTimers();
  try {
    let signal!: AbortSignal;
    const request = withDeadline("test", (s) => {
      signal = s;
      return new Promise(() => {});
    });
    const check = expect(request).rejects.toBeInstanceOf(ReadTimeoutError);
    await Promise.resolve();
    jest.advanceTimersByTime(12_000);
    await check;
    expect(signal.aborted).toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

it("does one transient retry but does not retry permission failures", async () => {
  const transient = jest
    .fn()
    .mockRejectedValueOnce(new ContentReadError("news", true))
    .mockResolvedValue("ok");
  await expect(readPublic("news", transient)).resolves.toBe("ok");
  expect(transient).toHaveBeenCalledTimes(2);
  const forbidden = jest
    .fn()
    .mockRejectedValue(new ContentReadError("news", false));
  await expect(readPublic("news", forbidden)).rejects.toThrow(
    "Unable to load news",
  );
  expect(forbidden).toHaveBeenCalledTimes(1);
});

it("cancels promptly and ignores a later completion", async () => {
  const controller = new AbortController();
  let complete!: (value: string) => void;
  const request = withDeadline(
    "test",
    () =>
      new Promise<string>((r) => {
        complete = r;
      }),
    { signal: controller.signal },
  );
  await Promise.resolve();
  controller.abort();
  await expect(request).rejects.toMatchObject({ name: "AbortError" });
  complete("late");
});

it("preserves a rejection even when a dependency rejects without an Error", async () => {
  await expect(withDeadline("test", () => Promise.reject(null))).rejects.toBeNull();
});

it("leaves storage upload transport and its caller cancellation unchanged", async () => {
  const original = global.fetch;
  const transport = jest.fn().mockResolvedValue({ ok: true });
  global.fetch = transport;
  const controller = new AbortController();
  const init = { method: "POST", signal: controller.signal, body: "audio fixture" };
  try {
    await boundedFetch("https://example.invalid/storage/v1/object/audio", init);
    expect(transport).toHaveBeenCalledWith("https://example.invalid/storage/v1/object/audio", init);
  } finally {
    global.fetch = original;
  }
});

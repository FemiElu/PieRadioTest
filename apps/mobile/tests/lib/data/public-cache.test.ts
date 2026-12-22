import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  loadPublicData,
  peekPublicData,
  invalidatePublicData,
  __resetPublicCacheForTests,
  __flushPublicCacheForTests,
} from "@/lib/data/public-cache";

const valid = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((x) => typeof x === "string");
const options = (
  load: (signal: AbortSignal) => Promise<string[]>,
  extra = {},
) => ({
  key: "news:all:1",
  operation: "news" as const,
  validate: valid,
  load,
  ...extra,
});
beforeEach(async () => {
  __resetPublicCacheForTests();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

it("deduplicates concurrent requests and reuses fresh content until explicit refresh", async () => {
  let complete!: (value: string[]) => void;
  const load = jest.fn(
    () =>
      new Promise<string[]>((r) => {
        complete = r;
      }),
  );
  const first = loadPublicData(options(load));
  const second = loadPublicData(options(load));
  await new Promise((r) => setTimeout(r, 0));
  expect(load).toHaveBeenCalledTimes(1);
  complete(["first"]);
  await Promise.all([first, second]);
  await loadPublicData(options(load));
  expect(load).toHaveBeenCalledTimes(1);
  load.mockImplementation(async () => ["updated"]);
  await loadPublicData(options(load, { force: true }));
  expect(peekPublicData("news:all:1", valid)?.value).toEqual(["updated"]);
});

it("restores persisted content after process-memory reset and keeps it available on a failed update", async () => {
  await loadPublicData(options(async () => ["saved"]));
  await __flushPublicCacheForTests();
  __resetPublicCacheForTests(false);
  const cached = jest.fn();
  await expect(
    loadPublicData(
      options(
        async () => {
          throw new Error("Offline");
        },
        { force: true, onCached: cached },
      ),
    ),
  ).rejects.toThrow("Offline");
  expect(cached.mock.calls[0][0].value).toEqual(["saved"]);
  expect(peekPublicData("news:all:1", valid)?.value).toEqual(["saved"]);
});

it("ignores corrupt or over-age cache entries and does not persist search-result entries", async () => {
  await AsyncStorage.setItem(
    "mobile.public-content.v1",
    JSON.stringify({
      version: 1,
      entries: {
        "news:all:1": {
          savedAt: Date.now(),
          value: { unexpected: true },
          persist: true,
        },
        "events:all": {
          savedAt: Date.now() - 25 * 60 * 60_000,
          value: ["expired"],
          persist: true,
        },
      },
    }),
  );
  const cached = jest.fn();
  await loadPublicData(options(async () => ["valid"], { onCached: cached }));
  expect(cached).not.toHaveBeenCalled();
  expect(peekPublicData("events:all", valid)).toBeNull();
  await loadPublicData(
    options(async () => ["transient"], {
      key: "news:private-search",
      persist: false,
    }),
  );
  await __flushPublicCacheForTests();
  const disk = JSON.parse(
    (await AsyncStorage.getItem("mobile.public-content.v1"))!,
  );
  expect(disk.entries["news:private-search"]).toBeUndefined();
});

it("continues to the network if native cache hydration never completes", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  const read = jest
    .spyOn(AsyncStorage, "getItem")
    .mockImplementationOnce(() => new Promise(() => {}));
  try {
    const load = jest.fn(async () => ["network"]);
    const result = loadPublicData(options(load));
    await jest.advanceTimersByTimeAsync(181);
    expect((await result).value).toEqual(["network"]);
  } finally {
    read.mockRestore();
    jest.useRealTimers();
  }
});

it("invalidates an in-flight read so its late result cannot replace a realtime update", async () => {
  let complete!: (value: string[]) => void;
  const old = loadPublicData(
    options(
      () =>
        new Promise<string[]>((r) => {
          complete = r;
        }),
    ),
  );
  const cancelled = expect(old).rejects.toMatchObject({ name: "AbortError" });
  await new Promise((r) => setTimeout(r, 0));
  invalidatePublicData("news:");
  await cancelled;
  await loadPublicData(options(async () => ["new"], { force: true }));
  complete(["old"]);
  await Promise.resolve();
  expect(peekPublicData("news:all:1", valid)?.value).toEqual(["new"]);
});

it("rejects keys for private account data", async () => {
  await expect(
    loadPublicData(
      options(async () => ["private"], { key: "account:profile" }),
    ),
  ).rejects.toThrow("Only public content");
});

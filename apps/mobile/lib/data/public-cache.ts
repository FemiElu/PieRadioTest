import AsyncStorage from "@react-native-async-storage/async-storage";
import { ContentReadError, readPublic, withDeadline } from "./request";
import { recordDataTiming } from "./diagnostics";

const STORAGE_KEY = "mobile.public-content.v1";
const MAX_AGE = 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 32;
const MAX_CHARACTERS = 400_000;
type Entry<T> = { value: T; savedAt: number; persist: boolean };
type Flight = { controller: AbortController; promise: Promise<Entry<unknown>> };
const memory = new Map<string, Entry<unknown>>();
const flights = new Map<string, Flight>();
let hydration: Promise<void> | undefined;
let writes = Promise.resolve();
let generation = 0;
const allowed = (key: string) =>
  /^(news|schedule|presenters|events):/.test(key);

function prune() {
  for (const [key, entry] of memory)
    if (Date.now() - entry.savedAt > MAX_AGE) memory.delete(key);
  while (memory.size > MAX_ENTRIES) {
    const oldest = [...memory].sort((a, b) => a[1].savedAt - b[1].savedAt)[0];
    memory.delete(oldest[0]);
  }
}

function persist() {
  const epoch = generation;
  writes = writes
    .then(async () => {
      if (epoch !== generation) return;
      prune();
      const items = [...memory]
        .filter(([, value]) => value.persist)
        .sort((a, b) => b[1].savedAt - a[1].savedAt);
      let json = JSON.stringify({
        version: 1,
        entries: Object.fromEntries(items),
      });
      while (json.length > MAX_CHARACTERS && items.length) {
        items.pop();
        json = JSON.stringify({
          version: 1,
          entries: Object.fromEntries(items),
        });
      }
      await withDeadline(
        "public-write",
        () => AsyncStorage.setItem(STORAGE_KEY, json),
        { timeoutMs: 1_000, stage: "cache" },
      );
    })
    .catch(() => undefined); // Cache persistence must never block reading content.
}

function hydrate() {
  if (hydration) return hydration;
  const epoch = generation;
  hydration = withDeadline(
    "public-hydrate",
    () => AsyncStorage.getItem(STORAGE_KEY),
    { timeoutMs: 180, stage: "cache" },
  )
    .then((raw) => {
      if (!raw || raw.length > MAX_CHARACTERS || epoch !== generation) return;
      const parsed = JSON.parse(raw);
      if (
        parsed.version !== 1 ||
        !parsed.entries ||
        typeof parsed.entries !== "object" ||
        Array.isArray(parsed.entries)
      )
        return;
      for (const [key, item] of Object.entries(parsed.entries)) {
        const value = item as Entry<unknown>;
        if (
          !allowed(key) ||
          !value ||
          typeof value.savedAt !== "number" ||
          !Number.isFinite(value.savedAt) ||
          value.savedAt > Date.now() + 60_000 ||
          Date.now() - value.savedAt > MAX_AGE
        )
          continue;
        if (!memory.has(key) || memory.get(key)!.savedAt < value.savedAt)
          memory.set(key, { ...value, persist: true });
      }
      prune();
    })
    .catch(() => undefined);
  return hydration;
}

export function peekPublicData<T>(
  key: string,
  validate: (value: unknown) => value is T,
  maxAge = MAX_AGE,
): Entry<T> | null {
  const cached = memory.get(key);
  if (
    !cached ||
    Date.now() - cached.savedAt > maxAge ||
    !validate(cached.value)
  )
    return null;
  return cached as Entry<T>;
}

export async function loadPublicData<T>({
  key,
  operation,
  load,
  validate,
  ttl = 5 * 60_000,
  maxAge = MAX_AGE,
  force = false,
  persist: durable = true,
  onCached,
}: {
  key: string;
  operation: "news" | "schedule" | "presenters" | "events";
  load: (signal: AbortSignal) => PromiseLike<T>;
  validate: (value: unknown) => value is T;
  ttl?: number;
  maxAge?: number;
  force?: boolean;
  persist?: boolean;
  onCached?: (entry: Entry<T>) => void;
}): Promise<Entry<T>> {
  if (!allowed(key)) throw new Error("Only public content may use this cache");
  const started = Date.now();
  await hydrate();
  const cached = peekPublicData(key, validate, maxAge);
  if (cached) {
    onCached?.(cached);
    recordDataTiming("cache", operation, started, "hit");
    if (!force && Date.now() - cached.savedAt < ttl) return cached;
  }
  const existing = flights.get(key);
  if (existing) return existing.promise as Promise<Entry<T>>;
  const controller = new AbortController();
  const flight = { controller } as Flight;
  const promise = readPublic(operation, load, controller.signal)
    .then((value) => {
      if (!validate(value)) throw new ContentReadError(operation, false);
      const entry = { value, savedAt: Date.now(), persist: durable };
      if (flights.get(key) === flight) {
        memory.set(key, entry);
        prune();
        persist();
      }
      return entry;
    })
    .finally(() => {
      if (flights.get(key) === flight) flights.delete(key);
    });
  flight.promise = promise;
  flights.set(key, flight);
  return promise;
}

export function invalidatePublicData(prefix: string) {
  generation++;
  for (const key of memory.keys())
    if (key.startsWith(prefix)) memory.delete(key);
  for (const [key, flight] of flights)
    if (key.startsWith(prefix)) {
      flights.delete(key);
      flight.controller.abort();
    }
  persist();
}

export function __resetPublicCacheForTests(clearDisk = true) {
  generation++;
  for (const flight of flights.values()) flight.controller.abort();
  flights.clear();
  memory.clear();
  hydration = undefined;
  writes = Promise.resolve();
  if (clearDisk) void AsyncStorage.removeItem?.(STORAGE_KEY);
}
export function __flushPublicCacheForTests() {
  return writes;
}

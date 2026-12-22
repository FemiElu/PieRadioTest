import { act, renderHook, waitFor } from "@testing-library/react-native";
import { usePublicResource } from "@/hooks/usePublicResource";
import { __resetPublicCacheForTests } from "@/lib/data/public-cache";

const valid = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((x) => typeof x === "string");
beforeEach(() => {
  __resetPublicCacheForTests();
});

it("keeps visible content on refresh failure and exposes retry", async () => {
  const load = jest
    .fn()
    .mockResolvedValueOnce(["presenter"])
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValue(["updated"]);
  const { result } = renderHook(() =>
    usePublicResource({
      key: "presenters:all",
      operation: "presenters",
      load,
      validate: valid,
    }),
  );
  await waitFor(() => expect(result.current.data).toEqual(["presenter"]));
  await act(async () => {
    await result.current.refresh();
  });
  expect(result.current.data).toEqual(["presenter"]);
  expect(result.current.error).toBe("Offline");
  await act(async () => {
    await result.current.refresh();
  });
  expect(result.current.data).toEqual(["updated"]);
  expect(result.current.error).toBeNull();
});

it("does not show a previous day response after switching dates", async () => {
  let complete!: (value: string[]) => void;
  const first = jest.fn(
    () =>
      new Promise<string[]>((r) => {
        complete = r;
      }),
  );
  const next = jest.fn(async () => ["tomorrow"]);
  const { result, rerender } = renderHook(
    ({ day }: { day: number }) =>
      usePublicResource({
        key: `schedule:${day}`,
        operation: "schedule",
        load: day === 1 ? first : next,
        validate: valid,
      }),
    { initialProps: { day: 1 } },
  );
  await waitFor(() => expect(first).toHaveBeenCalledTimes(1));
  rerender({ day: 2 });
  await waitFor(() => expect(result.current.data).toEqual(["tomorrow"]));
  await act(async () => {
    complete(["yesterday"]);
  });
  expect(result.current.data).toEqual(["tomorrow"]);
});

it("ends an unresolved initial read with a visible error rather than empty-success state", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  try {
    const { result } = renderHook(() =>
      usePublicResource({
        key: "events:all",
        operation: "events",
        load: () => new Promise<string[]>(() => {}),
        validate: valid,
      }),
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(12_200);
    });
    expect(result.current.loading).toBe(false);
    expect(result.current.data).toBeNull();
    expect(result.current.error).toContain("Taking longer");
  } finally {
    jest.useRealTimers();
  }
});

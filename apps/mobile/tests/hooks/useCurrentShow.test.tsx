import { act, renderHook, waitFor } from "@testing-library/react-native";
import { useCurrentShow } from "@/hooks/useCurrentShow";
import { __resetPublicCacheForTests } from "@/lib/data/public-cache";
const mockRead = jest.fn();
jest.mock("@/lib/supabase", () => {
  const query: any = {};
  for (const name of ["select", "lte", "gt", "order", "limit"]) query[name] = () => query;
  query.abortSignal = (...args: unknown[]) => mockRead(...args);
  return { supabase: { from: () => query } };
});

it("shares a current-show read and stops presenting an expired cached show as live", async () => {
  __resetPublicCacheForTests();
  const now = Date.now();
  mockRead.mockResolvedValue({ data: [{ id: "show", title: "Live show", description: null, start_time: new Date(now - 60_000).toISOString(), end_time: new Date(now + 60_000).toISOString(), is_live: true, image_url: null, presenter: null }], error: null });
  const first = renderHook(() => useCurrentShow());
  const second = renderHook(() => useCurrentShow());
  await waitFor(() => expect(first.result.current.currentShow?.id).toBe("show"));
  await waitFor(() => expect(second.result.current.loading).toBe(false));
  expect(mockRead).toHaveBeenCalledTimes(1);
  const clock = jest.spyOn(Date, "now").mockReturnValue(now + 61_000);
  try {
    act(() => first.rerender({}));
    expect(first.result.current.currentShow).toBeNull();
  } finally {
    clock.mockRestore();
    first.unmount();
    second.unmount();
  }
});

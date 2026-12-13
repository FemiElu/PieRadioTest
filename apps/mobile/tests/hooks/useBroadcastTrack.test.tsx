import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import { useBroadcastTrack } from "@/hooks/useBroadcastTrack";
import { parseStreamTitle, readStreamPreview, type StreamTrack } from "@/lib/radio-track";

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));

describe("radio track parsing", () => {
  it("preserves casing, artist punctuation and separators in the rest of the title", () => {
    expect(parseStreamTitle("Jay-Z, ANATII – One - Two")).toEqual({ artist: "Jay-Z, ANATII", title: "One - Two" });
  });

  it.each([null, "", "The Break Room", "Pie Radio - NON STOP MUSIC"])("treats %s as a non-song", value => {
    expect(parseStreamTitle(value)).toBeNull();
  });

  it("expires a preview based on when it was sampled", () => {
    const now = Date.now();
    const raw = { streamTitle: "Rema - Bout U", sampledAt: new Date(now - 15_000).toISOString() };
    expect(readStreamPreview(raw, now)).toEqual({
      track: { artist: "Rema", title: "Bout U" },
      expiresAt: now + 15_000,
    });
    expect(readStreamPreview(raw, now + 15_000)).toBeNull();
  });
});

describe("useBroadcastTrack", () => {
  const originalFetch = global.fetch;
  const originalAppState = AppState.currentState;

  beforeEach(() => { AppState.currentState = "active"; });
  afterEach(() => {
    AppState.currentState = originalAppState;
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it("starts polling after Listen Live and refreshes the title during playback", async () => {
    jest.useFakeTimers();
    const snapshot = (streamTitle: string) => ({
      ok: true,
      json: async () => ({ streamTitle, sampledAt: new Date().toISOString() }),
    } as Response);
    const fetchMock = jest.fn()
      .mockImplementationOnce(async () => snapshot("Rema - Bout U"))
      .mockImplementationOnce(async () => snapshot("Zlatan Ft Fola - Get Better"));
    global.fetch = fetchMock;

    const { result, rerender } = renderHook<StreamTrack | null, { listening: boolean }>(
      ({ listening }) => useBroadcastTrack(listening), {
      initialProps: { listening: false },
    });
    expect(result.current).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    await act(async () => { rerender({ listening: true }); });
    expect(result.current).toEqual({ artist: "Rema", title: "Bout U" });

    await act(async () => { jest.advanceTimersByTime(15_000); });
    expect(result.current).toEqual({ artist: "Zlatan Ft Fola", title: "Get Better" });

    rerender({ listening: false });
    expect(result.current).toBeNull();
  });

  it("cancels and ignores a pending request when playback stops", async () => {
    let resolvePreview!: (response: Response) => void;
    const fetchMock = jest.fn((_input: Parameters<typeof fetch>[0], _options?: RequestInit) =>
      new Promise<Response>(resolve => { resolvePreview = resolve; }),
    );
    global.fetch = fetchMock;

    const { result, rerender } = renderHook<StreamTrack | null, { listening: boolean }>(
      ({ listening }) => useBroadcastTrack(listening), {
      initialProps: { listening: true },
    });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const signal = fetchMock.mock.calls[0][1]?.signal;

    rerender({ listening: false });
    expect(signal?.aborted).toBe(true);
    await act(async () => {
      resolvePreview({
        ok: true,
        json: async () => ({ streamTitle: "Old Artist - Old Song", sampledAt: new Date().toISOString() }),
      } as Response);
    });

    expect(result.current).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

import { act, renderHook } from "@testing-library/react-native";
import { MobileAudioProvider, useMobileAudio } from "@/context/mobile-audio-context";

type Status =
  | { isLoaded: true; isPlaying: boolean; isBuffering: boolean; didJustFinish?: boolean; radioStreamTitle?: string }
  | { isLoaded: false; error: string };

type StatusListener = (status: Status) => void;
const mockSounds: { listener: StatusListener | null }[] = [];

jest.mock("expo-av", () => ({
  Audio: {
    setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
    Sound: class {
      listener: StatusListener | null = null;
      constructor() { mockSounds.push(this); }
      setOnPlaybackStatusUpdate(listener: StatusListener | null) { this.listener = listener; }
      async loadAsync() {
        this.listener?.({ isLoaded: true, isPlaying: false, isBuffering: false, radioStreamTitle: "Rema - Bout U" });
      }
      async playAsync() {
        this.listener?.({ isLoaded: true, isPlaying: true, isBuffering: false, radioStreamTitle: "Rema - Bout U" });
      }
      async unloadAsync() {}
    },
  },
  InterruptionModeIOS: { DoNotMix: 1 },
  InterruptionModeAndroid: { DoNotMix: 1 },
}));

function sendTitle(listener: StatusListener | null, title: string) {
  listener?.({ isLoaded: true, isPlaying: true, isBuffering: false, radioStreamTitle: title });
}

beforeEach(() => { mockSounds.length = 0; });
afterEach(() => { jest.useRealTimers(); });

it("shows the first live title, handles changes and blank status updates, and ignores the live player after switching to a clip", async () => {
  const { result } = renderHook(() => useMobileAudio(), { wrapper: MobileAudioProvider });
  expect(result.current.liveRequested).toBe(false);
  expect(result.current.currentTrack).toBeNull();

  await act(async () => { await result.current.togglePlay(); });
  expect(result.current.liveRequested).toBe(true);
  expect(result.current.currentTrack).toEqual({ title: "Bout U", artist: "Rema" });
  const liveListener = mockSounds[0].listener;

  act(() => sendTitle(liveListener, "Zlatan Ft Fola - Get Better"));
  expect(result.current.currentTrack).toEqual({ title: "Get Better", artist: "Zlatan Ft Fola" });
  act(() => sendTitle(liveListener, ""));
  expect(result.current.currentTrack).toEqual({ title: "Get Better", artist: "Zlatan Ft Fola" });

  await act(async () => { await result.current.playClip("https://example.com/clip.mp3", "Episode", "Presenter"); });
  act(() => sendTitle(liveListener, "Late Artist - Wrong Song"));
  expect(result.current.isLiveStream).toBe(false);
  expect(result.current.currentTrack).toEqual({ title: "Episode", artist: "Presenter" });

  await act(async () => { await result.current.switchToLive(); });
  expect(result.current.isLiveStream).toBe(true);
  expect(result.current.currentTrack).toEqual({ title: "Bout U", artist: "Rema" });
});

it("clears the title through a reconnect, then returns to idle when paused", async () => {
  jest.useFakeTimers();
  const { result } = renderHook(() => useMobileAudio(), { wrapper: MobileAudioProvider });
  await act(async () => { await result.current.togglePlay(); });
  const firstListener = mockSounds[0].listener;

  act(() => firstListener?.({ isLoaded: false, error: "Connection dropped" }));
  expect(result.current.liveRequested).toBe(true);
  expect(result.current.currentTrack).toBeNull();
  expect(result.current.isPlaying).toBe(false);

  await act(async () => { jest.advanceTimersByTime(2_000); });
  expect(mockSounds).toHaveLength(2);
  act(() => sendTitle(firstListener, "Late Artist - Wrong Song"));
  expect(result.current.currentTrack).toEqual({ title: "Bout U", artist: "Rema" });

  await act(async () => { await result.current.togglePlay(); });
  expect(result.current.liveRequested).toBe(false);
  expect(result.current.currentTrack).toBeNull();
});

it("keeps live playback active when Android is playing and filling the buffer", async () => {
  const { result } = renderHook(() => useMobileAudio(), { wrapper: MobileAudioProvider });
  await act(async () => { await result.current.togglePlay(); });

  act(() => mockSounds[0].listener?.({
    isLoaded: true,
    isPlaying: true,
    isBuffering: true,
    radioStreamTitle: "Zlatan Ft Fola - Get Better",
  }));

  expect(result.current.isPlaying).toBe(true);
  expect(result.current.currentTrack).toEqual({ title: "Get Better", artist: "Zlatan Ft Fola" });
});

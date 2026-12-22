import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { useAuthRefresh } from "@/hooks/useAuthRefresh";
const mockStart = jest.fn(async () => {}),
  mockStop = jest.fn(async () => {});
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      startAutoRefresh: () => mockStart(),
      stopAutoRefresh: () => mockStop(),
    },
  },
}));

it("starts refresh in the foreground, stops in background, and cleans up", async () => {
  const original = AppState.currentState;
  let change!: (state: AppStateStatus) => void;
  const remove = jest.fn();
  const listener = jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation((_event, callback) => {
      change = callback;
      return { remove };
    });
  AppState.currentState = "active";
  try {
    const { unmount } = renderHook(() => useAuthRefresh());
    await act(async () => {});
    expect(mockStart).toHaveBeenCalledTimes(1);
    await act(async () => {
      change("background");
    });
    expect(mockStop).toHaveBeenCalledTimes(1);
    await act(async () => {
      change("active");
    });
    expect(mockStart).toHaveBeenCalledTimes(2);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(mockStop).toHaveBeenCalledTimes(2);
  } finally {
    listener.mockRestore();
    AppState.currentState = original;
  }
});

import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";
import { useToday } from "@/hooks/useToday";

it("changes the home schedule day when a retained app resumes after midnight", () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 22, 23, 59));
  let change!: (state: AppStateStatus) => void;
  const remove = jest.fn();
  const listener = jest.spyOn(AppState, "addEventListener").mockImplementation((_event, callback) => {
    change = callback;
    return { remove };
  });
  try {
    const { result, unmount } = renderHook(() => useToday());
    expect(result.current.getDate()).toBe(22);
    jest.setSystemTime(new Date(2026, 11, 23, 8));
    act(() => change("active"));
    expect(result.current.getDate()).toBe(23);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  } finally {
    listener.mockRestore();
    jest.useRealTimers();
  }
});

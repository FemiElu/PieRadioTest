import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AuthProvider, useAuth } from "@/context/auth-context";

let mockCallback: (event: string, session: any) => unknown;
const mockGetSession = jest.fn();
const mockProfile = jest.fn();
const mockReplace = jest.fn();
jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
      onAuthStateChange: (callback: typeof mockCallback) => {
        mockCallback = callback;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
    },
    from: () => ({
      select: () => ({
        eq: (_key: string, id: string) => ({
          abortSignal: () => ({ single: () => mockProfile(id) }),
        }),
      }),
    }),
  },
}));
jest.mock("expo-router", () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
}));
jest.mock("expo-web-browser", () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock("expo-linking", () => ({
  addEventListener: () => ({ remove: jest.fn() }),
  getInitialURL: async () => null,
}));
jest.mock("expo-apple-authentication", () => ({}));
jest.mock("@/lib/auth/callback", () => ({ completeAuthCallback: jest.fn() }));

const session = (id: string) => ({
  user: { id },
  access_token: "local-fixture-only",
});
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <AuthProvider>{children}</AuthProvider>
);
const pending = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
  mockProfile.mockResolvedValue({
    data: { id: "a", role: "presenter" },
    error: null,
  });
});

it("returns from auth events while a profile read is pending and does not refetch on token refresh", async () => {
  const profile = pending<any>();
  mockProfile.mockReturnValue(profile.promise);
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.isSessionLoading).toBe(false));
  act(() => {
    expect(mockCallback("SIGNED_IN", session("a"))).toBeUndefined();
  });
  await waitFor(() => expect(mockProfile).toHaveBeenCalledTimes(1));
  expect(result.current.user?.id).toBe("a");
  expect(result.current.isProfileLoading).toBe(true);
  expect(result.current.isPresenter()).toBe(false);
  act(() => {
    expect(mockCallback("TOKEN_REFRESHED", session("a"))).toBeUndefined();
  });
  expect(mockProfile).toHaveBeenCalledTimes(1);
  await act(async () => {
    profile.resolve({ data: { id: "a", role: "presenter" }, error: null });
  });
  expect(result.current.isPresenter()).toBe(true);
  expect(result.current.isLoading).toBe(false);
});

it("ignores an old account profile after sign-out and an account switch", async () => {
  const old = pending<any>();
  const next = pending<any>();
  mockProfile.mockImplementation((id: string) =>
    id === "a" ? old.promise : next.promise,
  );
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.isSessionLoading).toBe(false));
  act(() => {
    mockCallback("SIGNED_IN", session("a"));
  });
  await waitFor(() => expect(mockProfile).toHaveBeenCalledWith("a"));
  act(() => {
    mockCallback("SIGNED_OUT", null);
  });
  expect(result.current.profile).toBeNull();
  act(() => {
    mockCallback("SIGNED_IN", session("b"));
  });
  await waitFor(() => expect(mockProfile).toHaveBeenCalledWith("b"));
  await act(async () => {
    old.resolve({ data: { id: "a", role: "admin" }, error: null });
  });
  expect(result.current.user?.id).toBe("b");
  expect(result.current.isAdmin()).toBe(false);
  await act(async () => {
    next.resolve({ data: { id: "b", role: "listener" }, error: null });
  });
  expect(result.current.profile?.id).toBe("b");
});

it("does not restore an old session over a newer sign-out event", async () => {
  const initial = pending<any>();
  mockGetSession.mockReturnValue(initial.promise);
  const { result } = renderHook(() => useAuth(), { wrapper });
  act(() => {
    mockCallback("SIGNED_OUT", null);
  });
  await act(async () => {
    initial.resolve({ data: { session: session("a") }, error: null });
  });
  expect(result.current.user).toBeNull();
  expect(mockProfile).not.toHaveBeenCalled();
});

it("keeps password-recovery routing synchronous", async () => {
  const { result } = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(result.current.isSessionLoading).toBe(false));
  act(() => {
    expect(mockCallback("PASSWORD_RECOVERY", session("a"))).toBeUndefined();
  });
  expect(mockReplace).toHaveBeenCalledWith("/auth/reset-password");
  await waitFor(() => expect(result.current.isProfileLoading).toBe(false));
});

it("ends session loading with a retryable state if restoration never resolves", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  mockGetSession.mockReturnValue(new Promise(() => {}));
  try {
    const { result } = renderHook(() => useAuth(), { wrapper });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(12_000);
    });
    expect(result.current.isSessionLoading).toBe(false);
    expect(result.current.sessionError).toContain("Unable to restore");
    mockGetSession.mockResolvedValue({ data: { session: null }, error: null });
    await act(async () => {
      await result.current.retrySession();
    });
    expect(result.current.sessionError).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { loadPublicData, peekPublicData } from "@/lib/data/public-cache";
import { useDataRenderTiming } from "./useDataRenderTiming";

export function usePublicResource<T>({
  key,
  operation,
  load,
  validate,
  ttl = 5 * 60_000,
  refreshMs = 5 * 60_000,
  persist = true,
}: {
  key: string;
  operation: "schedule" | "presenters" | "events";
  load: (signal: AbortSignal) => PromiseLike<T>;
  validate: (value: unknown) => value is T;
  ttl?: number;
  refreshMs?: number;
  persist?: boolean;
}) {
  const initial = () => {
    const cached = peekPublicData(key, validate);
    return {
      key,
      data: (cached?.value ?? null) as T | null,
      savedAt: cached?.savedAt ?? null,
      loading: !cached,
      refreshing: false,
      updating: false,
      error: null as string | null,
    };
  };
  const [state, setState] = useState(initial);
  const epoch = useRef(0);
  const mounted = useRef(false);
  const loader = useRef(load);
  loader.current = load;
  const validator = useRef(validate);
  validator.current = validate;
  const refresh = useCallback(
    async (manual = true) => {
      const fetch = loader.current;
      const valid = validator.current;
      const request = ++epoch.current;
      const current = () => mounted.current && epoch.current === request;
      setState((previous) => ({
        ...(previous.key === key
          ? previous
          : { key, data: null, savedAt: null, loading: true }),
        refreshing: manual,
        updating: true,
        error: null,
      }));
      try {
        const result = await loadPublicData({
          key,
          operation,
          load: fetch,
          validate: valid,
          ttl,
          force: manual,
          persist,
          onCached: (cached) => {
            if (current())
              setState((previous) => ({
                ...previous,
                data: cached.value,
                savedAt: cached.savedAt,
                loading: false,
              }));
          },
        });
        if (current())
          setState({
            key,
            data: result.value,
            savedAt: result.savedAt,
            loading: false,
            refreshing: false,
            updating: false,
            error: null,
          });
      } catch (error) {
        if (current())
          setState((previous) => ({
            ...previous,
            loading: false,
            refreshing: false,
            updating: false,
            error:
              error instanceof Error
                ? error.message
                : `Unable to load ${operation}. Please try again.`,
          }));
      }
    },
    [key, operation, ttl, persist],
  );

  useEffect(() => {
    mounted.current = true;
    void refresh(false);
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void refresh(false);
    }, refreshMs);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh(false);
    });
    return () => {
      mounted.current = false;
      epoch.current++;
      clearInterval(interval);
      subscription.remove();
    };
  }, [refresh, refreshMs]);
  const visible = state.key === key ? state : initial();
  useDataRenderTiming(
    operation,
    key,
    !visible.loading && visible.data !== null,
  );
  return { ...visible, refresh };
}

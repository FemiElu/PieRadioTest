import { useEffect, useRef } from "react";
import { recordDataTiming } from "@/lib/data/diagnostics";

export function useDataRenderTiming(
  operation: string,
  key: string,
  ready: boolean,
) {
  const timing = useRef({ key, started: Date.now(), recorded: false });
  if (timing.current.key !== key)
    timing.current = { key, started: Date.now(), recorded: false };
  useEffect(() => {
    if (ready && !timing.current.recorded) {
      timing.current.recorded = true;
      recordDataTiming(
        "render",
        operation,
        timing.current.started,
        "data-visible",
      );
    }
  }, [operation, key, ready]);
}

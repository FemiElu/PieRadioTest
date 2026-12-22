type Stage =
  | "session"
  | "profile"
  | "transport"
  | "content"
  | "cache"
  | "render";

// Opt-in diagnostic builds log fixed operation names and durations only.
// Never pass URLs, tokens, profile values, or user-entered search text here.
export function recordDataTiming(
  stage: Stage,
  operation: string,
  started: number,
  outcome: string,
) {
  if (process.env.EXPO_PUBLIC_STARTUP_DIAGNOSTICS !== "1") return;
  console.info("[mobile-data]", {
    stage,
    operation,
    elapsedMs: Date.now() - started,
    outcome,
  });
}

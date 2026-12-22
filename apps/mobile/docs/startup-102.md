# Mobile startup performance: 1.0.2

Testing candidates: Android version code 10 and iOS build 8. Submit to Google Play internal testing and TestFlight only. Public release requires device validation.

## What changed

The auth state listener previously awaited a profile read on the same Supabase client while the SDK held its session lock. Other public content requests waited for that lock, including during expired-session recovery. The listener now returns synchronously. Profile loading runs independently, with cancellation and guards against showing another account's response.

Foreground/background lifecycle controls token refresh. Session restoration, public reads and transport have a 12-second deadline. Public reads retry one transient failure within that total deadline. Failed refreshes preserve visible content and provide retry controls.

Schedule, Presenters, News and Events share memory and a versioned AsyncStorage cache. Identical requests share one in-flight read. Cache hydration waits at most 180 ms, writes do not block rendering, and records expire after 24 hours. The cache holds at most 32 entries and 400,000 serialized characters. Search results and current-show data remain in memory only; account profiles are never stored here. News preferences load independently, with saves protected until existing bookmarks have loaded.

Schedule uses the existing local-day boundaries. Home updates its selected day on resume across midnight. Cached current shows stop being displayed as live after their end time.

## Validation

- `npm test --workspace mobile -- --runInBand --watchman=false`
- `npm run verify:auth-startup --workspace mobile`: the real pinned SDK with inert credentials and mocked HTTP; no production account or network required. The old listener stalls all four reads; the production listener completes them with both fresh and expired stored sessions.
- `npx tsc -p apps/mobile/tsconfig.json --noEmit`: compare against the known baseline. Eleven existing diagnostics remain in messages, event/presenter details, notifications and spotlight. No new diagnostics are expected in this change.
- `npm run verify:release --workspace mobile` with the production public environment: clean Android, iOS and web exports plus the existing React singleton checks.

The `startup-test` store build profile enables timing logs for session, profile, transport, cache and first data render. Logs contain fixed labels, duration and outcome; no tokens, account fields, request URLs or search text. Regular `production` builds leave these logs disabled.

## Device release gate

1. Update through Google Play internal testing and TestFlight. Confirm 1.0.2 (10) / 1.0.2 (8).
2. Sign in, force-close, then reopen. Visit Schedule, Presenters, News and Events. Check content appears and no spinner remains indefinitely.
3. Leave the app closed for more than an hour (preferably overnight), then repeat while still signed in. Repeat once on Wi-Fi and once on mobile data.
4. After one successful load, reopen offline. Confirm saved public content appears, a failed refresh leaves it visible, and reconnecting plus Try again recovers.
5. Switch schedule days and News categories quickly, pull to refresh, and verify no stale response appears under the wrong day/filter.
6. Verify News share/save, playback, sign-out/sign-in and profile retry. Confirm old-account profile data does not appear after switching accounts.
7. Resume Home after midnight and check its upcoming schedule uses the new day.

A passing unit or mocked SDK check does not establish on-device load duration. Record native cold-start behavior before promoting these candidates to production.

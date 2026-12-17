# Mobile testing releases

Run from a clean checkout with `npm ci` at the repository root, then from
`apps/mobile`:

```sh
npm test -- --runInBand --watchman=false
npm run verify:release
```

`verify:release` exports production Android, iOS, and web bundles with source
maps, then checks each bundle contains exactly one React runtime matching the
mobile app's pinned React version. Unit tests and native compilation alone do
not verify this. Generated bundles and source maps stay in ignored `dist/`.
Export with the production profile's public environment variables set before
Metro starts; use a clean export to avoid retaining transforms from an export
made without that environment. Never commit credentials or export logs.

Keep `experiments.autolinkingModuleResolution` enabled for Expo SDK 54. The web
workspace has a different React version; Expo Router and other hoisted packages
must use mobile's React when bundled for this app. Keep mobile's `react-dom`
version aligned with `react` for Expo's web export. Metro also needs to watch
`packages/` because `news-links.ts` is shared source outside a workspace package.

Increment `android.versionCode` and `ios.buildNumber` in `app.json` before
building replacement binaries. The visible app version can remain `1.0.1`
during testing.

Submit Android builds using the `testing` submission profile, which targets
Google Play's internal track. Use the internal track's **Testers** opt-in link.
After installing the store build, fully close and reopen the app and verify
login, audio playback/background playback, news sharing, events, and schedule.
Complete this device check before promoting a build to production.

For News UI changes, check the Stockport article, both Feel The Heat DJ-mix
articles, and the Popeyes article. Confirm the feed thumbnails match the detail
covers, the legacy website-relative WebP cover loads, portrait artwork is not
cropped on detail pages, and the video previews open the correct YouTube videos.
Save an article, open it, unsave it, and return to the feed to verify the saved
state stays in sync. Test search after an empty result and repeat the checks at
an enlarged system font size. Exported web previews supplement these checks;
they do not replace a launch test of the installed Android/iOS binaries.

iOS testing uses TestFlight and requires the Apple Account Holder to accept
any outstanding Apple agreements before Expo Submit can upload the binary.

## Public release 1.0.1

The owner confirmed successful device checks of Android 1.0.1 (8) and iPhone
1.0.1 (6) on 17 December 2026, including cold launch, News artwork/video links,
sharing and saving. The final compatibility review then found two SDK 54 API
issues: profile/track uploads imported the throwing filesystem compatibility
stubs, and notification listener cleanup used a removed API.

The replacement candidates use Android version code 9 and iOS build number 7.
The visible version remains 1.0.1. Before public submission, install these
replacement store builds and check:

- Cold launch and the already tested News flows still work.
- Pick a profile photo, upload it, save the profile, and reopen it.
- For an artist account, submit a short test audio file and cover artwork;
  confirm that the submission is visible in the review queue.
- Allow or decline notification permissions and verify normal app use.

The notification regression test verifies that both subscriptions are removed
using the SDK's subscription objects when the hook unmounts. Native upload
success still requires the physical-device checks above; bundle export alone
cannot verify storage permissions or picker behavior.

After the replacement candidates pass, promote the exact tested binaries:

1. Google Play: select the existing tested bundle in Production, retain version
   1.0.1, and start a staged update at 10%. Review validation errors and the
   publishing overview before submitting the release. Do not re-upload the same
   bundle under its already used version code.
2. App Store Connect: attach the tested iOS build to version 1.0.1, complete
   required metadata and review information, select the seven-day phased
   release, and submit for review. Resolve any store-required declarations
   using the app's actual behavior rather than assuming previous answers fit.
3. Monitor Play Android vitals and App Store crash reports plus user feedback,
   especially launch/authentication, background audio and uploads. Google Play
   percentages require manual increases; leave Android at 10% until this
   evidence supports expansion. Halt Android or pause Apple's phased release
   if a material regression appears. Phased release does not uninstall copies
   already delivered.

Suggested store release notes:

> Improved News browsing with article images, richer story layouts and video
> links. Share articles with direct website links and save stories on your
> device. Includes updates to sign-in, audio playback, schedules, events and
> Pie Radio branding, plus launch and upload fixes.

Technical follow-up: mobile TypeScript is not clean. After the compatibility
fixes it reports 36 diagnostics. The review traced SafeAreaView prop errors to
hoisted declarations that cannot resolve the app-local React Native types;
other diagnostics concern stale events/notifications database types, nullable
schedule/spotlight fields and route/auth parameter narrowing. Keep this debt
visible and resolve it in a separate checked change; do not suppress the
diagnostics or treat successful bundling as a clean type check.

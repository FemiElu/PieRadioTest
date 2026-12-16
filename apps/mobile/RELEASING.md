# Mobile testing releases

Run from a clean checkout with `npm ci` at the repository root, then from
`apps/mobile`:

```sh
npm test -- --runInBand
npm run verify:release
```

`verify:release` exports production Android, iOS, and web bundles with source
maps, then checks each bundle contains exactly one React runtime matching the
mobile app's pinned React version. Unit tests and native compilation alone do
not verify this. Generated bundles and source maps stay in ignored `dist/`.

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

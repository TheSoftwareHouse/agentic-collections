# Mobile targets

Device setup, targets, workers, builds and CI jobs are in `npx e2e guide setup` and
the mobile and CI pages of https://e2e.com/docs ("Mobile jobs" for runners, runtimes
and caching). This file holds what TSH's December 2026 benchmark found beyond them:
three tests for a React Native (Expo) app on an iOS simulator and an Android emulator.
The same test files ran on both; Android needed config only.

## An app ready for replay

On mobile a recording replays with no model only when the app behaves the same on
every run. In a new app this costs little if it is there from the first screen; in an
existing app, plan it before promising a mobile suite in CI. A test build has:

- **a deep link to every screen under test**, so each test starts there with
  `device.openLink` instead of navigating through other screens;
- **a stable accessible name on every control a step touches**; a control with no
  usable description makes its recording `truncated`;
- **mock data on a fixed clock**, or at times relative to now, and no mock that
  answers on a timer;
- **flags that switch off dialogs that show only sometimes** (rating prompts, promos),
  set through the target's `command.env`, for example as `EXPO_PUBLIC_` variables;
- **permissions set before launch** with `app.permissions`, so no prompt appears;
- **a release build for CI** (a simulator `.app` without signing, a release `.apk`):
  a debug build opens on an error screen when no dev server is running.

## Neither platform is proven CI-ready

The benchmark's app had none of the above when testing started. The second round
rewrote the tests to check with `expect` only and ran them as CI does:
`--strict-cache --retries 0`, Claude Code signed out, 10 runs per attempt. **None of
the 40 runs called a model**, so every failure was visible and cost nothing. **No run
passed all three tests either.** Each row applied the fixes found in the rows above
it.

| 10 strict runs | Tests passing per run | Main cause |
| :-- | :-- | :-- |
| iOS, tests as first written | 0–1 of 3 | A screen underneath, a sometimes-dialog |
| iOS, deep link to the form, rating prompt off | 0–1 of 3 | A first-use system dialog in the recording |
| iOS, re-recorded on a settled simulator | 1–2 of 3; one test 10 of 10 | Mock data on clock times, a mock reply on a timer |
| Android, with the iOS fixes | 0 of 3 | The deep link came before the development build had loaded |

No failure came from e2e.com itself: each traced to the app's test environment or to
the device's state when the step was recorded. Keep each platform out of the required
checks until it passes the done gate's 3 strict runs, and report it as not CI-ready
until then.

## Why recordings missed, and the fix for each

| Cause | What the strict run showed | Fix |
| :-- | :-- | :-- |
| A screen left underneath stays in the accessibility tree | The list under a form made a recorded tap on a form field match two controls: `target-ambiguous` in every run | Start the test on the screen under test with `device.openLink` |
| A dialog that shows only sometimes | A rating prompt covered the screen in some runs: `end-mismatch` | Switch it off in the test build |
| The iOS "Open in …?" prompt | The simulator stopped the first custom-scheme link at this prompt; the recording tapped "Open", later runs had no prompt: `target-not-found` | Handle it outside `agent.act`, as e2e.com's docs say: tap `screen.getByRole('button', 'Open')` when it shows. Never write "dismiss any alert" into a goal: the agent records the tap |
| Mock data tied to the clock | The recorded step picked a slot at a fixed hour; after that hour the slot had no button: `target-not-found` in 9 of 10 runs | A fixed clock, or times relative to now |
| A mock that answers on a timer | A simulated support reply arrived while the step ended: `end-mismatch` in 6 of 10 | Switch simulated events off in the test build |
| A deep link sent too early (Android development build) | The app stayed on its home screen, the recording scrolled it, and the scroll ended elsewhere on every later run: `target-not-found` in 10 of 10 | Wait for the app's first screen (`locator.waitFor()`) before `device.openLink`, or run a release build |
| A home screen whose content varies (first round) | Scroll targets and list positions moved between runs | The deep link above; target list items by a stable name in `params`, never by position |

## Device state

Record on a device in the state CI starts from, and reset it the same way in every
test. e2e.com's calls for this, from its mobile docs:

- `app.open()` at the start of each test: the warm-up passes neither launch arguments
  nor permissions, and between tests the app stays where the last one left it;
- `app.clearState()` resets the app's data and permissions, then applies
  `app.permissions` again;
- `device.clearKeychain()` on iOS, which `app.clearState()` leaves alone, so a stored
  session token is gone;
- `device.installApp(path, { reinstall: true })` for a fresh install.

## Environment

- **Pin the language, the iOS runtime and the device model**, the same locally and in
  CI. On iOS set `AppleLanguages` and `AppleLocale` in `app.launchArguments`; the app
  must ship that language. On Android set the device language before the run. A
  simulator picked by name runs the image's default iOS, and the accessibility tree
  changes between releases.
- **No saved sessions.** Mobile targets have no `test.setup` session: sign in inside
  each test with a `credentials` handle.
- **Budget the first build.** An Android build from scratch took 405 s.
- **Give each gate run its own command** with a 10-minute timeout (600000 ms in a tool
  call); one mobile run took up to 3.7 min.
- **Leave the app's dependency resolution alone.** In a pnpm monorepo, adding the e2e
  packages to the app changed peer resolution, loaded a styling library twice and
  crashed the app at start. Review the lockfile change, or install them outside the
  app's workspace.

## Expo development builds

A development build (`expo-dev-client`) loads its JavaScript from the dev server.

- **iOS.** Launch arguments open the server and hide the dev menu, as in e2e.com's
  mobile docs: `--initialUrl http://localhost:<port>`, `-EXDevMenuShowsAtLaunch NO`,
  `-EXDevMenuIsOnboardingFinished YES`, `-EXDevMenuShowFloatingActionButton NO`. The
  first launch waits for the bundle: give the first check a longer timeout.
- **Android.** The dev launcher ignores `--initialUrl`. e2e.com's docs open the server
  with `device.openLink` and the build's link,
  `exp+<slug>://expo-development-client/?url=<encoded server URL>`. In the benchmark,
  on `@e2e-dev/mobile` 0.13.1, the launcher crashed (`NullPointerException`,
  `DevLauncherErrorActivity`) when that link rode in the launch arguments; opening it
  once before the run worked: `adb shell am start -a android.intent.action.VIEW -d
  "'<link>'"`, after `adb reverse tcp:<port> tcp:<port>`.
- **The dev server as the target's command.** Under `CI=1` the runner starts it and
  ignores `reuseExisting`, so stop a dev server you started before a gate run or the
  run exits with `APP_ALREADY_RUNNING`.

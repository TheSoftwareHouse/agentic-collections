# Building a native iOS screen

For the `ui-engineer` agent, on a task that builds or fixes a native iOS screen: how to
compare the screen with its design on the Simulator, and how to write the capture test
when the iOS UI verification gate follows the task. Everything else in the agent's own
instructions still applies.

## Verifying the screen yourself

A native app has no dev server and no DOM, so you compare it on the iOS Simulator.
Run this comparison when no iOS UI verification gate follows your task; under the gate,
write the capture test instead (below) and leave the comparison to it. Use
the delegated scheme and Simulator device unchanged; never pick another.

1. Resolve the device's UDID from `xcrun simctl list devices available`. The name
   listed under more than one runtime → take the runtime the plan names, or stop and
   report the ambiguity. Address the device by that UDID in every command below,
   never by `booted`: with several Simulators booted, `booted` picks any one of them.
2. Build for the Simulator, naming the project or workspace the plan's Technical
   Context gives:
   `xcodebuild -project <path> -scheme <scheme> -destination 'platform=iOS Simulator,id=<udid>' build`
   (`-workspace <path>` in place of `-project` when the app builds from a
   workspace), with a long Bash timeout (up to 600000 ms). Rerun it with `-showBuildSettings -json` in place of `build` and take
   `TARGET_BUILD_DIR`, `WRAPPER_NAME` and `PRODUCT_BUNDLE_IDENTIFIER` from the
   application target's entry, not an extension's or framework's.
3. Boot the device and wait for it (`xcrun simctl bootstatus <udid> -b`), install the
   app (`xcrun simctl install <udid> <TARGET_BUILD_DIR>/<WRAPPER_NAME>`), and start
   it with `xcrun simctl launch --terminate-running-process <udid> <bundle-id>`.
   Relaunch the same way for every state reached through launch arguments, which go
   after the bundle id — `xcrun simctl launch --terminate-running-process <udid> <bundle-id> <args>`,
   for example `… <bundle-id> -ProfileState empty`: without the flag a running app
   keeps its old ones.
4. Reach the screen, save a screenshot to an explicit path
   (`xcrun simctl io <udid> screenshot <path>.png`), then Read the image and compare
   spacing, typography, colors, and structure against the design. Capture the
   default state first, then every state the design defines, reached through launch
   arguments, deep links (`xcrun simctl openurl <udid> <url>`) or debug routes the
   project already has. For a dark-mode or text-size variant the design defines, set
   it with `xcrun simctl ui <udid> appearance dark` or
   `xcrun simctl ui <udid> content_size <size>`, capture it, and reset the device
   (`appearance light`, `content_size large`) straight after — both settings persist.
   A state you cannot reach without adding code for it is reported as unverified —
   never claimed as matched.
5. Run the task's Definition of Done commands verbatim, then fix and re-verify as in
   step 5 of your Procedure, up to 5 iterations per screen.

## The capture test, for a screen under the gate

When the delegation states that the iOS UI verification gate runs after your task, skip
the comparison above: write the capture test, run the task's Definition of Done
commands verbatim, do step 6 of your Procedure, and report that fidelity is deferred to the gate.

The gate captures a native iOS screen by running a test you add to the project's UI
test target, so the delegation names the target, the capture test class and the
state names. Write or extend that class so that, for every named state, it:

- launches the app into the state through launch arguments, a deep link or a debug
  route the app already has — adding a launch argument the app reads in Debug builds
  when none exists — with deterministic data, never a live backend;
- waits for an element that identifies the state (`waitForExistence(timeout:)`,
  never a sleep), with the keyboard dismissed unless the design shows it;
- attaches exactly two attachments with lifetime `.keepAlways`: a screenshot named
  `<state>` (`XCTAttachment(screenshot: app.screenshot())`) and a text attachment
  named `<state>-hierarchy` holding `app.debugDescription`.

Give the screen's elements accessibility identifiers, so the hierarchy names them.
When `tsh-stack-ios` is installed, `implementing-ios` carries the UI-test conventions
to follow. Run the capture test once — `xcrun simctl bootstatus <udid> -b` first,
then `xcodebuild test … -only-testing:<UITestTarget>/<CaptureClass>`, with a long Bash
timeout (up to 600000 ms) or in the background, since the app build can outlast the
default two minutes — and report that it passed, but never judge its screenshots: that is the gate's
job. A state you cannot reach without product code the task does not cover is a
blocker to report, never a state to skip. When the gate sends a failing capture
test back, fix whatever stops the state being reached — the test or the screen —
and never loosen the test's check that the state was reached.

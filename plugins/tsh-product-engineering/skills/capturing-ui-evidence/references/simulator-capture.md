# Capturing a native iOS screen

A native iOS app has no dev server and no DOM, so its ACTUAL evidence comes from the
project's own UI test target, run on the iOS Simulator: a **capture test** brings the
app to each state the design defines and attaches a screenshot and the view
hierarchy for it. You run that test and turn its attachments into the iteration
artifacts. You never write or edit the test — `ui-engineer` owns it.

## Inputs the delegation must carry

- the project or workspace path, the scheme, and the UI test target;
- the Simulator device's UDID, pinned by the caller — never pick another device;
- the capture test class for this item, and the list of state names to capture;
- the iteration directory and the shared verification root, as on the web;
- optionally the Figma URL with its state map — the Figma node for each design state,
  the default state's node being the item's URL — and a variant to capture (dark
  appearance or a text size).

A missing input is a blocker: return it before running anything.

## The capture test contract

What you rely on, so you can report precisely when the test breaks it:

- For each state, the test attaches exactly two attachments with lifetime
  `.keepAlways`: a screenshot named `<state>` (`XCTAttachment(screenshot:
  app.screenshot())`) and a text attachment named `<state>-hierarchy` holding
  `app.debugDescription`.
- State names are kebab-case and match the design's state names: `default`,
  `empty`, `error`, `loading`.
- The test reaches each state through launch arguments, deep links or debug routes
  the app already has, waits for an element that identifies the state, and attaches
  with the keyboard dismissed unless the design shows it.

A state missing from the attachments, or a test that fails, is a capture blocker that
names the state — never a verdict, and never a reason to capture it some other way.

## Procedure

Run every command from the repository root, one command per Bash call, with
literal absolute paths: no shell variables, `$(…)`, `&&`, `;` or pipes, as for every
capture. `<artifact-dir>`, `<tmp>` and `<skill-dir>` below stand for paths you write
out in full.

0. **Directories.** Create `<artifact-dir>`, and keep the result bundle out of
   `specifications/**`: run `mktemp -d` on its own and use the directory it prints as
   `<tmp>`. The bundle is `<tmp>/capture.xcresult`; `xcodebuild` refuses a result
   bundle path that already exists, so make a new `<tmp>` for every run.
1. **Figma reference first**, exactly as on the web: ensure the shared
   `figma-expected.png` through the Figma MCP before running anything. For every
   other state the state map names its own node for, export that node as
   `figma-expected-<state>.png` at the shared root, once, and reuse it. Never export
   a state's image from another state's node.
2. **Start the device and wait for it:** `xcrun simctl bootstatus <udid> -b`. It boots
   a shut-down device and returns once it is ready; on a shut-down device
   `xcodebuild test` can fail before the first test with "Application failed
   preflight checks" (1 of 2 runs on Xcode 27.2). Never `simctl boot` a device that may already be running — it exits with
   an error.
   **Variant, when the caller pinned one:** set it
   (`xcrun simctl ui <udid> appearance dark` or
   `xcrun simctl ui <udid> content_size <size>`), capture into the labeled sibling
   directory the caller named, and reset the device straight after
   (`appearance light`, `content_size large`) — both settings persist.
3. **Run the capture test:**

   ```bash
   xcodebuild test -project <path> -scheme <scheme> \
     -destination 'platform=iOS Simulator,id=<udid>' \
     -resultBundlePath <tmp>/capture.xcresult \
     -only-testing:<UITestTarget>/<CaptureClass>
   ```

   `-workspace <path>` in place of `-project` when the app builds from a workspace.
   Building the app can take longer than the Bash tool's default two-minute
   timeout, and a timed-out run is not a failed test: run it with a long timeout
   (up to 600000 ms) or in the background and wait for it to exit.
   A non-zero exit → escalate with the failing test and its message.
4. **Export the attachments and name them**, as two Bash calls. `<skill-dir>` is the
   folder above `references/` in the path you read this file from; write it out in
   full, because `${CLAUDE_PLUGIN_ROOT}` is not set in the shell:

   ```bash
   xcrun xcresulttool export attachments --path <tmp>/capture.xcresult --output-path <tmp>/attachments
   ```

   ```bash
   python3 -I <skill-dir>/scripts/name_capture_attachments.py <tmp>/attachments <artifact-dir> --states <state>,<state>
   ```

   `xcresulttool` names each export by a UUID and lists the attachment's own name in
   `manifest.json` as `<name>_<index>_<UUID>.<ext>`; the script strips that suffix,
   writes `actual-<state>.png` and `hierarchy-<state>.txt`, prints each file, and
   exits non-zero naming any requested state left without both.
5. **Write `device.json`** into `<artifact-dir>`: `device` and `udid`, `runtime`,
   `pointSize` (the `Window` frame's width and height, from any hierarchy file),
   `scale` (the screenshot's pixel width, from `sips -g pixelWidth <png>`, divided by
   the point width), `appearance`, `contentSize`, and `states` — the names captured.
6. **Confirm** every requested state has both `actual-<state>.png` and
   `hierarchy-<state>.txt`, and that `device.json` exists. A missing pair is an
   incomplete capture: report it with the state named, never return success.

## Artifacts

```text
iteration-<N>/
  actual-<state>.png        # one Simulator screenshot per state, at device scale
  hierarchy-<state>.txt     # the view hierarchy: element types, identifiers,
                            # labels and frames in points
  device.json               # device, runtime, point size, scale, variant, states
```

These replace the web's `actual.png`, `computed-styles.json` and `a11y-snapshot.yml`
for a native iOS item. The hierarchy carries structure and frames, not fonts or
colours; the reviewer judges those from the screenshot.

## Output additions

Beyond the web summary fields that still apply: the `xcodebuild` exit code, the
states captured and any missing, the device and runtime used, the variant and that
the device was reset, and where the result bundle was left.

# UI tests

UI tests drive the built app on the iOS Simulator through `XCUIApplication`, in a UI
testing bundle target that hosts the app. They are how a workflow verifies anything a
person does on a screen — tapping, typing, scrolling — and, under a UI verification
gate, how a screen is captured for comparison with its design. Keep them few and
purposeful: unit tests of screen models carry the logic, UI tests prove the flows and
the states.

## Reaching a state deterministically

- **Launch arguments select the state.** Set `app.launchArguments` before
  `app.launch()`. An argument written as `-Key value` lands in `UserDefaults`
  (`UserDefaults.standard.bool(forKey: "OrdersEmpty")` for `-OrdersEmpty YES`); a bare
  flag is read with `ProcessInfo.processInfo.arguments.contains("-OrdersEmpty")`.
  Read them once, at the composition root, inside `#if DEBUG`, and use them to choose
  which service implementation the app gets — never sprinkle checks through views.
- **Fake data, never a live backend.** The argument swaps the real API client for an
  in-memory one that returns the state's data (empty, failing, loaded), through the
  same initializer or `@Environment` injection the app already uses. A UI test that
  needs the network fails for reasons that have nothing to do with the screen.
- **Deep links** reach a screen when the app already handles them; set the state with
  a launch argument, then open the route.
- **Never add a production code path only a test can reach**, outside `#if DEBUG`.

## Finding elements

- Give every element a test touches an `accessibilityIdentifier`, namespaced by
  screen: `orders.list`, `orders.add`, `orders.empty`. Identifiers are not read by
  VoiceOver, so they never replace an `accessibilityLabel`.
- Query by identifier (`app.buttons["orders.add"]`), by type first, and fall back to
  a label only for system UI.
- Wait for state with `waitForExistence(timeout:)` and assert the result. Never
  `sleep`, and never a fixed delay before a tap.

## Attaching evidence

A verifier judges the screenshots a test attaches, so attach at every step a
scenario checks:

```swift
private func attach(_ app: XCUIApplication, _ name: String) {
    let shot = XCTAttachment(screenshot: app.screenshot())
    shot.name = name
    shot.lifetime = .keepAlways
    add(shot)
    let tree = XCTAttachment(string: app.debugDescription)
    tree.name = name + "-hierarchy"
    tree.lifetime = .keepAlways
    add(tree)
}
```

`.keepAlways` matters: the default lifetime drops attachments from a passing test.
`app.debugDescription` records the view hierarchy with each element's type,
identifier, label and frame in points. Dismiss the keyboard before attaching unless
the step is about it.

## Capture tests for design verification

When a workflow's UI verification gate captures a screen, it runs a capture test
class it names, for the design's states. For each state, that class launches the app
into the state, waits for the element that identifies it, and calls `attach(app,
"<state>")` with the state's kebab-case name — `default`, `empty`, `error`,
`loading`. One test per state keeps a broken state from hiding the others. The test
asserts the state was reached; it never asserts what the screen looks like — the
comparison with the design belongs to the reviewer.

## Running them

```bash
xcodebuild test -project <path> -scheme <scheme> \
  -destination 'platform=iOS Simulator,id=<udid>' \
  -resultBundlePath "$(mktemp -d)/run.xcresult" \
  -only-testing:<UITestTarget>/<Class>/<method>
xcrun xcresulttool export attachments --path <bundle> --output-path <dir>
```

The export writes each attachment under a generated name and lists the original
names in `manifest.json`. Address the Simulator by UDID: with several booted,
`booted` picks any one of them.

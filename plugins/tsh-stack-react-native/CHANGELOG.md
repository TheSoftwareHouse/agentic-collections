# Changelog

All notable changes to `tsh-stack-react-native` are documented here, following
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html).

**One deliberate deviation: there is no `[Unreleased]` section.** The marketplace
serves plugins straight from `main`, so merging *is* releasing — an entry parked
under `[Unreleased]` would be false the moment it was pushed. Every entry below is
a released version, and its version bump landed in the same commit as the change it
describes.

## [0.1.0] - 2026-12-04

Initial release: TSH conventions for React Native 0.88 with React 19, on iOS and Android.

### Added

- **`implementing-react-native`.** Applies the same standard as `tsh-stack-frontend`'s
  `implementing-frontend` to React Native code — Figma read before markup, design
  tokens, the three UI states, named exports and named `react` imports, module
  boundaries — and adds the rules a device requires: text only inside `<Text>`,
  virtualized lists with stable keys, safe areas through
  `react-native-safe-area-context` and keyboard handling, touch targets of 44 pt on
  iOS and 48 dp on Android, a role, name and state on every pressable, platform-specific code checked on both platforms, tokens
  and secrets kept only in Keychain or Keystore, a session cleared on sign-out, and
  development-only code loaded only inside a literal `__DEV__` check, or a flag inlined
  at build time for a separate test build, so the store build drops it. Files a framework or tool loads by their default export are the one
  exception to named exports; the project lists them in its lint config. References
  cover component guidelines, React Native patterns, platform and device behaviour,
  lists and performance, and TypeScript for React Native, so a `tsconfig`, path-alias
  or NativeWind `className` request in a mobile app loads it rather than a web skill.
  Three more load only when the project uses them: Expo, NativeWind, and React
  Navigation when `expo-router` is absent, because an Expo Router project from SDK 55
  or earlier lists `@react-navigation/native` too and its navigator rules do not apply there.
  References state rules and link the documentation rather than carry setup code that
  ages; the procedure opens the ones a task needs before the first file is written.
- **`ensuring-react-native-accessibility`.** Accessibility applied while building React
  Native screens on iOS and Android: `role`, label and state props that VoiceOver and
  TalkBack announce, moving screen-reader focus and announcing changes, text that
  follows the system font size, reduced motion, and a walk with the screen reader on.
  One reference holds the role, state and platform-difference tables.
- **`react-native-code-reviewer` agent.** Reviews a React Native or Expo change set,
  without editing files, against the installed versions and both skills, with the
  project's type check, linter and tests, returned as a findings report. It names what only a run on
  a device or with a screen reader would settle instead of passing it. Delegate to it
  for a mobile change; a review in the main conversation, or of a change set that also
  spans the backend, is `reviewing-code`'s in `tsh-product-engineering`.

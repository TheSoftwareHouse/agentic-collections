# React Navigation

Load this reference only when the project's `package.json` depends on `@react-navigation/native` and not
on `expo-router`. Expo Router is built on React Navigation, and projects created from the Expo SDK 54 and
55 templates list `@react-navigation/native` as a dependency for that reason; there `expo.md` applies,
Expo Router owns the container and the root navigator, and the rules below do not
([Expo Router](https://docs.expo.dev/router/introduction/)). It targets React Navigation 7: the static API (`createStaticNavigation`) is
preferred, and the dynamic API (`NavigationContainer`) is supported where a project already uses it.
Check the installed major version first; for v8 or later read the current docs through context7.

## Navigators are created once

| Severity | Rule |
| --- | --- |
| MUST | Create navigators at module scope (`createNativeStackNavigator(...)`, `createStaticNavigation(...)`), outside any component. |
| NEVER | Create a navigator, or call `createStaticNavigation`, inside a component's render. A navigator built during render is a new component type on every render, so the whole tree below it unmounts and remounts and loses its state. |
| NEVER | Define a screen component inside another component, or pass an inline render function to `component` (`component={() => <Home />}`). Pass the component reference. React Navigation warns about the inline case only. |
| MUST | Pass data to a screen through route params, a context or a hook, not by wrapping the screen in a closure. |
| MUST | Keep one root navigator and one `NavigationContainer` (or one `createStaticNavigation` result) per app. |

Source: [troubleshooting](https://reactnavigation.org/docs/troubleshooting/) for screens and inline `component` functions. The rule against creating a navigator during render is **TSH derivation** from React's rule that a component defined inside another resets its state on every render ([Preserving and resetting state](https://react.dev/learn/preserving-and-resetting-state)).

## Static API first

| Severity | Rule |
| --- | --- |
| PREFER | The static API for new navigation: a navigator is a plain object of `screens`, and the app renders `createStaticNavigation(RootStack)`. It gives automatic typing, deep link paths and less glue. |
| MUST | In an existing dynamic-API project, keep the dynamic API and follow its conventions. Do not migrate it as a side effect of another change; migration is its own task. |
| MUST | Group related screens into nested navigators (tabs inside a stack) rather than one flat list of every screen. |
| PREFER | The navigator's `createXScreen` helper (for example `createNativeStackScreen`) when a screen's `options` or `listeners` need inferred param types. |

Sources: [static vs dynamic](https://reactnavigation.org/docs/static-vs-dynamic/),
[static configuration](https://reactnavigation.org/docs/static-configuration/).

## Typed params

| Severity | Rule |
| --- | --- |
| MUST | Static API: type each screen's props with `StaticScreenProps<{ ... }>` from `@react-navigation/native`. |
| MUST | Static API: declare the module augmentation once, next to the root navigator, so `useNavigation`, `Link` and `navigate` are type-checked. |
| MUST | Dynamic API: define one `RootStackParamList` type per navigator and type screens with the navigator's `NativeStackScreenProps<RootStackParamList, 'Name'>` (or the matching `StackScreenProps`, `BottomTabScreenProps`). Keep these types in a separate `types.ts`. |
| NEVER | Type params as `any` or cast `route.params`. A screen without params is `undefined`; an optional-params screen is `{ ... } | undefined`. |
| MUST | Pass serializable values only in params (ids, strings, numbers). Fetch the object on the destination screen from the shared data layer. |

Sources: [TypeScript](https://reactnavigation.org/docs/typescript/),
[static vs dynamic](https://reactnavigation.org/docs/static-vs-dynamic/).

## Deep linking

| Severity | Rule |
| --- | --- |
| MUST | Enable deep links by passing a `linking` object with `prefixes` (your `https://` domain and custom scheme) to the navigation component. The native projects must also register the scheme or domain. |
| MUST | Static API: declare each screen's path in its own `linking` property. The `linking` prop on the component accepts `prefixes`, `enabled` and root-level options only, not a full `config`. |
| PREFER | `enabled: 'auto'` to generate paths for leaf screens, once you have checked the generated URLs are the ones you want to publish. `enabled: true` uses only paths declared explicitly. |
| MUST | A dynamic navigator nested inside a static one needs a `screens` map on the parent screen's `linking`, because the nested navigator cannot generate paths. |
| MUST | Treat deep link params as untrusted input and validate them in the screen, as for any external request. Never act on a link (delete, pay, sign out) without the user's confirmation. |

Sources: [static configuration](https://reactnavigation.org/docs/static-configuration/),
[combining static with dynamic](https://reactnavigation.org/docs/combine-static-with-dynamic/).

## Screen conventions

| Severity | Rule |
| --- | --- |
| MUST | Each screen handles its three UI states (loading, error, empty) itself; a navigator does not provide them. |
| MUST | Screen components are named exports, like every other component. |
| PREFER | `useNavigation()` in a deeply nested component over threading the `navigation` prop down. |
| MUST | Header colors, tab bar styling and transition options come from design tokens, not literals. |
| MUST | Respect the safe area under custom headers and tab bars (core rule on safe area and keyboard). |
| MUST | Guard a screen with unsaved changes with `usePreventRemove`: it blocks every action that removes the screen, from the header, a custom button or a stack swipe (the swipe is cancelled), not one specific button. Do not rely on disabling the gesture or overriding one button ([preventing going back](https://reactnavigation.org/docs/preventing-going-back/)). |
| MUST | Persist a draft that must survive, rather than relying on the prompt: leaving the app — the app switcher, the system closing it, any exit on iOS — cannot be prevented ([preventing going back](https://reactnavigation.org/docs/preventing-going-back/)). |

## Checklist for a navigation change

1. Navigators and screen components are defined at module scope.
2. No inline render function in `component`.
3. Params typed with `StaticScreenProps` plus the `RootNavigator` augmentation, or with a param list.
4. Params are serializable and validated when they come from a link.
5. New deep link has a path, a prefix and native registration.
6. Each new screen has loading, error and empty states.

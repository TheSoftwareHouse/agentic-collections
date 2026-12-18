# Judging a native iOS screen

A native iOS item arrives with different ACTUAL artifacts, produced by the capture
worker from the project's XCUITest capture test on the iOS Simulator. The standard is
the same — the five categories, Figma as the source of truth, the PASS gate — and
only the evidence behind each claim changes.

## ACTUAL artifacts

| Artifact | Holds | Stands in for |
| --- | --- | --- |
| `actual-<state>.png` | One Simulator screenshot per state, at device scale | `actual.png` |
| `hierarchy-<state>.txt` | The view hierarchy: element types, identifiers, labels, values, and each element's frame as `{{x, y}, {width, height}}` in points | `a11y-snapshot.yml` for structure, and `computed-styles.json` for frames |
| `device.json` | Device, runtime, point size, scale, appearance, text size, the states captured | Viewport and locale facts |

Every state the design defines needs its own screenshot and hierarchy. A state the
design defines with no pair in the directory is unmeasured: `VERIFICATION NOT RUN`
naming it. EXPECTED per state comes from the state map the delegation carries — the
Figma node for each state, the default state's node being the item's URL: the shared
`figma-expected.png` for the default state, `figma-expected-<state>.png` for every
other state with its own node. Read each state's specs from its own node, and never
judge a state against another state's frame: a state with no node in the map, or
whose image is missing, is `VERIFICATION NOT RUN` naming it.

## Units

Figma frames and the hierarchy's frames are both in points. Compare them directly —
never in screenshot pixels. To read a value off a screenshot, divide by `scale` from
`device.json` (3 on current iPhones). When the device's point width differs from the
Figma frame's width, widths that stretch with the screen cannot be compared directly.
With a forwarded user ruling that allows a stretch-width comparison, judge those
widths as stretched — edge insets and fixed sizes still in points, against the
design — and cite the ruling in the report. Without one, return
`VERIFICATION NOT RUN` asking for a device whose width matches the frame.

## The five categories

- **Structure** — from the hierarchy: element types, accessibility identifiers and
  labels, order, grouping, and every section the design shows. An element the design
  shows that the hierarchy lacks is a structure difference. Purely decorative layers
  may not appear in the hierarchy; confirm them on the screenshot before calling
  them missing.
- **Layout** — from frames: stacking direction, alignment and centering (compare
  `x` and `x + width` against the screen and the siblings), and distribution of
  space between siblings.
- **Dimensions** — from frames: widths, heights, insets from the screen edges, and
  spacing between siblings (the gap from one frame's edge to the next). The PASS
  tolerance is 2 points. A frame that is a container of the control rather than the
  control itself (an `Other` wrapping a `Button`) is read as what it is — say which
  element the value comes from.
- **Visual** — from the screenshot against the design, side by side: colours,
  typography (weight, relative size, line count), corner radii, shadows, icons. The
  hierarchy has no fonts or colours, so state each visual claim as seen on the image,
  never as a measured value, and cap this category's confidence at MEDIUM. A text
  frame's height is a hint about the font size, not a measurement of it.
- **Components** — from both: controls of the right kind (a `Switch`, not a
  `Button` styled as one), states (selected, disabled), and the navigation bar, tab
  bar and system chrome the design shows.

The status bar's time, battery and carrier are not differences. A keyboard on the
screenshot that the design does not show is a capture defect: `VERIFICATION NOT RUN`
asking for the state to be captured at rest.

## PASS gate, on these artifacts

PASS needs every rule the main gate states, read on this evidence: every state's
screenshot compared side by side with its EXPECTED image; Structure, Layout and
Dimensions with zero differences beyond 2 points, each conclusion citing a frame or
an element from that state's hierarchy; Visual and Components judged on every state.

## Report

Use the same report skeleton. The `Artifact Status` table lists, per state,
`actual-<state>.png` and `hierarchy-<state>.txt`, then `device.json`. Cite frames as
the hierarchy writes them, with the element's identifier or label.

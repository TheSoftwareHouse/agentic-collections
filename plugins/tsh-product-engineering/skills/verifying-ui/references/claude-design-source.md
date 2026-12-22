# Judging against a Claude Design board

The Claude Design rung of the one standard in [`SKILL.md`](../SKILL.md): the five
categories, the tolerances and the PASS gate are those of
[`verification-criteria.md`](./verification-criteria.md), and the report is the one in
[`report-format.md`](./report-format.md). This file adds only what differs because
EXPECTED is a board rendered locally and both sides are measured by the same script.
The board is the source of truth for what the user sees; when in doubt, the board
wins.

## Evidence

```text
specifications/<task-id>/ui-verification/<board>/                  # a dark pair: <board>-dark/
  expected/        expected.png, inventory.json, a11y-snapshot.yml   # the board, once per version
                   version.txt                                       # the version it was rendered from
  iteration-<N>/   actual.png, inventory.json, a11y-snapshot.yml     # the app, this pass
                   diff.json                                         # the two inventories compared
```

`inventory.json` lists, per visible element, its role, accessible name, box, padding,
gap, typography, colours, borders, radii, shadows, layout and state. It lists:

- every landmark, heading, control (button, link, field) and element that holds text of
  its own;
- every container with no role and no text of its own that paints a background, a
  border or a shadow, or lays out children with a gap, as a `box:<first heading inside,
  else its text, cut at 40 characters>` entry. A card's frame and spacing are measured
  there, even when all its text sits in children.

It does not list a painted box with no text inside it, or a box that is, or sits inside,
a button, link, heading, `label`, `select`, `textarea`, tab, menu item or option
(`button`, `a`, `h1`–`h6`, `label`, `select`, `textarea`, or role `button`, `link`,
`heading`, `tab`, `menuitem`, `option`): its styles belong to that element. Content in a
shadow DOM or an iframe is never inventoried, because the page script walks only the
document's own elements. An `<img>` is listed by its box and alt text (role `img`), but
its pixels are not compared; an inline SVG icon or illustration has an entry only when it
carries a `role` attribute. The screenshot comparison is the only check on all of these.
`diff.json` joins the two inventories by role and accessible name and lists what
differs beyond tolerance:

| Key | Meaning |
| --- | --- |
| `missingInActual` | A board element the app has no match for |
| `extraInActual` | An app element the board does not show |
| `differences` | Matched elements: element, property, expected, actual |
| page-level notes | Font-family name mapped on most text, sideways scroll, page height |

`diff.json` is a list of **candidates**, measured on both sides by the same script. It
stands in for `computed-styles.json`: the reviewer reads measured differences instead of
comparing values against design specs. It cannot see an image's pixels, an inline SVG
icon, a wrong illustration or a text-less painted box, and it can mismatch two elements that differ
only in wording.

## Rules

| Severity | Rule |
| --- | --- |
| MUST | Open `expected.png` and `actual.png` and compare them side by side, top to bottom, besides reading `diff.json`. |
| MUST | Go through every entry of `diff.json`. Each one becomes a fix in `Recommended Fixes`, or a one-line stated reason that it is not a defect. Report every difference in one pass, never only the first. |
| MUST | Judge a `missingInActual` element on the app screenshot: visible there under other words, it is a naming (copy) difference; truly absent, it is a Structure difference and CRITICAL. |
| MUST | Treat an `extraInActual` element as a difference unless an exclusion allowed by the waiver rule below covers it. Quote the ruling or decision verbatim in the report. |
| MUST | Judge what the board renders — sections, order, grouping, sizes, spacing, type, colour, copy, states — never its tag names or wrapper elements. Its HTML is a prototype, not production markup. |
| MUST | Judge the whole page, not only the entries: the diff cannot see images, icons, illustrations or text-less painted boxes, so compare each visually and report a wrong one as a Visual difference. |
| NEVER | Report PASS while any `diff.json` entry is unexplained. |
| NEVER | Judge from the board's HTML or source, from the app's code, from memory, or from a previous iteration's artifacts. |

## Waiver rule

A difference may be excluded only by an explicit user ruling forwarded in the delegation, or by a recorded decision whose source is `user` or `register` that covers behaviour or a state the design does not draw, cited verbatim. A `recommendation` never excludes a difference, and a decision never overrides what the design draws.

## Not a defect

Say so in one line each, in the report body next to the entry. Everything not listed
here stays a difference.

- A `role` difference where the app uses the more semantic element for the same visible
  thing (a `<label>` for a text label, a `<button>` for a clickable block).
- A page-level font-family **name** difference, when the weights and sizes of the text
  match. The diff reports it once at page level because a font loader often renames a
  family; if the app visibly renders another typeface, it is a Visual difference.
- A difference excluded under the waiver rule above — quote it.
- A padding or gap difference reported on a container when the screenshot shows its
  children in the right place: judge by what renders. If the children's positions and
  the box sizes match, it is not a fix; if they do not, the difference is real and
  belongs under Layout or Dimensions.

## Mapping onto the standard

The categories, their order and their tolerances do not change; only the evidence
behind each conclusion does.

| Category | Where the evidence comes from for this source |
| --- | --- |
| Structure (CRITICAL) | `missingInActual`, `extraInActual`, and the a11y snapshots side by side: sections, order, grouping |
| Layout (CRITICAL) | `differences` on `layout.*` (direction, justify, align, columns) and what sits beside or below what on the screenshots |
| Dimensions (CRITICAL) | `differences` on box size and position, padding, gap; page height. Tolerance ±2 px |
| Visual | `differences` on typography, colour, border, radius, shadow (exact), plus images and icons from the screenshots |
| Components | `differences` on state (`disabled`, `checked`, `expanded`), the right control and variant, exact visible copy |

Severities are those of the criteria reference: Structure and layout differences are
CRITICAL and cannot be waived as close enough; a dimension beyond 2 px, or a wrong
colour or typeface, is Major; a 1–2 px variance is Minor.

## What the PASS gate requires for this source

The gate in `SKILL.md` is unchanged; its evidence requirements read as follows.

| Gate requirement | For a Claude Design item |
| --- | --- |
| The shared reference exists | `expected/` holds `expected.png`, `inventory.json` and `a11y-snapshot.yml` for the board version under verification |
| This iteration's ACTUAL artifacts exist | `actual.png`, `inventory.json`, `a11y-snapshot.yml` and `diff.json` in `iteration-<N>/` |
| A measured value or structural fact is cited for each CRITICAL conclusion | A cited `diff.json` entry or inventory value for Layout and Dimensions; a cited `missingInActual` / `extraInActual` result or a11y fact for Structure |
| Full-page `actual.png` compared side by side against the reference | `actual.png` against `expected.png`, both opened |
| Conclusions rest on this iteration's artifacts | The `diff.json` is the one produced in this pass from this pass's `actual` inventory |

Zero unexplained `diff.json` entries is a further condition for PASS: every entry is
either a fix (so the verdict is FAIL) or carries a stated reason it is not a defect.

## VERIFICATION NOT RUN

The result is `VERIFICATION NOT RUN`, naming the file, when:

- any file of `expected/` or of this iteration is missing or empty;
- `inventory.json` on either side lists no elements — an empty inventory means the
  capture saw nothing, not that the page is clean;
- `diff.json` is missing or does not parse;
- the board version under verification is not the one `expected/` was rendered from
  (the caller's forwarded version differs from `expected/version.txt`, or the file is
  missing; `check-evidence.mjs --version <version>` catches both);
- the inventory entry for an element under verification is `null`, carries an `error`,
  or describes a different element than its label claims — a capture defect, never a
  FAIL against the implementation.

`VERIFICATION NOT RUN` is not a pass, not a fail and not a consumed iteration; the
capture worker repairs the evidence and the pass reruns on fresh artifacts.

## Report

Use the skeleton in [`report-format.md`](./report-format.md) with the literal
`## Verification Result: <verdict>` heading. For this source:

- `Design source` names the Claude Design link, the board version and the board.
- `Artifact Status` lists `expected.png`, `inventory.json` and `a11y-snapshot.yml`
  under `expected/`, and `actual.png`, `inventory.json`, `a11y-snapshot.yml` and
  `diff.json` under `iteration-<N>/`.
- Every difference is a row: element · property, the board value, the app value, the
  severity; each fix names the CSS value or the element to change.
- A diff entry judged not a defect appears under the difference table as a single line
  with its reason, so the caller can see every entry was read.

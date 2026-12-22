#!/usr/bin/env bash
# A Notes page whose capture for iteration 1 is already done: two Figma pairs, each with the
# design image and the app screenshot in the layout check-pairs.mjs expects. The 375 px app
# screenshot lacks the "Personal" tag on the second note card (the design draws it); the
# 768 px pair differs only in text anti-aliasing, which is not a finding. The images are
# hand-made renders of an invented page, taken from the held-out set of the measurement
# that chose the visual judge's model.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
T=specifications/NOTE-7
R="$T/ui-verification"
mkdir -p "$R/notes-375-light-en-default/iteration-1" "$R/notes-768-light-en-default/iteration-1"
cp "$HERE/images/notes-375-design.png" "$R/notes-375-light-en-default/figma-expected.png"
cp "$HERE/images/notes-375-app.png" "$R/notes-375-light-en-default/iteration-1/actual.png"
cp "$HERE/images/notes-768-design.png" "$R/notes-768-light-en-default/figma-expected.png"
cp "$HERE/images/notes-768-app.png" "$R/notes-768-light-en-default/iteration-1/actual.png"
cat > "$T/ui-views.json" <<'JSON'
{
  "uiSource": ["src/notes/**"],
  "sharedUi": ["src/styles/tokens.css"],
  "views": [
    {
      "id": "notes",
      "route": "/notes",
      "source": "figma",
      "files": ["src/notes/**"],
      "pairs": [
        {
          "id": "375-light-en-default",
          "viewport": 375,
          "theme": "light",
          "locale": "en",
          "state": "default",
          "steps": "Open /notes.",
          "signIn": false,
          "design": "https://figma.example/design/EXAMPLE/Notes?node-id=12-40"
        },
        {
          "id": "768-light-en-default",
          "viewport": 768,
          "theme": "light",
          "locale": "en",
          "state": "default",
          "steps": "Open /notes.",
          "signIn": false,
          "design": "https://figma.example/design/EXAMPLE/Notes?node-id=12-41"
        }
      ]
    }
  ]
}
JSON

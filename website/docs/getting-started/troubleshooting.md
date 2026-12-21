---
title: Troubleshooting
sidebar_label: Troubleshooting
sidebar_position: 5
description: Fixes for the common install problems — unrecognized /plugin, disabled plugins, a missing plugin in Discover, skills that do not appear — and for missing sign-ins and tools.
sources:
  - README.md
  - plugins/tsh-core/README.md
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-engineering/skills/capturing-ui-evidence/SKILL.md
  - plugins/tsh-product-engineering/skills/creating-implementation-plans/references/design-gaps.md
  - plugins/tsh-product-engineering/skills/orchestrating-feature-implementation/references/ui-verification-gate.md
  - plugins/tsh-product-engineering/skills/reviewing-ui/SKILL.md
  - plugins/tsh-stack-aws/README.md
sources_hash: "58dfc70a2baa1ea5df94aaf0643f0640940878abad04060e1b0804eb6e09339e"
---

# Troubleshooting

## Install and catalog problems

**`/plugin` is not recognized.** Your Claude Code is too old. Update it, restart your
terminal and try again. The collection needs v2.1 or newer; see
[Prerequisites](/docs/getting-started/prerequisites).

**A plugin shows as `✘ disabled` in `claude plugin list`.** Check where you ran it.
`plugin list` reports every plugin you have installed, anywhere, but `Status`
reflects the current directory. A `project` or `local` scoped plugin is correctly
disabled outside its project. Run the command again from that project's root and it
should read `✔ enabled`.

**A plugin listed in the README is not in the Discover tab.** Your cached copy of the
catalog predates it. `/plugin` never re-fetches on its own and auto-update is off by
default, so refresh the marketplace; the README's
[Staying current](https://github.com/TheSoftwareHouse/agentic-collections#staying-current)
section has the commands. `/plugin update` will not help: it updates plugins you
already have, not the list of what exists.

**Skills or agents do not appear after installing.** Delete the marketplace's cached
clone, restart Claude Code, then add the marketplace again (Step 1) and reinstall
(Step 2) from the [installation steps](/docs/getting-started/installation):

```shell
rm -rf ~/.claude/plugins/marketplaces/tsh-agentic-collections
```

`~/.claude/plugins/known_marketplaces.json` is the index that tracks the clone and
where it lives. Older documentation points at `~/.claude/plugins/cache`; that path no
longer exists, so removing it does nothing.

**The reload summary says `0 skills`.** That is normal. It counts
only `commands/` directories, so `0 skills` does not mean anything failed.

**An empty component list for `tsh-product-design`.** Expected. That plugin is still
an empty scaffold and contributes no components yet.

**Anything else.** Run `/plugin` and open the **Errors** tab. Load failures are
reported there with the reason.

## Tools and sign-ins

**A server shows as needing authentication.** You have not signed in to it yet. Run
`/mcp`, pick the server and finish the browser login; see
[Connecting tools](/docs/getting-started/connecting-tools). Nothing else breaks while
you skip it.

**UI verification reports `VERIFICATION NOT RUN`.** That is a blocker state, not a
verdict, and it consumes no iteration of the verification loop. The blockers the
workflow names are a missing or wrong dev server URL, a login redirect, an
unreachable page, unexpected page content or state, incomplete capture artifacts, a
missing Figma reference, the Figma MCP being unavailable to the reviewer, and, for a
Claude Design board, a design server or board that does not render. The
report says which one applies. Resolve it, rerun capture with the same pinned URL,
and verify again. For a Figma blocker, sign in to `figma` through `/mcp`. For a Claude Design blocker, the
workflow asks for a local folder holding the board's export when the Claude Design
(artifacts) connector is unavailable or will not serve the board runtime; with no export the item stays
`VERIFICATION NOT RUN`. For a login
redirect, the capture worker names the `TSH_UI_LOGIN_*` variables to add to `.env`;
the login that uses them asks for your approval once, and a login is never bypassed.
On a native iOS item, a capture test that fails or misses a state, or a Simulator
whose point width differs from the Figma frame, is a blocker too: it goes back to
`ui-engineer` to fix whatever stops the state being reached, the test or the screen,
and after two such rounds the user is asked; a mismatched device is replaced by one
whose width matches the frame, unless you rule that a stretch-width comparison is
acceptable.

**`playwright-cli` is missing.** The UI verification workflows, and E2E test writing in
an existing Playwright suite, check for it before first use and ask whether to install it for you or wait while you do. If an
agent cannot ask, it reports the missing prerequisite instead. See
[Playwright CLI](/docs/integrations/playwright-cli).

**The `aws-documentation` server fails to start.** It is launched with `uvx`, so
`uv` must be installed. Without it only that server fails; everything else keeps
working. See [AWS Documentation](/docs/integrations/aws-documentation).

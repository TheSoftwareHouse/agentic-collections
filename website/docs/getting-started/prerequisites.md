---
title: Prerequisites
sidebar_label: Prerequisites
sidebar_position: 1
description: What you need before installing TSH Agentic Collections — Claude Code v2.1 or newer, plus the optional accounts and tools some plugins rely on.
sources:
  - README.md
  - plugins/tsh-core/README.md
  - plugins/tsh-product-engineering/README.md
  - plugins/tsh-product-testing/README.md
  - plugins/tsh-stack-aws/README.md
  - plugins/tsh-stack-gcp/.mcp.json
sources_hash: "843293ced366dee7a9cd5b97e17a7a6de9b1dd139986ee7583b64e14133818de"
---

# Prerequisites

The collection is a Claude Code plugin marketplace, so the one hard requirement is
Claude Code itself. Everything else on this page is optional and depends on which
plugins you install.

## Claude Code v2.1 or newer

Check your version:

```shell
claude --version
```

To update, run `npm install -g @anthropic-ai/claude-code@latest`, or
`brew upgrade claude-code` if you installed it with Homebrew.

The marketplace repository is public, so adding it needs no GitHub authentication.

## Accounts for the bundled servers

`tsh-core` bundles three MCP servers. Two need an interactive sign-in, once per
machine. Both are optional; see [Connecting tools](/docs/getting-started/connecting-tools).

| Server | You need | Notes |
| :-- | :-- | :-- |
| [Atlassian](/docs/integrations/atlassian) | An Atlassian Cloud account | Atlassian Cloud only |
| [Figma](/docs/integrations/figma) | A Figma account | Works on all seats and plans |
| [Context7](/docs/integrations/context7) | Nothing | No sign-in |

## Tools some plugins launch

Plugins that launch a local tool need it on your machine. If it is missing, only the
feature that uses it fails.

| Tool | Needed for | What the source says |
| :-- | :-- | :-- |
| `playwright-cli` (Node.js required) | UI evidence in `tsh-product-engineering`; locator checks in an existing Playwright suite in `tsh-product-testing` | Workflows check for it before first use and ask whether to install it for you; `tsh-product-engineering` needs version 0.1.26 or newer. See [Playwright CLI](/docs/integrations/playwright-cli). |
| Xcode, on a Mac | Building and checking a native iOS screen in `tsh-product-engineering`'s feature workflow | The workflow pins a scheme whose Test action includes the UI test target (the first iOS task adds it) and a Simulator device whose width matches the Figma frame instead of a dev server URL; no Playwright CLI is needed for it. |
| Node.js | A Claude Design board as the design source in `tsh-product-engineering` | The board's export is served locally and measured against the app by Node scripts the plugin ships. The export comes through the Claude Design (artifacts) connector, or from a local folder of the export, imported as a copy under `.claude-design/` so the original is never changed. See the [plugin page](/docs/plugins/tsh-product-engineering/). |
| `uv` | The `aws-documentation` server in `tsh-stack-aws` | Without it that one server fails to start and everything else works. See [AWS Documentation](/docs/integrations/aws-documentation). |
| Node.js 20+ (`npx`) and the gcloud CLI, signed in | The three Google Cloud servers in `tsh-stack-gcp` | `npx` is declared in the plugin's `.mcp.json`; the servers' own READMEs add Node.js 20+ and a signed-in gcloud CLI. See [GCP](/docs/integrations/gcp). |

## Next

[Install the plugins](/docs/getting-started/installation).

---
title: Atlassian
sidebar_label: Atlassian
sidebar_position: 2
description: The Atlassian Rovo MCP server bundled with tsh-core — Jira, Confluence and Bitbucket Cloud access under your own account, who uses it, and what Bitbucket Cloud and Jira Service Management need.
sources:
  - plugins/tsh-core/.mcp.json
  - plugins/tsh-core/README.md
  - plugins/tsh-product-management/README.md
  - plugins/tsh-product-management/skills/analyzing-discovery-context/SKILL.md
  - plugins/tsh-product-management/skills/formatting-jira-issues/references/pushing-to-jira.md
  - plugins/tsh-product-management/skills/analyze-materials/SKILL.md
  - plugins/tsh-product-management/skills/domain-dictionary/SKILL.md
  - plugins/tsh-product-management/skills/managing-domain-dictionaries/references/handoff-and-portability.md
  - plugins/tsh-product-management/skills/reviewing-backlog-quality/SKILL.md
  - plugins/tsh-product-management/skills/orchestrating-business-analysis/references/working-with-jira.md
  - plugins/tsh-product-testing/agents/e2e-engineer.md
  - plugins/tsh-product-testing/skills/writing-test-cases/SKILL.md
  - plugins/tsh-product-testing/skills/reporting-defects/
  - plugins/tsh-product-engineering/README.md
sources_hash: "ddb4971631980664a7eacf8c4aba622e8750969cd6ff3aa6460c0e1734b1987e"
---

# Atlassian

Atlassian's official
[Rovo MCP server](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/),
so Claude reads and updates Jira work items, Confluence pages and Bitbucket Cloud
directly instead of waiting for someone to paste a ticket into the conversation.

| | |
| :-- | :-- |
| Server name | `atlassian` |
| Bundled by | [`tsh-core`](/docs/plugins/tsh-core/) |
| Transport | `http` |
| URL | `https://mcp.atlassian.com/v2/mcp` |
| Sign-in | OAuth in the browser, once per machine |
| Scope | Atlassian Cloud only |

It sits in `tsh-core` rather than a discipline plugin because Jira is not one job's
tool: engineering, product management and testing all read from it, and none of that
changes with the language a repo is written in.

## Sign in

Run `/mcp`, pick `atlassian` and finish the browser login. Every call then runs as
you, so the server grants nothing you could not already open in Jira yourself. It
appears in `/mcp` as plugin-provided, and you can disable it per project from the same
panel. See [Connecting tools](/docs/getting-started/connecting-tools).

If you signed in before `tsh-core` 0.14.0, do it once more. The server moved to
Atlassian's v2 endpoint in that version, which is a new OAuth resource, so the old
sign-in does not carry over.

## What uses it

| Component | What it does with Atlassian |
| :-- | :-- |
| [`orchestrating-business-analysis`](/docs/plugins/tsh-product-management/skills/orchestrating-business-analysis) | All Jira access in the business-analysis workflow runs through this server; the orchestrator owns the Jira mutations |
| [`formatting-jira-issues`](/docs/plugins/tsh-product-management/skills/formatting-jira-issues) | Pushes formatted epics and stories to Jira, and reads issues in import mode |
| [`analyze-materials`](/docs/plugins/tsh-product-management/skills/analyze-materials) | Needs the server for anything Jira |
| [`analyzing-discovery-context`](/docs/plugins/tsh-product-management/skills/analyzing-discovery-context) | Fetches the details of a Jira or task ID; reads Jira and Confluence |
| [`reviewing-backlog-quality`](/docs/plugins/tsh-product-management/skills/reviewing-backlog-quality) | Gathers Jira board context, only when the tools are available |
| [`domain-dictionary`](/docs/plugins/tsh-product-management/skills/domain-dictionary) and [`managing-domain-dictionaries`](/docs/plugins/tsh-product-management/skills/managing-domain-dictionaries) | Publish a dictionary to Confluence, only when the server is connected |
| [`e2e-engineer`](/docs/plugins/tsh-product-testing/agents/e2e-engineer) | Given only a Jira issue key, fetches the issue and takes the acceptance criteria from it |
| [`writing-test-cases`](/docs/plugins/tsh-product-testing/skills/writing-test-cases) | Reads stories and their acceptance criteria from Jira, read-only |
| [`reporting-defects`](/docs/plugins/tsh-product-testing/skills/reporting-defects) | Searches Jira for a likely duplicate, and creates one Bug after an explicit yes for that report; never edits an existing issue |

The worker agents of `tsh-product-management` deliberately have no Atlassian access.
Any Jira context they need reaches them inline in the delegation. `tsh-product-management`
also ships a `PreToolUse` hook that denies Atlassian write calls until the Gate 2
approval is recorded, and refuses to update an issue that `jira-tasks.md` records as Done, Cancelled
or PO APPROVE, except a Done or PO APPROVE issue reopened through a Changelog entry that the approved Gate 2 row lists as an item of its own, `reopen <KEY>`, at its end. It leaves Confluence and Bitbucket operations to the normal permission
prompt.

Tool names vary by Atlassian server version, so the workflow discovers what is
available before the first push, and nothing pins an `mcp__atlassian__*` name in a
tool allowlist. Jira writes go through the normal permission prompt, with the hook
behind it.

## Bitbucket Cloud and Jira Service Management

Both need nothing extra: they come through the same OAuth sign-in. Bitbucket Cloud
needs the Bitbucket workspace to be linked to your Atlassian organization. In Jira
Service Management, searching requests works over that sign-in; what you can open
still depends on your permissions on each service desk. Atlassian's authentication
guide still calls Jira Service Management API-token-only, but the v2 server answers
its searches over OAuth.

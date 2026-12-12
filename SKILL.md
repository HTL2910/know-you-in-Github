---
name: know-you-in-github
description: >-
  Generate clean, everyday-user-friendly GitHub visual briefings (`--audience plain`, default) or deep
  developer audits (`--audience tech`) with inline SVG charts, Dark/Light HTML dashboards, PDF print,
  and automatic head-to-head comparison against similar projects. Supports searching trending/niche
  GitHub repos (`discover`/`hunt`, `devs`) across AI, software, Python, TypeScript, Rust, CLI, security,
  evaluating profiles/orgs, spotting upgrade opportunities, and exporting Archify v1 showcase JSON.
  Use when the user asks to evaluate or explain a GitHub repository/profile, compare alternatives, hunt
  trending repos, create a visual GitHub report, or mentions know-you-in-github.
license: MIT
metadata:
  version: "1.5.0"
  author: HTL2910
  repository: https://github.com/HTL2910/know-you-in-Github
---

# Know You in GitHub

Zero-dependency AI Agent Skill and CLI (`know-you-in-github` v1.5.0) built to explain GitHub projects clearly for both **everyday users (`--audience plain`, default)** and **software engineers (`--audience tech`)**.

## Quick Invocation

```bash
node <skill-dir>/bin/know-you-in-github.mjs brief <repo|user|topic> --html ./report.html
# Developer deep-dive mode:
know-you-in-github brief <owner/repo> --audience tech --html ./audit.html
```

## Audience & Tone Rules (CRITICAL)

- **Default to Plain, Everyday Language (`--audience plain`):** When a user simply pastes a GitHub link or asks "what is this / check this out", write for a normal user, **NOT** a DevOps checklist:
  - **NEVER dump raw engineering jargon** (`busFactorRisk`, `CI/CD`, `P0/P1/P2`, `SPDX`, `JIT`, `virglrenderer`, `Direct Use 98/100`, `Contribute 100/100`, folder trees, or inline code-pill clutter) into a general reply.
  - **Write in the user's language**, keep it short and airy with **at most 4 clean sections**:
    1. **What it is** — 1–2 plain sentences on what it does in real life + live demo/website link if available.
    2. **Should you try it?** — 1 clear verdict + 2–3 short bullets in plain words (main strengths + 1 honest caveat such as "still early / built by 1 person").
    3. **Compared with similar projects** — 2–3 concise lines (*"Pick this when... / Pick alternative X when..."*), no table clutter in chat.
    4. **Visual Report** — prominent 1-click link to the generated `--html` dashboard.
- **Technical Mode (`--audience tech`):** Use ONLY when the user explicitly asks about PR opportunities, CI workflows, testing, architecture internals, or tech debt.

## Command Router

| Goal | Command | Key Flags |
| --- | --- | --- |
| **Visual Briefing (Default)** | `brief <repo\|user\|topic>` | `--html report.html`, `--audience plain\|tech`, `--type auto\|repo\|profile\|topic`, `--lang`, `--mode`, `--json` |
| Search repos globally by field | `discover <topic>` / `hunt <topic>` | `--lang`, `--mode rising\|gems\|upgrade\|trending`, `--days N`, `--probe N`, `--html FILE`, `--json` |
| Find active builders | `devs <topic>` | `--lang`, `--days N`, `--limit N`, `--include-orgs`, `--html FILE`, `--json` |
| Find upgrade candidates | `opportunities <user-or-url>` | `--category all\|hidden-gem\|quick-win\|revival\|productize`, `--probe N`, `--html FILE`, `--json` |
| Deep 5-pillar repo audit | `audit <owner/repo-or-url>` | `--html FILE`, `--json`, `--out FILE` |
| Portfolio clusters & maturity | `ecosystem <user-or-url>` | `--html FILE`, `--max-pages N`, `--json` |
| Profile / Match / Compare | `profile` · `match` · `compare` | `--top N`, `--need`, `--html FILE`, `--json` |
| Architecture visualization | `arch <user\|owner/repo>` | `--format svg\|archify-json`, `--out FILE` |

## References

- Commands, flags, presets, exit codes, and JSON fields: [CLI Reference](./references/cli-reference.md)
- Discovery velocity modes, competitive benchmarking, and scoring rubric: [Scoring Model](./references/scoring-model.md)

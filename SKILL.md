---
name: know-you-in-github
description: >-
  Generate one-shot executive visual GitHub briefings (inline SVG gauges, bar & donut charts, Dark/Light
  HTML dashboards with PDF print & TL;DR copy, plus automatic head-to-head competitive benchmarking
  against same-niche peers), search and hunt rising, hidden-gem, or upgrade-ready GitHub repositories
  and active builders globally across technical fields (AI, agents, software, Python, TypeScript, Rust,
  CLI, security, web, backend, game, data), analyze any GitHub profile or organization, discover
  under-developed repos (hidden gems, quick wins, revivals, productization), perform deep 5-pillar repo
  health audits (CI, tests, security hygiene, issues, P0/P1/P2 roadmap), map ecosystem clusters, or export
  Archify v1 showcase JSON. Use when the user asks for a fast, beautiful, visual GitHub report/briefing,
  compares a repo against similar tools, searches/discovers trending or niche repos, evaluates a GitHub
  profile/repo, plans upgrades, or mentions know-you-in-github.
license: MIT
metadata:
  version: "1.4.0"
  author: HTL2910
  repository: https://github.com/HTL2910/know-you-in-Github
---

# Know You in GitHub

Zero-dependency AI Agent Skill and CLI (`know-you-in-github` v1.4.0) built for **5-second executive comprehension**, automatic **target-vs-peers competitive analysis**, and magazine-grade **HTML + inline SVG visual reports**.

## Quick Invocation

```bash
node <skill-dir>/bin/know-you-in-github.mjs <command> [args] [options]
# or globally:
know-you-in-github <command> [args] [options]
```

## Command Router

| Goal | Command | Key Flags |
| --- | --- | --- |
| **One-shot Executive Visual Briefing** | `brief <repo\|user\|topic>` | `--html report.html`, `--type auto\|repo\|profile\|topic`, `--lang`, `--mode`, `--probe N`, `--json` |
| Search/hunt repos globally by field | `discover <topic>` / `hunt <topic>` | `--lang`, `--mode rising\|gems\|upgrade\|trending`, `--days N`, `--probe N`, `--html FILE`, `--json` |
| Find active builders in a field | `devs <topic>` | `--lang`, `--days N`, `--limit N`, `--include-orgs`, `--html FILE`, `--json` |
| Find high-potential repos on an account | `opportunities <user-or-url>` | `--category all\|hidden-gem\|quick-win\|revival\|productize`, `--probe N`, `--html FILE`, `--json` |
| Deep 5-pillar repo health audit | `audit <owner/repo-or-url>` | `--html FILE`, `--json`, `--out FILE` |
| Portfolio clusters & domain maturity | `ecosystem <user-or-url>` | `--html FILE`, `--max-pages N`, `--json` |
| Developer / org dossier | `profile <user-or-url>` | `--top N`, `--enrich N`, `--html FILE`, `--json` |
| Match account repos by intent | `match <user-or-url>` | `--need learning\|use\|fork\|contribute\|all`, `--domain`, `--lang`, `--origin`, `--query`, `--json` |
| Side-by-side comparison | `compare <u1> <u2> [u3] [u4]` | `--html FILE`, `--max-pages N`, `--json` |
| Architecture visualization | `arch <user\|owner/repo>` | `--format svg\|archify-json`, `--out FILE` |

## Default Executive UX Rule

Whenever the user wants a **fast, easy-to-read, visually polished briefing**, default to `brief <target> --html <path>.html` (or add `--html` to `discover`, `audit`, `profile`, `opportunities`, `ecosystem`, `compare`):
- Present only the **⚡ Executive Verdict** + **3 Key Takeaways** + **Top 3 Spotlight** in chat, paired with the clickable HTML file link.
- When briefing a repository (`briefType === "repo"`), **ALWAYS include the Head-to-Head Competitive Comparison (`peerComparison`)** from the JSON/Markdown output: state why the target wins (`targetMoat` / `targetWins`), where each peer wins (`peerWins`), and the exact decision rule (`whenToPick`) so the user never has to inspect peers individually.
- The HTML report bundles pure-SVG gauges/charts, competitive benchmarking matrix, Dark/Light mode toggle, Save PDF / Print layout, and 1-click Copy TL;DR.

## References

- Commands, flags, presets, exit codes, and JSON payloads: [CLI Reference](./references/cli-reference.md)
- Discovery velocity modes, 4-need scores, and 5-pillar audit rubric: [Scoring Model](./references/scoring-model.md)

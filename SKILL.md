---
name: know-you-in-github
description: >-
  Search and hunt rising, hidden-gem, or upgrade-ready GitHub repositories and active builders globally
  across technical fields (AI, agents, software, Python, TypeScript, Rust, CLI, security, web, backend,
  game, data), analyze any GitHub profile or organization, discover under-developed repos (hidden gems,
  quick wins, revivals, productization), perform deep 5-pillar repo health audits (CI, tests, security
  hygiene, issues, P0/P1/P2 roadmap), map ecosystem clusters, export standalone Obsidian HTML visual
  boards, or export Archify v1 showcase JSON. Use when the user asks to search/discover trending or niche
  GitHub repos in AI/software/Python/etc., find cool repos or builders to follow, evaluate a GitHub
  profile/repo, plan upgrades, or mentions know-you-in-github.
license: MIT
metadata:
  version: "1.2.0"
  author: HTL2910
  repository: https://github.com/HTL2910/know-you-in-Github
---

# Know You in GitHub

Zero-dependency AI Agent Skill and CLI (`know-you-in-github` v1.2.0) built for active discovery across all of GitHub, 5-second executive hooks, standalone Obsidian HTML visual boards, and deep repo engineering audits.

## Quick Invocation

```bash
node <skill-dir>/bin/know-you-in-github.mjs <command> [args] [options]
# or globally:
know-you-in-github <command> [args] [options]
```

Auth resolves automatically: `--token <pat>` -> `$GITHUB_TOKEN` -> `$GH_TOKEN` -> `gh auth token` (anonymous fallback works too). Tokens are never echoed in output.

## Command Router

| Goal | Command | Key Flags |
| --- | --- | --- |
| Search/hunt repos globally by field | `discover <topic>` / `hunt <topic>` | `--lang python\|ts\|rust`, `--mode rising\|gems\|upgrade\|trending`, `--days N`, `--probe N`, `--html FILE`, `--json` |
| Find active builders in a field | `devs <topic>` | `--lang`, `--days N`, `--limit N`, `--include-orgs`, `--html FILE`, `--json` |
| Find high-potential repos on an account | `opportunities <user-or-url>` | `--category all\|hidden-gem\|quick-win\|revival\|productize`, `--probe N`, `--html FILE`, `--json` |
| Deep 5-pillar repo health audit | `audit <owner/repo-or-url>` | `--html FILE`, `--json`, `--out FILE` |
| Portfolio clusters & domain maturity | `ecosystem <user-or-url>` | `--max-pages N`, `--json` |
| Developer / org dossier | `profile <user-or-url>` | `--top N`, `--enrich N`, `--html FILE`, `--json` |
| Match account repos by intent | `match <user-or-url>` | `--need learning\|use\|fork\|contribute\|all`, `--domain`, `--lang`, `--origin`, `--query`, `--json` |
| Single repo stack & need fit | `repo <owner/repo-or-url>` | `--json`, `--out FILE` |
| Side-by-side comparison | `compare <u1> <u2> [u3] [u4]` | `--max-pages N`, `--json` |
| Architecture visualization | `arch <user\|owner/repo>` | `--format svg\|archify-json`, `--out FILE` |

## Output Rule — Lead With The 5-Second Hook

Never dump raw walls of numbers first. Whenever presenting results from `discover`, `devs`, `audit`, or `opportunities`, **ALWAYS open with**:
1. **1-line Verdict** (what actually stood out + top velocity/score metric)
2. **Top 3 Punchy Picks** with badge (`🔥 Rising Rocket`, `💎 Hidden Gem`, `🛠️ Fork Goldmine`, `🏆 Category Leader`), `Why now` in 1 line, and `Next play` in 1 line
3. Offer or generate `--html <file>` when browsing multiple candidates so the user can scan visually in seconds.

## AI Reasoning Playbooks

### Playbook A — Global Field & Trend Hunting (`discover` + `--html`)
1. Run `discover <topic> --lang <lang> --mode rising --limit 8 --json` (or `--mode gems` / `--mode upgrade`).
2. Probe the #1 pick (`audit <top-repo> --json` or pass `--probe 2`) if the user wants to fork, adopt, or contribute.
3. Lead with the **5-Second Hook**; generate an interactive Obsidian dashboard with `--html <path>` when the user wants visual exploration.

### Playbook B — Improvement & Hidden-Gem Discovery
1. Run `opportunities <user> --probe 3 --limit 10 --json`, then `audit <owner/repo> --json` on top candidates.
2. Group recommendations into **P0 Quick Wins**, **P1 Quality**, and **P2 Growth** using concrete evidence from `audit.tree`, `audit.commits`, and `audit.pulse`.

### Playbook C — Deep Repo Upgrade Plan
1. Run `audit <owner/repo> --json` to inspect `audit.pillars`, `audit.tree.riskyFiles`, `audit.commits.busFactorRisk`, `audit.pulse`, and `audit.upgradeActions`.
2. Flag security hygiene warnings first, then actionable PR/issue opportunities (including `[Bug]` / `[Feature]` issues on healthy Grade-A repos).

### Playbook D — Portfolio & Ecosystem Strategy
1. Run `ecosystem <user> --json` + `opportunities <user> --json` to detect overlapping clusters, missing demos/licenses, and cross-repo synergies.
2. Chain `arch <target> --format archify-json --out diagram.archify.json` into the `archify` skill when architecture diagrams are needed.

## References

- Commands, flags, presets, exit codes, and JSON fields: [CLI Reference](./references/cli-reference.md)
- Domains, velocity modes, 4-need scores, and 5-pillar audit rubric: [Scoring Model](./references/scoring-model.md)

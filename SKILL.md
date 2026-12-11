---
name: know-you-in-github
description: >-
  Analyze any GitHub developer or organization profile, discover high-potential or under-developed
  repositories (hidden gems, quick wins, revivals, productization candidates), perform deep 5-pillar
  repository health audits (CI, tests, packaging, tree hygiene, open issues/PRs, P0/P1/P2 roadmap),
  map portfolio ecosystem clusters and gaps, score repos by intent (learning/use/fork/contribute),
  compare developers side-by-side, and export 4-layer architecture SVGs or Archify v1 showcase JSON.
  Use when the user asks to evaluate a GitHub profile/user/org, find repos with upgrade or growth
  potential, audit repo quality or tech debt, plan improvements across a GitHub portfolio, compare
  GitHub accounts, visualize ecosystem architecture, or mentions know-you-in-github / Know-profile-github.
license: MIT
metadata:
  version: "1.1.0"
  author: HTL2910
  repository: https://github.com/HTL2910/know-you-in-Github
---

# Know You in GitHub

Zero-dependency AI Agent Skill and CLI (`know-you-in-github` v1.1.0) designed for agent reasoning over GitHub profiles, repository upgrade opportunities, deep health audits, ecosystem strategy, and architecture diagrams.

## Quick Invocation

```bash
node <skill-dir>/bin/know-you-in-github.mjs <command> [args] [options]
# or globally:
know-you-in-github <command> [args] [options]
```

Auth resolves automatically: `--token <pat>` -> `$GITHUB_TOKEN` -> `$GH_TOKEN` -> `gh auth token` (anonymous fallback at 60 req/hr). Tokens never appear in stdout/stderr or JSON outputs.

## Command Router

| Goal | Command | Key Flags |
| --- | --- | --- |
| Find high-potential repos to improve | `opportunities <user-or-url>` | `--category all\|hidden-gem\|quick-win\|revival\|productize`, `--probe N`, `--limit N`, `--json` |
| Deep 5-pillar repo health audit | `audit <owner/repo-or-url>` | `--json`, `--out FILE` |
| Portfolio clusters & domain maturity | `ecosystem <user-or-url>` | `--max-pages N`, `--json` |
| Developer / org dossier | `profile <user-or-url>` | `--top N`, `--enrich N`, `--max-pages N`, `--json` |
| Recommend repos by intent | `match <user-or-url>` | `--need learning\|use\|fork\|contribute\|all`, `--domain`, `--lang`, `--origin`, `--query`, `--sort`, `--limit N`, `--json` |
| Single repo overview & stack | `repo <owner/repo-or-url>` | `--json`, `--out FILE` |
| Side-by-side comparison | `compare <u1> <u2> [u3] [u4]` | `--max-pages N`, `--json` |
| Architecture visualization | `arch <user\|owner/repo>` | `--format svg\|archify-json`, `--out FILE` |

## AI Reasoning Playbooks

Follow these multi-step workflows whenever the user asks open-ended improvement, portfolio, or technical-strategy questions instead of stopping at raw tables:

### Playbook A — Improvement & Hidden-Gem Discovery
1. Run `opportunities <user> --probe 3 --limit 10 --json` to score original repos across `hidden-gem`, `quick-win`, `revival`, and `productize` with live tree/CI/test/release checks on the top 3 candidates.
2. Take the top 2–3 highest-potential repositories (`opportunityScore`) and run `audit <owner/repo> --json` on each.
3. Synthesize a concrete engineering proposal grouped by **P0 Quick Wins** (security hygiene, LICENSE, CI workflow, README quickstart), **P1 Quality** (tests, linter, issue triage, discoverability), and **P2 Growth** (releases, Pages/demo, package/Agent-Skill distribution).

### Playbook B — Deep Repo Upgrade Plan
1. Run `audit <owner/repo> --json` to inspect `audit.pillars`, `audit.tree.riskyFiles`, `audit.commits.busFactorRisk`, `audit.pulse`, and `audit.upgradeActions`.
2. Highlight security/hygiene defects first (e.g. committed `.env`/keys/oversized blobs), then rank missing engineering multipliers by Effort vs Impact using concrete evidence (missing files, unanswered issue count, commit cadence).

### Playbook C — Portfolio & Ecosystem Strategy
1. Run `ecosystem <user> --json` + `opportunities <user> --json`.
2. Report which engineering domains have code volume yet lack live demos/releases/licenses (`ecosystem.domainMaturity`), recommend consolidating or cross-linking duplicate projects (`ecosystem.clusters`), and propose concrete cross-repo integrations (`ecosystem.synergies`).
3. If the user wants a visual architecture artifact, chain `arch <target> --format archify-json --out diagram.archify.json` into the `archify` skill.

## Rules

- **Prefer `--json` when chaining commands** so scores, evidence arrays, and `upgradeActions` stay lossless; omit `--json` when a clean Markdown report is the end product.
- **Keep live calls proportional:** use `--probe 3` rather than probing dozens of repos unprompted so rate limits stay healthy.
- **Exit codes:** `0` success, `1` API/network error, `2` invalid CLI input or unknown flag.

## References

- All commands, flags, exit codes, and JSON payloads: [CLI Reference](./references/cli-reference.md)
- Domains, 4-need scores, opportunity buckets, and 5-pillar audit rubric: [Scoring Model](./references/scoring-model.md)

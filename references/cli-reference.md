# CLI Reference — `know-you-in-github` v1.5.0

## Invocation

```bash
know-you-in-github <command> [arguments] [options]
```

## Authentication Precedence

1. `--token <pat>` CLI flag
2. `GITHUB_TOKEN` environment variable
3. `GH_TOKEN` environment variable
4. `gh auth token` CLI subprocess fallback (disabled if `--no-gh-auth` or `KNOW_GITHUB_NO_GH_AUTH=1`)
5. Anonymous GitHub REST requests

## One-Shot Executive Briefing

### `brief <repo|user|topic>`
Auto-detects target type (`repo` when `owner/repo` or GitHub repo URL, `topic` for domain presets / `--lang` / `--mode` / phrases, otherwise `profile`) unless overridden with `--type <auto|repo|profile|topic>`.

- `--audience <plain|tech>` (default: `plain`):
  - `plain`: everyday-user-friendly summary (`Quick Verdict`, `Highlights & Things To Keep In Mind`, `Compared With Similar Projects`) without devops jargon; HTML `--html` shows clean plain cards and collapses developer audit tables under `<details>`.
  - `tech`: full engineering brief (`🎯 3 Key Takeaways`, `⚔️ Competitive Comparison`, and expanded 5-pillar CI/test/P0-P2 roadmap in HTML).
- `--no-peers`: skip rising-peer discovery when briefing a single repository.
- Also accepts `--lang`, `--mode`, `--days`, `--limit`, `--probe`, `--fixture`, `--out`.

## Discovery Commands (Global GitHub Search)

### `discover <topic-or-domain>` (alias: `hunt`)
Searches active GitHub repositories globally using compact domain presets (`ai`, `agents`, `software`, `web`, `backend`, `cli`, `security`, `mobile`, `game`, `data`, `devtools`, `automation`, `systems`), programming language names (`python`, `rust`, `typescript`, `go`, ...), or free-text queries.

- `--lang <language>`: restrict to `language:<lang>`
- `--mode <rising|gems|upgrade|trending>` (default: `rising`)
  - `rising`: created recently + high `★/day` velocity (automatic fallback without `created:` cap if niche `< 3` hits)
  - `gems`: `stars:50..2500`, active recent codebase
  - `upgrade`: active repos with open issues / missing polish
  - `trending`: `stars:>=200` category leaders
- `--days <n>` (default: `90`), `--limit <n>` (default: `10`), `--probe <n>` (live CI/test/release check on top N)
- `--html <file>`: export interactive dark-Obsidian visual discovery board
- `--fixture <file>`, `--json`, `--out <file>`

### `devs <topic-or-domain>`
Discovers and ranks individual builders actively shipping repositories in `<topic-or-domain>`.

- `--lang <language>`, `--days <n>`, `--limit <n>`, `--include-orgs`, `--html <file>`, `--json`, `--out <file>`

## Account & Repository Commands

### `opportunities <user-or-url>`
- `--category <all|hidden-gem|quick-win|revival|productize>`, `--probe <n>`, `--limit <n>`, `--html <file>`, `--json`, `--out <file>`

### `audit <owner/repo-or-url>`
- Deep 5-pillar scorecard, tree hygiene, commits, issue/PR pulse, P0/P1/P2 roadmap. Supports `--html <file>`, `--json`, `--out <file>`.

### `ecosystem <user-or-url>`
- Domain maturity matrix, pairwise overlap clusters, portfolio gaps, synergies.

### `profile <user-or-url>`
- `--top <n>`, `--enrich <n>`, `--max-pages <n>`, `--html <file>`, `--json`, `--out <file>`

### `match <user-or-url>`
- `--need <learning|use|fork|contribute|all>`, `--domain`, `--lang`, `--origin`, `--query`, `--sort`, `--limit <n>`, `--json`

### `repo <owner/repo-or-url>` / `compare <u1> <u2> [u3] [u4]` / `arch <user|owner/repo>`
- Unchanged from v1.0/v1.1; `--format svg|archify-json` on `arch`.

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Runtime or GitHub API failure (`NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMIT`, `NETWORK`, `HTTP_ERROR`) |
| `2` | Invalid arguments, malformed username/repo target, or unknown flag |

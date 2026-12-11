# CLI Reference — `know-you-in-github` v1.1.0

## Invocation

```bash
know-you-in-github <command> [arguments] [options]
```

## Authentication Precedence

1. `--token <pat>` CLI flag
2. `GITHUB_TOKEN` environment variable
3. `GH_TOKEN` environment variable
4. `gh auth token` CLI subprocess fallback (disabled if `--no-gh-auth` or `KNOW_GITHUB_NO_GH_AUTH=1`)
5. Anonymous GitHub REST requests (60 requests/hour limit)

Tokens are passed solely via `Authorization: Bearer ...` headers and are never printed to stdout, stderr, or saved files.

## Commands

### `opportunities <user-or-url>`
Scans repositories of `<user>` and ranks original projects with the strongest improvement or growth upside across 4 buckets (`hidden-gem`, `quick-win`, `revival`, `productize`).

- `--category <all|hidden-gem|quick-win|revival|productize>` (default: `all`)
- `--probe <n>`: inspect live `/git/trees/{branch}?recursive=1` + `/releases` for top `n` candidates to catch missing CI, tests, releases, and risky files (default: `0`).
- `--limit <n>` (default: `12`), `--max-pages <n>` (default: `10`), `--fixture <file>`, `--json`, `--out <file>`.
- `--json` payload: `{ username, totalEvaluated, matchedCount, category, probeCount, bucketCounts, opportunities, summaryInsights, truncated, rateLimit, generatedAt }`.

### `audit <owner/repo-or-url>`
Runs a deep single-repository health inspection over metadata, README, live language breakdown, recursive git tree, 20 recent commits, top contributors, open issues/PRs, and releases.

- `--fixture <file>` (reads `audit` or `audits[repo]`), `--json`, `--out <file>`.
- `--json` payload: `{ owner, repo, fullName, analyzed, languages, readmeText, audit: { healthScore, grade, upgradePotentialScore, pillars, tree, commits, pulse, upgradeActions }, rateLimit, generatedAt }`.

### `ecosystem <user-or-url>`
Evaluates domain maturity rates (demo %, license %, activity), clusters overlapping/duplicate repositories by shared signals, and surfaces portfolio gaps and cross-repo synergies.

- `--max-pages <n>`, `--fixture <file>`, `--json`, `--out <file>`.
- `--json` payload: `{ username, profile, summary, ecosystem: { username, totalRepos, domainMaturity, clusters, portfolioGaps, synergies }, truncated, rateLimit, generatedAt }`.

### `profile <user-or-url>`
Synthesizes developer/org dossier, domains, tech stack, strengths, and top flagship repos.

- `--top <n>` (default: `10`), `--enrich <n>` (default: `0`), `--max-pages <n>` (default: `10`), `--fixture <file>`, `--json`, `--out <file>`.

### `match <user-or-url>`
Filters and ranks repositories by intent and technical dimensions.

- `--need <learning|use|fork|contribute|all>` (default: `learning`)
- `--domain <name>`, `--lang <name>`, `--origin <all|original|fork|active>`, `--query <text>`
- `--sort <need|stars|forks|updated|name>`, `--limit <n>` (default: `15`), `--json`, `--out <file>`.

### `repo <owner/repo-or-url>`
Fetches `/repos/{owner}/{repo}`, README, and `/languages` for a single repository and computes 4-need scores.

### `compare <u1> <u2> [u3] [u4]`
Compares 2 to 4 GitHub profiles side-by-side and extracts shared domains, languages, and tech stack.

### `arch <user|owner/repo>`
Exports standalone Obsidian SVG (`--format svg`) or Archify schema v1 `showcase` JSON (`--format archify-json`).

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Runtime or GitHub API failure (`NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMIT`, `NETWORK`, `HTTP_ERROR`) |
| `2` | Invalid arguments, malformed username/repo target, or unknown flag |

# CLI Reference — `know-you-in-github` v1.0.0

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

Tokens are passed solely via `Authorization: Bearer ...` headers and are never written to stdout, stderr, or saved files.

## Commands

### `profile <user-or-url>`
Accepts a GitHub handle (`HTL2910`) or profile URL (`https://github.com/HTL2910`).

- `--top <n>`: number of top repositories rendered in the Markdown table (default: `10`).
- `--enrich <n>`: fetch live README and `/languages` breakdown for top `n` flagship candidates (default: `0`).
- `--max-pages <n>`: max 100-repo pages to paginate (default: `10`, up to 1,000 repos).
- `--fixture <file>`: load `{ profile, repos, enrichments? }` JSON offline.
- `--json`: emit `{ username, profile, summary, repos, truncated, rateLimit, generatedAt }`.
- `--out <file>`: write output to `<file>` and print a short receipt (or JSON receipt when `--json` is also set).

### `match <user-or-url>`
Filters and ranks repositories by intent and technical dimensions.

- `--need <learning|use|fork|contribute|all>` (default: `learning`; scores below `35` are filtered out unless `all`)
- `--domain <name>` (default: `all`)
- `--lang <name>` (default: `all`, or `(None)`)
- `--origin <all|original|fork|active>` (default: `all`)
- `--query <text>`: space-separated case-insensitive terms matched across name, description, domain, topics, tech stack, and capabilities
- `--sort <need|stars|forks|updated|name>` (default: `need` when `--need` != `all`, else `updated`)
- `--limit <n>` (default: `15`)
- `--json`: emit `{ username, profile, summary, criteria, matchedCount, matches, rateLimit, generatedAt }`.

### `repo <owner/repo-or-url>`
Fetches `/repos/{owner}/{repo}`, README, and `/languages` for a single repository.
Accepts `owner/repo` or `https://github.com/owner/repo(.git)`.

- `--json`: emit `{ owner, repo, fullName, analyzed, languages, readmeText, rateLimit, generatedAt }`.

### `compare <u1> <u2> [u3] [u4]`
Compares 2 to 4 GitHub profiles side-by-side and extracts shared domains, shared languages, and shared tech stack.

- Supports repeated `--fixture <file>` arguments mapped positionally to `<u1>..<u4>` during offline tests.
- `--json`: emit `{ profiles, sharedDomains, sharedLanguages, sharedTechStack, generatedAt }`.

### `arch <user|owner/repo>`
Auto-detects profile vs repository target (`owner/repo` contains `/`) and exports architecture visuals.

- `--format <svg|archify-json>` (default: `svg`)
  - `svg`: standalone Obsidian-themed SVG (`1120x480` 4-layer map for profiles, `980x400` architecture card for repos) with XML-escaped labels.
  - `archify-json`: Archify schema v1 `architecture` spec (`quality_profile: "showcase"`, guided views, region boundary, summary cards).

## Exit Codes

| Code | Meaning |
| --- | --- |
| `0` | Success |
| `1` | Runtime or GitHub API failure (`NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMIT`, `NETWORK`, `HTTP_ERROR`) |
| `2` | Invalid arguments, malformed username/repo target, or unknown flag |

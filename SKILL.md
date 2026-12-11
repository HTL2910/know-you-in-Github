---
name: know-you-in-github
description: >-
  Analyze any GitHub developer or organization profile, classify repositories by domain and tech stack,
  score repos by user intent (learn/reference, direct use, fork/extend, contribute), inspect individual
  repositories with README & live language breakdown, compare multiple GitHub developers side-by-side,
  and export standalone 4-layer architecture SVGs or Archify v1 showcase JSON specs. Use when the user
  asks to evaluate a GitHub profile/user/org, find what someone builds on GitHub, recommend repos to
  learn/use/fork/contribute, compare GitHub accounts, map a GitHub ecosystem architecture, or mentions
  know-you-in-github / Know-profile-github.
license: MIT
metadata:
  version: "1.0.0"
  author: HTL2910
  repository: https://github.com/HTL2910/know-you-in-Github
---

# Know You in GitHub

Zero-dependency AI Agent Skill and CLI (`know-you-in-github` v1.0.0) that evaluates GitHub profiles, classifies repositories across 7 engineering domains, scores intent across 4 needs, compares developers side-by-side, and exports architecture SVGs or Archify v1 `showcase` JSON specs.

## Quick Invocation

Run from the installed skill directory or via globally linked binary:

```bash
node <skill-dir>/bin/know-you-in-github.mjs <command> [args] [options]
# or when linked / installed via npm:
know-you-in-github <command> [args] [options]
```

Auth resolves automatically in priority order: `--token <pat>` -> `$GITHUB_TOKEN` -> `$GH_TOKEN` -> `gh auth token` (unauthenticated fallback works at 60 req/hr). Tokens are never echoed in stdout/stderr or JSON output.

## Command Router

| Goal | Command | Key Flags |
| --- | --- | --- |
| Developer / org dossier | `profile <user-or-url>` | `--top N`, `--enrich N`, `--max-pages N`, `--json` |
| Recommend repos by intent | `match <user-or-url>` | `--need learning\|use\|fork\|contribute\|all`, `--domain`, `--lang`, `--origin`, `--query`, `--sort`, `--limit N`, `--json` |
| Single repo deep-dive | `repo <owner/repo-or-url>` | `--json`, `--out FILE` |
| Side-by-side comparison | `compare <u1> <u2> [u3] [u4]` | `--max-pages N`, `--json` |
| Architecture visualization | `arch <user\|owner/repo>` | `--format svg\|archify-json`, `--out FILE` |

## Agent Workflow

1. **Prefer `--json` when reasoning or chaining** so exact fields (`summary`, `needScores`, `strengths`, `flagshipRepos`, `rateLimit`) remain structured and unambiguous. Omit `--json` when you want clean Markdown ready to display directly.
2. **Respect GitHub API quota:** start with `profile <user> --top 10`. Use `--enrich 3` on `profile` or `repo <owner/repo>` only when live README excerpts and byte-level language breakdowns are needed.
3. **Need-based recommendations:** pass `--need use` when the user wants ready-to-run tools, `--need fork` for extensible bases, `--need contribute` for open PR opportunities, or `--need learning` for study material.
4. **Interactive diagram pipeline (`arch` + `archify`):** when the user asks for an interactive HTML architecture explorer, export `--format archify-json --out diagram.archify.json` and pass it directly to the `archify` skill (`archify validate architecture` + `archify deliver architecture`).
5. **Handle errors explicitly:** exit code `2` indicates invalid input/arguments; exit code `1` reports GitHub API `NOT_FOUND`, `UNAUTHORIZED`, `RATE_LIMIT`, or network errors without leaking credentials.

## References

- Detailed flags, exit codes, and JSON schemas: [CLI Reference](./references/cli-reference.md)
- Domain classification rules and 0-100 need scoring rubric: [Scoring Model](./references/scoring-model.md)

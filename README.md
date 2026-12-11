# know-you-in-Github

[![Version](https://img.shields.io/badge/version-1.0.0-38bdf8?style=flat-square)](https://github.com/HTL2910/know-you-in-Github/releases/tag/v1.0.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](./LICENSE)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-a78bfa?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-fbbf24?style=flat-square)](#)
[![Agent Skill](https://img.shields.io/badge/AI%20Agent-Skill-0ea5e9?style=flat-square)](./SKILL.md)

**AI Agent Skill & zero-dependency Node CLI** built from the analysis engine of [Know-profile-github](https://htl2910.github.io/Know-profile-github/). Evaluate any GitHub developer or organization, classify repositories across 7+ engineering domains, score every repository against 4 intents (`learning`, `use`, `fork`, `contribute`), inspect individual repositories, compare up to 4 developers side-by-side, and export standalone 4-layer architecture SVGs or [Archify](https://github.com/tt-a1i/archify) v1 `showcase` JSON specs.

---

## Install

### As an AI Agent Skill (Antigravity / Claude Code / Codex)

```bash
npx skills add HTL2910/know-you-in-Github
```

Or copy this repository directly into `.agents/skills/know-you-in-github/`.

### As a CLI Tool

```bash
# Run directly from GitHub
npx github:HTL2910/know-you-in-Github profile octocat --top 5

# Install globally from GitHub v1.0.0 tag
npm install -g github:HTL2910/know-you-in-Github#v1.0.0
know-you-in-github --version
```

---

## Usage Examples

```bash
# 1. Developer profile dossier (Markdown or structured --json)
know-you-in-github profile HTL2910 --top 10
know-you-in-github profile HTL2910 --enrich 3 --json

# 2. Match repositories by need (learning | use | fork | contribute | all)
know-you-in-github match HTL2910 --need fork --origin original --limit 5
know-you-in-github match https://github.com/torvalds --need learning --lang C --json

# 3. Single repository deep-dive (live README + language bytes + 4-need scores)
know-you-in-github repo HTL2910/Know-profile-github

# 4. Compare 2 to 4 GitHub accounts side-by-side
know-you-in-github compare HTL2910 tt-a1i

# 5. Export standalone SVG or Archify v1 showcase JSON
know-you-in-github arch HTL2910 --format svg --out ./profile-arch.svg
know-you-in-github arch HTL2910/Know-profile-github --format archify-json --out ./repo.archify.json
```

### Combine with Archify Interactive HTML

```bash
know-you-in-github arch HTL2910 --format archify-json --out ./ecosystem.archify.json
archify deliver architecture ./ecosystem.archify.json ./ecosystem.html --quality showcase --json
```

---

## Authentication & Safety

- Resolves auth tokens automatically: `--token` -> `$GITHUB_TOKEN` -> `$GH_TOKEN` -> `gh auth token` (or anonymous 60 req/hr fallback).
- Zero runtime npm dependencies (`node >= 18` built-ins only).
- Strict input sanitization (`lib/sanitize.js`), URL host validation (`parseRepoTarget`), and XML entity escaping in SVG exports.

## Development & Tests

```bash
npm test
npm run lint:skill
```

## Companion Web Workbench

Explore interactively in the browser at [htl2910.github.io/Know-profile-github](https://htl2910.github.io/Know-profile-github/).

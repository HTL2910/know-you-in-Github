# know-you-in-Github

[![Version](https://img.shields.io/badge/version-1.1.0-38bdf8?style=flat-square)](https://github.com/HTL2910/know-you-in-Github/releases/tag/v1.1.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](./LICENSE)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-a78bfa?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-fbbf24?style=flat-square)](#)
[![Agent Skill](https://img.shields.io/badge/AI%20Agent-Skill-0ea5e9?style=flat-square)](./SKILL.md)

**AI Agent Skill & zero-dependency Node CLI** built from the analysis engine of [Know-profile-github](https://htl2910.github.io/Know-profile-github/). Built specifically for AI coding agents and technical reviewers: discover high-potential repositories ready to upgrade, audit codebase engineering health (CI, tests, security hygiene, open issues, bus factor), map portfolio ecosystems, compare developers, and export [Archify](https://github.com/tt-a1i/archify) v1 `showcase` architecture specs.

---

## Install

### As an AI Agent Skill (Antigravity / Claude Code / Codex)

```bash
npx skills add HTL2910/know-you-in-Github
```

### As a CLI Tool

```bash
# Run directly from GitHub
npx github:HTL2910/know-you-in-Github opportunities HTL2910 --probe 3

# Install globally from GitHub v1.1.0 tag
npm install -g github:HTL2910/know-you-in-Github#v1.1.0
know-you-in-github --version
```

---

## Commands & Examples

### AI Deep Analysis (New in v1.1.0)

```bash
# 1. Discover high-potential, under-packaged, or revivable repos (with live CI/test/release probe on top 3)
know-you-in-github opportunities HTL2910 --probe 3 --limit 10
know-you-in-github opportunities HTL2910 --category productize --json

# 2. Deep 5-pillar repository health audit + prioritized P0/P1/P2 upgrade roadmap
know-you-in-github audit HTL2910/Know-profile-github
know-you-in-github audit HTL2910/Know-profile-github --json

# 3. Domain maturity matrix, overlapping repo clusters, portfolio gaps & synergies
know-you-in-github ecosystem HTL2910 --json
```

### Core Profiling & Architecture Commands

```bash
# Developer dossier
know-you-in-github profile HTL2910 --top 10 --enrich 3

# Match repos by intent (learning | use | fork | contribute | all)
know-you-in-github match HTL2910 --need fork --origin original --limit 5

# Single repository inspection (README + live language breakdown)
know-you-in-github repo HTL2910/Know-profile-github

# Compare 2-4 GitHub accounts side-by-side
know-you-in-github compare HTL2910 tt-a1i

# Export standalone 4-layer SVG or Archify v1 showcase JSON
know-you-in-github arch HTL2910 --format svg --out ./profile-arch.svg
know-you-in-github arch HTL2910/Know-profile-github --format archify-json --out ./repo.archify.json
```

### AI Agent Playbooks (`SKILL.md`)

1. **Improvement Discovery:** `opportunities --probe 3 --json` -> `audit --json` on top candidates -> concrete P0/P1/P2 upgrade plan.
2. **Repo Health & Tech Debt:** `audit --json` surfaces committed `.env`/keys, missing CI/tests, unanswered issues, bus-factor risk, and release gaps.
3. **Portfolio Strategy:** `ecosystem --json` spots domains lacking demos/licenses, flags overlapping clusters suited for consolidation, and chains into Archify HTML visuals.

---

## Development & Tests

```bash
npm test
npm run lint:skill
```

## Companion Web Workbench

Explore interactively in the browser at [htl2910.github.io/Know-profile-github](https://htl2910.github.io/Know-profile-github/).

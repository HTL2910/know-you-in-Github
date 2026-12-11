# know-you-in-Github

[![Version](https://img.shields.io/badge/version-1.2.0-38bdf8?style=flat-square)](https://github.com/HTL2910/know-you-in-Github/releases/tag/v1.2.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](./LICENSE)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-a78bfa?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-fbbf24?style=flat-square)](#)
[![Agent Skill](https://img.shields.io/badge/AI%20Agent-Skill-0ea5e9?style=flat-square)](./SKILL.md)

**AI Agent Skill & zero-dependency Node CLI** built for instant GitHub discovery and engineering triage. Hunt rising repositories and hidden gems globally across **AI, software, Python, TypeScript, Rust, CLI, security**, rank active builders, open standalone **Obsidian HTML visual boards (`--html`)**, audit any repo across 5 engineering pillars, and export [Archify](https://github.com/tt-a1i/archify) v1 `showcase` specs.

---

## Install

### As an AI Agent Skill (Antigravity / Claude Code / Codex)

```bash
npx skills add HTL2910/know-you-in-Github
```

### As a CLI Tool

```bash
# Hunt rising AI Python repos right now:
npx github:HTL2910/know-you-in-Github discover ai --lang python --mode gems

# Or install globally from v1.2.0:
npm install -g github:HTL2910/know-you-in-Github#v1.2.0
know-you-in-github --version
```

---

## Commands & Examples

### Global Discovery & Visual Boards (New in v1.2.0)

```bash
# 1. Hunt rising / hidden-gem / upgrade-ready repos by domain & language + export HTML board
know-you-in-github discover ai --lang python --mode rising --limit 8 --html ./ai-python.html
know-you-in-github hunt software --lang typescript --mode gems --probe 2
know-you-in-github discover security --mode upgrade --days 60

# 2. Find top active builders shipping repos in a field
know-you-in-github devs ai --lang python --limit 10 --html ./ai-builders.html
```

### Deep Account & Repository Intelligence

```bash
# Discover hidden gems, quick wins & revival targets on a profile
know-you-in-github opportunities HTL2910 --probe 3 --html ./opportunities.html

# 5-pillar repository health audit (CI, tests, hygiene, PR/issue pulse, P0-P2 roadmap)
know-you-in-github audit morluto/rea --html ./rea-audit.html

# Portfolio clusters & domain maturity
know-you-in-github ecosystem HTL2910

# Developer dossier, intent matching, comparison & Archify diagrams
know-you-in-github profile HTL2910 --top 10 --enrich 3
know-you-in-github match HTL2910 --need fork --origin original --limit 5
know-you-in-github compare HTL2910 tt-a1i
know-you-in-github arch HTL2910 --format archify-json --out ./profile.archify.json
```

---

## Development & Tests

```bash
npm test
npm run lint:skill
```

## Companion Web Workbench

Explore interactively in the browser at [htl2910.github.io/Know-profile-github](https://htl2910.github.io/Know-profile-github/).

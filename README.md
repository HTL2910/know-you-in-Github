# know-you-in-Github

[![Version](https://img.shields.io/badge/version-1.3.0-38bdf8?style=flat-square)](https://github.com/HTL2910/know-you-in-Github/releases/tag/v1.3.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](./LICENSE)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-a78bfa?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-fbbf24?style=flat-square)](#)
[![Agent Skill](https://img.shields.io/badge/AI%20Agent-Skill-0ea5e9?style=flat-square)](./SKILL.md)

**AI Agent Skill & zero-dependency Node CLI** for **5-second GitHub comprehension**. Run a single `brief <target> --html report.html` on any repository, developer, or field (`ai`, `software`, `python`, `rust`, ...) to generate a magazine-grade **Executive Visual Report** with inline SVG gauges/charts, Dark/Light toggle, Print/PDF export, and 1-click TL;DR copy.

---

## Install

### As an AI Agent Skill (Antigravity / Claude Code / Codex)

```bash
npx skills add HTL2910/know-you-in-Github
```

### As a CLI Tool

```bash
# Generate an instant visual executive briefing:
npx github:HTL2910/know-you-in-Github brief ai --lang python --mode gems --html ./ai-brief.html

# Or install globally from v1.3.0:
npm install -g github:HTL2910/know-you-in-Github#v1.3.0
know-you-in-github --version
```

---

## Commands & Examples

### One-Shot Executive Briefings (New in v1.3.0)

```bash
# Auto-detects repo, user profile, or field and builds an SVG-chart visual HTML briefing:
know-you-in-github brief morluto/rea --html ./rea-brief.html
know-you-in-github brief HTL2910 --probe 2 --html ./htl2910-brief.html
know-you-in-github brief ai --lang python --mode rising --html ./ai-python-brief.html
```

### Global Discovery, Audits & Ecosystem

```bash
# Hunt rising / hidden-gem / upgrade-ready repos by domain & language
know-you-in-github discover ai --lang python --mode rising --limit 8 --html ./ai-python.html
know-you-in-github devs ai --lang python --limit 10 --html ./ai-builders.html

# Discover hidden gems, quick wins & revival targets on a profile
know-you-in-github opportunities HTL2910 --probe 3 --html ./opportunities.html

# 5-pillar repository health audit (CI, tests, hygiene, PR/issue pulse, P0-P2 roadmap)
know-you-in-github audit morluto/rea --html ./rea-audit.html

# Portfolio clusters & side-by-side comparisons (+ HTML boards)
know-you-in-github ecosystem HTL2910 --html ./ecosystem.html
know-you-in-github compare HTL2910 tt-a1i --html ./compare.html
```

---

## Development & Tests

```bash
npm test
npm run lint:skill
```

## Companion Web Workbench

Explore interactively in the browser at [htl2910.github.io/Know-profile-github](https://htl2910.github.io/Know-profile-github/).

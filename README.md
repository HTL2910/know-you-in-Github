# know-you-in-Github

[![Version](https://img.shields.io/badge/version-1.5.0-38bdf8?style=flat-square)](https://github.com/HTL2910/know-you-in-Github/releases/tag/v1.5.0)
[![License: MIT](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](./LICENSE)
[![Dependencies: Zero](https://img.shields.io/badge/dependencies-zero-a78bfa?style=flat-square)](#)
[![Node](https://img.shields.io/badge/node-%3E%3D18-fbbf24?style=flat-square)](#)
[![Agent Skill](https://img.shields.io/badge/AI%20Agent-Skill-0ea5e9?style=flat-square)](./SKILL.md)

**AI Agent Skill & zero-dependency Node CLI** built for **5-second GitHub comprehension**. Run a single `brief <target> --html report.html` on any repository, developer profile, or technical field (`ai`, `software`, `python`, `rust`, ...) to generate a magazine-grade **Executive Visual Report** with inline SVG gauges/charts, Dark/Light mode toggle, 1-click Copy TL;DR, and Print/PDF export.

---

## Visual Briefing Preview

### 1. Everyday Summary (`--audience plain`, default)

Clean 5-second overview, side-by-side comparison vs similar projects, and collapsible developer metrics (`brief https://github.com/Aditya1404Sal/wasmdroid --html report.html`):

![Everyday Plain Summary Preview](./docs/screenshots/v1.5-plain-summary.png)

### 2. Developer Audit & Competitive Benchmarking Matrix (`--audience tech`)

Full head-to-head table, moat vs gaps analysis, 5-pillar health scorecard, and P0–P2 roadmap (`--audience tech`):

![Developer Audit and Competitive Matrix Preview](./docs/screenshots/v1.5-tech-benchmark.png)

### 3. Global Field & Trend Discovery (`brief ai --lang python --mode gems`)

Velocity (`★/day`) & top builder SVG charts with instant filterable repo cards:

![Global Field Discovery Preview](./docs/screenshots/v1.5-field-discovery.png)

---

## Capabilities at a Glance

| Capability | Command | Output |
| --- | --- | --- |
| **One-Shot Executive Briefing** | `brief <repo\|user\|topic>` | Auto-detects target type; outputs ⚡ 5-Second Verdict + 3 Key Takeaways + **Head-to-Head Peer Comparison (`targetWins` / `peerWins` / `whenToPick`)** + SVG-chart HTML report (`--html`) |
| **Global Repo Discovery** | `discover <topic>` / `hunt <topic>` | Searches across GitHub (`rising` `★/day` velocity, `gems`, `upgrade`, `trending`) by field preset (`ai`, `agents`, `software`, `cli`, `security`...) & `--lang` |
| **Active Builder Discovery** | `devs <topic>` | Ranks active developers shipping in a niche by total stars & peak `★/day` velocity |
| **Account Upgrade Radar** | `opportunities <user>` | Surfaces `hidden-gem`, `quick-win`, `revival`, and `productize` candidates (with optional `--probe N` live tree inspection) |
| **5-Pillar Repo Audit** | `audit <owner/repo>` | Scores Structure & Packaging, CI/CD & Testing, Docs & Onboarding, Release & Distribution, Community & Pulse (`A–F` + P0/P1/P2 roadmap) |
| **Ecosystem Strategy** | `ecosystem <user>` | Computes domain maturity rates, detects overlapping project clusters, and surfaces portfolio gaps & cross-repo synergies |
| **Profile, Match & Compare** | `profile` · `match` · `repo` · `compare` | Evaluates developer focus, scores repos against 4 intents (`learning`, `use`, `fork`, `contribute`), and compares 2–4 accounts side-by-side |
| **Architecture Diagrams** | `arch <user\|owner/repo>` | Exports standalone 4-layer Obsidian SVGs or [Archify](https://github.com/tt-a1i/archify) v1 `showcase` JSON specs |

---

## Install

### As an AI Agent Skill (Antigravity / Claude Code / Codex)

```bash
npx skills add HTL2910/know-you-in-Github
```

### As a CLI Tool

```bash
# Generate an instant visual executive briefing:
npx github:HTL2910/know-you-in-Github brief https://github.com/Aditya1404Sal/wasmdroid --html ./wasmdroid-brief.html

# Or install globally from v1.5.0:
npm install -g github:HTL2910/know-you-in-Github#v1.5.0
know-you-in-github --version
```

---

## Usage Examples

```bash
# 1. Visual Briefings: everyday plain mode (default) or deep developer mode (--audience tech)
know-you-in-github brief Aditya1404Sal/wasmdroid --html ./wasmdroid-brief.html
know-you-in-github brief Aditya1404Sal/wasmdroid --audience tech --html ./wasmdroid-audit.html
know-you-in-github brief HTL2910 --probe 2 --html ./htl2910-brief.html
know-you-in-github brief ai --lang python --mode gems --html ./ai-python-brief.html

# 2. Global Field & Builder Hunting
know-you-in-github discover ai --lang python --mode rising --limit 8 --html ./ai-python.html
know-you-in-github hunt "reverse engineering" --mode rising --limit 5
know-you-in-github devs ai --lang python --limit 10 --html ./ai-builders.html

# 3. Deep Repo Audits, Opportunities & Ecosystem Maps
know-you-in-github opportunities HTL2910 --probe 3 --html ./opportunities.html
know-you-in-github audit morluto/rea --html ./rea-audit.html
know-you-in-github ecosystem HTL2910 --html ./ecosystem.html
know-you-in-github compare HTL2910 tt-a1i --html ./compare.html

# 4. Archify Architecture Export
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

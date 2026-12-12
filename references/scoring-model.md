# Scoring, Discovery Velocity & Deep Audit Model

## Global Discovery Modes (`discover` / `hunt`)

1. **`rising`**: weights star velocity (`stars / ageDays`), recency (`<=14d` boost), valid license, and clarity.
2. **`gems`**: spotlights `50..2500` star active projects with real code volume (`size >= 80`), MIT/Apache licenses, and strong `use`/`fork` scores while down-ranking thin link lists.
3. **`upgrade`**: targets active repos with `open_issues_count >= 5` or missing demo/license/CI — best candidates to fork or improve via PRs.
4. **`trending`**: ranks established `>=200` star category leaders by traction and activity.

Visual badges assigned per repo: `🔥 Rising Rocket`, `💎 Hidden Gem`, `🛠️ Fork Goldmine`, `🏆 Category Leader`, `⚡ Active Pick`.

## Builder Discovery (`devs`)

Aggregates search results by owner (filtering out Organizations unless `--include-orgs`), scoring across matching repository count, total stars, and peak `★/day` velocity.

## Competitive Benchmarking (`peerComparison` in `brief`)

For single-repository briefings, `compareTargetWithPeers` benchmarks the audited repository against up to 3 active same-niche peers (`targetMoat`, `targetGaps`, `bottomLine`, and per-peer `targetWins`, `peerWins`, `whenToPick`) across license tier (`permissive` vs `copyleft`/`none`), star velocity (`★/day`), open-issue backlog cleanliness, browser/WASM or hosted demo readiness, and Direct Use / Contribute fit.

## 4-Need Intent Rubric (`0-100`)

`learning` (study/docs), `use` (ready binaries/demos), `fork` (extensible original bases), `contribute` (active projects with open issues).

## Opportunity Buckets (`opportunities`)

`hidden-gem`, `quick-win`, `revival`, `productize`, enhanced when `--probe N` inspects `.github/workflows`, test files, risky paths, and releases.

## 5-Pillar Repository Health Scorecard (`audit`)

| Pillar | Weight | Signals Evaluated |
| --- | --- | --- |
| Structure & Packaging | 20% | Packaging manifests, lint configs, license, penalized for `.env`/keys/`node_modules/`/`__pycache__/` or >5 MB blobs |
| CI/CD & Testing | 25% | `.github/workflows/*.yml`, GitLab/CircleCI, `test/`/`tests/`/`*.test.*`/`*.spec.*` |
| Docs & Onboarding | 20% | README + install/setup/`Get started` headings (or 4KB+ code-backed README), topics, `CONTRIBUTING.md`, `docs/` |
| Release & Distribution | 15% | Tagged releases, homepage/Pages URL, packaging manifests, Conventional Commits |
| Community & Pulse | 20% | Commit cadence, contributor distribution (`busFactorRisk`), `[Bug]`/`[Feature]` title & label detection, PR vs issue separation |

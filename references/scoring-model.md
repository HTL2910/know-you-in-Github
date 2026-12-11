# Scoring, Opportunities & Deep Audit Model

## Engineering Domains & Activity Levels

Repositories are classified into domains (`AI / ML & Data`, `Web / Frontend`, `Backend / API`, `Mobile`, `CLI / Tooling`, `Security / Networking`, `Game / 3D & Graphics`, `Bot / Automation`, `Learning / Docs`, `Other`) using topics, name/description signals, README headings, and primary language.

Activity relative to `nowMs`: `archived` -> `active` (<=90d) -> `recent` (<=365d) -> `stale` (>365d).

## 4-Need Intent Rubric (`0-100`)

1. **`learning`**: tutorials, guides, demos, clear docs, community stars, original code.
2. **`use`**: ready-to-run packages/CLIs, live demos/Pages, permissive licenses, active maintenance.
3. **`fork`**: original source, valid SPDX license, templates, open issues, active/recent commits.
4. **`contribute`**: non-archived original repos with open issues, active maintainers (<=90d), and license.

## Opportunity Buckets (`opportunities`)

Evaluated across original repositories (skipping self profile-README repos):

- **`hidden-gem`**: non-archived repo with real code (`size >= 50`) missing topics, description, demo/Pages, or license.
- **`quick-win`**: active/recent or starred repo with 2+ fast metadata/CI/testing/packaging fixes.
- **`revival`**: original project with stars, forks, open issues, or `size >= 300` inactive for >180 days (or archived with stars).
- **`productize`**: substantive non-archived tool/AI/automation/web/backend repo (`size >= 100`) lacking live demo, package site, or releases.

When `--probe N` is enabled, `applyProbeToOpportunity` inspects the git tree and releases of the top `N` repos and surfaces missing CI workflows, missing automated tests, 0 tagged releases, and risky committed files.

## 5-Pillar Repository Health Scorecard (`audit`)

| Pillar | Weight | Signals Evaluated |
| --- | --- | --- |
| Structure & Packaging | 20% | Packaging manifests (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, `Dockerfile`, `SKILL.md`), lint configs, license, penalized for risky paths (`.env`, `.pem`, `.key`, `node_modules/`, `__pycache__/`) or >5 MB blobs |
| CI/CD & Testing | 25% | `.github/workflows/*.yml`, GitLab/CircleCI configs, `test/`/`tests/`/`*.test.*`/`*.spec.*` files |
| Docs & Onboarding | 20% | `README` completeness + install/quickstart sections, description, topics, `CONTRIBUTING.md`, `CHANGELOG.md`, `docs/` |
| Release & Distribution | 15% | Published releases, live homepage/Pages URL, packaging manifests, Conventional Commit discipline |
| Community & Pulse | 20% | Commit recency (30d/90d), contributor diversity (`busFactorRisk`), unanswered open issues (>14d with 0 comments) vs PR separation |

Grades: `A` (>=85), `B` (>=70), `C` (>=55), `D` (>=40), `F` (<40). Actions are ranked `P0` -> `P1` -> `P2` with effort, impact, concrete evidence, and next steps.

# Domain Classification & Need Scoring Model

## 7 Engineering Domains

Repositories are scored deterministically from `name`, `description`, `topics`, `language`, and optional `README` headings/signals (`lib/analyzer.js`):

1. `AI / ML & Data`
2. `Web / Frontend`
3. `Backend / API`
4. `Mobile`
5. `CLI / Tooling`
6. `Security / Networking`
7. `Game / 3D & Graphics`
8. `Learning / Docs`
9. `Other` (fallback when no specific domain rule reaches threshold)

## Activity Levels

Derived relative to analysis timestamp (`nowMs`):
- `archived`: repository `archived === true`
- `active`: pushed within 90 days
- `recent`: pushed within 365 days
- `stale`: older than 365 days

## 4-Need Scoring Rubric (`0-100`)

Each repository receives four independent scores and explicit human-readable reasons (`needScores`, `needReasons`):

1. **`learning` (Learn / Reference)**: favors tutorials/notes/guides/roadmaps/demos (`+22..+24`), clear description (`+14`), documentation signals (`+12..+18`), community stars (`+5..+15`), and original work (`+8`). Penalizes empty zero-size repos (`-15`).
2. **`use` (Direct Use)**: favors ready binaries/CLI/Docker/packages (`+15..+20`), live homepage or GitHub Pages demo (`+12..+14`), non-library tooling/web/backend domains (`+10`), stars (`+10..+20`), active maintenance (`+10`), and permissive licenses (`+10`). Penalizes `archived` (`-25`).
3. **`fork` (Fork & Extend)**: favors original non-fork code (`+24` vs `-12`), valid SPDX license (`+18`), GitHub template marker (`+18`), open issues for improvement (`+8`), non-empty code size (`+8`), and recent commits (`+8`).
4. **`contribute` (Contribute)**: favors active original open-source projects (`+25`), open issues needing work (`+12..+20`), active 90d maintainers (`+20`), community traction (`+5..+15`), and license (`+10`). Penalizes forks (`-20`) and archived repos (`-30`).

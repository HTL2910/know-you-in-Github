"use strict";

const Sanitize = require("./sanitize.js");

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const CONVENTIONAL_RE =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?!?:/i;
const NAME_STOPWORDS = new Set([
  "app",
  "project",
  "demo",
  "test",
  "tool",
  "tools",
  "repo",
  "github",
  "my",
  "new",
  "web",
  "api",
  "src",
  "the",
  "and",
  "for",
  "with",
]);

function clamp(val, min = 0, max = 100) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function cleanStr(value, maxLen = 160, fallback = "") {
  if (Sanitize && typeof Sanitize.cleanText === "function") {
    const cleaned = Sanitize.cleanText(value, maxLen);
    return cleaned || fallback;
  }
  const raw = String(value == null ? "" : value)
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return raw ? raw.slice(0, maxLen) : fallback;
}

function safeDaysSince(rawDate, nowMs) {
  if (!rawDate) return null;
  const ms = Date.parse(rawDate);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / MS_PER_DAY));
}

function inspectTreeSignals(treeItems, truncated = false) {
  const items = Array.isArray(treeItems) ? treeItems : [];
  const workflowFiles = [];
  const packagingSet = new Set();
  const lintSet = new Set();
  const riskyFiles = [];
  const largeFiles = [];
  const topDirSet = new Set();

  let hasTests = false;
  let testFileCount = 0;
  let hasDocker = false;
  let hasSkillMd = false;
  let hasReadme = false;
  let hasLicenseFile = false;
  let hasContributing = false;
  let hasChangelog = false;
  let hasSecurityPolicy = false;
  let hasDocsDir = false;
  let totalFiles = 0;
  let totalDirs = 0;

  for (const item of items) {
    if (!item || typeof item.path !== "string") continue;
    const rawPath = item.path.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!rawPath) continue;
    const lower = rawPath.toLowerCase();
    const parts = lower.split("/");
    const base = parts[parts.length - 1] || "";

    if (parts.length > 1 && parts[0]) {
      topDirSet.add(rawPath.split("/")[0]);
    }

    if (item.type === "tree") {
      totalDirs += 1;
      if (parts[0] === "docs" || parts[0] === "doc") hasDocsDir = true;
      continue;
    }

    totalFiles += 1;
    const size = Number(item.size) || 0;
    if (size > 5 * 1024 * 1024) {
      largeFiles.push({ path: cleanStr(rawPath, 160), size });
    }

    if (
      (/^\.github\/workflows\/.+\.ya?ml$/i.test(lower) ||
        lower === ".gitlab-ci.yml" ||
        lower === ".circleci/config.yml" ||
        lower === "jenkinsfile")
    ) {
      workflowFiles.push(cleanStr(rawPath, 140));
    }

    if (
      parts[0] === "test" ||
      parts[0] === "tests" ||
      parts[0] === "__tests__" ||
      parts[0] === "spec" ||
      parts.includes("__tests__") ||
      /\.(test|spec)\.[a-z0-9]+$/i.test(base) ||
      /^test_.*\.py$/i.test(base) ||
      /_test\.(go|py|rs|js|ts|mjs|cjs)$/i.test(base) ||
      /^(pytest\.ini|vitest\.config\.[^/]+|jest\.config\.[^/]+|playwright\.config\.[^/]+)$/i.test(base)
    ) {
      hasTests = true;
      testFileCount += 1;
    }

    if (
      /^(package\.json|pyproject\.toml|setup\.py|setup\.cfg|requirements\.txt|cargo\.toml|go\.mod|pom\.xml|build\.gradle(\.kts)?|gemfile|composer\.json|pubspec\.yaml)$/i.test(base) ||
      /\.csproj$/i.test(base)
    ) {
      packagingSet.add(cleanStr(base, 64));
    }
    if (/^(dockerfile|docker-compose\.ya?ml|compose\.ya?ml)$/i.test(base)) {
      hasDocker = true;
      packagingSet.add(cleanStr(base, 64));
    }
    if (lower === "skill.md") hasSkillMd = true;

    if (
      /^(tsconfig\.json|eslint\.config\.[^/]+|\.eslintrc(\.[^/]+)?|biome\.json|\.prettierrc(\.[^/]+)?|ruff\.toml|\.flake8|\.editorconfig|\.pylintrc)$/i.test(
        base
      )
    ) {
      lintSet.add(cleanStr(base, 64));
    }

    if (parts.length === 1 && /^readme(\.[^/]+)?$/i.test(base)) hasReadme = true;
    if (parts.length === 1 && /^licen[sc]e(\.[^/]+)?$/i.test(base)) hasLicenseFile = true;
    if (/^contributing(\.[^/]+)?$/i.test(base)) hasContributing = true;
    if (/^(changelog|history)(\.[^/]+)?$/i.test(base)) hasChangelog = true;
    if (/^security\.md$/i.test(base) || lower === ".github/security.md") hasSecurityPolicy = true;
    if (parts[0] === "docs" || parts[0] === "doc") hasDocsDir = true;

    const isEnvSample = /^\.env\.(example|sample|template|dist)$/i.test(base);
    if (
      ((/^\.env(\.|$)/i.test(base) && !isEnvSample) ||
        lower.startsWith("node_modules/") ||
        lower.includes("/node_modules/") ||
        lower.startsWith("__pycache__/") ||
        lower.includes("/__pycache__/") ||
        /\.(pem|key)$/i.test(base) ||
        base === "id_rsa" ||
        base === ".ds_store")
    ) {
      riskyFiles.push(cleanStr(rawPath, 160));
    }
  }

  largeFiles.sort((a, b) => b.size - a.size);

  return {
    hasCi: workflowFiles.length > 0,
    workflowFiles: workflowFiles.slice(0, 10),
    hasTests,
    testFileCount,
    packagingFiles: Array.from(packagingSet).sort(),
    hasDocker,
    hasSkillMd,
    lintConfigs: Array.from(lintSet).sort(),
    hasReadme,
    hasLicenseFile,
    hasContributing,
    hasChangelog,
    hasSecurityPolicy,
    hasDocsDir,
    riskyFiles: riskyFiles.slice(0, 15),
    largeFiles: largeFiles.slice(0, 5),
    totalFiles,
    totalDirs,
    topDirs: Array.from(topDirSet).slice(0, 8),
    truncated: Boolean(truncated),
  };
}

function analyzeCommitSignals(commits, contributors, nowMs = Date.now()) {
  const commitList = Array.isArray(commits) ? commits : [];
  const contribList = Array.isArray(contributors) ? contributors : [];

  let commitsLast30d = 0;
  let commitsLast90d = 0;
  let conventionalCount = 0;
  let newestMs = null;
  const recentAuthorSet = new Set();

  for (const c of commitList) {
    if (!c || typeof c !== "object") continue;
    const msg =
      c.commit && typeof c.commit.message === "string"
        ? c.commit.message.split(/\r?\n/)[0].trim()
        : typeof c.message === "string"
        ? c.message.split(/\r?\n/)[0].trim()
        : "";
    if (msg && CONVENTIONAL_RE.test(msg)) {
      conventionalCount += 1;
    }

    const rawDate =
      (c.commit && c.commit.author && c.commit.author.date) ||
      (c.commit && c.commit.committer && c.commit.committer.date) ||
      c.date ||
      null;
    const parsedMs = rawDate ? Date.parse(rawDate) : NaN;
    if (Number.isFinite(parsedMs)) {
      if (newestMs === null || parsedMs > newestMs) newestMs = parsedMs;
      const ageDays = Math.max(0, (nowMs - parsedMs) / MS_PER_DAY);
      if (ageDays <= 30) commitsLast30d += 1;
      if (ageDays <= 90) commitsLast90d += 1;
    }

    const authorKey =
      (c.author && c.author.login) ||
      (c.commit && c.commit.author && (c.commit.author.email || c.commit.author.name)) ||
      "";
    if (authorKey) recentAuthorSet.add(String(authorKey).toLowerCase());
  }

  const recentCommitCount = commitList.length;
  const conventionalCommitRatio =
    recentCommitCount > 0 ? clamp((conventionalCount / recentCommitCount) * 100) : 0;
  const daysSinceLastCommit =
    newestMs !== null ? Math.max(0, Math.floor((nowMs - newestMs) / MS_PER_DAY)) : null;

  let totalContribCommits = 0;
  let topContribCommits = 0;
  let validContribs = 0;
  for (const ct of contribList) {
    if (!ct || typeof ct !== "object") continue;
    const cnt = Number(ct.contributions);
    if (!Number.isFinite(cnt) || cnt < 0) continue;
    validContribs += 1;
    totalContribCommits += cnt;
    if (cnt > topContribCommits) topContribCommits = cnt;
  }

  const topContributorShare =
    totalContribCommits > 0 ? clamp((topContribCommits / totalContribCommits) * 100) : 0;
  const contributorCount = validContribs > 0 ? validContribs : recentAuthorSet.size;

  let busFactorRisk = "unknown";
  if (contributorCount > 0) {
    if (contributorCount === 1 || topContributorShare >= 85) {
      busFactorRisk = "high";
    } else if (contributorCount <= 2 || topContributorShare >= 65) {
      busFactorRisk = "medium";
    } else {
      busFactorRisk = "low";
    }
  }

  return {
    recentCommitCount,
    daysSinceLastCommit,
    commitsLast30d,
    commitsLast90d,
    conventionalCommitRatio,
    uniqueAuthorsRecent: recentAuthorSet.size,
    contributorCount,
    topContributorShare,
    busFactorRisk,
  };
}

function analyzeIssueAndReleaseSignals(issues, releases, nowMs = Date.now()) {
  const issueItems = Array.isArray(issues) ? issues : [];
  const releaseItems = Array.isArray(releases) ? releases : [];

  let openIssueCount = 0;
  let openPrCount = 0;
  let unansweredIssues = 0;
  let staleIssues = 0;
  let goodFirstIssues = 0;
  let bugIssues = 0;
  let enhancementIssues = 0;
  const topIssues = [];

  for (const item of issueItems) {
    if (!item || typeof item !== "object") continue;
    if (item.pull_request) {
      openPrCount += 1;
      continue;
    }
    openIssueCount += 1;
    const comments = Number(item.comments) || 0;
    const createdDays = safeDaysSince(item.created_at, nowMs);
    const updatedDays = safeDaysSince(item.updated_at || item.created_at, nowMs);
    if (comments === 0 && createdDays !== null && createdDays > 14) {
      unansweredIssues += 1;
    }
    if (updatedDays !== null && updatedDays > 90) {
      staleIssues += 1;
    }
    const labels = Array.isArray(item.labels)
      ? item.labels
          .map((l) => (typeof l === "string" ? l : l && l.name ? l.name : ""))
          .filter(Boolean)
      : [];
    const lowerLabels = labels.map((l) => l.toLowerCase());
    const rawTitle = String(item.title || "").trim();
    if (lowerLabels.some((l) => l.includes("good first") || l.includes("help wanted"))) {
      goodFirstIssues += 1;
    }
    if (
      lowerLabels.some((l) => l.includes("bug")) ||
      /^\[?(?:bug|fix)\b/i.test(rawTitle)
    ) {
      bugIssues += 1;
    }
    if (
      lowerLabels.some((l) => l.includes("enhancement") || l.includes("feature")) ||
      /^\[?(?:feature|feat|enhancement|rfc|proposal)\b/i.test(rawTitle)
    ) {
      enhancementIssues += 1;
    }

    if (topIssues.length < 5) {
      topIssues.push({
        number: Number(item.number) || null,
        title: cleanStr(item.title, 120, "Issue"),
        labels: labels.slice(0, 4).map((l) => cleanStr(l, 28)),
        comments,
        ageDays: createdDays,
        html_url: Sanitize.safeHttpUrl(item.html_url) || "",
      });
    }
  }

  let latestRelease = null;
  let daysSinceLatestRelease = null;
  if (releaseItems.length > 0 && releaseItems[0] && typeof releaseItems[0] === "object") {
    const rel = releaseItems[0];
    latestRelease = {
      tag_name: cleanStr(rel.tag_name, 48, ""),
      name: cleanStr(rel.name || rel.tag_name, 80, ""),
      published_at: cleanStr(rel.published_at || rel.created_at, 40, ""),
      prerelease: Boolean(rel.prerelease),
    };
    daysSinceLatestRelease = safeDaysSince(rel.published_at || rel.created_at, nowMs);
  }

  return {
    openIssueCount,
    openPrCount,
    unansweredIssues,
    staleIssues,
    goodFirstIssues,
    bugIssues,
    enhancementIssues,
    topIssues,
    releaseCount: releaseItems.length,
    latestRelease,
    daysSinceLatestRelease,
  };
}

function addAction(actions, action) {
  actions.push({
    priority: action.priority,
    effort: action.effort,
    impact: action.impact,
    category: action.category,
    title: action.title,
    evidence: action.evidence,
    nextStep: action.nextStep,
  });
}

function buildRepoAudit(repoData, analyzedRepo, deepData = {}, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const safeRepo = repoData && typeof repoData === "object" ? repoData : {};
  const analyzed = analyzedRepo && typeof analyzedRepo === "object" ? analyzedRepo : {};
  const readmeText = typeof deepData.readmeText === "string" ? deepData.readmeText : "";

  const tree = inspectTreeSignals(deepData.treeItems, Boolean(deepData.treeTruncated));
  const commits = analyzeCommitSignals(deepData.commits, deepData.contributors, nowMs);
  const pulse = analyzeIssueAndReleaseSignals(deepData.issues, deepData.releases, nowMs);

  const hasLicense = Boolean(
    (analyzed.license && analyzed.license.spdx_id && analyzed.license.spdx_id !== "NOASSERTION") ||
      tree.hasLicenseFile
  );
  const isOriginal = analyzed.isOriginal !== false && !safeRepo.fork;
  const descText = cleanStr(analyzed.description || safeRepo.description, 240, "");
  const hasGoodDesc = descText.length >= 20 && descText !== "-";
  const topics = Array.isArray(analyzed.topics) ? analyzed.topics : [];
  const hasHomepageOrPages = Boolean(safeRepo.has_pages || Sanitize.safeHttpUrl(safeRepo.homepage));
  const readmeLen = readmeText.trim().length;
  const hasInstallDoc =
    /(?:^|\n)#{1,3}\s*(?:install(?:ation)?|setup|usage|quick\s*start|get(?:ting)?\s+started|cài\s+đặt|hướng\s+dẫn|cách\s+dùng|bắt\s+đầu)/i.test(
      readmeText
    ) ||
    (readmeLen >= 4000 && /```/.test(readmeText));

  // Pillar 1: Structure & Packaging (weight 20%)
  let structureScore = 15;
  if (tree.totalFiles > 0) structureScore += 20;
  if (tree.packagingFiles.length > 0) structureScore += 25;
  if (tree.lintConfigs.length > 0) structureScore += 15;
  if (hasLicense) structureScore += 15;
  if (tree.hasDocker || tree.hasSkillMd) structureScore += 10;
  if (tree.riskyFiles.length > 0) structureScore -= Math.min(30, tree.riskyFiles.length * 15);
  if (tree.largeFiles.length > 0) structureScore -= 10;
  structureScore = clamp(structureScore);

  // Pillar 2: CI/CD & Testing (weight 25%)
  let ciTestScore = 10;
  if (tree.hasCi) ciTestScore += 45;
  if (tree.hasTests) ciTestScore += 35;
  if (tree.testFileCount >= 3) ciTestScore += 10;
  ciTestScore = clamp(ciTestScore);

  // Pillar 3: Docs & Onboarding (weight 20%)
  let docsScore = 10;
  if (tree.hasReadme || readmeLen > 0) docsScore += 20;
  if (readmeLen >= 400) docsScore += 20;
  if (hasInstallDoc) docsScore += 20;
  if (hasGoodDesc) docsScore += 12;
  if (topics.length >= 2) docsScore += 10;
  if (tree.hasDocsDir || tree.hasContributing || tree.hasChangelog) docsScore += 8;
  docsScore = clamp(docsScore);

  // Pillar 4: Release & Distribution (weight 15%)
  let releaseScore = 15;
  if (pulse.releaseCount > 0) releaseScore += 40;
  if (hasHomepageOrPages) releaseScore += 25;
  if (tree.packagingFiles.length > 0) releaseScore += 10;
  if (commits.conventionalCommitRatio >= 50) releaseScore += 10;
  releaseScore = clamp(releaseScore);

  // Pillar 5: Community & Maintenance Pulse (weight 20%)
  let pulseScore = 30;
  if (analyzed.activityLevel === "active" || (commits.daysSinceLastCommit !== null && commits.daysSinceLastCommit <= 90)) {
    pulseScore += 35;
  } else if (analyzed.activityLevel === "recent") {
    pulseScore += 18;
  } else if (analyzed.activityLevel === "archived") {
    pulseScore -= 20;
  }
  if (commits.commitsLast90d >= 3) pulseScore += 10;
  if (commits.busFactorRisk === "low") pulseScore += 15;
  else if (commits.busFactorRisk === "medium") pulseScore += 7;
  if (pulse.unansweredIssues > 0) pulseScore -= Math.min(20, pulse.unansweredIssues * 6);
  if ((analyzed.stargazers_count || 0) >= 5) pulseScore += 10;
  pulseScore = clamp(pulseScore);

  const pillars = {
    structureAndPackaging: structureScore,
    ciAndTesting: ciTestScore,
    docsAndOnboarding: docsScore,
    releaseAndDistribution: releaseScore,
    communityAndPulse: pulseScore,
  };

  const healthScore = clamp(
    structureScore * 0.2 +
      ciTestScore * 0.25 +
      docsScore * 0.2 +
      releaseScore * 0.15 +
      pulseScore * 0.2
  );

  const grade =
    healthScore >= 85
      ? "A"
      : healthScore >= 70
      ? "B"
      : healthScore >= 55
      ? "C"
      : healthScore >= 40
      ? "D"
      : "F";

  const upgradeActions = [];

  if (tree.riskyFiles.length > 0) {
    addAction(upgradeActions, {
      priority: "P0",
      effort: "Low (10m)",
      impact: "Critical Security & Hygiene",
      category: "security",
      title: "Remove committed sensitive or build-artifact files from git history",
      evidence: `Detected ${tree.riskyFiles.slice(0, 3).join(", ")} in repository tree.`,
      nextStep: "Add paths to .gitignore, git rm --cached them, and rotate any exposed secrets.",
    });
  }

  if (isOriginal && !hasLicense) {
    addAction(upgradeActions, {
      priority: "P0",
      effort: "Low (5m)",
      impact: "High Adoption & Legal Clarity",
      category: "licensing",
      title: "Add an open-source LICENSE file",
      evidence: "No SPDX license or root LICENSE file detected.",
      nextStep: "Add MIT or Apache-2.0 LICENSE so external teams and AI tools can legally reuse the code.",
    });
  }

  if (!tree.hasCi && tree.totalFiles >= 3) {
    addAction(upgradeActions, {
      priority: "P0",
      effort: "Low (15m)",
      impact: "High Reliability",
      category: "ci",
      title: "Add GitHub Actions CI workflow",
      evidence: "No .github/workflows/*.yml or CI config found in repository tree.",
      nextStep: "Create .github/workflows/ci.yml running automated tests and lint on push and pull_request.",
    });
  }

  if (readmeLen < 350 || !hasInstallDoc) {
    addAction(upgradeActions, {
      priority: "P0",
      effort: "Medium (25m)",
      impact: "High Onboarding",
      category: "docs",
      title: "Expand README with Installation & Usage Quickstart",
      evidence:
        readmeLen === 0
          ? "Repository is missing a README."
          : `README length is ${readmeLen} chars and lacks Install/Quickstart sections.`,
      nextStep: "Add problem statement, one-command install, runnable usage snippet, and architecture summary.",
    });
  }

  if (!tree.hasTests && tree.totalFiles >= 3) {
    addAction(upgradeActions, {
      priority: "P1",
      effort: "Medium (45m)",
      impact: "High Regression Safety",
      category: "testing",
      title: "Add an automated unit/smoke test suite",
      evidence: "No test directory or *.test.*/*.spec.* files found in tree.",
      nextStep: "Cover core entrypoints with automated tests and wire them into npm test / pytest.",
    });
  }

  if (tree.lintConfigs.length === 0 && tree.totalFiles >= 4) {
    addAction(upgradeActions, {
      priority: "P1",
      effort: "Low (15m)",
      impact: "Medium Maintainability",
      category: "quality",
      title: "Add linter/formatter config",
      evidence: "No ESLint, Ruff, Biome, Prettier, or TypeScript strict config detected.",
      nextStep: "Add lightweight lint/format rules to keep contributor PRs consistent.",
    });
  }

  if (!hasGoodDesc || topics.length < 2) {
    addAction(upgradeActions, {
      priority: "P1",
      effort: "Low (5m)",
      impact: "Medium Discoverability",
      category: "discoverability",
      title: "Complete GitHub description and topic tags",
      evidence: `Description ${hasGoodDesc ? "present" : "too brief"}; topics count: ${topics.length}.`,
      nextStep: "Set a 1-sentence value proposition description and 3–6 domain/stack topics.",
    });
  }

  if (pulse.unansweredIssues > 0) {
    addAction(upgradeActions, {
      priority: "P1",
      effort: "Low (20m)",
      impact: "High Community Trust",
      category: "community",
      title: "Triage unanswered open issues",
      evidence: `${pulse.unansweredIssues} open issue(s) have 0 comments for >14 days.`,
      nextStep: "Reply with reproduction status or tag good-first-issue / wontfix.",
    });
  }

  if (isOriginal && !safeRepo.archived && pulse.releaseCount === 0 && tree.totalFiles >= 3) {
    addAction(upgradeActions, {
      priority: "P2",
      effort: "Low (15m)",
      impact: "Medium Distribution",
      category: "release",
      title: "Publish an initial versioned GitHub Release (v1.0.0)",
      evidence: "0 GitHub Releases found.",
      nextStep: "Tag a stable baseline commit and publish release notes with changelog/assets.",
    });
  }

  if (isOriginal && !safeRepo.archived && !hasHomepageOrPages) {
    addAction(upgradeActions, {
      priority: "P2",
      effort: "Medium (30m)",
      impact: "Medium Showcase Value",
      category: "distribution",
      title: "Publish live demo, docs site, or registry package link",
      evidence: "No homepage URL or GitHub Pages site configured.",
      nextStep: "Enable GitHub Pages or link an npm/PyPI/live demo URL in repo About settings.",
    });
  }

  if (tree.largeFiles.length > 0) {
    addAction(upgradeActions, {
      priority: "P2",
      effort: "Low (15m)",
      impact: "Medium Clone Speed",
      category: "hygiene",
      title: "Offload oversized binaries from git repository",
      evidence: `Largest tracked file is ${tree.largeFiles[0].path} (${Math.round(tree.largeFiles[0].size / 1024)} KB).`,
      nextStep: "Move binary assets to GitHub Releases or Git LFS.",
    });
  }

  if (isOriginal && commits.busFactorRisk === "high" && tree.totalFiles >= 8 && !tree.hasContributing) {
    addAction(upgradeActions, {
      priority: "P2",
      effort: "Low (15m)",
      impact: "Long-Term Resilience",
      category: "governance",
      title: "Add CONTRIBUTING.md to lower single-maintainer risk",
      evidence: `Bus-factor risk is high (${commits.topContributorShare || 100}% single author share).`,
      nextStep: "Document local dev setup and PR expectations in CONTRIBUTING.md.",
    });
  }

  const priorityOrder = { P0: 0, P1: 1, P2: 2 };
  upgradeActions.sort((a, b) => (priorityOrder[a.priority] ?? 9) - (priorityOrder[b.priority] ?? 9));

  // Potential is highest when the repo has real substance/traction yet concrete fixable gaps exist
  const hasRealSubstance = tree.totalFiles >= 4 || (Number(safeRepo.size) || 0) >= 80;
  let upgradePotential = hasRealSubstance ? 100 - healthScore : Math.max(0, 50 - Math.round(healthScore * 0.4));
  if (isOriginal && !safeRepo.archived) upgradePotential += 12;
  if ((analyzed.stargazers_count || 0) >= 5) upgradePotential += 8;
  if (analyzed.activityLevel === "active") upgradePotential += 6;
  if (safeRepo.fork) upgradePotential -= 25;

  return {
    healthScore,
    grade,
    upgradePotentialScore: clamp(upgradePotential),
    pillars,
    tree,
    commits,
    pulse,
    upgradeActions: upgradeActions.slice(0, 8),
  };
}

function evaluateRepoOpportunity(repo, hasOtherRepos, username, nowMs) {
  if (!repo || typeof repo !== "object") return null;
  if (
    hasOtherRepos &&
    username &&
    String(repo.name || "").toLowerCase() === String(username).toLowerCase()
  ) {
    return null;
  }

  const isOrig = repo.isOriginal !== false && !repo.fork;
  if (!isOrig) return null;

  const size = Number(repo.size) || 0;
  const stars = Number(repo.stargazers_count) || 0;
  const forks = Number(repo.forks_count) || 0;
  const openIssues = Number(repo.open_issues_count) || 0;
  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  const hasDesc = Boolean(repo.description && repo.description !== "-" && String(repo.description).trim().length >= 16);
  const hasDemo = Boolean(repo.has_pages || Sanitize.safeHttpUrl(repo.homepage));
  const hasLicense = Boolean(repo.license && repo.license.spdx_id && repo.license.spdx_id !== "NOASSERTION");
  const pushedDays = safeDaysSince(repo.pushed_at || repo.updated_at, nowMs);
  const domain = repo.domain || "Other";

  const buckets = [];
  const gaps = [];
  const actions = [];

  if (!hasLicense) {
    gaps.push("Missing SPDX LICENSE");
    actions.push("Add MIT or Apache-2.0 LICENSE");
  }
  if (topics.length === 0) {
    gaps.push("0 GitHub topics");
    actions.push("Tag 3-5 domain/tech topics");
  }
  if (!hasDesc) {
    gaps.push("Sparse repository description");
    actions.push("Write clear 1-line summary");
  }
  if (!hasDemo) {
    gaps.push("No live demo or homepage");
    actions.push("Add GitHub Pages / package release link");
  }

  if (!repo.archived && size >= 50 && (topics.length === 0 || !hasDemo || !hasLicense || !hasDesc)) {
    buckets.push("hidden-gem");
  }
  if (!repo.archived && (repo.activityLevel === "active" || repo.activityLevel === "recent" || stars >= 1) && gaps.length >= 2) {
    buckets.push("quick-win");
  }
  if (
    (pushedDays !== null && pushedDays > 180 && (stars >= 2 || forks >= 1 || openIssues >= 1 || size >= 300)) ||
    (repo.archived && stars >= 3)
  ) {
    buckets.push("revival");
    gaps.push(repo.archived ? "Archived despite community interest" : `No commits for ${pushedDays}d`);
    actions.push("Triage backlog & cut refreshed release");
  }
  if (
    !repo.archived &&
    size >= 100 &&
    !hasDemo &&
    /AI|CLI|Tooling|Automation|Web|Backend|Security/i.test(domain)
  ) {
    buckets.push("productize");
    actions.push("Package into CLI, npm/PyPI library, or AI Agent Skill");
  }

  if (buckets.length === 0) return null;

  let score = 30;
  score += Math.min(22, Math.round(Math.log10(1 + size) * 7));
  score += Math.min(18, Math.round(Math.log10(1 + stars * 3 + forks * 2) * 10));
  score += Math.min(20, gaps.length * 6);
  if (repo.activityLevel === "active") score += 8;
  else if (repo.activityLevel === "recent") score += 4;
  if (openIssues > 0) score += 6;
  if (/AI|CLI|Security|Web|Backend/i.test(domain)) score += 6;
  score = clamp(score);

  return {
    name: cleanStr(repo.name, 80, "repo"),
    full_name: cleanStr(repo.full_name, 140, repo.name),
    html_url: Sanitize.safeHttpUrl(repo.html_url) || "",
    domain,
    language: repo.language || "-",
    stars,
    forks,
    openIssues,
    size,
    activityLevel: repo.activityLevel || "stale",
    default_branch: repo.default_branch || "main",
    primaryBucket: buckets[0],
    buckets,
    opportunityScore: score,
    gaps: Array.from(new Set(gaps)).slice(0, 6),
    recommendedActions: Array.from(new Set(actions)).slice(0, 5),
    probed: false,
    probeSignals: null,
  };
}

function applyProbeToOpportunity(item, probeData = {}) {
  if (!item || typeof item !== "object") return item;
  const tree = inspectTreeSignals(probeData.treeItems, Boolean(probeData.treeTruncated));
  const releaseCount = Array.isArray(probeData.releases) ? probeData.releases.length : 0;

  const extraGaps = [];
  const extraActions = [];
  let delta = 0;

  if (!tree.hasCi && tree.totalFiles >= 3) {
    extraGaps.push("Missing CI workflow");
    extraActions.push("Add .github/workflows/ci.yml");
    delta += 8;
  }
  if (!tree.hasTests && tree.totalFiles >= 3) {
    extraGaps.push("No automated test suite");
    extraActions.push("Add unit/smoke tests");
    delta += 8;
  }
  if (releaseCount === 0 && tree.totalFiles >= 3) {
    extraGaps.push("0 tagged Releases");
    extraActions.push("Publish v1.0.0 tag & release notes");
    delta += 5;
  }
  if (tree.riskyFiles.length > 0) {
    extraGaps.push(`Risky file committed (${tree.riskyFiles[0]})`);
    extraActions.push("Scrub .env/artifacts from repo");
    delta += 10;
  }

  const buckets = item.buckets.slice();
  if ((extraGaps.length > 0 || !tree.hasCi || !tree.hasTests) && !buckets.includes("quick-win")) {
    buckets.push("quick-win");
  }

  return {
    ...item,
    buckets,
    gaps: Array.from(new Set(extraGaps.concat(item.gaps))).slice(0, 7),
    recommendedActions: Array.from(new Set(extraActions.concat(item.recommendedActions))).slice(0, 6),
    opportunityScore: clamp(item.opportunityScore + delta),
    probed: true,
    probeSignals: {
      hasCi: tree.hasCi,
      hasTests: tree.hasTests,
      packagingFiles: tree.packagingFiles,
      releaseCount,
      riskyFileCount: tree.riskyFiles.length,
      totalFiles: tree.totalFiles,
    },
  };
}

function findOpportunities(profile, analyzedRepos, options = {}) {
  const repos = Array.isArray(analyzedRepos) ? analyzedRepos : [];
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const username =
    (profile && profile.login) ||
    (repos[0] && repos[0].owner && repos[0].owner.login) ||
    "unknown";
  const hasOtherRepos = repos.some(
    (r) => String(r && r.name ? r.name : "").toLowerCase() !== String(username).toLowerCase()
  );

  const allItems = [];
  for (const r of repos) {
    const item = evaluateRepoOpportunity(r, hasOtherRepos, username, nowMs);
    if (item) allItems.push(item);
  }

  const bucketCounts = {
    "hidden-gem": 0,
    "quick-win": 0,
    revival: 0,
    productize: 0,
  };
  for (const item of allItems) {
    for (const b of item.buckets) {
      if (Object.prototype.hasOwnProperty.call(bucketCounts, b)) {
        bucketCounts[b] += 1;
      }
    }
  }

  const category = options.category && options.category !== "all" ? options.category : "all";
  const filtered =
    category === "all"
      ? allItems
      : allItems.filter((item) => item.buckets.includes(category));

  filtered.sort(
    (a, b) =>
      b.opportunityScore - a.opportunityScore ||
      b.stars - a.stars ||
      b.size - a.size ||
      a.name.localeCompare(b.name)
  );

  const insights = [];
  if (bucketCounts["quick-win"] > 0) {
    insights.push(`${bucketCounts["quick-win"]} original repo(s) can gain immediate polish via license/topics/CI/tests.`);
  }
  if (bucketCounts["productize"] > 0) {
    insights.push(`${bucketCounts["productize"]} substantive repo(s) have package/CLI/Agent-Skill productization potential.`);
  }
  if (bucketCounts["revival"] > 0) {
    insights.push(`${bucketCounts["revival"]} past project(s) with stars, forks, or substantial code are ready to revive.`);
  }
  if (insights.length === 0) {
    insights.push("Public repositories are well-documented; run deep repo audit for code-level CI/testing checks.");
  }

  return {
    username,
    totalEvaluated: repos.length,
    category,
    bucketCounts,
    opportunities: filtered,
    summaryInsights: insights,
  };
}

function repoTokens(repo) {
  const set = new Set();
  if (repo.domain && repo.domain !== "Other") set.add(`domain:${repo.domain}`);
  if (repo.language) set.add(`lang:${String(repo.language).toLowerCase()}`);
  if (Array.isArray(repo.techStack)) {
    for (const t of repo.techStack) set.add(`tech:${String(t).toLowerCase()}`);
  }
  if (Array.isArray(repo.topics)) {
    for (const t of repo.topics) set.add(`topic:${String(t).toLowerCase()}`);
  }
  const parts = String(repo.name || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !NAME_STOPWORDS.has(tok));
  for (const p of parts) set.add(`tok:${p}`);
  return set;
}

function analyzeEcosystem(profile, analyzedRepos) {
  const repos = Array.isArray(analyzedRepos) ? analyzedRepos : [];
  const username =
    (profile && profile.login) ||
    (repos[0] && repos[0].owner && repos[0].owner.login) ||
    "unknown";

  const domainMap = new Map();
  let originalCount = 0;
  let licensedOriginalCount = 0;
  let topicsCount = 0;

  for (const r of repos) {
    if (!r || typeof r !== "object") continue;
    const dom = r.domain || "Other";
    if (!domainMap.has(dom)) {
      domainMap.set(dom, {
        domain: dom,
        total: 0,
        original: 0,
        forks: 0,
        active90d: 0,
        stars: 0,
        demoCount: 0,
        licensedCount: 0,
        topRepos: [],
      });
    }
    const entry = domainMap.get(dom);
    entry.total += 1;
    const isOrig = r.isOriginal !== false && !r.fork;
    if (isOrig) {
      entry.original += 1;
      originalCount += 1;
    } else {
      entry.forks += 1;
    }
    if (r.activityLevel === "active") entry.active90d += 1;
    entry.stars += Number(r.stargazers_count) || 0;
    if (r.has_pages || Sanitize.safeHttpUrl(r.homepage)) entry.demoCount += 1;
    const hasLic = Boolean(r.license && r.license.spdx_id && r.license.spdx_id !== "NOASSERTION");
    if (hasLic) {
      entry.licensedCount += 1;
      if (isOrig) licensedOriginalCount += 1;
    }
    if (Array.isArray(r.topics) && r.topics.length > 0) topicsCount += 1;
    entry.topRepos.push({ name: r.name, stars: Number(r.stargazers_count) || 0, orig: isOrig });
  }

  const domainMaturity = Array.from(domainMap.values())
    .map((d) => {
      const topRepos = d.topRepos
        .sort((a, b) => Number(b.orig) - Number(a.orig) || b.stars - a.stars)
        .slice(0, 3)
        .map((r) => r.name);
      return {
        domain: d.domain,
        total: d.total,
        original: d.original,
        forks: d.forks,
        active90d: d.active90d,
        stars: d.stars,
        demoCount: d.demoCount,
        demoPct: d.total > 0 ? Math.round((d.demoCount / d.total) * 100) : 0,
        licensedCount: d.licensedCount,
        licensedPct: d.total > 0 ? Math.round((d.licensedCount / d.total) * 100) : 0,
        topRepos,
      };
    })
    .sort((a, b) => b.original - a.original || b.total - a.total || b.stars - a.stars);

  // Pairwise clustering among original non-archived repos
  const clusterPool = repos
    .filter(
      (r) =>
        r &&
        r.isOriginal !== false &&
        !r.fork &&
        !r.archived &&
        String(r.name || "").toLowerCase() !== String(username).toLowerCase()
    )
    .slice(0, 60);

  const tokenCache = new Map(clusterPool.map((r) => [r.name, repoTokens(r)]));
  const visited = new Set();
  const clusters = [];

  for (let i = 0; i < clusterPool.length; i += 1) {
    const seed = clusterPool[i];
    if (visited.has(seed.name)) continue;
    const seedTok = tokenCache.get(seed.name);
    const group = [seed];
    const sharedSignalCounts = new Map();

    for (let j = i + 1; j < clusterPool.length; j += 1) {
      const other = clusterPool[j];
      if (visited.has(other.name)) continue;
      const otherTok = tokenCache.get(other.name);
      let overlap = 0;
      const common = [];
      for (const t of seedTok) {
        if (otherTok.has(t)) {
          overlap += 1;
          common.push(t);
        }
      }
      const union = seedTok.size + otherTok.size - overlap;
      const jaccard = union > 0 ? overlap / union : 0;
      const nonGenericCommon = common.filter((c) => !c.startsWith("lang:"));
      if (jaccard >= 0.42 && (nonGenericCommon.length >= 1 || overlap >= 3)) {
        group.push(other);
        for (const c of common) {
          sharedSignalCounts.set(c, (sharedSignalCounts.get(c) || 0) + 1);
        }
      }
    }

    if (group.length >= 2) {
      group.forEach((g) => visited.add(g.name));
      const sharedSignals = Array.from(sharedSignalCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([sig]) => sig.replace(/^[a-z]+:/, ""));
      const themeDom = group[0].domain || "Other";
      clusters.push({
        id: `cluster_${clusters.length + 1}`,
        theme: `${themeDom} (${sharedSignals.join(" · ") || group[0].language || "shared focus"})`,
        repos: group.map((g) => g.name),
        sharedSignals,
        suggestion:
          group.length >= 3
            ? `Consolidate ${group.length} related repos under a shared SDK/monorepo or hub README.`
            : `Cross-link ${group[0].name} and ${group[1].name} or extract shared utilities.`,
      });
    }
  }

  const portfolioGaps = [];
  if (originalCount > 0) {
    const licRate = Math.round((licensedOriginalCount / originalCount) * 100);
    if (licRate < 50) {
      portfolioGaps.push(
        `Only ${licensedOriginalCount}/${originalCount} (${licRate}%) original repos declare a LICENSE.`
      );
    }
  }
  const topDom = domainMaturity.find((d) => d.domain !== "Other");
  if (topDom && topDom.original >= 3 && topDom.demoCount === 0) {
    portfolioGaps.push(
      `Primary domain "${topDom.domain}" has ${topDom.original} original repos but 0 live demos / Pages sites.`
    );
  }
  if (repos.length >= 5 && topicsCount / repos.length < 0.4) {
    portfolioGaps.push(
      `Low discoverability: only ${topicsCount}/${repos.length} repos have GitHub topic tags.`
    );
  }

  const synergies = [];
  const hasWebOrDash = domainMaturity.some((d) => d.domain === "Web / Frontend" && d.original > 0);
  const hasAiOrBot = domainMaturity.some(
    (d) => (d.domain === "AI / ML & Data" || d.domain === "Bot / Automation") && d.original >= 2
  );
  if (hasWebOrDash && hasAiOrBot) {
    synergies.push(
      "Connect AI / automation repositories with Web / Frontend dashboards via shared JSON schemas or interactive demos."
    );
  }
  if (clusters.length > 0) {
    synergies.push(
      `Found ${clusters.length} overlapping project cluster(s) suited for shared tooling, monorepo templates, or Agent Skills.`
    );
  }
  if (topDom && topDom.active90d >= 2) {
    synergies.push(
      `Maintain momentum in "${topDom.domain}" by pinning top flagship(s) and publishing release tags.`
    );
  }

  return {
    username,
    totalRepos: repos.length,
    domainMaturity,
    clusters: clusters.slice(0, 6),
    portfolioGaps,
    synergies,
  };
}

module.exports = {
  inspectTreeSignals,
  analyzeCommitSignals,
  analyzeIssueAndReleaseSignals,
  buildRepoAudit,
  findOpportunities,
  applyProbeToOpportunity,
  analyzeEcosystem,
};

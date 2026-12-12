"use strict";

const Sanitize = require("./sanitize.js");
const Analyzer = require("./analyzer.js");

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const DOMAIN_PRESETS = {
  ai: {
    key: "ai",
    label: "AI & LLM",
    queryFragment: "ai OR llm",
  },
  agents: {
    key: "agents",
    label: "AI Agents & MCP",
    queryFragment: "agent OR mcp",
  },
  software: {
    key: "software",
    label: "Software Engineering",
    queryFragment: "framework OR sdk",
  },
  web: {
    key: "web",
    label: "Web & Frontend",
    queryFragment: "react OR nextjs",
  },
  backend: {
    key: "backend",
    label: "Backend & API",
    queryFragment: "api OR server",
  },
  cli: {
    key: "cli",
    label: "CLI & Terminal",
    queryFragment: "cli OR terminal",
  },
  security: {
    key: "security",
    label: "Security & RE",
    queryFragment: "security OR pentest",
  },
  mobile: {
    key: "mobile",
    label: "Mobile",
    queryFragment: "android OR flutter",
  },
  game: {
    key: "game",
    label: "Game & 3D",
    queryFragment: "unity OR godot",
  },
  data: {
    key: "data",
    label: "Data & Pipelines",
    queryFragment: "analytics OR database",
  },
  devtools: {
    key: "devtools",
    label: "Developer Tools",
    queryFragment: "devtools OR linter",
  },
  automation: {
    key: "automation",
    label: "Automation & Scrapers",
    queryFragment: "automation OR scraper",
  },
  systems: {
    key: "systems",
    label: "Systems & Compilers",
    queryFragment: "compiler OR runtime",
  },
};

const PURE_LANGUAGE_TOPICS = new Set([
  "python",
  "typescript",
  "javascript",
  "rust",
  "go",
  "golang",
  "java",
  "cpp",
  "c++",
  "csharp",
  "c#",
  "swift",
  "kotlin",
  "ruby",
  "php",
  "zig",
  "dart",
]);

function cleanStr(value, maxLen = 160, fallback = "") {
  if (Sanitize && typeof Sanitize.cleanText === "function") {
    const cleaned = Sanitize.cleanText(value, maxLen);
    return cleaned || fallback;
  }
  return String(value == null ? "" : value).trim().slice(0, maxLen) || fallback;
}

function clamp(val, min = 0, max = 100) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function isoDaysAgo(days, nowMs) {
  const safeDays = Math.max(1, Math.trunc(Number(days) || 90));
  return new Date(nowMs - safeDays * MS_PER_DAY).toISOString().slice(0, 10);
}

function safeDaysSince(rawDate, nowMs) {
  if (!rawDate) return null;
  const ms = Date.parse(rawDate);
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.floor((nowMs - ms) / MS_PER_DAY));
}

function buildRepoSearchQuery(options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const mode = ["rising", "gems", "upgrade", "trending"].includes(options.mode)
    ? options.mode
    : "rising";
  const days = Number.isInteger(options.days) && options.days >= 1 ? options.days : 90;
  const rawTopic = cleanStr(options.topic || options.query || "ai", 100, "ai");
  const topicLower = rawTopic.toLowerCase();

  let effectiveLang = cleanStr(options.lang || options.language || "", 32, "");
  let preset = DOMAIN_PRESETS[topicLower] || null;
  let topicClause = "";

  if (preset) {
    topicClause = preset.queryFragment;
  } else if (!effectiveLang && PURE_LANGUAGE_TOPICS.has(topicLower)) {
    effectiveLang =
      topicLower === "golang"
        ? "go"
        : topicLower === "c++"
        ? "cpp"
        : topicLower === "c#"
        ? "csharp"
        : topicLower;
  } else if (rawTopic) {
    const sanitizedWords = rawTopic.replace(/[^\p{L}\p{N}_+\-.\s]/gu, " ").trim();
    if (sanitizedWords) {
      topicClause = sanitizedWords.includes(" ") ? `"${sanitizedWords}"` : sanitizedWords;
    }
  }

  const parts = [];
  if (topicClause) parts.push(topicClause);
  if (effectiveLang) {
    const cleanLang = effectiveLang.replace(/[^\p{L}\p{N}_+\-.]/gu, "");
    if (cleanLang) parts.push(`language:${cleanLang}`);
  }

  parts.push("archived:false", "fork:false");

  const pushedCutoff = isoDaysAgo(days, nowMs);
  parts.push(`pushed:>=${pushedCutoff}`);

  if (mode === "rising") {
    const createdCutoff = isoDaysAgo(Math.max(days, 180), nowMs);
    const minStars = Number.isInteger(options.minStars) ? options.minStars : 20;
    if (!options.skipCreatedCutoff) {
      parts.push(`created:>=${createdCutoff}`);
    }
    parts.push(`stars:>=${minStars}`);
  } else if (mode === "gems") {
    const minStars = Number.isInteger(options.minStars) ? options.minStars : 50;
    const maxStars = Number.isInteger(options.maxStars) ? options.maxStars : 2500;
    parts.push(`stars:${minStars}..${maxStars}`);
  } else if (mode === "upgrade") {
    const minStars = Number.isInteger(options.minStars) ? options.minStars : 50;
    parts.push(`stars:>=${minStars}`);
  } else {
    const minStars = Number.isInteger(options.minStars) ? options.minStars : 200;
    parts.push(`stars:>=${minStars}`);
  }

  const githubSort = mode === "upgrade" ? "updated" : "stars";
  const githubQuery = parts.join(" ");

  return {
    topic: rawTopic,
    presetKey: preset ? preset.key : null,
    presetLabel: preset ? preset.label : cleanStr(rawTopic, 48, "Custom"),
    lang: effectiveLang || "all",
    mode,
    days,
    githubQuery,
    githubSort,
  };
}

function scoreDiscoveredRepo(rawRepo, analyzedRepo, { mode = "rising", nowMs = Date.now() } = {}) {
  const r = analyzedRepo || rawRepo || {};
  const stars = Number(r.stargazers_count) || 0;
  const forks = Number(r.forks_count) || 0;
  const openIssues = Number(r.open_issues_count) || 0;
  const size = Number(r.size) || 0;
  const createdDays = Math.max(1, safeDaysSince(r.created_at, nowMs) || 1);
  const pushedDays = safeDaysSince(r.pushed_at || r.updated_at, nowMs);
  const starsPerDay = Number((stars / createdDays).toFixed(2));
  const hasLicense = Boolean(
    r.license && r.license.spdx_id && r.license.spdx_id !== "NOASSERTION"
  );
  const licenseId = hasLicense ? r.license.spdx_id : "No license";
  const hasDemo = Boolean(r.has_pages || Sanitize.safeHttpUrl(r.homepage));
  const hasDesc = Boolean(r.description && r.description !== "-");
  const isAwesomeList = /^awesome[-_]/i.test(String(r.name || "")) && size < 80;
  const needScores = r.needScores && typeof r.needScores === "object" ? r.needScores : {};

  let huntScore = 25;
  if (mode === "rising") {
    huntScore += Math.min(36, Math.round(Math.log10(1 + starsPerDay * 10) * 18));
    huntScore += Math.min(18, Math.round(Math.log10(1 + stars) * 5));
    if (pushedDays !== null && pushedDays <= 14) huntScore += 12;
    else if (pushedDays !== null && pushedDays <= 45) huntScore += 7;
    if (hasLicense) huntScore += 6;
    if (hasDesc) huntScore += 5;
    if (hasDemo) huntScore += 4;
  } else if (mode === "gems") {
    huntScore += stars >= 80 && stars <= 1800 ? 24 : 14;
    huntScore += size >= 120 ? 14 : size >= 50 ? 8 : 0;
    if (hasLicense) huntScore += 10;
    if (pushedDays !== null && pushedDays <= 30) huntScore += 12;
    huntScore += Math.round(((needScores.use || 40) + (needScores.fork || 40)) * 0.14);
    if (isAwesomeList) huntScore -= 18;
  } else if (mode === "upgrade") {
    huntScore += Math.min(20, Math.round(Math.log10(1 + stars) * 6));
    huntScore += openIssues >= 5 ? 20 : openIssues >= 1 ? 10 : 0;
    if (!hasDemo) huntScore += 10;
    if (!hasLicense) huntScore += 8;
    huntScore += Math.round(((needScores.fork || 40) + (needScores.contribute || 40)) * 0.16);
  } else {
    huntScore += Math.min(40, Math.round(Math.log10(1 + stars * 2 + forks) * 9));
    if (pushedDays !== null && pushedDays <= 30) huntScore += 14;
    if (hasLicense) huntScore += 8;
    if (hasDemo) huntScore += 8;
    if (hasDesc) huntScore += 5;
  }

  if (isAwesomeList && mode !== "trending") huntScore -= 12;
  huntScore = clamp(huntScore);

  let badge = "⚡ Active Pick";
  if (mode === "rising" && (starsPerDay >= 3 || (createdDays <= 120 && stars >= 100))) {
    badge = "🔥 Rising Rocket";
  } else if (mode === "gems" || (stars >= 50 && stars <= 2500 && size >= 80)) {
    badge = "💎 Hidden Gem";
  } else if (mode === "upgrade" || (openIssues >= 5 && !hasDemo)) {
    badge = "🛠️ Fork Goldmine";
  } else if (stars >= 1000) {
    badge = "🏆 Category Leader";
  }

  const pushLabel = pushedDays === null ? "active" : pushedDays === 0 ? "today" : `${pushedDays}d ago`;
  const langLabel = r.language || "Multi-lang";
  const whyNowParts = [];
  if (starsPerDay >= 1) whyNowParts.push(`${starsPerDay}★/day velocity`);
  else whyNowParts.push(`${stars}★ traction`);
  whyNowParts.push(langLabel);
  whyNowParts.push(licenseId);
  whyNowParts.push(`pushed ${pushLabel}`);
  if (hasDemo) whyNowParts.push("live demo");
  const whyNow = whyNowParts.join(" · ");

  let nextPlay;
  if (mode === "upgrade" || openIssues >= 8) {
    nextPlay = `Fork & tackle ${openIssues} open issues or audit missing CI/packaging`;
  } else if (hasDemo) {
    nextPlay = "Open live demo first, then inspect core architecture";
  } else if ((needScores.fork || 0) >= (needScores.use || 0)) {
    nextPlay = `Clone & run (${licenseId}) — clean base to adapt or extend`;
  } else {
    nextPlay = `Run \`audit ${r.full_name}\` to verify CI, tests & code health`;
  }

  return {
    full_name: cleanStr(r.full_name, 140, r.name),
    name: cleanStr(r.name, 80, "repo"),
    owner: r.owner ? cleanStr(r.owner.login, 60, "") : "",
    ownerAvatar: r.owner ? Sanitize.safeHttpUrl(r.owner.avatar_url) || "" : "",
    ownerType: rawRepo && rawRepo.owner && rawRepo.owner.type ? rawRepo.owner.type : "User",
    html_url: Sanitize.safeHttpUrl(r.html_url) || "",
    homepage: Sanitize.safeHttpUrl(r.homepage) || "",
    description: cleanStr(r.description, 220, "-"),
    domain: r.domain || "Other",
    language: r.language || "-",
    topics: Array.isArray(r.topics) ? r.topics.slice(0, 6) : [],
    techStack: Array.isArray(r.techStack) ? r.techStack.slice(0, 5) : [],
    stars,
    forks,
    openIssues,
    size,
    license: licenseId,
    created_at: r.created_at || null,
    pushed_at: r.pushed_at || r.updated_at || null,
    default_branch: r.default_branch || "main",
    ageDays: createdDays,
    pushedDays,
    starsPerDay,
    badge,
    huntScore,
    needScores,
    whyNow,
    nextPlay,
    probed: false,
    probeSignals: null,
  };
}

function rankDiscoveredRepos(rawRepos, queryMeta, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;
  const rawList = Array.isArray(rawRepos) ? rawRepos : [];

  const scored = rawList
    .filter((repo) => repo && typeof repo === "object" && !repo.archived && !repo.fork)
    .map((repo) => {
      const analyzed = Analyzer.analyzeRepoCapabilities(repo, null, { nowMs });
      return scoreDiscoveredRepo(repo, analyzed, {
        mode: queryMeta.mode,
        nowMs,
      });
    });

  scored.sort(
    (a, b) =>
      b.huntScore - a.huntScore ||
      b.starsPerDay - a.starsPerDay ||
      b.stars - a.stars ||
      a.full_name.localeCompare(b.full_name)
  );

  const items = scored.slice(0, limit);
  const top = items[0];
  const verdict = top
    ? `Found ${scored.length} active matches for ${queryMeta.presetLabel}${queryMeta.lang !== "all" ? ` (${queryMeta.lang})` : ""} — #1 "${top.full_name}" leads with ${top.starsPerDay}★/day (${top.stars}★).`
    : `No active repositories matched "${queryMeta.githubQuery}". Try increasing --days or broadening --topic.`;

  return {
    ...queryMeta,
    totalFound: scored.length,
    verdict,
    topPicks: items.slice(0, 3),
    items,
  };
}

function aggregateBuildersFromRepos(rawRepos, queryMeta, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;
  const includeOrgs = Boolean(options.includeOrgs);
  const rawList = Array.isArray(rawRepos) ? rawRepos : [];

  const byOwner = new Map();
  let scanned = 0;

  for (const repo of rawList) {
    if (!repo || typeof repo !== "object" || repo.archived || repo.fork) continue;
    const owner = repo.owner;
    if (!owner || !owner.login) continue;
    if (!includeOrgs && String(owner.type || "").toLowerCase() === "organization") {
      continue;
    }
    scanned += 1;
    const key = String(owner.login).toLowerCase();
    if (!byOwner.has(key)) {
      byOwner.set(key, {
        login: cleanStr(owner.login, 60),
        avatar_url: Sanitize.safeHttpUrl(owner.avatar_url) || "",
        html_url: Sanitize.safeHttpUrl(owner.html_url) || `https://github.com/${owner.login}`,
        type: cleanStr(owner.type, 24, "User"),
        matchingRepoCount: 0,
        totalStars: 0,
        totalForks: 0,
        bestVelocity: 0,
        langs: new Map(),
        repos: [],
      });
    }
    const entry = byOwner.get(key);
    const stars = Number(repo.stargazers_count) || 0;
    const forks = Number(repo.forks_count) || 0;
    const ageDays = Math.max(1, safeDaysSince(repo.created_at, nowMs) || 1);
    const velocity = Number((stars / ageDays).toFixed(2));
    entry.matchingRepoCount += 1;
    entry.totalStars += stars;
    entry.totalForks += forks;
    if (velocity > entry.bestVelocity) entry.bestVelocity = velocity;
    if (repo.language) {
      entry.langs.set(repo.language, (entry.langs.get(repo.language) || 0) + 1);
    }
    entry.repos.push({
      name: cleanStr(repo.name, 80),
      full_name: cleanStr(repo.full_name, 140),
      html_url: Sanitize.safeHttpUrl(repo.html_url) || "",
      stars,
      velocity,
      language: repo.language || "-",
    });
  }

  const builders = Array.from(byOwner.values())
    .map((b) => {
      b.repos.sort((x, y) => y.stars - x.stars || y.velocity - x.velocity);
      const primaryLanguages = Array.from(b.langs.entries())
        .sort((a, c) => c[1] - a[1])
        .slice(0, 3)
        .map(([lang]) => lang);
      const score = clamp(
        20 +
          Math.min(25, (b.matchingRepoCount - 1) * 12) +
          Math.min(30, Math.round(Math.log10(1 + b.totalStars) * 10)) +
          Math.min(25, Math.round(Math.log10(1 + b.bestVelocity * 10) * 12))
      );
      const flagship = b.repos[0];
      return {
        login: b.login,
        avatar_url: b.avatar_url,
        html_url: b.html_url,
        type: b.type,
        matchingRepoCount: b.matchingRepoCount,
        totalStars: b.totalStars,
        totalForks: b.totalForks,
        bestVelocity: b.bestVelocity,
        primaryLanguages,
        topRepos: b.repos.slice(0, 3),
        builderScore: score,
        whyFollow: flagship
          ? `Shipping ${b.matchingRepoCount} active repo(s) led by ${flagship.name} (${flagship.stars}★, ${b.bestVelocity}★/day)`
          : `Active builder in ${queryMeta.presetLabel}`,
      };
    })
    .sort((a, b) => b.builderScore - a.builderScore || b.totalStars - a.totalStars)
    .slice(0, limit);

  const top = builders[0];
  const verdict = top
    ? `Identified ${builders.length} active builders across ${scanned} repos in ${queryMeta.presetLabel} — #1 @${top.login} (${top.totalStars}★, ${top.bestVelocity}★/day).`
    : `No individual builders matched "${queryMeta.githubQuery}" (try adding --include-orgs).`;

  return {
    ...queryMeta,
    totalReposScanned: scanned,
    verdict,
    builders,
  };
}

const PERMISSIVE_LICENSES = new Set([
  "MIT",
  "APACHE-2.0",
  "BSD-2-CLAUSE",
  "BSD-3-CLAUSE",
  "ISC",
  "UNLICENSE",
  "0BSD",
  "MPL-2.0",
]);

function classifyLicense(spdx) {
  const upper = String(spdx || "").trim().toUpperCase();
  if (!upper || upper === "NONE" || upper === "NO LICENSE" || upper === "NOASSERTION") {
    return "none";
  }
  if (PERMISSIVE_LICENSES.has(upper)) return "permissive";
  if (/^(?:A?GPL|LGPL)/.test(upper)) return "copyleft";
  return "other";
}

function extractShortFocus(repo) {
  const desc = cleanStr(repo && repo.description, 120, "");
  const topics = Array.isArray(repo && repo.topics) ? repo.topics : [];
  if (desc && desc !== "-") {
    const firstSentence = desc.split(/[.!?](?:\s|$)/)[0].trim();
    if (firstSentence.length >= 10) {
      return cleanStr(firstSentence, 64, "-");
    }
  }
  if (topics.length > 0) {
    return cleanStr(topics.slice(0, 3).join(", "), 64, "-");
  }
  return cleanStr(repo && repo.domain, 40, "General");
}

function hasBrowserWasmTrait(repo) {
  const blob = [
    repo && repo.description,
    repo && repo.domain,
    ...(Array.isArray(repo && repo.topics) ? repo.topics : []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return /\b(browser|webassembly|wasm|webgl|no install|zero install)\b/.test(blob);
}

function compareTargetWithPeers(repoAudit, peers, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const safeAudit = repoAudit && typeof repoAudit === "object" ? repoAudit : {};
  const analyzed = safeAudit.analyzed && typeof safeAudit.analyzed === "object" ? safeAudit.analyzed : {};
  const audit = safeAudit.audit && typeof safeAudit.audit === "object" ? safeAudit.audit : {};
  const peerList = Array.isArray(peers) ? peers.filter((p) => p && typeof p === "object") : [];

  const targetName = cleanStr(analyzed.name, 60, "target");
  const fullName = cleanStr(safeAudit.fullName || analyzed.full_name || targetName, 120, targetName);
  const stars = Number(analyzed.stargazers_count) || 0;
  const forks = Number(analyzed.forks_count) || 0;
  const openIssues = Number(analyzed.open_issues_count) || 0;
  const ageDays = Math.max(1, safeDaysSince(analyzed.created_at, nowMs) || 1);
  const starsPerDay = Number((stars / ageDays).toFixed(2));
  const language = analyzed.language || "-";
  const license =
    analyzed.license && analyzed.license.spdx_id && analyzed.license.spdx_id !== "NOASSERTION"
      ? analyzed.license.spdx_id
      : "No license";
  const licenseTier = classifyLicense(license);
  const hasDemo = Boolean(analyzed.has_pages || Sanitize.safeHttpUrl(analyzed.homepage));
  const needScores = analyzed.needScores && typeof analyzed.needScores === "object" ? analyzed.needScores : {};
  const healthScore = Number(audit.healthScore) || 0;
  const grade = audit.grade || "B";
  const focus = extractShortFocus(analyzed);
  const targetBrowser = hasBrowserWasmTrait(analyzed);

  const targetSummary = {
    fullName,
    name: targetName,
    stars,
    forks,
    openIssues,
    ageDays,
    starsPerDay,
    language,
    license,
    licenseTier,
    hasDemo,
    healthScore,
    grade,
    needScores,
    focus,
  };

  if (peerList.length === 0) {
    return {
      target: targetSummary,
      peerCount: 0,
      summary: {
        targetMoat: [],
        targetGaps: [],
        bottomLine: `No active peers matched for ${fullName} in this window.`,
      },
      peerDiffs: [],
    };
  }

  let permissiveWinsCount = 0;
  let cleanerBacklogCount = 0;
  let browserEdgeCount = 0;
  let useFitLeadCount = 0;
  let peerVelocityLeadCount = 0;

  const peerDiffs = peerList.map((peer) => {
    const pStars = Number(peer.stargazers_count != null ? peer.stargazers_count : peer.stars) || 0;
    const pForks = Number(peer.forks_count != null ? peer.forks_count : peer.forks) || 0;
    const pIssues = Number(peer.open_issues_count != null ? peer.open_issues_count : peer.openIssues) || 0;
    const pVel = Number(peer.starsPerDay) || Number((pStars / Math.max(1, safeDaysSince(peer.created_at, nowMs) || 1)).toFixed(2));
    const pLang = peer.language || "-";
    const pLic = peer.license || "No license";
    const pLicTier = classifyLicense(pLic);
    const pHasDemo = Boolean(peer.has_pages || Sanitize.safeHttpUrl(peer.homepage));
    const pNeed = peer.needScores && typeof peer.needScores === "object" ? peer.needScores : {};
    const pFocus = extractShortFocus(peer);
    const pBrowser = hasBrowserWasmTrait(peer);

    const targetWins = [];
    const peerWins = [];

    if (licenseTier === "permissive" && pLicTier === "copyleft") {
      targetWins.push(`Permissive ${license} license vs copyleft ${pLic}`);
      permissiveWinsCount += 1;
    } else if (licenseTier !== "none" && pLicTier === "none") {
      targetWins.push(`Declared ${license} license vs No license`);
      permissiveWinsCount += 1;
    }

    if (stars >= pStars * 1.5 && stars > pStars) {
      const ratio = pStars > 0 ? `${(stars / pStars).toFixed(1)}x` : `${stars}★`;
      targetWins.push(`${ratio} higher stars (${stars}★ vs ${pStars}★)`);
    } else if (starsPerDay >= pVel * 1.5 && starsPerDay > pVel) {
      targetWins.push(`Faster growth (${starsPerDay} vs ${pVel} ★/d)`);
    }

    if (pIssues >= Math.max(25, openIssues * 3)) {
      targetWins.push(`Cleaner backlog (${openIssues} vs ${pIssues} open issues)`);
      cleanerBacklogCount += 1;
    }

    if (targetBrowser && !pBrowser) {
      targetWins.push("Runs directly in browser / WASM with zero install");
      browserEdgeCount += 1;
    } else if (hasDemo && !pHasDemo) {
      targetWins.push("Live hosted demo ready to try");
    }

    const useDiff = (needScores.use || 0) - (pNeed.use || 0);
    if (useDiff >= 10) {
      targetWins.push(`+${useDiff} pts Direct Use fit (${needScores.use} vs ${pNeed.use || 0})`);
      useFitLeadCount += 1;
    }

    if (targetWins.length === 0) {
      targetWins.push(`Audited Grade ${grade} (${healthScore}/100) codebase health`);
    }

    // Peer advantages
    if (pStars >= stars * 1.5 && pStars > stars) {
      const ratio = stars > 0 ? `${(pStars / stars).toFixed(1)}x` : `${pStars}★`;
      peerWins.push(`${ratio} larger traction (${pStars}★ vs ${stars}★)`);
    }
    if (pVel >= starsPerDay * 1.5 && pVel > starsPerDay) {
      const ratio = starsPerDay > 0 ? `${(pVel / starsPerDay).toFixed(1)}x` : `${pVel}`;
      peerWins.push(`${ratio}x faster velocity (${pVel} vs ${starsPerDay} ★/d)`);
      peerVelocityLeadCount += 1;
    }

    if (pLicTier === "permissive" && licenseTier !== "permissive") {
      peerWins.push(`More permissive ${pLic} license vs ${license}`);
    }
    if (pHasDemo && !hasDemo) {
      peerWins.push("Has public live demo URL");
    }
    if (pLang !== "-" && pLang !== language) {
      peerWins.push(`${pLang} runtime vs ${language}`);
    }
    const contribDiff = (pNeed.contribute || 0) - (needScores.contribute || 0);
    if (contribDiff >= 10) {
      peerWins.push(`+${contribDiff} pts Contribute fit (${pIssues} open issues)`);
    }
    if (peerWins.length === 0) {
      peerWins.push(`Strong rising momentum (${pVel} ★/day)`);
    }

    const targetEdgeShort = targetWins[0].replace(/\s*\(.*?\)/g, "");
    const peerEdgeShort = peerWins[0].replace(/\s*\(.*?\)/g, "");
    const whenToPick = `Pick ${targetName} for ${targetEdgeShort.toLowerCase()}; pick ${peer.name} for ${peerEdgeShort.toLowerCase()}.`;

    return {
      fullName: cleanStr(peer.full_name, 120, peer.name),
      name: cleanStr(peer.name, 60, "peer"),
      html_url: Sanitize.safeHttpUrl(peer.html_url) || "",
      language: pLang,
      license: pLic,
      stars: pStars,
      forks: pForks,
      openIssues: pIssues,
      starsPerDay: pVel,
      hasDemo: pHasDemo,
      useScore: pNeed.use || 0,
      focus: pFocus,
      keyDifference: `${language} (${focus}) vs ${pLang} (${pFocus})`,
      targetWins: targetWins.slice(0, 3),
      peerWins: peerWins.slice(0, 3),
      whenToPick,
    };
  });

  const targetMoat = [];
  if (permissiveWinsCount > 0) {
    targetMoat.push(`Clear ${license} licensing advantage over ${permissiveWinsCount}/${peerList.length} peer(s)`);
  }
  if (browserEdgeCount > 0) {
    targetMoat.push("Zero-install browser / WASM runtime differentiation");
  }
  if (cleanerBacklogCount > 0) {
    targetMoat.push(`Significantly leaner issue backlog (${openIssues} open vs hundreds on peers)`);
  }
  if (useFitLeadCount > 0 || (needScores.use || 0) >= 85) {
    targetMoat.push(`High ready-to-use polish (Direct Use ${needScores.use || 0}/100, Grade ${grade})`);
  }
  if (targetMoat.length === 0) {
    targetMoat.push(`Verified ${healthScore}/100 (Grade ${grade}) engineering foundation`);
  }

  const targetGaps = [];
  if (peerVelocityLeadCount > 0) {
    const topPeer = peerDiffs.slice().sort((a, b) => b.starsPerDay - a.starsPerDay)[0];
    targetGaps.push(
      `Peers pull faster star velocity (led by ${topPeer.name} at ${topPeer.starsPerDay} ★/day vs ${starsPerDay} ★/day)`
    );
  }
  const topAct = audit.upgradeActions && audit.upgradeActions[0];
  if (topAct) {
    targetGaps.push(`Internal engineering gap: [${topAct.priority}] ${topAct.title}`);
  }

  const bottomLine = `${targetName} stands out on ${targetMoat[0].toLowerCase()}${targetGaps[0] ? `, while peers lead on ${targetGaps[0].toLowerCase()}.` : "."}`;

  return {
    target: targetSummary,
    peerCount: peerDiffs.length,
    summary: {
      targetMoat: targetMoat.slice(0, 3),
      targetGaps: targetGaps.slice(0, 2),
      bottomLine,
    },
    peerDiffs,
  };
}

module.exports = {
  DOMAIN_PRESETS,
  buildRepoSearchQuery,
  scoreDiscoveredRepo,
  rankDiscoveredRepos,
  aggregateBuildersFromRepos,
  compareTargetWithPeers,
};

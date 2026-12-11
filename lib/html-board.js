"use strict";

const Sanitize = require("./sanitize.js");
const LangIcons = require("./lang-icons.js");

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw, fallback = "https://github.com") {
  return Sanitize.safeHttpUrl(raw) || fallback;
}

function cleanStr(value, maxLen = 200, fallback = "-") {
  const cleaned =
    Sanitize && typeof Sanitize.cleanText === "function"
      ? Sanitize.cleanText(value, maxLen)
      : String(value == null ? "" : value).trim().slice(0, maxLen);
  return cleaned || fallback;
}

function langChipHtml(lang) {
  const name = cleanStr(lang, 24, "Code");
  const meta =
    LangIcons && typeof LangIcons.getLangMeta === "function"
      ? LangIcons.getLangMeta(name)
      : null;
  const color = meta && meta.color ? escapeHtml(meta.color) : "#64748b";
  return `<span class="lang-chip"><span class="lang-dot" style="background:${color}"></span>${escapeHtml(name)}</span>`;
}

function renderShell({ title, subtitle, verdict, stats, controlsHtml, bodyHtml }) {
  const statsHtml = (stats || [])
    .map(
      (s) =>
        `<div class="kpi"><div class="kpi-val">${escapeHtml(s.value)}</div><div class="kpi-lbl">${escapeHtml(s.label)}</div></div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #070d1a;
      --surface: #0f172a;
      --card: #131f35;
      --border: rgba(148, 163, 184, 0.16);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --cyan: #38bdf8;
      --emerald: #34d399;
      --amber: #fbbf24;
      --violet: #a78bfa;
      --rose: #fb7185;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top right, #172554 0%, var(--bg) 52%);
      color: var(--text);
      line-height: 1.5;
      min-height: 100vh;
    }
    .wrap { max-width: 1320px; margin: 0 auto; padding: 28px 24px 56px; }
    .hero {
      background: linear-gradient(135deg, rgba(15, 23, 42, 0.94), rgba(19, 31, 53, 0.9));
      border: 1px solid rgba(56, 189, 248, 0.25);
      border-radius: 16px;
      padding: 24px 26px;
      margin-bottom: 20px;
      box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);
    }
    .eyebrow {
      font-size: 11px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--cyan);
      font-weight: 700;
      margin-bottom: 6px;
    }
    h1 { margin: 0 0 6px; font-size: 26px; font-weight: 750; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 14px; margin: 0 0 14px; }
    .verdict {
      background: rgba(56, 189, 248, 0.1);
      border-left: 3px solid var(--cyan);
      padding: 12px 14px;
      border-radius: 0 10px 10px 0;
      font-size: 14px;
      color: #e2e8f0;
      margin-bottom: 16px;
    }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; }
    .kpi {
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-val { font-size: 19px; font-weight: 700; color: #f8fafc; }
    .kpi-lbl { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      align-items: center;
      margin-bottom: 18px;
    }
    .search-input {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 10px;
      padding: 9px 13px;
      font-size: 13px;
      min-width: 240px;
      outline: none;
    }
    .search-input:focus { border-color: var(--cyan); }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--muted);
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 12px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .chip:hover { border-color: var(--cyan); color: var(--text); }
    .chip.active {
      background: rgba(56, 189, 248, 0.18);
      border-color: var(--cyan);
      color: #f8fafc;
      font-weight: 600;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 16px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .card:hover { transform: translateY(-2px); border-color: rgba(56, 189, 248, 0.45); }
    .card.is-hidden { display: none; }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 650;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.15);
      color: var(--cyan);
      border: 1px solid rgba(56, 189, 248, 0.3);
      white-space: nowrap;
    }
    .score-pill {
      font-size: 12px;
      font-weight: 700;
      color: var(--emerald);
      background: rgba(52, 211, 153, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.3);
      border-radius: 8px;
      padding: 3px 8px;
      white-space: nowrap;
    }
    .repo-title {
      font-size: 16px;
      font-weight: 700;
      color: #f8fafc;
      text-decoration: none;
      word-break: break-word;
    }
    .repo-title:hover { color: var(--cyan); text-decoration: underline; }
    .desc { font-size: 13px; color: #cbd5e1; margin: 0; }
    .meta-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 12px; color: var(--muted); }
    .lang-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.8);
      border: 1px solid var(--border);
      color: #e2e8f0;
      font-size: 12px;
    }
    .lang-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
    .bar-track { height: 6px; background: rgba(148, 163, 184, 0.16); border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: linear-gradient(90deg, var(--cyan), var(--emerald)); border-radius: 999px; }
    .callout {
      font-size: 12px;
      background: rgba(15, 23, 42, 0.72);
      border-radius: 8px;
      padding: 8px 10px;
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.12);
    }
    .callout strong { color: #f8fafc; }
    .btn-row { display: flex; gap: 8px; margin-top: auto; padding-top: 4px; }
    .btn {
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      padding: 6px 11px;
      border-radius: 8px;
      background: rgba(56, 189, 248, 0.14);
      color: var(--cyan);
      border: 1px solid rgba(56, 189, 248, 0.28);
    }
    .btn:hover { background: rgba(56, 189, 248, 0.24); }
    .alert {
      background: rgba(251, 113, 133, 0.14);
      border: 1px solid rgba(251, 113, 133, 0.4);
      color: #fecdd3;
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 18px;
      font-size: 13px;
    }
    .pillar-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .roadmap-list { display: flex; flex-direction: column; gap: 10px; }
    .prio { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; margin-right: 8px; }
    .prio-P0 { background: rgba(251, 113, 133, 0.2); color: #fda4af; }
    .prio-P1 { background: rgba(251, 191, 36, 0.2); color: #fcd34d; }
    .prio-P2 { background: rgba(56, 189, 248, 0.2); color: #7dd3fc; }
    .avatar { width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--border); }
    .foot { margin-top: 28px; font-size: 12px; color: var(--muted); text-align: center; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <div class="eyebrow">know-you-in-github v1.2 · Obsidian Visual Board</div>
      <h1>${escapeHtml(title)}</h1>
      <p class="sub">${escapeHtml(subtitle)}</p>
      ${verdict ? `<div class="verdict"><strong>⚡ 5-Second Verdict:</strong> ${escapeHtml(verdict)}</div>` : ""}
      <div class="kpis">${statsHtml}</div>
    </header>
    ${controlsHtml || ""}
    <main>${bodyHtml}</main>
    <footer class="foot">Generated offline-safe by know-you-in-github CLI · Zero inline event handlers · Strict HTML escaping</footer>
  </div>
  <script>
    document.addEventListener("DOMContentLoaded", function () {
      var input = document.getElementById("boardSearch");
      var chips = Array.prototype.slice.call(document.querySelectorAll("[data-filter-group]"));
      var cards = Array.prototype.slice.call(document.querySelectorAll(".card[data-search]"));
      var activeFilter = "all";

      function applyFilters() {
        var q = input ? String(input.value || "").trim().toLowerCase() : "";
        cards.forEach(function (card) {
          var text = (card.getAttribute("data-search") || "").toLowerCase();
          var bucket = card.getAttribute("data-filter") || "";
          var matchFilter = activeFilter === "all" || bucket.indexOf(activeFilter) !== -1;
          var matchText = !q || text.indexOf(q) !== -1;
          card.classList.toggle("is-hidden", !(matchFilter && matchText));
        });
      }

      if (input) {
        input.addEventListener("input", applyFilters);
      }
      chips.forEach(function (btn) {
        btn.addEventListener("click", function () {
          activeFilter = btn.getAttribute("data-filter-value") || "all";
          chips.forEach(function (c) { c.classList.toggle("active", c === btn); });
          applyFilters();
        });
      });
    });
  </script>
</body>
</html>
`;
}

function renderFilterToolbar(filterValues, placeholder = "Filter repositories, stacks, or domains...") {
  const unique = Array.from(new Set(filterValues.filter(Boolean)));
  const chipHtml = ['<button type="button" class="chip active" data-filter-group="1" data-filter-value="all">All</button>']
    .concat(
      unique.map(
        (val) =>
          `<button type="button" class="chip" data-filter-group="1" data-filter-value="${escapeHtml(val.toLowerCase())}">${escapeHtml(val)}</button>`
      )
    )
    .join("");
  return `<div class="toolbar"><input id="boardSearch" class="search-input" type="search" placeholder="${escapeHtml(placeholder)}" /><div class="chips">${chipHtml}</div></div>`;
}

function renderDiscoverBoard(data) {
  const items = Array.isArray(data.items) ? data.items : [];
  const langs = items.map((i) => i.language).filter((l) => l && l !== "-");
  const cards = items
    .map((item) => {
      const repoUrl = safeUrl(item.html_url);
      const demoUrl = item.homepage ? safeUrl(item.homepage, "") : "";
      const filterStr = `${item.language || ""} ${item.domain || ""} ${item.badge || ""}`.toLowerCase();
      const searchStr = `${item.full_name} ${item.description} ${item.language} ${item.domain} ${(item.topics || []).join(" ")} ${item.whyNow}`;
      return `<article class="card" data-filter="${escapeHtml(filterStr)}" data-search="${escapeHtml(searchStr)}">
        <div class="card-top">
          <span class="badge">${escapeHtml(item.badge)}</span>
          <span class="score-pill">${escapeHtml(item.huntScore)}/100</span>
        </div>
        <a class="repo-title" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.full_name)}</a>
        <p class="desc">${escapeHtml(cleanStr(item.description, 150))}</p>
        <div class="meta-row">
          ${langChipHtml(item.language)}
          <span>★ ${escapeHtml(item.stars)}</span>
          <span>⚡ ${escapeHtml(item.starsPerDay)}★/day</span>
          <span>⑂ ${escapeHtml(item.forks)}</span>
          <span>${escapeHtml(item.license)}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${escapeHtml(item.huntScore)}%"></div></div>
        <div class="callout"><strong>Why now:</strong> ${escapeHtml(item.whyNow)}</div>
        <div class="callout"><strong>Next play:</strong> ${escapeHtml(item.nextPlay)}</div>
        <div class="btn-row">
          <a class="btn" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">Open GitHub</a>
          ${demoUrl ? `<a class="btn" href="${escapeHtml(demoUrl)}" target="_blank" rel="noopener noreferrer">Live Demo</a>` : ""}
        </div>
      </article>`;
    })
    .join("\n");

  return renderShell({
    title: `GitHub Discovery: ${data.presetLabel || data.topic}`,
    subtitle: `Mode: ${data.mode} · Language: ${data.lang} · Window: last ${data.days}d · Query: ${data.githubQuery}`,
    verdict: data.verdict,
    stats: [
      { value: data.totalFound || items.length, label: "Matched Repos" },
      { value: items[0] ? `${items[0].starsPerDay}★/d` : "-", label: "Peak Velocity" },
      { value: items[0] ? items[0].stars : 0, label: "Top Repo Stars" },
      { value: data.mode, label: "Hunt Mode" },
    ],
    controlsHtml: renderFilterToolbar(langs),
    bodyHtml: `<section class="grid">${cards}</section>`,
  });
}

function renderDevsBoard(data) {
  const builders = Array.isArray(data.builders) ? data.builders : [];
  const langs = [];
  builders.forEach((b) => (b.primaryLanguages || []).forEach((l) => langs.push(l)));

  const cards = builders
    .map((b) => {
      const userUrl = safeUrl(b.html_url);
      const avatar = b.avatar_url ? safeUrl(b.avatar_url, "") : "";
      const filterStr = (b.primaryLanguages || []).join(" ").toLowerCase();
      const searchStr = `${b.login} ${(b.primaryLanguages || []).join(" ")} ${(b.topRepos || []).map((r) => r.name).join(" ")} ${b.whyFollow}`;
      const repoLinks = (b.topRepos || [])
        .map(
          (r) =>
            `<a class="btn" href="${escapeHtml(safeUrl(r.html_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.name)} (${escapeHtml(r.stars)}★)</a>`
        )
        .join("");
      return `<article class="card" data-filter="${escapeHtml(filterStr)}" data-search="${escapeHtml(searchStr)}">
        <div class="card-top">
          <div style="display:flex;gap:10px;align-items:center;">
            ${avatar ? `<img class="avatar" src="${escapeHtml(avatar)}" alt="${escapeHtml(b.login)}" />` : ""}
            <div>
              <a class="repo-title" href="${escapeHtml(userUrl)}" target="_blank" rel="noopener noreferrer">@${escapeHtml(b.login)}</a>
              <div class="meta-row">${escapeHtml(b.type)} · ${escapeHtml(b.matchingRepoCount)} repo(s)</div>
            </div>
          </div>
          <span class="score-pill">${escapeHtml(b.builderScore)}/100</span>
        </div>
        <div class="meta-row">
          ${(b.primaryLanguages || []).map((l) => langChipHtml(l)).join("")}
          <span>★ ${escapeHtml(b.totalStars)}</span>
          <span>⚡ ${escapeHtml(b.bestVelocity)}★/day</span>
        </div>
        <div class="callout"><strong>Why follow:</strong> ${escapeHtml(b.whyFollow)}</div>
        <div class="btn-row">${repoLinks}</div>
      </article>`;
    })
    .join("\n");

  return renderShell({
    title: `Active GitHub Builders: ${data.presetLabel || data.topic}`,
    subtitle: `Language: ${data.lang} · Window: last ${data.days}d`,
    verdict: data.verdict,
    stats: [
      { value: builders.length, label: "Ranked Builders" },
      { value: data.totalReposScanned || 0, label: "Repos Scanned" },
      { value: builders[0] ? `@${builders[0].login}` : "-", label: "Top Builder" },
    ],
    controlsHtml: renderFilterToolbar(langs, "Filter builders or languages..."),
    bodyHtml: `<section class="grid">${cards}</section>`,
  });
}

function renderOpportunitiesBoard(data) {
  const ops = Array.isArray(data.opportunities) ? data.opportunities : [];
  const cards = ops
    .map((op) => {
      const repoUrl = safeUrl(op.html_url);
      const filterStr = (op.buckets || [op.primaryBucket]).join(" ").toLowerCase();
      const searchStr = `${op.name} ${op.domain} ${op.language} ${op.gaps.join(" ")} ${op.recommendedActions.join(" ")}`;
      return `<article class="card" data-filter="${escapeHtml(filterStr)}" data-search="${escapeHtml(searchStr)}">
        <div class="card-top">
          <span class="badge">${escapeHtml(op.primaryBucket)}</span>
          <span class="score-pill">${escapeHtml(op.opportunityScore)}/100</span>
        </div>
        <a class="repo-title" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(op.name)}</a>
        <div class="meta-row">
          ${langChipHtml(op.language)}
          <span>${escapeHtml(op.domain)}</span>
          <span>★ ${escapeHtml(op.stars)}</span>
          <span>${escapeHtml(op.activityLevel)}</span>
        </div>
        <div class="callout"><strong>Gaps:</strong> ${escapeHtml(op.gaps.slice(0, 3).join("; "))}</div>
        <div class="callout"><strong>Next Upgrade:</strong> ${escapeHtml(op.recommendedActions.slice(0, 2).join("; "))}</div>
      </article>`;
    })
    .join("\n");

  return renderShell({
    title: `Upgrade Radar: @${data.username}`,
    subtitle: `Evaluated ${data.totalEvaluated} repos · Matched ${data.matchedCount}`,
    verdict: (data.summaryInsights && data.summaryInsights[0]) || "Prioritized repos with highest upgrade leverage.",
    stats: [
      { value: data.bucketCounts["hidden-gem"] || 0, label: "Hidden Gems" },
      { value: data.bucketCounts["quick-win"] || 0, label: "Quick Wins" },
      { value: data.bucketCounts.revival || 0, label: "Revival" },
      { value: data.bucketCounts.productize || 0, label: "Productize" },
    ],
    controlsHtml: renderFilterToolbar(["hidden-gem", "quick-win", "revival", "productize"]),
    bodyHtml: `<section class="grid">${cards}</section>`,
  });
}

function renderAuditBoard(data) {
  const { fullName, analyzed, audit } = data;
  const pillars = [
    ["Structure & Packaging", audit.pillars.structureAndPackaging],
    ["CI/CD & Testing", audit.pillars.ciAndTesting],
    ["Docs & Onboarding", audit.pillars.docsAndOnboarding],
    ["Release & Distribution", audit.pillars.releaseAndDistribution],
    ["Community & Pulse", audit.pillars.communityAndPulse],
  ];

  const pillarHtml = pillars
    .map(
      ([label, score]) => `<div class="card">
        <div class="card-top"><span class="repo-title" style="font-size:14px;">${escapeHtml(label)}</span><span class="score-pill">${escapeHtml(score)}/100</span></div>
        <div class="bar-track"><div class="bar-fill" style="width:${escapeHtml(score)}%"></div></div>
      </div>`
    )
    .join("");

  const riskyHtml =
    audit.tree.riskyFiles && audit.tree.riskyFiles.length > 0
      ? `<div class="alert"><strong>Security Warning:</strong> Risky path(s) in git tree: ${escapeHtml(audit.tree.riskyFiles.join(", "))}</div>`
      : "";

  const roadmapHtml = (audit.upgradeActions || [])
    .map(
      (a) => `<div class="card">
        <div><span class="prio prio-${escapeHtml(a.priority)}">${escapeHtml(a.priority)}</span><strong>${escapeHtml(a.title)}</strong> <span style="color:var(--muted);font-size:12px;">(${escapeHtml(a.effort)})</span></div>
        <div class="callout"><strong>Evidence:</strong> ${escapeHtml(a.evidence)}</div>
        <div class="callout"><strong>Next:</strong> ${escapeHtml(a.nextStep)}</div>
      </div>`
    )
    .join("");

  return renderShell({
    title: `Deep Repository Audit: ${fullName}`,
    subtitle: `${analyzed.domain} · ${analyzed.language || "-"} · ${analyzed.stargazers_count || 0}★ · ${audit.tree.totalFiles} files`,
    verdict: `Health ${audit.healthScore}/100 (Grade ${audit.grade}) · Upgrade Potential ${audit.upgradePotentialScore}/100 · ${audit.upgradeActions.length} prioritized action(s).`,
    stats: [
      { value: `${audit.healthScore}/100`, label: `Health (${audit.grade})` },
      { value: audit.tree.testFileCount, label: "Test Files" },
      { value: audit.tree.workflowFiles.length, label: "CI Workflows" },
      { value: audit.pulse.openIssueCount, label: "Open Issues" },
      { value: audit.pulse.openPrCount, label: "Open PRs" },
    ],
    bodyHtml: `${riskyHtml}<section class="pillar-grid">${pillarHtml}</section><section class="roadmap-list">${roadmapHtml || '<div class="callout">All baseline checks passed clean.</div>'}</section>`,
  });
}

function renderProfileBoard(data) {
  const { summary, repos } = data;
  const sorted = (repos || [])
    .slice()
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
    .slice(0, 24);
  const langs = summary.topLanguages.map((l) => l.language);

  const cards = sorted
    .map((r) => {
      const url = safeUrl(r.html_url);
      const filterStr = `${r.language || ""} ${r.domain || ""}`.toLowerCase();
      const searchStr = `${r.name} ${r.description} ${r.domain} ${r.language}`;
      return `<article class="card" data-filter="${escapeHtml(filterStr)}" data-search="${escapeHtml(searchStr)}">
        <div class="card-top">
          <span class="badge">${escapeHtml(r.domain)}</span>
          <span class="score-pill">★ ${escapeHtml(r.stargazers_count || 0)}</span>
        </div>
        <a class="repo-title" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(r.name)}</a>
        <p class="desc">${escapeHtml(cleanStr(r.description, 140))}</p>
        <div class="meta-row">${langChipHtml(r.language)}<span>${escapeHtml(r.fork ? "Fork" : "Original")}</span><span>${escapeHtml(r.activityLevel)}</span></div>
      </article>`;
    })
    .join("\n");

  return renderShell({
    title: `${summary.displayName} (@${summary.username})`,
    subtitle: summary.archetype,
    verdict: summary.summary,
    stats: [
      { value: summary.stats.totalRepos, label: "Repositories" },
      { value: summary.stats.originalRepos, label: "Original" },
      { value: summary.stats.totalStars, label: "Total Stars" },
      { value: summary.stats.activeRepos90d, label: "Active (90d)" },
    ],
    controlsHtml: renderFilterToolbar(langs),
    bodyHtml: `<section class="grid">${cards}</section>`,
  });
}

function renderHtmlBoard(kind, data) {
  if (kind === "discover") return renderDiscoverBoard(data);
  if (kind === "devs") return renderDevsBoard(data);
  if (kind === "opportunities") return renderOpportunitiesBoard(data);
  if (kind === "audit") return renderAuditBoard(data);
  if (kind === "profile") return renderProfileBoard(data);
  throw new Error(`Unsupported HTML board kind "${kind}".`);
}

module.exports = {
  escapeHtml,
  renderHtmlBoard,
};

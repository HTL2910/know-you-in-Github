"use strict";

const Sanitize = require("./sanitize.js");
const LangIcons = require("./lang-icons.js");
const ArchMap = require("./arch-map.js");

const NEED_LABELS = {
  learning: "Learn / Reference",
  use: "Direct Use",
  fork: "Fork & Extend",
  contribute: "Contribute",
};

function cleanText(value, maxLen, fallback = "-") {
  const cleaned =
    Sanitize && typeof Sanitize.cleanText === "function"
      ? Sanitize.cleanText(value, maxLen)
      : String(value == null ? "" : value)
          .replace(/[\u0000-\u001f\u007f]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, maxLen || 240);
  return cleaned || fallback;
}

function escapeXml(value) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function mdCell(value, maxLen = 120, fallback = "-") {
  return cleanText(value, maxLen, fallback)
    .replace(/\|/g, "\\|")
    .replace(/\r?\n+/g, " ");
}

function formatDate(raw) {
  if (!raw) return "-";
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return "-";
  return new Date(ms).toISOString().slice(0, 10);
}

function topNeedSummary(repo) {
  const scores = repo && repo.needScores ? repo.needScores : {};
  let bestKey = "learning";
  let bestScore = -1;
  for (const key of Object.keys(NEED_LABELS)) {
    const val = typeof scores[key] === "number" ? scores[key] : 0;
    if (val > bestScore) {
      bestScore = val;
      bestKey = key;
    }
  }
  return `${NEED_LABELS[bestKey]} (${bestScore}/100)`;
}

function formatRateLimitFooter(rateLimit, truncated) {
  const parts = [];
  if (
    rateLimit &&
    rateLimit.remaining != null &&
    rateLimit.limit != null
  ) {
    parts.push(`GitHub API rate limit: ${rateLimit.remaining}/${rateLimit.limit} remaining`);
    if (rateLimit.resetIso) {
      parts.push(`resets ${rateLimit.resetIso}`);
    }
  }
  if (truncated) {
    parts.push("note: repository list reached --max-pages cap (truncated)");
  }
  return parts.length > 0 ? `\n---\n_${parts.join(" · ")}_\n` : "\n";
}

function formatProfileMarkdown(data, options = {}) {
  const topN = Number.isInteger(options.top) && options.top > 0 ? options.top : 10;
  const { profile, summary, repos, truncated, rateLimit } = data;
  const stats = summary.stats || {};
  const origPct =
    stats.totalRepos > 0
      ? Math.round((stats.originalRepos / stats.totalRepos) * 100)
      : 0;
  const profileUrl = Sanitize.safeHttpUrl(profile.html_url) || `https://github.com/${summary.username}`;
  const blogUrl = Sanitize.safeHttpUrl(profile.blog);

  const lines = [];
  lines.push(`# GitHub Profile Dossier: ${mdCell(summary.displayName, 80)} (@${summary.username})`);
  lines.push("");
  lines.push(`- **Profile:** ${profileUrl}`);
  lines.push(`- **Type:** ${mdCell(summary.accountType, 24)} · **Joined:** ${formatDate(profile.created_at)}`);
  if (summary.bio) lines.push(`- **Bio:** ${mdCell(summary.bio, 220)}`);
  if (blogUrl) lines.push(`- **Website:** ${blogUrl}`);
  lines.push(`- **Specialty:** ${mdCell(summary.archetype, 120)}`);
  lines.push("");
  lines.push(`> ${cleanText(summary.summary, 500, "-")}`);
  lines.push("");
  lines.push("## Overview Metrics");
  lines.push("");
  lines.push("| Repositories | Original | Forks | Active (90d) | Total Stars | Total Forks | Followers |");
  lines.push("| ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  lines.push(
    `| ${stats.totalRepos || 0} | ${stats.originalRepos || 0} (${origPct}%) | ${stats.forkRepos || 0} | ${stats.activeRepos90d || 0} | ${stats.totalStars || 0} | ${stats.totalForks || 0} | ${profile.followers ?? 0} |`
  );
  lines.push("");

  if (summary.primaryDomains.length > 0) {
    lines.push("## Primary Domains");
    lines.push("");
    for (const d of summary.primaryDomains) {
      const pct = Math.round((d.share || 0) * 100);
      lines.push(`- **${mdCell(d.domain, 50)}**: ${d.count} repos (${pct}%)`);
    }
    lines.push("");
  }

  if (summary.topLanguages.length > 0 || summary.topTechStack.length > 0) {
    lines.push("## Languages & Tech Stack");
    lines.push("");
    if (summary.topLanguages.length > 0) {
      lines.push(
        `- **Languages:** ${summary.topLanguages
          .map((l) => `${mdCell(l.language, 30)} (${l.count})`)
          .join(", ")}`
      );
    }
    if (summary.topTechStack.length > 0) {
      lines.push(
        `- **Technologies:** ${summary.topTechStack
          .map((t) => `${mdCell(t.name, 40)} (${t.count})`)
          .join(", ")}`
      );
    }
    lines.push("");
  }

  if (summary.strengths.length > 0) {
    lines.push("## Core Strengths");
    lines.push("");
    for (const s of summary.strengths) {
      lines.push(`- ${cleanText(s, 220, "-")}`);
    }
    lines.push("");
  }

  if (summary.flagshipRepos.length > 0) {
    lines.push("## Flagship Repositories");
    lines.push("");
    for (const f of summary.flagshipRepos) {
      const url = Sanitize.safeHttpUrl(f.html_url);
      const label = url ? `[${mdCell(f.name, 60)}](${url})` : `**${mdCell(f.name, 60)}**`;
      lines.push(`- ${label} (${mdCell(f.domain, 40)}, ${f.stars}★) — ${mdCell(f.reason, 120)}`);
    }
    lines.push("");
  }

  const ranked = repos
    .slice()
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0) || Date.parse(b.pushed_at || "") - Date.parse(a.pushed_at || ""))
    .slice(0, topN);

  if (ranked.length > 0) {
    lines.push(`## Top ${ranked.length} Repositories`);
    lines.push("");
    lines.push("| Repository | Domain | Language | Stars | Origin | Best Fit |");
    lines.push("| --- | --- | --- | ---: | --- | --- |");
    for (const r of ranked) {
      const url = Sanitize.safeHttpUrl(r.html_url);
      const nameCell = url ? `[${mdCell(r.name, 45)}](${url})` : mdCell(r.name, 45);
      const origin = r.archived ? "Archived" : r.fork ? "Fork" : "Original";
      lines.push(
        `| ${nameCell} | ${mdCell(r.domain, 30)} | ${mdCell(r.language, 24)} | ${r.stargazers_count || 0} | ${origin} | ${topNeedSummary(r)} |`
      );
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, truncated).trimEnd());
  return lines.join("\n") + "\n";
}

function formatMatchMarkdown(data) {
  const { username, criteria, matchedCount, matches, rateLimit, truncated } = data;
  const needKey = criteria.need && criteria.need !== "all" ? criteria.need : "learning";
  const lines = [];
  lines.push(`# Repository Match for @${username}`);
  lines.push("");
  lines.push(
    `- **Filters:** need=\`${criteria.need}\`, domain=\`${criteria.domain}\`, language=\`${criteria.language}\`, origin=\`${criteria.origin}\`, sort=\`${criteria.sort}\`${criteria.query ? `, query=\`${cleanText(criteria.query, 60)}\`` : ""}`
  );
  lines.push(`- **Matched:** ${matchedCount} repositories (showing ${matches.length})`);
  lines.push("");

  if (matches.length === 0) {
    lines.push("_No repositories matched the selected filters._");
  } else {
    lines.push("| Rank | Repository | Score | Domain | Language | Stars | Primary Reason |");
    lines.push("| ---: | --- | ---: | --- | --- | ---: | --- |");
    matches.forEach((r, idx) => {
      const url = Sanitize.safeHttpUrl(r.html_url);
      const nameCell = url ? `[${mdCell(r.name, 45)}](${url})` : mdCell(r.name, 45);
      const score =
        r.needScores && typeof r.needScores[needKey] === "number"
          ? `${r.needScores[needKey]}/100`
          : "-";
      const reasons = r.needReasons && Array.isArray(r.needReasons[needKey]) ? r.needReasons[needKey] : [];
      const reason = reasons[0] ? mdCell(reasons[0], 110) : mdCell(r.description, 110);
      lines.push(
        `| ${idx + 1} | ${nameCell} | ${score} | ${mdCell(r.domain, 28)} | ${mdCell(r.language, 22)} | ${r.stargazers_count || 0} | ${reason} |`
      );
    });
  }

  lines.push(formatRateLimitFooter(rateLimit, truncated).trimEnd());
  return lines.join("\n") + "\n";
}

function formatRepoMarkdown(data) {
  const { fullName, analyzed, languages, readmeText, rateLimit } = data;
  const r = analyzed;
  const repoUrl = Sanitize.safeHttpUrl(r.html_url) || `https://github.com/${fullName}`;
  const lines = [];
  lines.push(`# Repository Inspection: ${mdCell(fullName, 100)}`);
  lines.push("");
  lines.push(`- **URL:** ${repoUrl}`);
  if (r.description && r.description !== "-") {
    lines.push(`- **Description:** ${cleanText(r.description, 320)}`);
  }
  lines.push(
    `- **Domain:** ${mdCell(r.domain, 40)}${r.secondaryDomains && r.secondaryDomains.length ? ` (secondary: ${r.secondaryDomains.map((d) => mdCell(d, 30)).join(", ")})` : ""}`
  );
  lines.push(
    `- **Origin & Activity:** ${r.isOriginal ? "Original" : "Fork"} · ${r.archived ? "archived" : r.activityLevel} · Last push ${formatDate(r.pushed_at)}`
  );
  lines.push(
    `- **Metrics:** ${r.stargazers_count || 0}★ · ${r.forks_count || 0} forks · ${r.open_issues_count || 0} open issues · License: ${r.license && r.license.spdx_id ? mdCell(r.license.spdx_id, 24) : "None"}`
  );
  if (Array.isArray(r.techStack) && r.techStack.length > 0) {
    lines.push(`- **Detected Tech Stack:** ${r.techStack.map((t) => mdCell(t, 40)).join(", ")}`);
  }
  lines.push("");

  lines.push("## Need-Fit Scores");
  lines.push("");
  lines.push("| Need | Score | Key Signals |");
  lines.push("| --- | ---: | --- |");
  for (const key of Object.keys(NEED_LABELS)) {
    const score = r.needScores ? r.needScores[key] ?? 0 : 0;
    const reasons = r.needReasons && Array.isArray(r.needReasons[key]) ? r.needReasons[key] : [];
    lines.push(
      `| ${NEED_LABELS[key]} | ${score}/100 | ${mdCell(reasons.slice(0, 2).join("; "), 140)} |`
    );
  }
  lines.push("");

  if (Array.isArray(r.strengths) && r.strengths.length > 0) {
    lines.push("## Capabilities & Strengths");
    lines.push("");
    for (const st of r.strengths) {
      lines.push(`- **${cleanText(st.label, 40)}:** ${cleanText(st.detail, 200)}`);
    }
    lines.push("");
  }

  const langEntries = Object.entries(languages || {});
  if (langEntries.length > 0) {
    const totalBytes = langEntries.reduce((sum, [, bytes]) => sum + (Number(bytes) || 0), 0);
    lines.push("## Live Language Breakdown");
    lines.push("");
    for (const [lang, bytes] of langEntries.slice(0, 8)) {
      const pct = totalBytes > 0 ? ((Number(bytes) / totalBytes) * 100).toFixed(1) : "0.0";
      lines.push(`- **${mdCell(lang, 32)}:** ${pct}% (${bytes} bytes)`);
    }
    lines.push("");
  }

  if (readmeText && typeof readmeText === "string") {
    const excerpt = cleanText(readmeText, 500, "");
    if (excerpt) {
      lines.push("## README Excerpt");
      lines.push("");
      lines.push(`> ${excerpt}`);
      lines.push("");
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function formatCompareMarkdown(data) {
  const { profiles, sharedDomains, sharedTechStack, sharedLanguages } = data;
  const lines = [];
  lines.push(`# GitHub Developer Comparison (${profiles.map((p) => `@${p.username}`).join(" vs ")})`);
  lines.push("");
  lines.push("| Developer | Type | Repos | Original | Total Stars | Forks | Active (90d) | Primary Domain | Top Stack |");
  lines.push("| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |");
  for (const p of profiles) {
    const s = p.summary;
    const st = s.stats;
    const origPct = st.totalRepos > 0 ? Math.round((st.originalRepos / st.totalRepos) * 100) : 0;
    const primaryDom = s.primaryDomains[0] ? s.primaryDomains[0].domain : "Other";
    const stackStr =
      s.topTechStack.slice(0, 3).map((t) => t.name).join(", ") ||
      s.topLanguages.slice(0, 3).map((l) => l.language).join(", ") ||
      "-";
    lines.push(
      `| [@${p.username}](https://github.com/${p.username}) | ${mdCell(s.accountType, 16)} | ${st.totalRepos} | ${st.originalRepos} (${origPct}%) | ${st.totalStars} | ${st.totalForks} | ${st.activeRepos90d} | ${mdCell(primaryDom, 30)} | ${mdCell(stackStr, 60)} |`
    );
  }
  lines.push("");
  lines.push("## Overlap Analysis");
  lines.push("");
  lines.push(
    `- **Shared Domains:** ${sharedDomains.length > 0 ? sharedDomains.join(", ") : "None"}`
  );
  lines.push(
    `- **Shared Languages:** ${sharedLanguages.length > 0 ? sharedLanguages.join(", ") : "None"}`
  );
  lines.push(
    `- **Shared Tech Stack:** ${sharedTechStack.length > 0 ? sharedTechStack.join(", ") : "None"}`
  );
  lines.push("");
  lines.push("## Archetypes & Flagships");
  lines.push("");
  for (const p of profiles) {
    const topFlag = p.summary.flagshipRepos[0];
    const flagStr = topFlag ? `${mdCell(topFlag.name, 40)} (${topFlag.stars}★)` : "None";
    lines.push(
      `- **@${p.username}**: ${mdCell(p.summary.archetype, 100)} — top flagship: ${flagStr}`
    );
  }
  return lines.join("\n") + "\n";
}

function renderProfileArchSvg(profile, analyzedRepos) {
  const model = ArchMap.buildArchModel(profile, analyzedRepos);
  const W = 1120;
  const H = 480;
  const topY = 64;
  const availH = H - topY - 28;
  const colSpec = {
    0: { x: 34, w: 196, h: 64 },
    1: { x: 300, w: 204, h: 58 },
    2: { x: 572, w: 196, h: 56 },
    3: { x: 842, w: 240, h: 54 },
  };

  const posMap = new Map();
  [0, 1, 2, 3].forEach((layer) => {
    const colNodes = model.nodes.filter((n) => n.layer === layer);
    if (colNodes.length === 0) return;
    const spec = colSpec[layer];
    const step = availH / colNodes.length;
    colNodes.forEach((n, idx) => {
      const cy = topY + step * (idx + 0.5);
      const y = Math.max(topY, Math.round(cy - spec.h / 2));
      posMap.set(n.id, { ...n, x: spec.x, y, w: spec.w, h: spec.h });
    });
  });

  const out = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeXml(model.userLabel)} GitHub Architecture Map">`
  );
  out.push(
    `<defs><linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs>`
  );
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="url(#bgGrad)"/>`);

  const headers = [
    { x: 34, label: "ACCOUNT", color: "#38bdf8" },
    { x: 300, label: "DOMAINS", color: "#34d399" },
    { x: 572, label: "LANGUAGES", color: "#fbbf24" },
    { x: 842, label: "FLAGSHIP REPOS", color: "#818cf8" },
  ];
  for (const h of headers) {
    out.push(
      `<text x="${h.x}" y="36" fill="${h.color}" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11" font-weight="700" letter-spacing="1.2">${escapeXml(h.label)}</text>`
    );
  }

  for (const edge of model.edges) {
    const a = posMap.get(edge.from);
    const b = posMap.get(edge.to);
    if (!a || !b) continue;
    const x1 = a.x + a.w;
    const y1 = Math.round(a.y + a.h / 2);
    const x2 = b.x;
    const y2 = Math.round(b.y + b.h / 2);
    const dx = Math.round(Math.max(40, (x2 - x1) * 0.48));
    const stroke =
      edge.tone === "domain"
        ? "rgba(52,211,153,0.45)"
        : edge.tone === "lang"
        ? "rgba(251,191,36,0.45)"
        : "rgba(129,140,248,0.45)";
    out.push(
      `<path d="M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="1.6"/>`
    );
  }

  for (const n of posMap.values()) {
    const title = cleanText(n.title, 22, "-");
    const sublabel = cleanText(n.sublabel, 28, "-");
    out.push(`<g data-node-id="${escapeXml(n.id)}" data-kind="${escapeXml(n.kind)}">`);
    out.push(
      `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="${escapeXml(n.fill)}" stroke="${escapeXml(n.stroke)}" stroke-width="1.4"/>`
    );
    out.push(
      `<rect x="${n.x}" y="${n.y + 8}" width="4" height="${n.h - 16}" rx="2" fill="${escapeXml(n.accent)}"/>`
    );
    out.push(
      `<text x="${n.x + 14}" y="${n.y + 24}" fill="#f1f5f9" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="13" font-weight="600">${escapeXml(title)}</text>`
    );
    out.push(
      `<text x="${n.x + 14}" y="${n.y + 42}" fill="#94a3b8" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11">${escapeXml(sublabel)}</text>`
    );
    out.push("</g>");
  }

  out.push("</svg>");
  return out.join("\n") + "\n";
}

function renderRepoArchSvg(analyzedRepo, languages = {}) {
  const r = analyzedRepo && typeof analyzedRepo === "object" ? analyzedRepo : {};
  const spec = ArchMap.buildRepoArchifySpec(r, { enrichment: { languages } });
  const W = 980;
  const H = 400;
  const posById = new Map();
  const out = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${escapeXml(cleanText(r.full_name || r.name, 60, "Repository"))} Architecture">`
  );
  out.push(
    `<defs><linearGradient id="repoBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#111827"/></linearGradient></defs>`
  );
  out.push(`<rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="url(#repoBg)"/>`);
  out.push(
    `<text x="32" y="38" fill="#f8fafc" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="16" font-weight="700">${escapeXml(cleanText(r.full_name || r.name, 52, "Repository Architecture"))}</text>`
  );
  out.push(
    `<text x="32" y="58" fill="#94a3b8" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="12">${escapeXml(cleanText(`${r.domain || "Other"} · ${r.language || "Multi-language"} · ${r.stargazers_count || 0}★`, 80))}</text>`
  );

  for (const c of spec.components) {
    const rawPos = Array.isArray(c.pos) ? c.pos : [40, 200];
    const size = Array.isArray(c.size) ? c.size : [160, 62];
    const x = rawPos[0];
    const y = Math.max(82, rawPos[1] - 40);
    posById.set(c.id, { ...c, x, y, w: size[0], h: size[1] });
  }

  for (const conn of spec.connections) {
    const a = posById.get(conn.from);
    const b = posById.get(conn.to);
    if (!a || !b) continue;
    const x1 = conn.fromSide === "top" ? a.x + a.w / 2 : a.x + a.w;
    const y1 = conn.fromSide === "top" ? a.y : a.y + a.h / 2;
    const x2 = conn.toSide === "bottom" ? b.x + b.w / 2 : b.x;
    const y2 = conn.toSide === "bottom" ? b.y + b.h : b.y + b.h / 2;
    out.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#60a5fa" stroke-width="1.7" ${conn.variant === "dashed" ? 'stroke-dasharray="5 4"' : ""}/>`
    );
    const mx = Math.round((x1 + x2) / 2);
    const my = Math.round((y1 + y2) / 2) - 6;
    if (conn.label) {
      out.push(
        `<text x="${mx}" y="${my}" text-anchor="middle" fill="#cbd5e1" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11">${escapeXml(cleanText(conn.label, 24))}</text>`
      );
    }
  }

  const typeColor = {
    external: "#38bdf8",
    frontend: "#34d399",
    backend: "#818cf8",
    cloud: "#c084fc",
    database: "#fbbf24",
    security: "#f43f5e",
    messagebus: "#22d3ee",
  };

  for (const c of posById.values()) {
    const accent = typeColor[c.type] || "#38bdf8";
    out.push(
      `<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="10" fill="#162033" stroke="${accent}" stroke-opacity="0.65" stroke-width="1.4"/>`
    );
    out.push(
      `<text x="${c.x + 12}" y="${c.y + 25}" fill="#f1f5f9" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="13" font-weight="600">${escapeXml(cleanText(c.label, 22, "-"))}</text>`
    );
    out.push(
      `<text x="${c.x + 12}" y="${c.y + 44}" fill="#94a3b8" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="11">${escapeXml(cleanText(c.sublabel, 24, "-"))}</text>`
    );
  }

  out.push("</svg>");
  return out.join("\n") + "\n";
}

function buildProfileArchifySpec(profile, analyzedRepos) {
  const model = ArchMap.buildArchModel(profile, analyzedRepos);
  const domains = model.domains.slice(0, 3);
  const languages = model.languages.slice(0, 3);
  const flagships = model.topRepos.slice(0, 2);

  if (domains.length === 0) {
    domains.push({ name: "General Software", count: model.repos.length || 0 });
  }
  if (languages.length === 0) {
    languages.push({ name: "Multi-language", count: model.repos.length || 0 });
  }
  if (flagships.length === 0) {
    flagships.push({
      name: cleanText(model.userLabel, 24, "GitHub Profile"),
      domain: domains[0].name,
      language: languages[0].name,
      stargazers_count: 0,
      fork: false,
    });
  }

  const components = [
    {
      id: "developer_account",
      type: "external",
      label: cleanText(model.userLabel, 24, "GitHub Account"),
      sublabel: `${model.repos.length} public repos`,
      pos: [60, 220],
      size: [170, 66],
    },
  ];

  const connections = [];
  const wrappedIds = [];

  domains.forEach((d, idx) => {
    const id = `domain_${idx + 1}`;
    const y =
      domains.length === 1
        ? 220
        : domains.length === 2
        ? 130 + idx * 180
        : 90 + idx * 130;
    wrappedIds.push(id);
    const isClient = /Web|Mobile|Game|Learning/i.test(d.name);
    const isSecurity = /Security/i.test(d.name);
    components.push({
      id,
      type: isClient ? "frontend" : isSecurity ? "security" : "backend",
      label: cleanText(d.name, 22, "Other"),
      sublabel: `${d.count} repositories`,
      pos: [330, y],
      size: [185, 64],
    });
    const fromSide =
      domains.length === 1
        ? "right"
        : domains.length === 2
        ? idx === 0
          ? "top"
          : "bottom"
        : idx === 0
        ? "top"
        : idx === 1
        ? "right"
        : "bottom";
    const conn = {
      id: `acct_to_${id}`,
      from: "developer_account",
      to: id,
      fromSide,
      toSide: "left",
      variant: idx === 0 ? "emphasis" : "default",
    };
    if (idx === 0) {
      conn.label = "primary";
      conn.labelAt = [275, y + 18];
    } else if (fromSide === "bottom") {
      conn.label = "builds in";
      conn.labelAt = [270, y + 18];
    } else {
      conn.label = "builds in";
      conn.labelAt = [275, y + 18];
    }
    connections.push(conn);
  });

  languages.forEach((l, idx) => {
    const id = `lang_${idx + 1}`;
    const y =
      languages.length === 1
        ? 220
        : languages.length === 2
        ? 130 + idx * 180
        : 90 + idx * 130;
    wrappedIds.push(id);
    const isDataLang = /Python|SQL|Jupyter|R/i.test(l.name);
    components.push({
      id,
      type: isDataLang ? "database" : "messagebus",
      label: cleanText(l.name, 20, "Lang"),
      sublabel: `${l.count} repos`,
      pos: [620, y],
      size: [170, 64],
    });
    const srcIdx = Math.min(idx, domains.length - 1);
    const srcDomainId = `domain_${srcIdx + 1}`;
    const sameRow = domains.length === languages.length;
    connections.push({
      id: `${srcDomainId}_to_${id}`,
      from: srcDomainId,
      to: id,
      fromSide: "right",
      toSide: "left",
      label: sameRow || idx === 0 ? "uses" : undefined,
    });
  });

  flagships.forEach((r, idx) => {
    const id = `flagship_${idx + 1}`;
    const y = flagships.length === 1 ? 220 : 130 + idx * 180;
    components.push({
      id,
      type: "cloud",
      label: cleanText(r.name, 22, "flagship"),
      sublabel: `${r.stargazers_count || 0} stars`,
      pos: [890, y],
      size: [185, 66],
    });
    const srcLangIdx = Math.min(idx, languages.length - 1);
    const srcLangId = `lang_${srcLangIdx + 1}`;
    connections.push({
      id: `${srcLangId}_to_${id}`,
      from: srcLangId,
      to: id,
      fromSide: "right",
      toSide: "left",
      label: r.fork ? "forks" : "ships",
      variant: "dashed",
    });
  });

  const domainFocus = ["developer_account"].concat(
    domains.map((_, i) => `domain_${i + 1}`),
    languages.map((_, i) => `lang_${i + 1}`)
  );
  const deliveryFocus = languages
    .map((_, i) => `lang_${i + 1}`)
    .concat(flagships.map((_, i) => `flagship_${i + 1}`));

  return {
    schema_version: 1,
    diagram_type: "architecture",
    meta: {
      title: `${cleanText(model.userLabel, 36, "GitHub")} Developer Architecture`,
      quality_profile: "showcase",
      views: [
        {
          id: "capability_map",
          label: "Domains & Stack",
          focus: domainFocus,
          note: "Inspect how developer activity maps across primary engineering domains and languages.",
        },
        {
          id: "flagship_delivery",
          label: "Flagship Delivery",
          focus: deliveryFocus,
          note: "Follow primary languages into flagship GitHub repositories.",
        },
      ],
    },
    components,
    boundaries: [
      {
        kind: "region",
        label: "Core Engineering Footprint",
        wraps: wrappedIds,
      },
    ],
    connections,
    cards: [
      {
        dot: "cyan",
        title: "Top Domains",
        items: domains.map((d) => `${d.name}: ${d.count} repositories`),
      },
      {
        dot: "amber",
        title: "Primary Languages",
        items: languages.map((l) => `${l.name}: ${l.count} repositories`),
      },
      {
        dot: "emerald",
        title: "Flagship Repositories",
        items: flagships.map(
          (r) => `${r.name} (${r.stargazers_count || 0} stars, ${r.fork ? "Fork" : "Original"})`
        ),
      },
    ],
  };
}

function formatOpportunitiesMarkdown(data) {
  const {
    username,
    totalEvaluated,
    matchedCount,
    category,
    probeCount,
    bucketCounts,
    opportunities,
    summaryInsights,
    rateLimit,
    truncated,
  } = data;

  const lines = [];
  lines.push(`# Upgrade & Growth Opportunities: @${username}`);
  lines.push("");
  if (Array.isArray(opportunities) && opportunities.length > 0) {
    const topOp = opportunities[0];
    lines.push(
      `> **⚡ 5-Second Verdict:** **@${username}** has **${matchedCount}** upgrade candidate(s) — top pick \`${mdCell(topOp.name, 40)}\` (${topOp.opportunityScore}/100, ${topOp.primaryBucket}) -> **${cleanText(topOp.recommendedActions[0] || "-", 100)}**.`
    );
    lines.push("");
  }
  lines.push(
    `- **Evaluated:** ${totalEvaluated} repos · **Matched (\`${category}\`):** ${matchedCount}${probeCount > 0 ? ` · **Tree-Probed:** top ${probeCount}` : ""}`
  );
  lines.push(
    `- **Buckets:** hidden-gem=${bucketCounts["hidden-gem"] || 0}, quick-win=${bucketCounts["quick-win"] || 0}, revival=${bucketCounts.revival || 0}, productize=${bucketCounts.productize || 0}`
  );
  lines.push("");

  if (Array.isArray(summaryInsights) && summaryInsights.length > 0) {
    lines.push("## Strategic Takeaways");
    lines.push("");
    for (const ins of summaryInsights) {
      lines.push(`- ${cleanText(ins, 220, "-")}`);
    }
    lines.push("");
  }

  if (!Array.isArray(opportunities) || opportunities.length === 0) {
    lines.push("_No matching improvement opportunities found for this filter._");
  } else {
    lines.push("| Rank | Repository | Bucket | Score | Key Gaps | Next Upgrade |");
    lines.push("| ---: | --- | --- | ---: | --- | --- |");
    opportunities.forEach((op, idx) => {
      const url = Sanitize.safeHttpUrl(op.html_url);
      const nameCell = url ? `[${mdCell(op.name, 42)}](${url})` : mdCell(op.name, 42);
      const bucketLabel = op.probed ? `${op.primaryBucket} (probed)` : op.primaryBucket;
      lines.push(
        `| ${idx + 1} | ${nameCell} | ${mdCell(bucketLabel, 24)} | ${op.opportunityScore}/100 | ${mdCell(op.gaps.slice(0, 2).join("; "), 90)} | ${mdCell(op.recommendedActions[0] || "-", 90)} |`
      );
    });
    lines.push("");
    lines.push("## Top Priority Breakdown");
    lines.push("");
    for (const op of opportunities.slice(0, 3)) {
      lines.push(
        `- **${mdCell(op.name, 50)}** (${op.domain}, ${op.language}, ${op.stars}★, score ${op.opportunityScore}/100): gaps=[${op.gaps.map((g) => cleanText(g, 50)).join(", ")}] -> next: ${op.recommendedActions.slice(0, 3).map((a) => cleanText(a, 60)).join("; ")}`
      );
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, truncated).trimEnd());
  return lines.join("\n") + "\n";
}

function formatAuditMarkdown(data) {
  const { fullName, analyzed, audit, rateLimit } = data;
  const repoUrl = Sanitize.safeHttpUrl(analyzed.html_url) || `https://github.com/${fullName}`;
  const { healthScore, grade, upgradePotentialScore, pillars, tree, commits, pulse, upgradeActions } = audit;

  const lines = [];
  lines.push(`# Deep Repository Audit: ${mdCell(fullName, 100)}`);
  lines.push("");
  const topAction = upgradeActions && upgradeActions[0]
    ? `[${upgradeActions[0].priority}] ${cleanText(upgradeActions[0].title, 80)}`
    : "Baseline engineering checks passed";
  lines.push(
    `> **⚡ 5-Second Verdict:** Health **${healthScore}/100 (Grade ${grade})** · Upgrade Potential **${upgradePotentialScore}/100** · Top action: **${topAction}**.`
  );
  lines.push("");
  lines.push(`- **URL:** ${repoUrl}`);
  lines.push(
    `- **Health Score:** **${healthScore}/100 (Grade ${grade})** · **Upgrade Potential:** **${upgradePotentialScore}/100**`
  );
  lines.push(
    `- **Origin & Domain:** ${analyzed.isOriginal ? "Original" : "Fork"} · ${mdCell(analyzed.domain, 36)} · ${analyzed.stargazers_count || 0}★ · ${analyzed.forks_count || 0} forks`
  );
  lines.push("");

  lines.push("## 5-Pillar Health Scorecard");
  lines.push("");
  lines.push("| Pillar | Score | Key Signals |");
  lines.push("| --- | ---: | --- |");
  lines.push(
    `| Structure & Packaging | ${pillars.structureAndPackaging}/100 | files=${tree.totalFiles}, packaging=${tree.packagingFiles.join(", ") || "none"}, lint=${tree.lintConfigs.join(", ") || "none"}, risky=${tree.riskyFiles.length} |`
  );
  lines.push(
    `| CI/CD & Testing | ${pillars.ciAndTesting}/100 | CI=${tree.hasCi ? tree.workflowFiles.join(", ") : "missing"}, tests=${tree.hasTests ? `${tree.testFileCount} file(s)` : "missing"} |`
  );
  lines.push(
    `| Docs & Onboarding | ${pillars.docsAndOnboarding}/100 | README=${tree.hasReadme ? "present" : "missing"}, CONTRIBUTING=${tree.hasContributing ? "yes" : "no"}, topics=${(analyzed.topics || []).length} |`
  );
  lines.push(
    `| Release & Distribution | ${pillars.releaseAndDistribution}/100 | releases=${pulse.releaseCount}${pulse.latestRelease ? ` (${mdCell(pulse.latestRelease.tag_name, 24)})` : ""}, Pages/Demo=${analyzed.has_pages || analyzed.homepage ? "yes" : "no"}, conv-commits=${commits.conventionalCommitRatio}% |`
  );
  lines.push(
    `| Community & Pulse | ${pillars.communityAndPulse}/100 | commits(90d)=${commits.commitsLast90d}, openIssues=${pulse.openIssueCount}, openPRs=${pulse.openPrCount}, busFactor=${commits.busFactorRisk} |`
  );
  lines.push("");

  if (tree.riskyFiles.length > 0) {
    lines.push("## Security & Hygiene Warnings");
    lines.push("");
    for (const rf of tree.riskyFiles.slice(0, 8)) {
      lines.push(`- Risky path detected in git tree: \`${cleanText(rf, 140)}\``);
    }
    lines.push("");
  }

  lines.push("## Prioritized Upgrade Roadmap");
  lines.push("");
  if (!upgradeActions || upgradeActions.length === 0) {
    lines.push("_No critical gaps detected — repository passes baseline engineering checks._");
  } else {
    for (const act of upgradeActions) {
      lines.push(
        `- **[${act.priority}] ${cleanText(act.title, 100)}** (${act.effort} · ${act.impact}) — ${cleanText(act.evidence, 160)} Next: ${cleanText(act.nextStep, 180)}`
      );
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function formatEcosystemMarkdown(data) {
  const { username, summary, ecosystem, rateLimit, truncated } = data;
  const lines = [];
  lines.push(`# Developer Ecosystem Strategy: @${username}`);
  lines.push("");
  lines.push(`- **Specialty:** ${mdCell(summary.archetype, 120)} · **Total Repos:** ${ecosystem.totalRepos}`);
  lines.push("");

  lines.push("## Domain Maturity Matrix");
  lines.push("");
  lines.push("| Domain | Repos | Original | Active (90d) | Stars | Demo % | Licensed % | Key Repos |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |");
  for (const d of ecosystem.domainMaturity) {
    lines.push(
      `| ${mdCell(d.domain, 30)} | ${d.total} | ${d.original} | ${d.active90d} | ${d.stars} | ${d.demoPct}% | ${d.licensedPct}% | ${mdCell(d.topRepos.join(", "), 80)} |`
    );
  }
  lines.push("");

  lines.push("## Overlapping Clusters & Consolidation");
  lines.push("");
  if (ecosystem.clusters.length === 0) {
    lines.push("_No strong duplicate/overlapping repository clusters detected._");
  } else {
    for (const c of ecosystem.clusters) {
      lines.push(
        `- **${mdCell(c.theme, 70)}:** ${c.repos.map((r) => `\`${mdCell(r, 40)}\``).join(", ")} — ${cleanText(c.suggestion, 160)}`
      );
    }
  }
  lines.push("");

  if (ecosystem.portfolioGaps.length > 0) {
    lines.push("## Portfolio Gaps");
    lines.push("");
    for (const g of ecosystem.portfolioGaps) {
      lines.push(`- ${cleanText(g, 200)}`);
    }
    lines.push("");
  }

  if (ecosystem.synergies.length > 0) {
    lines.push("## Cross-Repo Synergies");
    lines.push("");
    for (const s of ecosystem.synergies) {
      lines.push(`- ${cleanText(s, 200)}`);
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, truncated).trimEnd());
  return lines.join("\n") + "\n";
}

function formatDiscoverMarkdown(data) {
  const { presetLabel, lang, mode, days, githubQuery, totalFound, verdict, topPicks, items, rateLimit } = data;
  const lines = [];
  lines.push(`# GitHub Discovery: ${mdCell(presetLabel || data.topic, 60)}${lang && lang !== "all" ? ` (${mdCell(lang, 24)})` : ""}`);
  lines.push("");
  lines.push("## ⚡ 5-Second Hook");
  lines.push("");
  lines.push(`> ${cleanText(verdict, 280)}`);
  lines.push("");

  if (Array.isArray(topPicks) && topPicks.length > 0) {
    lines.push("### Top Picks To Inspect First");
    lines.push("");
    for (const p of topPicks) {
      const url = Sanitize.safeHttpUrl(p.html_url);
      const titleLink = url ? `[${mdCell(p.full_name, 52)}](${url})` : mdCell(p.full_name, 52);
      const probeStr = p.probed && p.probeSignals
        ? ` · CI=${p.probeSignals.hasCi ? "yes" : "no"}, tests=${p.probeSignals.hasTests ? "yes" : "no"}`
        : "";
      lines.push(`- ${p.badge} **${titleLink}** — **${p.stars}★** (${p.starsPerDay}★/day) · ${mdCell(p.language, 20)} · score **${p.huntScore}/100**${probeStr}`);
      lines.push(`  - *Why now:* ${cleanText(p.whyNow, 150)}`);
      lines.push(`  - *Next play:* ${cleanText(p.nextPlay, 150)}`);
    }
    lines.push("");
  }

  lines.push(`## Ranked Results (${items.length}/${totalFound} · mode=\`${mode}\` · last ${days}d)`);
  lines.push("");
  if (!items || items.length === 0) {
    lines.push(`_No repositories matched \`${cleanText(githubQuery, 120)}\`._`);
  } else {
    lines.push("| # | Badge | Repository | Lang | Stars | Velocity | Score | Why Worth Looking |");
    lines.push("| ---: | --- | --- | --- | ---: | ---: | ---: | --- |");
    items.forEach((it, idx) => {
      const url = Sanitize.safeHttpUrl(it.html_url);
      const nameCell = url ? `[${mdCell(it.full_name, 44)}](${url})` : mdCell(it.full_name, 44);
      lines.push(
        `| ${idx + 1} | ${mdCell(it.badge, 24)} | ${nameCell} | ${mdCell(it.language, 18)} | ${it.stars} | ${it.starsPerDay}★/d | ${it.huntScore}/100 | ${mdCell(it.description, 85)} |`
      );
    });
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function formatDevsMarkdown(data) {
  const { presetLabel, lang, days, totalReposScanned, verdict, builders, rateLimit } = data;
  const lines = [];
  lines.push(`# Active GitHub Builders: ${mdCell(presetLabel || data.topic, 60)}${lang && lang !== "all" ? ` (${mdCell(lang, 24)})` : ""}`);
  lines.push("");
  lines.push("## ⚡ 5-Second Hook");
  lines.push("");
  lines.push(`> ${cleanText(verdict, 280)}`);
  lines.push("");

  if (!builders || builders.length === 0) {
    lines.push("_No matching individual builders found._");
  } else {
    lines.push(`_Scanned ${totalReposScanned} active repos in last ${days} days._`);
    lines.push("");
    lines.push("| # | Builder | Score | Languages | Total ★ | Best ★/d | Top Repositories |");
    lines.push("| ---: | --- | ---: | --- | ---: | ---: | --- |");
    builders.forEach((b, idx) => {
      const url = Sanitize.safeHttpUrl(b.html_url);
      const link = url ? `[@${mdCell(b.login, 34)}](${url})` : `@${mdCell(b.login, 34)}`;
      const topRepoStr = (b.topRepos || []).slice(0, 2).map((r) => `${r.name} (${r.stars}★)`).join(", ");
      lines.push(
        `| ${idx + 1} | ${link} | ${b.builderScore}/100 | ${mdCell((b.primaryLanguages || []).join(", "), 36)} | ${b.totalStars} | ${b.bestVelocity} | ${mdCell(topRepoStr, 72)} |`
      );
    });
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function ratingWord(score) {
  const n = Number(score) || 0;
  if (n >= 85) return "Great";
  if (n >= 70) return "Good";
  if (n >= 55) return "Solid";
  return "Early Stage";
}

function formatBriefPlainMarkdown(data) {
  const { briefType, target, highlights, rateLimit } = data;
  const lines = [];

  if (briefType === "repo") {
    const { repoAudit, peerComparison } = data;
    const { analyzed, audit } = repoAudit;
    const demoUrl = Sanitize.safeHttpUrl(analyzed.homepage);
    const repoUrl = Sanitize.safeHttpUrl(analyzed.html_url) || `https://github.com/${target}`;
    const desc = cleanText(analyzed.description, 220, "Open-source GitHub project.");
    const licText =
      analyzed.license && analyzed.license.spdx_id && analyzed.license.spdx_id !== "NOASSERTION"
        ? `Free open-source (${analyzed.license.spdx_id})`
        : "No open-source license listed";

    lines.push(`# ${mdCell(analyzed.name || target, 60)}`);
    lines.push("");
    lines.push(`> **What it is:** ${desc}`);
    lines.push("");
    lines.push("## Quick Verdict");
    lines.push("");
    lines.push(
      `- **Overall quality:** ${ratingWord(audit.healthScore)} (${audit.healthScore}/100) · **Popularity:** ${analyzed.stargazers_count || 0} stars · **License:** ${licText}`
    );
    lines.push(`- **Links:** ${repoUrl}${demoUrl ? ` · Try online: ${demoUrl}` : ""}`);
    lines.push("");
    lines.push("## Highlights & Things To Keep In Mind");
    lines.push("");
    if (demoUrl || analyzed.has_pages) {
      lines.push("- **Ready to try:** Has a public page/demo you can open right away without digging into code.");
    }
    lines.push(
      audit.tree.hasTests
        ? `- **Reliability:** Includes automated checks (${audit.tree.testFileCount} test file(s)) and active updates.`
        : "- **Reliability:** Still early — does not yet include an automated test runner."
    );
    if (!audit.tree.hasCi || audit.commits.busFactorRisk === "high") {
      const caveatParts = [];
      if (audit.commits.busFactorRisk === "high") caveatParts.push("maintained primarily by 1 person");
      if (!audit.tree.hasCi) caveatParts.push("automated build checks not yet enabled");
      lines.push(`- **Good to know:** Currently ${caveatParts.join(" and ")}.`);
    }

    if (peerComparison && peerComparison.peerCount > 0) {
      lines.push("");
      lines.push("## Compared With Similar Projects");
      lines.push("");
      for (const pd of peerComparison.peerDiffs) {
        const pLink = Sanitize.safeHttpUrl(pd.html_url);
        const label = pLink ? `[${mdCell(pd.name, 40)}](${pLink})` : mdCell(pd.name, 40);
        lines.push(`- **vs ${label} (${pd.stars}★):** ${cleanText(pd.whenToPick, 180)}`);
      }
    }
  } else if (briefType === "profile") {
    const s = data.profileData.summary;
    const origPct = s.stats.totalRepos > 0 ? Math.round((s.stats.originalRepos / s.stats.totalRepos) * 100) : 0;
    const topOp = data.opportunities.opportunities[0];
    lines.push(`# Developer Summary: ${mdCell(s.displayName, 60)} (@${s.username})`);
    lines.push("");
    lines.push(`> ${cleanText(s.summary, 280)}`);
    lines.push("");
    lines.push("## Quick Verdict");
    lines.push("");
    lines.push(
      `- **Track record:** ${s.stats.originalRepos}/${s.stats.totalRepos} self-built projects (${origPct}%), ${s.stats.activeRepos90d} updated recently, ${s.stats.totalStars} total stars.`
    );
    if (topOp) {
      lines.push(`- **Standout project to watch:** ${mdCell(topOp.name, 45)} — ${cleanText(topOp.recommendedActions[0] || "", 120)}`);
    }
  } else {
    const picks = (data.discovery && data.discovery.topPicks) || [];
    lines.push(`# Trending Picks: ${mdCell(target, 60)}`);
    lines.push("");
    lines.push(`> ${cleanText(data.verdict, 240)}`);
    lines.push("");
    if (picks.length > 0) {
      lines.push("## Best Options To Try First");
      lines.push("");
      for (const p of picks) {
        const url = Sanitize.safeHttpUrl(p.html_url);
        const label = url ? `[${mdCell(p.full_name, 50)}](${url})` : mdCell(p.full_name, 50);
        lines.push(`- **${label}** (${p.stars}★, ${mdCell(p.language, 20)}) — ${cleanText(p.description, 120)}`);
      }
    }
    for (const h of (highlights || []).slice(0, 1)) {
      lines.push(`- **Tip:** ${cleanText(h.text, 160)}`);
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function formatBriefTechMarkdown(data) {
  const { briefType, target, verdict, highlights, rateLimit } = data;
  const lines = [];
  lines.push(`# ⚡ Executive Brief: ${mdCell(target, 80)} (${briefType})`);
  lines.push("");
  lines.push(`> ${cleanText(verdict, 280)}`);
  lines.push("");
  lines.push("## 🎯 3 Key Takeaways");
  lines.push("");
  for (const h of highlights || []) {
    lines.push(`- **${cleanText(h.label, 36)}:** ${cleanText(h.text, 200)}`);
  }
  lines.push("");
  lines.push("## 🏆 Top Spotlight");
  lines.push("");

  if (briefType === "repo") {
    const topIssues = (data.repoAudit.audit.pulse.topIssues || []).slice(0, 3);
    if (topIssues.length > 0) {
      for (const iss of topIssues) {
        lines.push(`- Issue **#${iss.number}**: ${mdCell(iss.title, 100)}`);
      }
    }
    const comp = data.peerComparison;
    if (comp && comp.peerCount > 0) {
      lines.push("");
      lines.push(`## ⚔️ Competitive Comparison vs Same-Niche Peers`);
      lines.push("");
      lines.push(`> **Bottom line:** ${cleanText(comp.summary.bottomLine, 220)}`);
      if (Array.isArray(comp.summary.targetMoat) && comp.summary.targetMoat.length > 0) {
        lines.push(`- **${mdCell(comp.target.name, 40)} Moat:** ${comp.summary.targetMoat.map((m) => cleanText(m, 90)).join(" · ")}`);
      }
      if (Array.isArray(comp.summary.targetGaps) && comp.summary.targetGaps.length > 0) {
        lines.push(`- **Where Peers Lead:** ${comp.summary.targetGaps.map((g) => cleanText(g, 90)).join(" · ")}`);
      }
      lines.push("");
      lines.push(`| Peer | Lang & License | Stars (★/d) | ${mdCell(comp.target.name, 20)} Wins | Peer Wins | When To Pick |`);
      lines.push("| --- | --- | ---: | --- | --- | --- |");
      for (const pd of comp.peerDiffs) {
        const url = Sanitize.safeHttpUrl(pd.html_url);
        const peerCell = url ? `[${mdCell(pd.fullName, 36)}](${url})` : mdCell(pd.fullName, 36);
        lines.push(
          `| ${peerCell} | ${mdCell(pd.language, 16)} · ${mdCell(pd.license, 16)} | ${pd.stars}★ (${pd.starsPerDay}) | ${mdCell(pd.targetWins.slice(0, 2).join("; "), 80)} | ${mdCell(pd.peerWins.slice(0, 2).join("; "), 80)} | ${mdCell(pd.whenToPick, 95)} |`
        );
      }
    } else {
      for (const p of (data.peers || []).slice(0, 3)) {
        lines.push(`- ${p.badge} **${mdCell(p.full_name, 50)}** — ${p.stars}★ (${p.starsPerDay}★/d, ${p.language})`);
      }
    }
  } else if (briefType === "profile") {
    for (const op of (data.opportunities.opportunities || []).slice(0, 3)) {
      lines.push(`- **${mdCell(op.name, 45)}** (${op.opportunityScore}/100, ${op.primaryBucket}) -> ${cleanText(op.recommendedActions[0] || "-", 110)}`);
    }
  } else {
    for (const r of (data.discovery.topPicks || []).slice(0, 3)) {
      lines.push(`- ${r.badge} **${mdCell(r.full_name, 50)}** — ${r.stars}★ (${r.starsPerDay}★/d, ${r.language}) -> ${cleanText(r.nextPlay, 100)}`);
    }
  }

  lines.push(formatRateLimitFooter(rateLimit, false).trimEnd());
  return lines.join("\n") + "\n";
}

function formatBriefMarkdown(data, options = {}) {
  if (options && options.audience === "tech") {
    return formatBriefTechMarkdown(data);
  }
  return formatBriefPlainMarkdown(data);
}

module.exports = {
  cleanText,
  escapeXml,
  formatProfileMarkdown,
  formatMatchMarkdown,
  formatRepoMarkdown,
  formatCompareMarkdown,
  formatOpportunitiesMarkdown,
  formatAuditMarkdown,
  formatEcosystemMarkdown,
  formatDiscoverMarkdown,
  formatDevsMarkdown,
  formatBriefMarkdown,
  renderProfileArchSvg,
  renderRepoArchSvg,
  buildProfileArchifySpec,
};

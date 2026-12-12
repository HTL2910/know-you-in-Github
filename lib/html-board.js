"use strict";

const Sanitize = require("./sanitize.js");
const LangIcons = require("./lang-icons.js");

const PALETTE = ["#38bdf8", "#34d399", "#fbbf24", "#a78bfa", "#f472b6", "#2dd4bf"];

function clamp(val, min = 0, max = 100) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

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

function renderScoreGaugeSvg(score, gradeOrLabel, accentColor = "#38bdf8", suffix = "/100") {
  const pct = clamp(score, 0, 100);
  const r = 46;
  const circ = 301.59;
  const dashOffset = Number((circ * (1 - pct / 100)).toFixed(2));
  const color = escapeHtml(accentColor);
  const bigVal = escapeHtml(String(pct));
  const label = escapeHtml(cleanStr(gradeOrLabel, 18, "SCORE"));
  return `<div class="gauge-card">
    <svg class="gauge-svg" viewBox="0 0 118 118" width="118" height="118" role="img" aria-label="${label} ${bigVal}${escapeHtml(suffix)}">
      <circle cx="59" cy="59" r="${r}" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="9"/>
      <circle cx="59" cy="59" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}" transform="rotate(-90 59 59)"/>
      <text x="59" y="57" text-anchor="middle" class="svg-num" font-size="24" font-weight="800">${bigVal}</text>
      <text x="59" y="76" text-anchor="middle" class="svg-sub" font-size="11" font-weight="700">${label}</text>
    </svg>
  </div>`;
}

function renderHorizontalBarChartSvg(title, entries, valueSuffix = "") {
  const list = Array.isArray(entries) ? entries.slice(0, 6) : [];
  if (list.length === 0) {
    return `<div class="chart-panel"><div class="chart-title">${escapeHtml(title)}</div><p class="sub" style="margin:0;">No data points.</p></div>`;
  }
  const maxVal = Math.max(
    1,
    ...list.map((e) => (Number.isFinite(Number(e.value)) ? Number(e.value) : 0))
  );
  const rowH = 32;
  const svgH = 16 + list.length * rowH;
  const trackX = 148;
  const trackW = 240;
  const svgW = 460;

  const rows = list
    .map((e, idx) => {
      const y = 12 + idx * rowH;
      const val = Number.isFinite(Number(e.value)) ? Number(e.value) : 0;
      const fillW = Math.max(4, Math.round((val / maxVal) * trackW));
      const color = escapeHtml(e.color || PALETTE[idx % PALETTE.length]);
      const label = escapeHtml(cleanStr(e.label, 20, "-"));
      const valText = escapeHtml(`${e.displayValue != null ? e.displayValue : val}${valueSuffix}`);
      return `<g>
        <text x="2" y="${y + 15}" class="svg-lbl" font-size="12" font-weight="600">${label}</text>
        <rect x="${trackX}" y="${y + 4}" width="${trackW}" height="12" rx="6" class="svg-track"/>
        <rect x="${trackX}" y="${y + 4}" width="${fillW}" height="12" rx="6" fill="${color}"/>
        <text x="${trackX + trackW + 8}" y="${y + 15}" class="svg-val" font-size="12" font-weight="700">${valText}</text>
      </g>`;
    })
    .join("");

  return `<div class="chart-panel">
    <div class="chart-title">${escapeHtml(title)}</div>
    <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" style="max-height:220px;" role="img" aria-label="${escapeHtml(title)}">${rows}</svg>
  </div>`;
}

function renderDonutChartSvg(title, slices) {
  const list = Array.isArray(slices) ? slices.filter((s) => Number(s.value) > 0).slice(0, 6) : [];
  const total = list.reduce((sum, s) => sum + (Number(s.value) || 0), 0);
  if (list.length === 0 || total <= 0) {
    return `<div class="chart-panel"><div class="chart-title">${escapeHtml(title)}</div><p class="sub" style="margin:0;">No breakdown data.</p></div>`;
  }

  const r = 42;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const arcs = list
    .map((s, idx) => {
      const frac = (Number(s.value) || 0) / total;
      const segLen = Number((frac * circ).toFixed(2));
      const color = escapeHtml(s.color || PALETTE[idx % PALETTE.length]);
      const arc = `<circle cx="62" cy="62" r="${r}" fill="none" stroke="${color}" stroke-width="18"
        stroke-dasharray="${segLen} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 62 62)"/>`;
      offset += segLen;
      return arc;
    })
    .join("");

  const legend = list
    .map((s, idx) => {
      const pct = Math.round(((Number(s.value) || 0) / total) * 100);
      const color = escapeHtml(s.color || PALETTE[idx % PALETTE.length]);
      const lbl = escapeHtml(cleanStr(s.label, 24, "-"));
      return `<div class="legend-item"><span class="lang-dot" style="background:${color}"></span><span class="legend-name">${lbl}</span><span class="legend-val">${escapeHtml(s.value)} (${pct}%)</span></div>`;
    })
    .join("");

  return `<div class="chart-panel">
    <div class="chart-title">${escapeHtml(title)}</div>
    <div class="donut-wrap">
      <svg viewBox="0 0 124 124" width="124" height="124" role="img" aria-label="${escapeHtml(title)}">
        <circle cx="62" cy="62" r="${r}" fill="none" class="svg-donut-bg" stroke-width="18"/>
        ${arcs}
        <text x="62" y="60" text-anchor="middle" class="svg-num" font-size="18" font-weight="800">${escapeHtml(total)}</text>
        <text x="62" y="75" text-anchor="middle" class="svg-sub" font-size="10">TOTAL</text>
      </svg>
      <div class="donut-legend">${legend}</div>
    </div>
  </div>`;
}

function renderHighlightsStrip(items) {
  const list = Array.isArray(items) ? items.slice(0, 3) : [];
  if (list.length === 0) return "";
  const cards = list
    .map(
      (h, idx) => `<div class="highlight-box">
        <div class="highlight-idx">0${idx + 1} · ${escapeHtml(cleanStr(h.label, 36, "Key Point"))}</div>
        <div class="highlight-text">${escapeHtml(cleanStr(h.text, 180, "-"))}</div>
      </div>`
    )
    .join("");
  return `<section class="highlights-grid">${cards}</section>`;
}

function renderShell({
  eyebrow = "know-you-in-github v1.5 · Visual Summary",
  verdictLabel = "⚡ Quick Verdict:",
  title,
  subtitle,
  verdict,
  tldrText,
  stats,
  heroVisualHtml = "",
  highlightsHtml = "",
  chartsHtml = "",
  spotlightHtml = "",
  controlsHtml = "",
  bodyHtml,
}) {
  const statsHtml = (stats || [])
    .map(
      (s) =>
        `<div class="kpi"><div class="kpi-val">${escapeHtml(s.value)}</div><div class="kpi-lbl">${escapeHtml(s.label)}</div></div>`
    )
    .join("");
    const copyPayload = cleanStr(tldrText || verdict || title, 600, title);

  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      --bg: #070d1a;
      --bg-glow: #172554;
      --surface: #0f172a;
      --card: #131f35;
      --border: rgba(148, 163, 184, 0.18);
      --text: #f1f5f9;
      --muted: #94a3b8;
      --cyan: #38bdf8;
      --emerald: #34d399;
      --amber: #fbbf24;
      --violet: #a78bfa;
      --rose: #fb7185;
      --callout-bg: rgba(15, 23, 42, 0.72);
      --svg-track: rgba(148, 163, 184, 0.16);
    }
    :root[data-theme="light"] {
      --bg: #f8fafc;
      --bg-glow: #dbeafe;
      --surface: #ffffff;
      --card: #ffffff;
      --border: rgba(15, 23, 42, 0.12);
      --text: #0f172a;
      --muted: #475569;
      --cyan: #0284c7;
      --emerald: #059669;
      --amber: #d97706;
      --violet: #7c3aed;
      --rose: #e11d48;
      --callout-bg: #f1f5f9;
      --svg-track: rgba(15, 23, 42, 0.1);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(circle at top right, var(--bg-glow) 0%, var(--bg) 52%);
      color: var(--text);
      line-height: 1.5;
      min-height: 100vh;
    }
    .wrap { max-width: 1320px; margin: 0 auto; padding: 24px 24px 56px; }
    .topbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-bottom: 14px;
    }
    .brand {
      font-size: 12px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--cyan);
      font-weight: 750;
    }
    .top-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .action-btn {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 9px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .action-btn:hover { border-color: var(--cyan); color: var(--cyan); }
    .hero {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 22px 24px;
      margin-bottom: 16px;
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
    }
    .hero-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      flex-wrap: wrap;
    }
    .hero-main { flex: 1 1 520px; }
    h1 { margin: 0 0 6px; font-size: 26px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 13px; margin: 0 0 12px; }
    .verdict {
      background: rgba(56, 189, 248, 0.1);
      border-left: 3px solid var(--cyan);
      padding: 11px 14px;
      border-radius: 0 10px 10px 0;
      font-size: 14px;
      margin-bottom: 14px;
    }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)); gap: 10px; }
    .kpi {
      background: var(--callout-bg);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 12px;
    }
    .kpi-val { font-size: 19px; font-weight: 750; }
    .kpi-lbl { font-size: 11px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .gauge-card {
      background: var(--callout-bg);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .svg-num { fill: var(--text); }
    .svg-sub { fill: var(--muted); }
    .svg-lbl { fill: var(--muted); }
    .svg-val { fill: var(--text); }
    .svg-track { fill: var(--svg-track); }
    .svg-donut-bg { stroke: var(--svg-track); }
    .highlights-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .highlight-box {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
    }
    .highlight-idx {
      font-size: 11px;
      font-weight: 750;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--cyan);
      margin-bottom: 4px;
    }
    .highlight-text { font-size: 13px; }
    .charts-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
      gap: 16px;
      margin-bottom: 18px;
    }
    .chart-panel {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
    }
    .chart-title {
      font-size: 13px;
      font-weight: 750;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      margin-bottom: 10px;
    }
    .donut-wrap { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .donut-legend { flex: 1 1 180px; display: flex; flex-direction: column; gap: 6px; }
    .legend-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
    .legend-name { flex: 1; }
    .legend-val { color: var(--muted); font-weight: 600; }
    .section-title {
      font-size: 14px;
      font-weight: 750;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: var(--cyan);
      margin: 18px 0 10px;
    }
    .spotlight-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 14px;
      margin-bottom: 18px;
    }
    .toolbar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px; }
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
    }
    .chip:hover { border-color: var(--cyan); color: var(--text); }
    .chip.active {
      background: rgba(56, 189, 248, 0.16);
      border-color: var(--cyan);
      color: var(--text);
      font-weight: 650;
    }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      gap: 9px;
    }
    .card.is-hidden { display: none; }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 650;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.14);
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
    .repo-title { font-size: 16px; font-weight: 700; color: var(--text); text-decoration: none; word-break: break-word; }
    .repo-title:hover { color: var(--cyan); text-decoration: underline; }
    .desc { font-size: 13px; color: var(--muted); margin: 0; }
    .meta-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; font-size: 12px; color: var(--muted); }
    .lang-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--callout-bg);
      border: 1px solid var(--border);
      font-size: 12px;
    }
    .lang-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
    .bar-track { height: 6px; background: var(--svg-track); border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: linear-gradient(90deg, var(--cyan), var(--emerald)); border-radius: 999px; }
    .callout {
      font-size: 12px;
      background: var(--callout-bg);
      border-radius: 8px;
      padding: 8px 10px;
      border: 1px solid var(--border);
    }
    .callout-win { border-left: 3px solid var(--emerald); }
    .callout-peer { border-left: 3px solid var(--amber); }
    .callout-pick { border-left: 3px solid var(--cyan); }
    .cmp-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 14px; background: var(--card); margin-bottom: 18px; }
    .cmp-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .cmp-table th, .cmp-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); }
    .cmp-table th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); background: var(--callout-bg); }
    .cmp-row-target { background: rgba(56, 189, 248, 0.1); font-weight: 650; }
    .moat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 14px; margin-bottom: 16px; }
    .tech-details { margin-top: 20px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); padding: 14px 18px; }
    .tech-details summary { cursor: pointer; font-weight: 700; font-size: 14px; color: var(--cyan); }
    .btn-row { display: flex; gap: 8px; margin-top: auto; padding-top: 4px; flex-wrap: wrap; }
    .btn {
      font-size: 12px;
      font-weight: 600;
      text-decoration: none;
      padding: 5px 10px;
      border-radius: 8px;
      background: rgba(56, 189, 248, 0.14);
      color: var(--cyan);
      border: 1px solid rgba(56, 189, 248, 0.28);
    }
    .alert {
      background: rgba(251, 113, 133, 0.14);
      border: 1px solid rgba(251, 113, 133, 0.4);
      color: var(--rose);
      border-radius: 12px;
      padding: 12px 16px;
      margin-bottom: 16px;
      font-size: 13px;
    }
    .roadmap-list { display: flex; flex-direction: column; gap: 10px; }
    .prio { font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 6px; margin-right: 8px; }
    .prio-P0 { background: rgba(251, 113, 133, 0.2); color: var(--rose); }
    .prio-P1 { background: rgba(251, 191, 36, 0.2); color: var(--amber); }
    .prio-P2 { background: rgba(56, 189, 248, 0.2); color: var(--cyan); }
    .avatar { width: 42px; height: 42px; border-radius: 50%; border: 1px solid var(--border); }
    .foot { margin-top: 28px; font-size: 12px; color: var(--muted); text-align: center; }
    @media print {
      body { background: #ffffff; color: #0f172a; }
      .topbar, .toolbar, .btn-row { display: none !important; }
      .hero, .card, .chart-panel, .highlight-box { box-shadow: none; break-inside: avoid; border-color: #cbd5e1; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <div class="brand">${escapeHtml(eyebrow)}</div>
      <div class="top-actions">
        <button type="button" id="copyTldrBtn" class="action-btn" data-tldr="${escapeHtml(copyPayload)}">Copy TL;DR</button>
        <button type="button" id="themeToggle" class="action-btn">Light Mode</button>
        <button type="button" id="printBtn" class="action-btn">Save PDF / Print</button>
      </div>
    </div>
    <header class="hero">
      <div class="hero-head">
        <div class="hero-main">
          <h1>${escapeHtml(title)}</h1>
          <p class="sub">${escapeHtml(subtitle)}</p>
          ${verdict ? `<div class="verdict"><strong>${escapeHtml(verdictLabel)}</strong> ${escapeHtml(verdict)}</div>` : ""}
        </div>
        ${heroVisualHtml}
      </div>
      <div class="kpis">${statsHtml}</div>
    </header>
    ${highlightsHtml}
    ${chartsHtml}
    ${spotlightHtml}
    ${controlsHtml}
    <main>${bodyHtml}</main>
    <footer class="foot">Generated offline-safe by know-you-in-github v1.3 · Dark/Light toggle · Print-ready</footer>
  </div>
  <script>
    document.addEventListener("DOMContentLoaded", function () {
      var root = document.documentElement;
      var themeBtn = document.getElementById("themeToggle");
      var printBtn = document.getElementById("printBtn");
      var copyBtn = document.getElementById("copyTldrBtn");
      var input = document.getElementById("boardSearch");
      var chips = Array.prototype.slice.call(document.querySelectorAll("[data-filter-group]"));
      var cards = Array.prototype.slice.call(document.querySelectorAll(".card[data-search]"));
      var activeFilter = "all";

      if (themeBtn) {
        themeBtn.addEventListener("click", function () {
          var next = root.getAttribute("data-theme") === "light" ? "dark" : "light";
          root.setAttribute("data-theme", next);
          themeBtn.textContent = next === "light" ? "Dark Mode" : "Light Mode";
        });
      }
      if (printBtn) {
        printBtn.addEventListener("click", function () { window.print(); });
      }
      if (copyBtn) {
        copyBtn.addEventListener("click", function () {
          var txt = copyBtn.getAttribute("data-tldr") || "";
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(function () {
              copyBtn.textContent = "Copied!";
              setTimeout(function () { copyBtn.textContent = "Copy TL;DR"; }, 1600);
            }).catch(function () {});
          }
        });
      }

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
      if (input) input.addEventListener("input", applyFilters);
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

function repoCardHtml(item) {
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
    <p class="desc">${escapeHtml(cleanStr(item.description, 145))}</p>
    <div class="meta-row">
      ${langChipHtml(item.language)}
      <span>★ ${escapeHtml(item.stars)}</span>
      <span>⚡ ${escapeHtml(item.starsPerDay)}★/d</span>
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
}

function renderDiscoverBoard(data) {
  const items = Array.isArray(data.items) ? data.items : [];
  const langs = items.map((i) => i.language).filter((l) => l && l !== "-");
  const topScore = items[0] ? items[0].huntScore : 0;

  const velChart = renderHorizontalBarChartSvg(
    "Top Velocity (★ / day)",
    items.slice(0, 6).map((i, idx) => ({
      label: i.name,
      value: i.starsPerDay || 0,
      displayValue: i.starsPerDay || 0,
      color: PALETTE[idx % PALETTE.length],
    })),
    " ★/d"
  );

  const langCounts = new Map();
  items.forEach((i) => {
    const l = i.language && i.language !== "-" ? i.language : "Other";
    langCounts.set(l, (langCounts.get(l) || 0) + 1);
  });
  const langDonut = renderDonutChartSvg(
    "Language Mix",
    Array.from(langCounts.entries()).map(([label, value], idx) => ({
      label,
      value,
      color: PALETTE[idx % PALETTE.length],
    }))
  );

  return renderShell({
    title: `GitHub Discovery: ${data.presetLabel || data.topic}`,
    subtitle: `Mode: ${data.mode} · Language: ${data.lang} · Window: last ${data.days}d · Query: ${data.githubQuery}`,
    verdict: data.verdict,
    heroVisualHtml: renderScoreGaugeSvg(topScore, "TOP PICK", "#38bdf8"),
    chartsHtml: `<section class="charts-row">${velChart}${langDonut}</section>`,
    stats: [
      { value: data.totalFound || items.length, label: "Matched Repos" },
      { value: items[0] ? `${items[0].starsPerDay}★/d` : "-", label: "Peak Velocity" },
      { value: items[0] ? items[0].stars : 0, label: "Top Repo Stars" },
      { value: data.mode, label: "Hunt Mode" },
    ],
    controlsHtml: renderFilterToolbar(langs),
    bodyHtml: `<section class="grid">${items.map(repoCardHtml).join("\n")}</section>`,
  });
}

function builderCardHtml(b) {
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
      <span>⚡ ${escapeHtml(b.bestVelocity)}★/d</span>
    </div>
    <div class="callout"><strong>Why follow:</strong> ${escapeHtml(b.whyFollow)}</div>
    <div class="btn-row">${repoLinks}</div>
  </article>`;
}

function renderDevsBoard(data) {
  const builders = Array.isArray(data.builders) ? data.builders : [];
  const langs = [];
  builders.forEach((b) => (b.primaryLanguages || []).forEach((l) => langs.push(l)));

  const starChart = renderHorizontalBarChartSvg(
    "Builder Stars Across Niche",
    builders.slice(0, 6).map((b, idx) => ({
      label: `@${b.login}`,
      value: b.totalStars,
      color: PALETTE[idx % PALETTE.length],
    })),
    " ★"
  );
  const velChart = renderHorizontalBarChartSvg(
    "Peak Velocity (★ / day)",
    builders.slice(0, 6).map((b, idx) => ({
      label: `@${b.login}`,
      value: b.bestVelocity,
      color: PALETTE[(idx + 2) % PALETTE.length],
    })),
    " ★/d"
  );

  return renderShell({
    title: `Active GitHub Builders: ${data.presetLabel || data.topic}`,
    subtitle: `Language: ${data.lang} · Window: last ${data.days}d`,
    verdict: data.verdict,
    heroVisualHtml: renderScoreGaugeSvg(builders[0] ? builders[0].builderScore : 0, "TOP BUILDER", "#34d399"),
    chartsHtml: `<section class="charts-row">${starChart}${velChart}</section>`,
    stats: [
      { value: builders.length, label: "Ranked Builders" },
      { value: data.totalReposScanned || 0, label: "Repos Scanned" },
      { value: builders[0] ? `@${builders[0].login}` : "-", label: "Top Builder" },
    ],
    controlsHtml: renderFilterToolbar(langs, "Filter builders or languages..."),
    bodyHtml: `<section class="grid">${builders.map(builderCardHtml).join("\n")}</section>`,
  });
}

function renderOpportunitiesBoard(data) {
  const ops = Array.isArray(data.opportunities) ? data.opportunities : [];
  const chart = renderHorizontalBarChartSvg(
    "Top Upgrade Opportunity Scores",
    ops.slice(0, 6).map((o, idx) => ({
      label: o.name,
      value: o.opportunityScore,
      color: PALETTE[idx % PALETTE.length],
    })),
    "/100"
  );
  const bucketDonut = renderDonutChartSvg("Opportunity Buckets", [
    { label: "Hidden Gems", value: data.bucketCounts["hidden-gem"] || 0, color: "#38bdf8" },
    { label: "Quick Wins", value: data.bucketCounts["quick-win"] || 0, color: "#34d399" },
    { label: "Revival", value: data.bucketCounts.revival || 0, color: "#fbbf24" },
    { label: "Productize", value: data.bucketCounts.productize || 0, color: "#a78bfa" },
  ]);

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
        <div class="meta-row">${langChipHtml(op.language)}<span>${escapeHtml(op.domain)}</span><span>★ ${escapeHtml(op.stars)}</span><span>${escapeHtml(op.activityLevel)}</span></div>
        <div class="callout"><strong>Gaps:</strong> ${escapeHtml(op.gaps.slice(0, 3).join("; "))}</div>
        <div class="callout"><strong>Next Upgrade:</strong> ${escapeHtml(op.recommendedActions.slice(0, 2).join("; "))}</div>
      </article>`;
    })
    .join("\n");

  return renderShell({
    title: `Upgrade Radar: @${data.username}`,
    subtitle: `Evaluated ${data.totalEvaluated} repos · Matched ${data.matchedCount}`,
    verdict: (data.summaryInsights && data.summaryInsights[0]) || "Prioritized repos with highest upgrade leverage.",
    heroVisualHtml: renderScoreGaugeSvg(ops[0] ? ops[0].opportunityScore : 0, "TOP UPSIDE", "#fbbf24"),
    chartsHtml: `<section class="charts-row">${chart}${bucketDonut}</section>`,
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

function buildAuditBodyAndCharts(fullName, analyzed, audit, languages = {}) {
  const pillarChart = renderHorizontalBarChartSvg(
    "5-Pillar Engineering Scorecard",
    [
      { label: "Structure & Pack", value: audit.pillars.structureAndPackaging, color: "#38bdf8" },
      { label: "CI/CD & Testing", value: audit.pillars.ciAndTesting, color: "#34d399" },
      { label: "Docs & Onboard", value: audit.pillars.docsAndOnboarding, color: "#a78bfa" },
      { label: "Release & Dist", value: audit.pillars.releaseAndDistribution, color: "#fbbf24" },
      { label: "Community Pulse", value: audit.pillars.communityAndPulse, color: "#2dd4bf" },
    ],
    "/100"
  );

  const langEntries = Object.entries(languages || {}).slice(0, 6);
  const langChart = langEntries.length
    ? renderDonutChartSvg(
        "Live Code Composition (KB)",
        langEntries.map(([label, bytes], idx) => ({
          label,
          value: Math.max(1, Math.round(Number(bytes) / 1024)),
          color: PALETTE[idx % PALETTE.length],
        }))
      )
    : renderDonutChartSvg("Need-Fit Scores", [
        { label: "Direct Use", value: analyzed.needScores?.use || 0, color: "#34d399" },
        { label: "Contribute", value: analyzed.needScores?.contribute || 0, color: "#38bdf8" },
        { label: "Fork & Extend", value: analyzed.needScores?.fork || 0, color: "#fbbf24" },
        { label: "Learn / Study", value: analyzed.needScores?.learning || 0, color: "#a78bfa" },
      ]);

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

  const issuesHtml = (audit.pulse.topIssues || [])
    .slice(0, 4)
    .map(
      (iss) => `<div class="card">
        <div class="card-top"><span class="badge">#${escapeHtml(iss.number)}</span><span class="score-pill">${escapeHtml(iss.comments)} comments</span></div>
        <a class="repo-title" style="font-size:14px;" href="${escapeHtml(safeUrl(iss.html_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(iss.title)}</a>
      </div>`
    )
    .join("");

  const body = `${riskyHtml}
    ${roadmapHtml ? `<div class="section-title">Prioritized Upgrade Roadmap</div><section class="roadmap-list">${roadmapHtml}</section>` : ""}
    ${issuesHtml ? `<div class="section-title">Active Open Issues To Tackle</div><section class="spotlight-grid">${issuesHtml}</section>` : ""}`;

  return { chartsHtml: `<section class="charts-row">${pillarChart}${langChart}</section>`, body };
}

function renderAuditBoard(data) {
  const { fullName, analyzed, audit, languages } = data;
  const { chartsHtml, body } = buildAuditBodyAndCharts(fullName, analyzed, audit, languages);
  const accent = audit.healthScore >= 85 ? "#34d399" : audit.healthScore >= 65 ? "#fbbf24" : "#fb7185";
  return renderShell({
    title: `Deep Repository Audit: ${fullName}`,
    subtitle: `${analyzed.domain} · ${analyzed.language || "-"} · ${analyzed.stargazers_count || 0}★ · ${audit.tree.totalFiles} files`,
    verdict: `Health ${audit.healthScore}/100 (Grade ${audit.grade}) · Upgrade Potential ${audit.upgradePotentialScore}/100 · ${audit.upgradeActions.length} prioritized action(s).`,
    heroVisualHtml: renderScoreGaugeSvg(audit.healthScore, `GRADE ${audit.grade}`, accent),
    chartsHtml,
    stats: [
      { value: `${audit.healthScore}/100`, label: `Health (${audit.grade})` },
      { value: audit.tree.testFileCount, label: "Test Files" },
      { value: audit.tree.workflowFiles.length, label: "CI Workflows" },
      { value: audit.pulse.openIssueCount, label: "Open Issues" },
      { value: audit.pulse.openPrCount, label: "Open PRs" },
    ],
    bodyHtml: body,
  });
}

function renderProfileBoard(data) {
  const { summary, repos } = data;
  const sorted = (repos || [])
    .slice()
    .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0))
    .slice(0, 24);
  const langs = summary.topLanguages.map((l) => l.language);

  const domChart = renderDonutChartSvg(
    "Primary Engineering Domains",
    summary.primaryDomains.map((d, idx) => ({
      label: d.domain,
      value: d.count,
      color: PALETTE[idx % PALETTE.length],
    }))
  );
  const langChart = renderHorizontalBarChartSvg(
    "Top Languages (Repos)",
    summary.topLanguages.map((l, idx) => ({
      label: l.language,
      value: l.count,
      color: PALETTE[idx % PALETTE.length],
    }))
  );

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

  const origPct =
    summary.stats.totalRepos > 0
      ? Math.round((summary.stats.originalRepos / summary.stats.totalRepos) * 100)
      : 0;

  return renderShell({
    title: `${summary.displayName} (@${summary.username})`,
    subtitle: summary.archetype,
    verdict: summary.summary,
    heroVisualHtml: renderScoreGaugeSvg(origPct, "ORIGINAL %", "#38bdf8", "%"),
    chartsHtml: `<section class="charts-row">${domChart}${langChart}</section>`,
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

function renderEcosystemBoard(data) {
  const { username, summary, ecosystem } = data;
  const domChart = renderHorizontalBarChartSvg(
    "Original Repositories by Domain",
    (ecosystem.domainMaturity || []).slice(0, 6).map((d, idx) => ({
      label: d.domain,
      value: d.original,
      color: PALETTE[idx % PALETTE.length],
    }))
  );
  const actChart = renderHorizontalBarChartSvg(
    "Active (90d) Repositories by Domain",
    (ecosystem.domainMaturity || []).slice(0, 6).map((d, idx) => ({
      label: d.domain,
      value: d.active90d,
      color: PALETTE[(idx + 1) % PALETTE.length],
    }))
  );

  const clusterCards = (ecosystem.clusters || [])
    .map(
      (c) => `<div class="card">
        <div class="badge">${escapeHtml(c.repos.length)} overlapping repos</div>
        <div class="repo-title" style="font-size:15px;">${escapeHtml(c.theme)}</div>
        <div class="callout"><strong>Repos:</strong> ${escapeHtml(c.repos.join(", "))}</div>
        <div class="callout"><strong>Action:</strong> ${escapeHtml(c.suggestion)}</div>
      </div>`
    )
    .join("");

  const highlights = (ecosystem.portfolioGaps || []).slice(0, 3).map((g, i) => ({
    label: `Portfolio Gap ${i + 1}`,
    text: g,
  }));

  return renderShell({
    title: `Ecosystem Strategy: @${username}`,
    subtitle: summary.archetype,
    verdict:
      (ecosystem.synergies && ecosystem.synergies[0]) ||
      `Analyzed ${ecosystem.totalRepos} repositories across ${ecosystem.domainMaturity.length} engineering domains.`,
    highlightsHtml: renderHighlightsStrip(highlights),
    chartsHtml: `<section class="charts-row">${domChart}${actChart}</section>`,
    stats: [
      { value: ecosystem.totalRepos, label: "Total Repos" },
      { value: ecosystem.domainMaturity.length, label: "Domains" },
      { value: ecosystem.clusters.length, label: "Clusters" },
    ],
    bodyHtml: `<div class="section-title">Overlapping Clusters & Consolidation</div><section class="grid">${clusterCards || '<div class="callout">No overlapping duplicate clusters detected.</div>'}</section>`,
  });
}

function renderCompareBoard(data) {
  const { profiles, sharedDomains, sharedLanguages, sharedTechStack } = data;
  const starChart = renderHorizontalBarChartSvg(
    "Total Stars Comparison",
    profiles.map((p, idx) => ({
      label: `@${p.username}`,
      value: p.summary.stats.totalStars,
      color: PALETTE[idx % PALETTE.length],
    })),
    " ★"
  );
  const origChart = renderHorizontalBarChartSvg(
    "Original Repositories",
    profiles.map((p, idx) => ({
      label: `@${p.username}`,
      value: p.summary.stats.originalRepos,
      color: PALETTE[(idx + 2) % PALETTE.length],
    }))
  );

  const cards = profiles
    .map((p) => {
      const s = p.summary;
      const st = s.stats;
      return `<article class="card">
        <div class="card-top">
          <a class="repo-title" href="${escapeHtml(safeUrl(p.profile.html_url))}" target="_blank" rel="noopener noreferrer">@${escapeHtml(p.username)}</a>
          <span class="score-pill">${escapeHtml(st.totalStars)}★</span>
        </div>
        <p class="desc">${escapeHtml(s.archetype)}</p>
        <div class="meta-row"><span>Repos: ${escapeHtml(st.totalRepos)}</span><span>Original: ${escapeHtml(st.originalRepos)}</span><span>Active 90d: ${escapeHtml(st.activeRepos90d)}</span></div>
        <div class="callout"><strong>Top Flagship:</strong> ${escapeHtml(s.flagshipRepos[0] ? `${s.flagshipRepos[0].name} (${s.flagshipRepos[0].stars}★)` : "-")}</div>
      </article>`;
    })
    .join("");

  return renderShell({
    title: `Developer Comparison: ${profiles.map((p) => `@${p.username}`).join(" vs ")}`,
    subtitle: "Side-by-side capability, originality, and stack overlap",
    verdict: `Shared Domains: ${sharedDomains.join(", ") || "None"} · Shared Stack: ${sharedTechStack.join(", ") || sharedLanguages.join(", ") || "None"}`,
    chartsHtml: `<section class="charts-row">${starChart}${origChart}</section>`,
    stats: [
      { value: profiles.length, label: "Profiles" },
      { value: sharedDomains.length, label: "Shared Domains" },
      { value: sharedLanguages.length, label: "Shared Languages" },
      { value: sharedTechStack.length, label: "Shared Tech" },
    ],
    bodyHtml: `<section class="grid">${cards}</section>`,
  });
}

function plainRatingWord(score) {
  const n = Number(score) || 0;
  if (n >= 85) return "GREAT";
  if (n >= 70) return "GOOD";
  if (n >= 55) return "SOLID";
  return "EARLY";
}

function renderBriefBoard(data, options = {}) {
  const audience = options && options.audience === "tech" ? "tech" : "plain";
  const isTech = audience === "tech";
  const { briefType, verdict, highlights } = data;
  const highlightsHtml = renderHighlightsStrip(highlights);

  if (briefType === "repo") {
    const { repoAudit, peers, peerComparison } = data;
    const { fullName, analyzed, audit, languages } = repoAudit;
    const { chartsHtml, body } = buildAuditBodyAndCharts(fullName, analyzed, audit, languages);
    const accent = audit.healthScore >= 85 ? "#34d399" : audit.healthScore >= 65 ? "#fbbf24" : "#fb7185";
    const licText =
      analyzed.license && analyzed.license.spdx_id && analyzed.license.spdx_id !== "NOASSERTION"
        ? analyzed.license.spdx_id
        : "No license";
    const demoUrl = Sanitize.safeHttpUrl(analyzed.homepage);

    let peerSectionHtml = "";
    if (peerComparison && peerComparison.peerCount > 0) {
      const t = peerComparison.target;
      const diffByName = new Map(
        (peerComparison.peerDiffs || []).map((d) => [String(d.fullName || "").toLowerCase(), d])
      );
      const moatItems = (peerComparison.summary.targetMoat || [])
        .map((m) => `<li>${escapeHtml(m)}</li>`)
        .join("");
      const gapItems = (peerComparison.summary.targetGaps || [])
        .map((g) => `<li>${escapeHtml(g)}</li>`)
        .join("");
      const moatStrip = `<section class="moat-grid">
        <div class="card"><div class="card-top"><span class="badge">${isTech ? `🟢 Why pick ${escapeHtml(t.name)}` : `🟢 Why choose ${escapeHtml(t.name)}`}</span></div><ul style="margin:4px 0 0 18px;padding:0;font-size:13px;">${moatItems}</ul></div>
        <div class="card"><div class="card-top"><span class="badge" style="color:var(--amber);border-color:rgba(251,191,36,0.35);background:rgba(251,191,36,0.12);">${isTech ? "🟡 Where peers lead" : "🟡 Where alternatives shine"}</span></div><ul style="margin:4px 0 0 18px;padding:0;font-size:13px;">${gapItems || "<li>No major gaps noted.</li>"}</ul></div>
      </section>`;

      const matrixRows = [
        `<tr class="cmp-row-target">
          <td>🎯 ${escapeHtml(t.fullName)} (This project)</td>
          <td>${escapeHtml(t.language)}</td>
          <td>${escapeHtml(t.license)}</td>
          <td>${escapeHtml(t.stars)}★</td>
          <td>${escapeHtml(t.starsPerDay)}★/d</td>
          <td>${escapeHtml(t.openIssues)}</td>
          <td>${escapeHtml(t.hasDemo ? "Yes" : "No")}</td>
          <td>${escapeHtml(t.needScores?.use || 0)}/100</td>
        </tr>`,
      ]
        .concat(
          (peerComparison.peerDiffs || []).map(
            (pd) => `<tr>
              <td><a class="repo-title" style="font-size:13px;" href="${escapeHtml(safeUrl(pd.html_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(pd.fullName)}</a></td>
              <td>${escapeHtml(pd.language)}</td>
              <td>${escapeHtml(pd.license)}</td>
              <td>${escapeHtml(pd.stars)}★</td>
              <td>${escapeHtml(pd.starsPerDay)}★/d</td>
              <td>${escapeHtml(pd.openIssues)}</td>
              <td>${escapeHtml(pd.hasDemo ? "Yes" : "No")}</td>
              <td>${escapeHtml(pd.useScore)}/100</td>
            </tr>`
          )
        )
        .join("");

      const matrixHtml = `<div class="cmp-wrap"><table class="cmp-table">
        <thead><tr><th>Repository</th><th>Lang</th><th>License</th><th>Stars</th><th>Velocity</th><th>Open Issues</th><th>Demo</th><th>Use Fit</th></tr></thead>
        <tbody>${matrixRows}</tbody>
      </table></div>`;

      const compCards = (peers || []).slice(0, 3).map((peer) => {
        const pd = diffByName.get(String(peer.full_name || "").toLowerCase());
        const repoUrl = safeUrl(peer.html_url);
        const pDemoUrl = peer.homepage ? safeUrl(peer.homepage, "") : "";
        return `<article class="card">
          <div class="card-top"><span class="badge">${escapeHtml(peer.badge)}</span><span class="score-pill">${escapeHtml(peer.stars)}★ · ${escapeHtml(peer.starsPerDay)}★/d</span></div>
          <a class="repo-title" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(peer.full_name)}</a>
          <p class="desc">${escapeHtml(cleanStr(peer.description, 120))}</p>
          ${pd ? `<div class="callout callout-win"><strong>🟢 Better for ${escapeHtml(t.name)}:</strong> ${escapeHtml(pd.targetWins.join("; "))}</div>
          <div class="callout callout-peer"><strong>🟡 Better for ${escapeHtml(pd.name)}:</strong> ${escapeHtml(pd.peerWins.join("; "))}</div>
          <div class="callout callout-pick"><strong>🎯 When to pick:</strong> ${escapeHtml(pd.whenToPick)}</div>` : ""}
          <div class="btn-row">
            <a class="btn" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">Open GitHub</a>
            ${pDemoUrl ? `<a class="btn" href="${escapeHtml(pDemoUrl)}" target="_blank" rel="noopener noreferrer">Live Demo</a>` : ""}
          </div>
        </article>`;
      }).join("");

      peerSectionHtml = `<div class="section-title">${isTech ? `⚔️ Competitive Benchmarking: ${escapeHtml(t.name)} vs Peers` : `Compared With Similar Projects`}</div>${moatStrip}${isTech ? matrixHtml : ""}<section class="spotlight-grid">${compCards}</section>`;
    } else if (Array.isArray(peers) && peers.length) {
      peerSectionHtml = `<div class="section-title">Similar Projects</div><section class="spotlight-grid">${peers.slice(0, 3).map(repoCardHtml).join("")}</section>`;
    }

    const plainHighlights = [
      { label: "What it does", text: cleanStr(analyzed.description, 180, "-") },
      {
        label: "Best advantage",
        text: peerComparison && peerComparison.summary.targetMoat[0]
          ? peerComparison.summary.targetMoat[0]
          : `Open-source (${licText}) with ${analyzed.stargazers_count || 0} stars.`,
      },
      {
        label: "Good to know",
        text:
          audit.commits.busFactorRisk === "high"
            ? `Built primarily by 1 author${!audit.tree.hasCi ? "; automated tests not wired in CI yet." : "."}`
            : `${audit.commits.commitsLast90d} recent updates · active community.`,
      },
    ];

    const finalHighlightsHtml = renderHighlightsStrip(isTech ? highlights : plainHighlights);
    const techBodyHtml = isTech
      ? `${chartsHtml}${body}`
      : `<details class="tech-details"><summary>Show technical details (for developers — 5-pillar score, roadmap & open issues)</summary><div style="margin-top:16px;">${chartsHtml}${body}</div></details>`;

    return renderShell({
      eyebrow: isTech ? "know-you-in-github v1.5 · Developer Audit" : "know-you-in-github v1.5 · Visual Summary",
      verdictLabel: isTech ? "⚡ Executive Verdict:" : "⚡ Quick Summary:",
      title: isTech ? `Executive Brief: ${fullName}` : `${analyzed.name || fullName}`,
      subtitle: isTech
        ? `${analyzed.domain} · ${analyzed.language || "-"} · ${analyzed.stargazers_count || 0}★ · ${analyzed.forks_count || 0} forks`
        : `${fullName} · ${analyzed.domain} · ${licText}${demoUrl ? ` · ${demoUrl}` : ""}`,
      verdict: isTech
        ? verdict
        : `${cleanStr(analyzed.description, 160)} Rated ${plainRatingWord(audit.healthScore)} (${audit.healthScore}/100) with ${analyzed.stargazers_count || 0} stars.`,
      highlightsHtml: finalHighlightsHtml,
      heroVisualHtml: renderScoreGaugeSvg(
        audit.healthScore,
        isTech ? `GRADE ${audit.grade}` : plainRatingWord(audit.healthScore),
        accent
      ),
      chartsHtml: isTech ? "" : undefined,
      spotlightHtml: peerSectionHtml,
      stats: isTech
        ? [
            { value: `${audit.healthScore}/100`, label: `Health (${audit.grade})` },
            { value: analyzed.stargazers_count || 0, label: "Stars" },
            { value: audit.tree.testFileCount, label: "Test Files" },
            { value: audit.tree.workflowFiles.length, label: "CI Workflows" },
            { value: audit.pulse.openIssueCount, label: "Open Issues" },
          ]
        : [
            { value: `${audit.healthScore}/100`, label: "Quality Score" },
            { value: analyzed.stargazers_count || 0, label: "Stars" },
            { value: licText, label: "License" },
            { value: demoUrl || analyzed.has_pages ? "Ready" : "Local", label: "Live Demo" },
          ],
      bodyHtml: techBodyHtml,
    });
  }

  if (briefType === "profile") {
    const { profileData, opportunities, ecosystem } = data;
    const s = profileData.summary;
    const ops = (opportunities && opportunities.opportunities) || [];
    const domChart = renderDonutChartSvg(
      "Domain Focus",
      s.primaryDomains.map((d, idx) => ({ label: d.domain, value: d.count, color: PALETTE[idx % PALETTE.length] }))
    );
    const langChart = renderHorizontalBarChartSvg(
      "Top Languages",
      s.topLanguages.map((l, idx) => ({ label: l.language, value: l.count, color: PALETTE[idx % PALETTE.length] }))
    );
    const opCards = ops.slice(0, 3).map((op) => `<article class="card">
      <div class="card-top"><span class="badge">${escapeHtml(op.primaryBucket)}</span><span class="score-pill">${escapeHtml(op.opportunityScore)}/100</span></div>
      <a class="repo-title" href="${escapeHtml(safeUrl(op.html_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(op.name)}</a>
      <div class="callout"><strong>Gaps:</strong> ${escapeHtml(op.gaps.slice(0, 2).join("; "))}</div>
      <div class="callout"><strong>Next Upgrade:</strong> ${escapeHtml(op.recommendedActions[0] || "-")}</div>
    </article>`).join("");
    const origPct = s.stats.totalRepos > 0 ? Math.round((s.stats.originalRepos / s.stats.totalRepos) * 100) : 0;

    return renderShell({
      title: `Developer Brief: ${s.displayName} (@${s.username})`,
      subtitle: s.archetype,
      verdict,
      highlightsHtml,
      heroVisualHtml: renderScoreGaugeSvg(origPct, "ORIGINAL %", "#38bdf8", "%"),
      chartsHtml: `<section class="charts-row">${domChart}${langChart}</section>`,
      spotlightHtml: opCards ? `<div class="section-title">🚀 Top 3 Upgrade Targets</div><section class="spotlight-grid">${opCards}</section>` : "",
      stats: [
        { value: s.stats.totalRepos, label: "Repos" },
        { value: s.stats.originalRepos, label: "Original" },
        { value: s.stats.totalStars, label: "Stars" },
        { value: s.stats.activeRepos90d, label: "Active 90d" },
        { value: ecosystem.clusters.length, label: "Clusters" },
      ],
      bodyHtml: `<div class="section-title">Flagship Repositories</div><section class="grid">${s.flagshipRepos.map((f) => `<article class="card"><div class="card-top"><span class="badge">${escapeHtml(f.domain)}</span><span class="score-pill">★ ${escapeHtml(f.stars)}</span></div><a class="repo-title" href="${escapeHtml(safeUrl(f.html_url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.name)}</a><p class="desc">${escapeHtml(f.reason)}</p></article>`).join("")}</section>`,
    });
  }

  // briefType === "topic"
  const { discovery, builders } = data;
  const items = discovery.items || [];
  const langs = items.map((i) => i.language).filter((l) => l && l !== "-");
  const velChart = renderHorizontalBarChartSvg(
    "Top Velocity (★ / day)",
    items.slice(0, 6).map((i, idx) => ({
      label: i.name,
      value: i.starsPerDay || 0,
      color: PALETTE[idx % PALETTE.length],
    })),
    " ★/d"
  );
  const topBuildersChart = renderHorizontalBarChartSvg(
    "Top Active Builders (★)",
    (builders.builders || []).slice(0, 5).map((b, idx) => ({
      label: `@${b.login}`,
      value: b.totalStars,
      color: PALETTE[(idx + 2) % PALETTE.length],
    })),
    " ★"
  );

  return renderShell({
    title: `Field Briefing: ${discovery.presetLabel || discovery.topic}`,
    subtitle: `Mode: ${discovery.mode} · Language: ${discovery.lang} · Window: last ${discovery.days}d`,
    verdict,
    highlightsHtml,
    heroVisualHtml: renderScoreGaugeSvg(items[0] ? items[0].huntScore : 0, "TOP PICK", "#38bdf8"),
    chartsHtml: `<section class="charts-row">${velChart}${topBuildersChart}</section>`,
    spotlightHtml: `<div class="section-title">🔥 Top 3 Picks To Inspect First</div><section class="spotlight-grid">${items.slice(0, 3).map(repoCardHtml).join("")}</section>`,
    stats: [
      { value: discovery.totalFound || items.length, label: "Matched Repos" },
      { value: items[0] ? `${items[0].starsPerDay}★/d` : "-", label: "Peak Velocity" },
      { value: (builders.builders || []).length, label: "Active Builders" },
      { value: discovery.mode, label: "Mode" },
    ],
    controlsHtml: renderFilterToolbar(langs),
    bodyHtml: `<div class="section-title">All Ranked Repositories</div><section class="grid">${items.map(repoCardHtml).join("")}</section>`,
  });
}

function renderHtmlBoard(kind, data, options = {}) {
  if (kind === "brief") return renderBriefBoard(data, options);
  if (kind === "discover") return renderDiscoverBoard(data);
  if (kind === "devs") return renderDevsBoard(data);
  if (kind === "opportunities") return renderOpportunitiesBoard(data);
  if (kind === "audit") return renderAuditBoard(data);
  if (kind === "profile") return renderProfileBoard(data);
  if (kind === "ecosystem") return renderEcosystemBoard(data);
  if (kind === "compare") return renderCompareBoard(data);
  throw new Error(`Unsupported HTML board kind "${kind}".`);
}

module.exports = {
  escapeHtml,
  renderScoreGaugeSvg,
  renderHorizontalBarChartSvg,
  renderDonutChartSvg,
  renderHtmlBoard,
};

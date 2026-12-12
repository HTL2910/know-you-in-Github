import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, "..");
const cliPath = path.join(rootDir, "bin", "know-you-in-github.mjs");
const fixturePath = path.join(rootDir, "test", "fixtures", "sample-profile.json");
const searchFixturePath = path.join(rootDir, "test", "fixtures", "sample-search.json");
const Engine = require(path.join(rootDir, "lib", "index.js"));
const pkg = require(path.join(rootDir, "package.json"));

function runCli(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: rootDir,
    encoding: "utf8",
    env: Object.assign({}, process.env, { KNOW_GITHUB_NO_GH_AUTH: "1" }),
  });
}

test("--version and --help exit cleanly", () => {
  const v = runCli(["--version"]);
  assert.equal(v.status, 0);
  assert.equal(v.stdout.trim(), pkg.version);

  const h = runCli(["--help"]);
  assert.equal(h.status, 0);
  assert.match(h.stdout, /know-you-in-github/);
  assert.match(h.stdout, /COMMANDS/);
});

test("invalid CLI arguments exit with code 2 cleanly", () => {
  const unknownCmd = runCli(["bogus-cmd"]);
  assert.equal(unknownCmd.status, 2);
  assert.match(unknownCmd.stderr, /Unknown command/);

  const unknownFlag = runCli(["profile", "sampledev", "--nope"]);
  assert.equal(unknownFlag.status, 2);

  const badUser = runCli(["profile", "https://evil.example.com/nope", "--no-gh-auth", "--json"]);
  assert.equal(badUser.status, 2);
  const parsed = JSON.parse(badUser.stderr);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.error.code, "INVALID_INPUT");
});

test("parseRepoTarget validates strict owner/repo and rejects unsafe paths", () => {
  assert.deepEqual(Engine.parseRepoTarget("HTL2910/Know-profile-github"), {
    ok: true,
    owner: "HTL2910",
    repo: "Know-profile-github",
    fullName: "HTL2910/Know-profile-github",
    error: null,
  });

  const fromUrl = Engine.parseRepoTarget("https://github.com/HTL2910/know-you-in-Github.git");
  assert.equal(fromUrl.ok, true);
  assert.equal(fromUrl.fullName, "HTL2910/know-you-in-Github");

  assert.equal(Engine.parseRepoTarget("https://gitlab.com/a/b").ok, false);
  assert.equal(Engine.parseRepoTarget("user/..").ok, false);
  assert.equal(Engine.parseRepoTarget("javascript:alert(1)/repo").ok, false);
  assert.equal(Engine.parseRepoTarget("onlyuser").ok, false);
});

test("profile command analyzes offline fixture into Markdown and structured JSON", () => {
  const mdRes = runCli(["profile", "sampledev", "--fixture", fixturePath, "--enrich", "2", "--top", "4"]);
  assert.equal(mdRes.status, 0, mdRes.stderr);
  assert.match(mdRes.stdout, /GitHub Profile Dossier: Sample Developer \(@sampledev\)/);
  assert.match(mdRes.stdout, /agent-scanner/);
  assert.match(mdRes.stdout, /AI \/ ML & Data|CLI \/ Tooling/);

  const jsonRes = runCli(["profile", "sampledev", "--fixture", fixturePath, "--enrich", "1", "--json"]);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const data = JSON.parse(jsonRes.stdout);
  assert.equal(data.username, "sampledev");
  assert.equal(data.summary.stats.totalRepos, 5);
  assert.equal(data.summary.stats.originalRepos, 4);
  assert.equal(data.summary.stats.forkRepos, 1);
  assert.ok(data.summary.topTechStack.length > 0);
  const enriched = data.repos.find((r) => r.name === "agent-scanner");
  assert.equal(enriched.liveLanguages.TypeScript, 48200);
});

test("match command ranks original active repos above forks and filters cleanly", () => {
  const res = runCli([
    "match",
    "sampledev",
    "--fixture",
    fixturePath,
    "--need",
    "fork",
    "--origin",
    "original",
    "--limit",
    "3",
    "--json",
  ]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.ok(data.matches.length >= 2);
  assert.equal(data.matches[0].name, "agent-scanner");
  assert.ok(data.matches.every((r) => r.fork === false));
});

test("repo command inspects single fixture repo with README and language bytes", () => {
  const res = runCli(["repo", "sampledev/agent-scanner", "--fixture", fixturePath, "--json"]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.fullName, "sampledev/agent-scanner");
  assert.equal(data.languages.TypeScript, 48200);
  assert.ok(data.analyzed.needScores.use >= 50);

  const md = runCli(["repo", "sampledev/agent-scanner", "--fixture", fixturePath]);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /Need-Fit Scores/);
  assert.match(md.stdout, /Live Language Breakdown/);
});

test("compare command compares two profiles side-by-side", () => {
  const res = runCli([
    "compare",
    "sampledev",
    "sampledev",
    "--fixture",
    fixturePath,
    "--fixture",
    fixturePath,
    "--json",
  ]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.profiles.length, 2);
  assert.ok(data.sharedLanguages.includes("TypeScript"));
});

test("arch command exports XML-safe SVG and valid Archify v1 showcase JSON", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyig-test-"));
  try {
    const svgUserPath = path.join(tmpDir, "user.svg");
    const svgRes = runCli([
      "arch",
      "sampledev",
      "--fixture",
      fixturePath,
      "--format",
      "svg",
      "--out",
      svgUserPath,
      "--json",
    ]);
    assert.equal(svgRes.status, 0, svgRes.stderr);
    const svgBody = fs.readFileSync(svgUserPath, "utf8");
    assert.ok(svgBody.startsWith("<svg "));
    assert.ok(!svgBody.includes("<script>"));

    const jsonUserPath = path.join(tmpDir, "user.archify.json");
    const jsonUserRes = runCli([
      "arch",
      "sampledev",
      "--fixture",
      fixturePath,
      "--format",
      "archify-json",
      "--out",
      jsonUserPath,
    ]);
    assert.equal(jsonUserRes.status, 0, jsonUserRes.stderr);
    const userSpec = JSON.parse(fs.readFileSync(jsonUserPath, "utf8"));
    assert.equal(userSpec.schema_version, 1);
    assert.equal(userSpec.diagram_type, "architecture");
    assert.equal(userSpec.meta.quality_profile, "showcase");
    assert.ok(userSpec.components.length >= 4);

    const jsonRepoPath = path.join(tmpDir, "repo.archify.json");
    const jsonRepoRes = runCli([
      "arch",
      "sampledev/agent-scanner",
      "--fixture",
      fixturePath,
      "--format",
      "archify-json",
      "--out",
      jsonRepoPath,
    ]);
    assert.equal(jsonRepoRes.status, 0, jsonRepoRes.stderr);
    const repoSpec = JSON.parse(fs.readFileSync(jsonRepoPath, "utf8"));
    assert.equal(repoSpec.schema_version, 1);
    assert.equal(repoSpec.meta.quality_profile, "showcase");

    // Verify with local archify validator if installed on host
    const archifyBin = path.join(os.homedir(), ".agents", "skills", "archify", "bin", "archify.mjs");
    if (fs.existsSync(archifyBin)) {
      const checkUser = execFileSync(
        process.execPath,
        [archifyBin, "validate", "architecture", jsonUserPath, "--quality", "showcase", "--json"],
        { encoding: "utf8" }
      );
      const userReport = JSON.parse(checkUser);
      assert.equal(userReport.ok, true);
      assert.equal(userReport.checks.length, 9);
      assert.equal(userReport.composition.summary.errors, 0);
      assert.equal(userReport.composition.summary.warnings, 0);

      const checkRepo = execFileSync(
        process.execPath,
        [archifyBin, "validate", "architecture", jsonRepoPath, "--quality", "showcase", "--json"],
        { encoding: "utf8" }
      );
      const repoReport = JSON.parse(checkRepo);
      assert.equal(repoReport.ok, true);
      assert.equal(repoReport.checks.length, 9);
      assert.equal(repoReport.composition.summary.errors, 0);
      assert.equal(repoReport.composition.summary.warnings, 0);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("opportunities command scores and probes under-packaged repos accurately", () => {
  const res = runCli([
    "opportunities",
    "sampledev",
    "--fixture",
    fixturePath,
    "--probe",
    "3",
    "--limit",
    "5",
    "--json",
  ]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.username, "sampledev");
  assert.ok(data.matchedCount >= 2);
  const linter = data.opportunities.find((o) => o.name === "agent-linter");
  assert.ok(linter, "agent-linter should be surfaced as an opportunity");
  assert.equal(linter.probed, true);
  assert.ok(linter.gaps.some((g) => /Missing CI workflow/i.test(g)));
  assert.ok(linter.gaps.some((g) => /Missing SPDX LICENSE/i.test(g)));

  const filtered = runCli([
    "opportunities",
    "sampledev",
    "--fixture",
    fixturePath,
    "--category",
    "revival",
    "--json",
  ]);
  assert.equal(filtered.status, 0, filtered.stderr);
  const rev = JSON.parse(filtered.stdout);
  assert.ok(rev.opportunities.every((o) => o.buckets.includes("revival")));

  const badCat = runCli(["opportunities", "sampledev", "--category", "invalid"]);
  assert.equal(badCat.status, 2);
});

test("audit command computes 5 pillars, separates PRs from issues, and flags risky files", () => {
  const res = runCli(["audit", "sampledev/agent-scanner", "--fixture", fixturePath, "--json"]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.equal(data.fullName, "sampledev/agent-scanner");
  assert.ok(Number.isInteger(data.audit.healthScore));
  assert.ok(["A", "B", "C", "D", "F"].includes(data.audit.grade));
  assert.equal(data.audit.tree.hasCi, true);
  assert.equal(data.audit.tree.hasTests, true);
  assert.ok(data.audit.tree.riskyFiles.includes(".env"));
  assert.equal(data.audit.pulse.openIssueCount, 1);
  assert.equal(data.audit.pulse.openPrCount, 1);
  assert.equal(data.audit.commits.conventionalCommitRatio, 100);
  assert.equal(data.audit.upgradeActions[0].priority, "P0");
  assert.match(data.audit.upgradeActions[0].evidence, /\.env/);

  const md = runCli(["audit", "sampledev/agent-scanner", "--fixture", fixturePath]);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /5-Pillar Health Scorecard/);
  assert.match(md.stdout, /Prioritized Upgrade Roadmap/);

  // Empty deep data should never produce NaN or crash
  const emptyAudit = Engine.DeepAnalysis.buildRepoAudit(
    { name: "empty", size: 0, fork: false },
    { name: "empty", stargazers_count: 0, isOriginal: true, topics: [] },
    {}
  );
  assert.ok(Number.isFinite(emptyAudit.healthScore));
  assert.ok(Number.isFinite(emptyAudit.upgradePotentialScore));
});

test("ecosystem command identifies domain maturity, overlap clusters, and portfolio gaps", () => {
  const res = runCli(["ecosystem", "sampledev", "--fixture", fixturePath, "--json"]);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  assert.ok(Array.isArray(data.ecosystem.domainMaturity));
  assert.ok(data.ecosystem.clusters.length >= 1, "agent-scanner & agent-linter should form a cluster");
  const firstCluster = data.ecosystem.clusters[0];
  assert.ok(firstCluster.repos.includes("agent-scanner"));
  assert.ok(firstCluster.repos.includes("agent-linter"));

  const md = runCli(["ecosystem", "sampledev", "--fixture", fixturePath]);
  assert.equal(md.status, 0, md.stderr);
  assert.match(md.stdout, /Domain Maturity Matrix/);
  assert.match(md.stdout, /Overlapping Clusters/);
});

test("deep audit honors Get started README headings and [Bug]/[Feature] title prefixes", () => {
  const customAudit = Engine.DeepAnalysis.buildRepoAudit(
    {
      name: "clean-repo",
      description: "Comprehensive modular engine for code analysis",
      has_pages: true,
      license: { spdx_id: "MIT" },
      topics: ["ai", "cli", "typescript"],
      size: 2000,
      fork: false,
      archived: false,
    },
    {
      name: "clean-repo",
      description: "Comprehensive modular engine for code analysis",
      stargazers_count: 150,
      isOriginal: true,
      activityLevel: "active",
      license: { spdx_id: "MIT" },
      topics: ["ai", "cli", "typescript"],
    },
    {
      readmeText:
        "# Clean Repo\n\nModular developer tool built for fast code inspection across multiple runtimes and package managers.\n\n## Get started\n\nRun `npx clean-repo audit <owner/repo>` to execute automated repository health validation, lint checks, and test discovery across JavaScript, TypeScript, and Python repositories. Supports JSON output and offline fixtures.\n\n```\nnpx clean-repo --help\n```",
      treeItems: [
        { path: "README.md", type: "blob", size: 800 },
        { path: "LICENSE", type: "blob", size: 1000 },
        { path: "package.json", type: "blob", size: 500 },
        { path: ".github/workflows/ci.yml", type: "blob", size: 300 },
        { path: "tests/app.test.js", type: "blob", size: 400 },
      ],
      issues: [
        { number: 1, title: "[Bug] tensor alignment issue", comments: 0, labels: [] },
        { number: 2, title: "[Feature] add Zigbee support", comments: 1, labels: [] },
      ],
      releases: [{ tag_name: "v1.0.0", name: "v1.0.0", published_at: "2026-12-01T00:00:00Z" }],
    }
  );
  assert.equal(customAudit.pulse.bugIssues, 1);
  assert.equal(customAudit.pulse.enhancementIssues, 1);
  assert.ok(!customAudit.upgradeActions.some((a) => a.category === "docs"));
});

test("discover and hunt rank global search fixtures, render 5-Second Hook, and export XSS-safe HTML", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyig-disc-"));
  try {
    const htmlPath = path.join(tmpDir, "discover.html");
    const res = runCli([
      "discover",
      "ai",
      "--lang",
      "python",
      "--mode",
      "rising",
      "--probe",
      "1",
      "--limit",
      "4",
      "--fixture",
      searchFixturePath,
      "--html",
      htmlPath,
      "--json",
    ]);
    assert.equal(res.status, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    assert.equal(data.presetKey, "ai");
    assert.equal(data.lang, "python");
    assert.equal(data.items.length, 4);
    assert.equal(data.items[0].full_name, "alice/agent-rocket");
    assert.equal(data.items[0].probed, true);
    assert.equal(data.items[0].probeSignals.hasCi, true);
    assert.equal(data.items[0].probeSignals.hasTests, true);

    const html = fs.readFileSync(htmlPath, "utf8");
    assert.ok(html.includes("Visual Summary"));
    assert.ok(html.includes("<svg"));
    assert.ok(!html.includes("<script>alert('xss')</script>"));
    assert.ok(!html.includes("innerHTML"));

    const huntMd = runCli([
      "hunt",
      "ai",
      "--lang",
      "python",
      "--mode",
      "gems",
      "--fixture",
      searchFixturePath,
    ]);
    assert.equal(huntMd.status, 0, huntMd.stderr);
    assert.match(huntMd.stdout, /⚡ 5-Second Hook/);
    assert.match(huntMd.stdout, /Top Picks To Inspect First/);

    const badMode = runCli(["discover", "ai", "--mode", "bogus"]);
    assert.equal(badMode.status, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("devs command aggregates builders excluding organizations by default and exports HTML", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyig-devs-"));
  try {
    const htmlPath = path.join(tmpDir, "devs.html");
    const res = runCli([
      "devs",
      "ai",
      "--lang",
      "python",
      "--fixture",
      searchFixturePath,
      "--html",
      htmlPath,
      "--json",
    ]);
    assert.equal(res.status, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    assert.equal(data.builders[0].login, "alice");
    assert.equal(data.builders[0].matchingRepoCount, 2);
    assert.ok(!data.builders.some((b) => b.login === "bigcorp"));

    const html = fs.readFileSync(htmlPath, "utf8");
    assert.ok(html.includes("@alice"));
    assert.ok(!html.includes("innerHTML"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("brief command auto-detects repo, profile, and topic and emits Executive Visual HTML reports", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyig-brief-"));
  try {
    const repoHtml = path.join(tmpDir, "repo-brief.html");
    const rRes = runCli([
      "brief",
      "sampledev/agent-scanner",
      "--fixture",
      fixturePath,
      "--html",
      repoHtml,
    ]);
    assert.equal(rRes.status, 0, rRes.stderr);
    assert.match(rRes.stdout, /Quick Verdict/);
    assert.match(rRes.stdout, /Highlights & Things To Keep In Mind/);
    assert.ok(!rRes.stdout.includes("busFactorRisk="));
    const rHtmlRaw = fs.readFileSync(repoHtml, "utf8");
    assert.ok(rHtmlRaw.includes("<svg"));
    assert.ok(rHtmlRaw.includes("tech-details"));
    assert.ok(rHtmlRaw.includes("Visual Summary"));
    assert.ok(rHtmlRaw.includes("themeToggle"));
    assert.ok(rHtmlRaw.includes("printBtn"));
    assert.ok(rHtmlRaw.includes("copyTldrBtn"));
    assert.ok(!rHtmlRaw.includes("innerHTML"));
    assert.ok(!rHtmlRaw.includes("<script>alert"));

    const techRes = runCli([
      "brief",
      "sampledev/agent-scanner",
      "--audience",
      "tech",
      "--fixture",
      fixturePath,
    ]);
    assert.equal(techRes.status, 0, techRes.stderr);
    assert.match(techRes.stdout, /⚡ Executive Brief:/);
    assert.match(techRes.stdout, /🎯 3 Key Takeaways/);

    const badAud = runCli(["brief", "sampledev/agent-scanner", "--audience", "invalid"]);
    assert.equal(badAud.status, 2);

    const profHtml = path.join(tmpDir, "profile-brief.html");
    const pRes = runCli([
      "brief",
      "sampledev",
      "--fixture",
      fixturePath,
      "--probe",
      "1",
      "--html",
      profHtml,
      "--json",
    ]);
    assert.equal(pRes.status, 0, pRes.stderr);
    const pJson = JSON.parse(pRes.stdout);
    assert.equal(pJson.briefType, "profile");
    assert.ok(fs.readFileSync(profHtml, "utf8").includes("Developer Brief:"));

    const topicHtml = path.join(tmpDir, "topic-brief.html");
    const tRes = runCli([
      "brief",
      "ai",
      "--lang",
      "python",
      "--fixture",
      searchFixturePath,
      "--html",
      topicHtml,
      "--json",
    ]);
    assert.equal(tRes.status, 0, tRes.stderr);
    const tJson = JSON.parse(tRes.stdout);
    assert.equal(tJson.briefType, "topic");
    assert.ok(fs.readFileSync(topicHtml, "utf8").includes("Field Briefing:"));

    const ecoHtml = path.join(tmpDir, "eco.html");
    const eRes = runCli(["ecosystem", "sampledev", "--fixture", fixturePath, "--html", ecoHtml]);
    assert.equal(eRes.status, 0, eRes.stderr);
    assert.ok(fs.readFileSync(ecoHtml, "utf8").includes("Ecosystem Strategy:"));

    const cmpHtml = path.join(tmpDir, "cmp.html");
    const cRes = runCli([
      "compare",
      "sampledev",
      "sampledev",
      "--fixture",
      fixturePath,
      "--fixture",
      fixturePath,
      "--html",
      cmpHtml,
    ]);
    assert.equal(cRes.status, 0, cRes.stderr);
    assert.ok(fs.readFileSync(cmpHtml, "utf8").includes("Developer Comparison:"));

    const badType = runCli(["brief", "sampledev", "--type", "bogus"]);
    assert.equal(badType.status, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("compareTargetWithPeers and brief repo flow produce head-to-head Markdown & HTML comparison", () => {
  const unitZero = Engine.Discovery.compareTargetWithPeers(
    {
      fullName: "org/tool",
      analyzed: { name: "tool", license: { spdx_id: "MIT" }, stargazers_count: 100, open_issues_count: 2 },
      audit: { healthScore: 80, grade: "B" },
    },
    []
  );
  assert.equal(unitZero.peerCount, 0);

  const unitComp = Engine.Discovery.compareTargetWithPeers(
    {
      fullName: "org/wasmdroid",
      analyzed: {
        name: "wasmdroid",
        description: "Android running in a browser tab via WebAssembly with zero install",
        language: "JavaScript",
        license: { spdx_id: "MIT" },
        homepage: "https://wasmdroid.dev",
        stargazers_count: 1356,
        open_issues_count: 4,
        created_at: "2026-12-06T00:00:00Z",
        needScores: { use: 98, contribute: 100 },
      },
      audit: { healthScore: 79, grade: "B", upgradeActions: [{ priority: "P0", title: "Add CI" }] },
    },
    [
      {
        full_name: "peer/native-vm",
        name: "native-vm",
        html_url: "https://github.com/peer/native-vm",
        language: "C++",
        license: "GPL-3.0",
        stars: 8200,
        openIssues: 280,
        starsPerDay: 4100,
        homepage: "https://nativevm.dev",
        needScores: { use: 80, contribute: 100 },
        description: "Native mobile virtual machine",
      },
    ],
    { nowMs: Date.parse("2026-12-12T00:00:00Z") }
  );
  assert.equal(unitComp.peerCount, 1);
  assert.ok(unitComp.peerDiffs[0].targetWins.some((w) => /Permissive MIT/i.test(w)));
  assert.ok(unitComp.peerDiffs[0].targetWins.some((w) => /Cleaner backlog/i.test(w)));
  assert.ok(unitComp.peerDiffs[0].peerWins.some((w) => /faster velocity|larger traction/i.test(w)));
  assert.match(unitComp.peerDiffs[0].whenToPick, /Pick wasmdroid/i);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kyig-comp-brief-"));
  try {
    const sampleProf = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
    const sampleSearch = JSON.parse(fs.readFileSync(searchFixturePath, "utf8"));
    const combinedFixture = path.join(tmpDir, "combined-repo-peers.json");
    fs.writeFileSync(
      combinedFixture,
      JSON.stringify({
        repos: sampleProf.repos,
        enrichments: sampleProf.enrichments,
        audits: sampleProf.audits,
        items: sampleSearch.items,
      }),
      "utf8"
    );

    const htmlPath = path.join(tmpDir, "repo-comp.html");
    const plainCompRes = runCli([
      "brief",
      "sampledev/agent-scanner",
      "--fixture",
      combinedFixture,
      "--html",
      htmlPath,
    ]);
    assert.equal(plainCompRes.status, 0, plainCompRes.stderr);
    assert.match(plainCompRes.stdout, /Compared With Similar Projects/);

    const plainHtml = fs.readFileSync(htmlPath, "utf8");
    assert.ok(plainHtml.includes("Compared With Similar Projects"));
    assert.ok(plainHtml.includes("tech-details"));
    assert.ok(!plainHtml.includes("innerHTML"));

    const techHtmlPath = path.join(tmpDir, "repo-comp-tech.html");
    const mdRes = runCli([
      "brief",
      "sampledev/agent-scanner",
      "--audience",
      "tech",
      "--fixture",
      combinedFixture,
      "--html",
      techHtmlPath,
    ]);
    assert.equal(mdRes.status, 0, mdRes.stderr);
    assert.match(mdRes.stdout, /Competitive Comparison vs Same-Niche Peers/);
    assert.match(mdRes.stdout, /Target Wins|agent-scanner Wins/);

    const html = fs.readFileSync(techHtmlPath, "utf8");
    assert.ok(html.includes("Competitive Benchmarking:"));
    assert.ok(html.includes("Better for agent-scanner:"));
    assert.ok(!html.includes("<script>alert('xss')</script>"));
    assert.ok(!html.includes("innerHTML"));

    const jsonRes = runCli([
      "brief",
      "sampledev/agent-scanner",
      "--fixture",
      combinedFixture,
      "--json",
    ]);
    assert.equal(jsonRes.status, 0, jsonRes.stderr);
    const parsed = JSON.parse(jsonRes.stdout);
    assert.ok(parsed.peerComparison);
    assert.equal(parsed.peerComparison.peerCount, 3);
    assert.ok(parsed.peerComparison.summary.bottomLine.length > 10);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

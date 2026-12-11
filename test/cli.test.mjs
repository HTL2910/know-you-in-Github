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

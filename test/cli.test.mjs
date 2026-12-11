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
  assert.equal(data.summary.stats.totalRepos, 4);
  assert.equal(data.summary.stats.originalRepos, 3);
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

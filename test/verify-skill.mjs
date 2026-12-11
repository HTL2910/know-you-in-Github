import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const rootDir = path.resolve(import.meta.dirname, "..");
const pkg = require(path.join(rootDir, "package.json"));

const skillPath = path.join(rootDir, "SKILL.md");
assert.ok(fs.existsSync(skillPath), "SKILL.md must exist at repo root");
const skillRaw = fs.readFileSync(skillPath, "utf8");

const fmMatch = skillRaw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
assert.ok(fmMatch, "SKILL.md must start with YAML frontmatter");
const fm = fmMatch[1];

assert.match(fm, /^name:\s*know-you-in-github\s*$/m, "SKILL.md name must match package bin");
assert.match(fm, /^description:/m, "SKILL.md must declare description");
assert.match(fm, new RegExp(`version:\\s*"?${pkg.version.replace(".", "\\.")}"?`), "SKILL.md version must match package.json");

const refLinks = [...skillRaw.matchAll(/\]\(\.\/([^)#\s]+)\)/g)].map((m) => m[1]);
assert.ok(refLinks.length >= 2, "SKILL.md should link to reference docs");
for (const rel of refLinks) {
  const full = path.join(rootDir, rel);
  assert.ok(fs.existsSync(full), `Referenced file missing: ${rel}`);
}

const binRel = pkg.bin["know-you-in-github"];
assert.ok(binRel, "package.json must define bin.know-you-in-github");
const binPath = path.join(rootDir, binRel);
assert.ok(fs.existsSync(binPath), `CLI entrypoint missing: ${binRel}`);
const binRaw = fs.readFileSync(binPath, "utf8");
assert.ok(binRaw.startsWith("#!/usr/bin/env node\n"), "CLI entrypoint must start with LF shebang");
assert.ok(!binRaw.includes("\r\n"), "CLI entrypoint must use LF endings for cross-platform execution");

console.log(`SKILL verification passed: ${pkg.name} v${pkg.version} (${refLinks.length} references checked)`);

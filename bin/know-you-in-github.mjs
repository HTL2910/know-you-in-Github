#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");
const Engine = require("../lib/index.js");

const VALID_NEEDS = new Set(["learning", "use", "fork", "contribute", "all"]);
const VALID_ORIGINS = new Set(["all", "original", "fork", "active"]);
const VALID_SORTS = new Set(["need", "stars", "forks", "updated", "name"]);
const VALID_FORMATS = new Set(["svg", "archify-json"]);
const VALID_CATEGORIES = new Set(["all", "hidden-gem", "quick-win", "revival", "productize"]);

class CliUsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "CliUsageError";
  }
}

function getHelpText() {
  return [
    `know-you-in-github v${pkg.version}`,
    "Analyze GitHub profiles, match repositories by need, compare developers, and export architecture maps.",
    "",
    "USAGE",
    "  know-you-in-github <command> [args] [options]",
    "",
    "COMMANDS",
    "  profile <user-or-url>        Synthesize developer dossier, domains, tech stack & top repos",
    "  match <user-or-url>          Rank repositories by intent (learning, use, fork, contribute)",
    "  repo <owner/repo-or-url>     Inspect a single repository with README & live language breakdown",
    "  opportunities <user-or-url>  Find high-potential, under-packaged, or revivable repos to improve",
    "  audit <owner/repo-or-url>    Deep health scorecard (CI, tests, tree hygiene, issues, P0-P2 plan)",
    "  ecosystem <user-or-url>      Analyze domain maturity, overlapping clusters, and portfolio gaps",
    "  compare <u1> <u2> [u3] [u4]  Compare 2 to 4 GitHub profiles side-by-side",
    "  arch <user|owner/repo>       Export standalone 4-layer SVG or Archify v1 showcase JSON",
    "  help                         Show this help message",
    "",
    "COMMON OPTIONS",
    "  --json                       Emit structured JSON output instead of Markdown/receipt",
    "  --out <file>                 Write output to a file path (creates parent directories)",
    "  --token <pat>                GitHub PAT (defaults to GITHUB_TOKEN / GH_TOKEN / gh auth token)",
    "  --no-gh-auth                 Skip `gh auth token` CLI fallback",
    "  --max-pages <n>              Max GitHub repo pages (100/page, default: 10)",
    "  --fixture <file>             Load offline JSON fixture instead of calling GitHub API",
    "  -v, --version                Print version",
    "  -h, --help                   Show help",
    "",
    "COMMAND OPTIONS",
    "  profile:       --top <n> (default 10), --enrich <n> (default 0)",
    "  match:         --need <learning|use|fork|contribute|all>, --domain <name>, --lang <name>,",
    "                 --origin <all|original|fork|active>, --query <text>,",
    "                 --sort <need|stars|forks|updated|name>, --limit <n> (default 15)",
    "  opportunities: --category <all|hidden-gem|quick-win|revival|productize>,",
    "                 --probe <n> (default 0, tree+release check on top N), --limit <n> (default 12)",
    "  arch:          --format <svg|archify-json> (default: svg)",
    "",
  ].join("\n");
}

function parseIntFlag(flag, raw, min = 0) {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min) {
    throw new CliUsageError(`Flag ${flag} expects an integer >= ${min}, got "${raw}".`);
  }
  return num;
}

function parseArgs(argv) {
  const positionals = [];
  const flags = {
    json: false,
    noGhAuth: false,
    fixtures: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
      continue;
    }
    if (arg === "-v" || arg === "--version") {
      flags.version = true;
      continue;
    }
    if (arg === "--json") {
      flags.json = true;
      continue;
    }
    if (arg === "--no-gh-auth") {
      flags.noGhAuth = true;
      continue;
    }

    if (arg.startsWith("-")) {
      const valueFlags = new Set([
        "--top",
        "--enrich",
        "--max-pages",
        "--token",
        "--fixture",
        "--out",
        "--need",
        "--domain",
        "--lang",
        "--origin",
        "--query",
        "--sort",
        "--limit",
        "--format",
        "--category",
        "--probe",
      ]);
      if (!valueFlags.has(arg)) {
        throw new CliUsageError(`Unknown option "${arg}". Run with --help to see supported flags.`);
      }
      if (i + 1 >= argv.length) {
        throw new CliUsageError(`Option ${arg} requires a value.`);
      }
      const val = argv[++i];
      if (arg === "--top") flags.top = parseIntFlag(arg, val, 1);
      else if (arg === "--enrich") flags.enrich = parseIntFlag(arg, val, 0);
      else if (arg === "--max-pages") flags.maxPages = parseIntFlag(arg, val, 1);
      else if (arg === "--limit") flags.limit = parseIntFlag(arg, val, 1);
      else if (arg === "--token") flags.token = val;
      else if (arg === "--out") flags.out = val;
      else if (arg === "--fixture") {
        flags.fixture = val;
        flags.fixtures.push(val);
      } else if (arg === "--need") {
        if (!VALID_NEEDS.has(val)) {
          throw new CliUsageError(`Invalid --need "${val}". Use learning, use, fork, contribute, or all.`);
        }
        flags.need = val;
      } else if (arg === "--domain") flags.domain = val;
      else if (arg === "--lang") flags.language = val;
      else if (arg === "--origin") {
        if (!VALID_ORIGINS.has(val)) {
          throw new CliUsageError(`Invalid --origin "${val}". Use all, original, fork, or active.`);
        }
        flags.origin = val;
      } else if (arg === "--query") flags.query = val;
      else if (arg === "--sort") {
        if (!VALID_SORTS.has(val)) {
          throw new CliUsageError(`Invalid --sort "${val}". Use need, stars, forks, updated, or name.`);
        }
        flags.sort = val;
      } else if (arg === "--format") {
        if (!VALID_FORMATS.has(val)) {
          throw new CliUsageError(`Invalid --format "${val}". Use svg or archify-json.`);
        }
        flags.format = val;
      } else if (arg === "--category") {
        if (!VALID_CATEGORIES.has(val)) {
          throw new CliUsageError(
            `Invalid --category "${val}". Use all, hidden-gem, quick-win, revival, or productize.`
          );
        }
        flags.category = val;
      } else if (arg === "--probe") {
        flags.probe = parseIntFlag(arg, val, 0);
      }
      continue;
    }

    positionals.push(arg);
  }

  return { positionals, flags };
}

function writeOutOrPrint(outPath, payload, asJsonReceipt, meta = {}) {
  if (outPath) {
    const resolved = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, payload, "utf8");
    const bytes = Buffer.byteLength(payload, "utf8");
    if (asJsonReceipt) {
      process.stdout.write(
        JSON.stringify({ ok: true, outPath: resolved, bytes, ...meta }, null, 2) + "\n"
      );
    } else {
      process.stdout.write(`Wrote ${bytes} bytes to ${resolved}\n`);
    }
    return;
  }
  process.stdout.write(payload);
}

async function run() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));

  if (flags.version) {
    process.stdout.write(`${pkg.version}\n`);
    return;
  }
  if (flags.help || positionals.length === 0 || positionals[0] === "help") {
    process.stdout.write(getHelpText());
    return;
  }

  const command = positionals[0];
  const args = positionals.slice(1);
  const commonOpts = {
    token: flags.token,
    noGhAuth: flags.noGhAuth,
    maxPages: flags.maxPages,
    fixture: flags.fixture,
  };

  if (command === "profile") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'profile' requires <user-or-url>.");
    }
    const result = await Engine.analyzeProfile(args[0], {
      ...commonOpts,
      enrich: flags.enrich || 0,
    });
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatProfileMarkdown(result, { top: flags.top || 10 });
    writeOutOrPrint(flags.out, output, flags.json, { command, target: result.username });
    return;
  }

  if (command === "match") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'match' requires <user-or-url>.");
    }
    const result = await Engine.matchRepos(args[0], {
      ...commonOpts,
      need: flags.need || "learning",
      domain: flags.domain || "all",
      language: flags.language || "all",
      origin: flags.origin || "all",
      query: flags.query || "",
      sort: flags.sort,
      limit: flags.limit || 15,
    });
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatMatchMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.username,
      matchedCount: result.matchedCount,
    });
    return;
  }

  if (command === "repo") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'repo' requires <owner/repo-or-url>.");
    }
    const result = await Engine.inspectRepo(args[0], commonOpts);
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatRepoMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, { command, target: result.fullName });
    return;
  }

  if (command === "compare") {
    if (args.length < 2 || args.length > 4) {
      throw new CliUsageError("Command 'compare' requires 2 to 4 GitHub usernames or URLs.");
    }
    const result = await Engine.compareProfiles(args, {
      ...commonOpts,
      fixtures: flags.fixtures,
    });
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatCompareMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      targets: result.profiles.map((p) => p.username),
    });
    return;
  }

  if (command === "arch") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'arch' requires <user-or-owner/repo>.");
    }
    const result = await Engine.exportArch(args[0], {
      ...commonOpts,
      format: flags.format || "svg",
    });
    writeOutOrPrint(flags.out, result.content, flags.json, {
      command,
      kind: result.kind,
      target: result.target,
      format: result.format,
    });
    return;
  }

  if (command === "opportunities") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'opportunities' requires <user-or-url>.");
    }
    const result = await Engine.findOpportunities(args[0], {
      ...commonOpts,
      category: flags.category || "all",
      probe: flags.probe || 0,
      limit: flags.limit || 12,
    });
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatOpportunitiesMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.username,
      matchedCount: result.matchedCount,
    });
    return;
  }

  if (command === "audit") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'audit' requires <owner/repo-or-url>.");
    }
    const result = await Engine.auditRepo(args[0], commonOpts);
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatAuditMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.fullName,
      healthScore: result.audit.healthScore,
      grade: result.audit.grade,
    });
    return;
  }

  if (command === "ecosystem") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'ecosystem' requires <user-or-url>.");
    }
    const result = await Engine.analyzeEcosystem(args[0], commonOpts);
    const output = flags.json
      ? JSON.stringify(result, null, 2) + "\n"
      : Engine.Formatters.formatEcosystemMarkdown(result);
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.username,
      clusters: result.ecosystem.clusters.length,
    });
    return;
  }

  throw new CliUsageError(`Unknown command "${command}". Run with --help for usage.`);
}

run().catch((err) => {
  const isUsage = err instanceof CliUsageError || err?.code === "INVALID_INPUT";
  const wantJson = process.argv.includes("--json");
  const code = err?.code || (isUsage ? "INVALID_ARGS" : "RUNTIME_ERROR");
  const message = err?.message || "Unexpected error.";
  if (wantJson) {
    process.stderr.write(JSON.stringify({ ok: false, error: { code, message } }) + "\n");
  } else {
    process.stderr.write(`Error [${code}]: ${message}\n`);
  }
  process.exitCode = isUsage ? 2 : 1;
});

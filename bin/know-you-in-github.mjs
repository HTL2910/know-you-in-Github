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
const VALID_MODES = new Set(["rising", "gems", "upgrade", "trending"]);
const VALID_BRIEF_TYPES = new Set(["auto", "repo", "profile", "topic"]);
const VALID_AUDIENCES = new Set(["plain", "tech"]);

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
    "  brief <repo|user|topic>      One-shot executive brief + visual HTML report (auto-detects type)",
    "  discover <topic-or-domain>   Hunt rising, hidden-gem, or upgrade-ready GitHub repos globally",
    "  hunt <topic-or-domain>       Alias for discover (ai, software, python, agents, cli, security...)",
    "  devs <topic-or-domain>       Find top active builders shipping repos in a field/language",
    "  opportunities <user-or-url>  Find high-potential, under-packaged, or revivable repos to improve",
    "  audit <owner/repo-or-url>    Deep health scorecard (CI, tests, tree hygiene, issues, P0-P2 plan)",
    "  ecosystem <user-or-url>      Analyze domain maturity, overlapping clusters, and portfolio gaps",
    "  profile <user-or-url>        Synthesize developer dossier, domains, tech stack & top repos",
    "  match <user-or-url>          Rank repositories by intent (learning, use, fork, contribute)",
    "  repo <owner/repo-or-url>     Inspect a single repository with README & live language breakdown",
    "  compare <u1> <u2> [u3] [u4]  Compare 2 to 4 GitHub profiles side-by-side",
    "  arch <user|owner/repo>       Export standalone 4-layer SVG or Archify v1 showcase JSON",
    "  help                         Show this help message",
    "",
    "COMMON OPTIONS",
    "  --json                       Emit structured JSON output instead of Markdown/receipt",
    "  --out <file>                 Write text/JSON/SVG output to a file path",
    "  --html <file>                Export interactive Obsidian HTML visual board to <file>",
    "  --token <pat>                GitHub PAT (defaults to GITHUB_TOKEN / GH_TOKEN / gh auth token)",
    "  --no-gh-auth                 Skip `gh auth token` CLI fallback",
    "  --max-pages <n>              Max GitHub repo pages (100/page, default: 10)",
    "  --fixture <file>             Load offline JSON fixture instead of calling GitHub API",
    "  -v, --version                Print version",
    "  -h, --help                   Show help",
    "",
    "COMMAND OPTIONS",
    "  brief:         --audience <plain|tech> (default plain), --type <auto|repo|profile|topic>,",
    "                 --lang, --mode, --days, --probe, --no-peers, --html",
    "  discover/hunt: --lang <name>, --mode <rising|gems|upgrade|trending>, --days <n> (default 90),",
    "                 --limit <n> (default 10), --probe <n> (default 0), --html <file>",
    "  devs:          --lang <name>, --days <n>, --limit <n>, --include-orgs, --html <file>",
    "  profile:       --top <n> (default 10), --enrich <n> (default 0), --html <file>",
    "  match:         --need <learning|use|fork|contribute|all>, --domain <name>, --lang <name>,",
    "                 --origin <all|original|fork|active>, --query <text>,",
    "                 --sort <need|stars|forks|updated|name>, --limit <n> (default 15)",
    "  opportunities: --category <all|hidden-gem|quick-win|revival|productize>,",
    "                 --probe <n> (default 0), --limit <n> (default 12), --html <file>",
    "  audit:         --html <file>",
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
    includeOrgs: false,
    noPeers: false,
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
    if (arg === "--include-orgs") {
      flags.includeOrgs = true;
      continue;
    }
    if (arg === "--no-peers") {
      flags.noPeers = true;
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
        "--html",
        "--type",
        "--audience",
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
        "--mode",
        "--days",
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
      else if (arg === "--html") flags.html = val;
      else if (arg === "--type") {
        if (!VALID_BRIEF_TYPES.has(val)) {
          throw new CliUsageError(
            `Invalid --type "${val}". Use auto, repo, profile, or topic.`
          );
        }
        flags.type = val;
      } else if (arg === "--audience") {
        if (!VALID_AUDIENCES.has(val)) {
          throw new CliUsageError(
            `Invalid --audience "${val}". Use plain or tech.`
          );
        }
        flags.audience = val;
      }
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
      } else if (arg === "--mode") {
        if (!VALID_MODES.has(val)) {
          throw new CliUsageError(
            `Invalid --mode "${val}". Use rising, gems, upgrade, or trending.`
          );
        }
        flags.mode = val;
      } else if (arg === "--days") {
        flags.days = parseIntFlag(arg, val, 1);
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

function maybeWriteHtmlBoard(htmlPath, kind, data, options = {}) {
  if (!htmlPath) return null;
  const resolved = path.resolve(htmlPath);
  const html = Engine.HtmlBoard.renderHtmlBoard(kind, data, options);
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, html, "utf8");
  return resolved;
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

  if (command === "brief") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'brief' requires <repo|user|topic>.");
    }
    const audience = flags.audience || "plain";
    const result = await Engine.buildBrief(args.join(" "), {
      ...commonOpts,
      type: flags.type || "auto",
      lang: flags.language,
      mode: flags.mode,
      days: flags.days,
      limit: flags.limit,
      probe: flags.probe || 0,
      noPeers: flags.noPeers,
    });
    const htmlPath = maybeWriteHtmlBoard(flags.html, "brief", result, { audience });
    const enrichedResult = htmlPath ? { ...result, audience, htmlPath } : { ...result, audience };
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatBriefMarkdown(result, { audience }) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      briefType: result.briefType,
      audience,
      target: result.target,
      htmlPath,
    });
    return;
  }

  if (command === "discover" || command === "hunt") {
    if (args.length < 1) {
      throw new CliUsageError(`Command '${command}' requires <topic-or-domain>.`);
    }
    const result = await Engine.discoverRepos(args.join(" "), {
      ...commonOpts,
      lang: flags.language,
      mode: flags.mode || "rising",
      days: flags.days || 90,
      limit: flags.limit || 10,
      probe: flags.probe || 0,
    });
    const htmlPath = maybeWriteHtmlBoard(flags.html, "discover", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatDiscoverMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.presetLabel,
      matchedCount: result.totalFound,
      htmlPath,
    });
    return;
  }

  if (command === "devs") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'devs' requires <topic-or-domain>.");
    }
    const result = await Engine.discoverBuilders(args.join(" "), {
      ...commonOpts,
      lang: flags.language,
      mode: flags.mode,
      days: flags.days || 90,
      limit: flags.limit || 10,
      includeOrgs: flags.includeOrgs,
    });
    const htmlPath = maybeWriteHtmlBoard(flags.html, "devs", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatDevsMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.presetLabel,
      builders: result.builders.length,
      htmlPath,
    });
    return;
  }

  if (command === "profile") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'profile' requires <user-or-url>.");
    }
    const result = await Engine.analyzeProfile(args[0], {
      ...commonOpts,
      enrich: flags.enrich || 0,
    });
    const htmlPath = maybeWriteHtmlBoard(flags.html, "profile", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatProfileMarkdown(result, { top: flags.top || 10 }) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, { command, target: result.username, htmlPath });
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
    const htmlPath = maybeWriteHtmlBoard(flags.html, "compare", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatCompareMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      targets: result.profiles.map((p) => p.username),
      htmlPath,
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
    const htmlPath = maybeWriteHtmlBoard(flags.html, "opportunities", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatOpportunitiesMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.username,
      matchedCount: result.matchedCount,
      htmlPath,
    });
    return;
  }

  if (command === "audit") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'audit' requires <owner/repo-or-url>.");
    }
    const result = await Engine.auditRepo(args[0], commonOpts);
    const htmlPath = maybeWriteHtmlBoard(flags.html, "audit", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatAuditMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.fullName,
      healthScore: result.audit.healthScore,
      grade: result.audit.grade,
      htmlPath,
    });
    return;
  }

  if (command === "ecosystem") {
    if (args.length < 1) {
      throw new CliUsageError("Command 'ecosystem' requires <user-or-url>.");
    }
    const result = await Engine.analyzeEcosystem(args[0], commonOpts);
    const htmlPath = maybeWriteHtmlBoard(flags.html, "ecosystem", result);
    const enrichedResult = htmlPath ? { ...result, htmlPath } : result;
    const output = flags.json
      ? JSON.stringify(enrichedResult, null, 2) + "\n"
      : Engine.Formatters.formatEcosystemMarkdown(result) +
        (htmlPath ? `\n_Visual HTML board written to ${htmlPath}_\n` : "");
    writeOutOrPrint(flags.out, output, flags.json, {
      command,
      target: result.username,
      clusters: result.ecosystem.clusters.length,
      htmlPath,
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

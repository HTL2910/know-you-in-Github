"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

// Load UMD modules in strict dependency order so globalThis.KnowProfile is populated.
const Sanitize = require("./sanitize.js");
const GitHubApi = require("./github-api.js");
const Analyzer = require("./analyzer.js");
const LangIcons = require("./lang-icons.js");
const ArchMap = require("./arch-map.js");
const Formatters = require("./formatters.js");

const PACKAGE_VERSION = "1.0.0";
const REPO_NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;

function resolveAuthToken(options = {}) {
  if (typeof options.token === "string" && options.token.trim()) {
    return options.token.trim();
  }
  if (typeof process.env.GITHUB_TOKEN === "string" && process.env.GITHUB_TOKEN.trim()) {
    return process.env.GITHUB_TOKEN.trim();
  }
  if (typeof process.env.GH_TOKEN === "string" && process.env.GH_TOKEN.trim()) {
    return process.env.GH_TOKEN.trim();
  }
  const skipGh =
    Boolean(options.noGhAuth) || process.env.KNOW_GITHUB_NO_GH_AUTH === "1";
  if (skipGh) {
    return "";
  }
  try {
    const out = execFileSync("gh", ["auth", "token"], {
      encoding: "utf8",
      timeout: 2500,
      stdio: ["ignore", "pipe", "ignore"],
    });
    return typeof out === "string" ? out.trim() : "";
  } catch {
    return "";
  }
}

function createNodeFetch(customFetch) {
  const baseFetch =
    typeof customFetch === "function"
      ? customFetch
      : typeof globalThis.fetch === "function"
      ? globalThis.fetch.bind(globalThis)
      : null;
  if (!baseFetch) {
    return null;
  }
  return function nodeGitHubFetch(url, init = {}) {
    const headers = Object.assign(
      {
        "User-Agent": `know-you-in-github/${PACKAGE_VERSION}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
      init && init.headers ? init.headers : {}
    );
    return baseFetch(url, Object.assign({}, init, { headers }));
  };
}

function parseRepoTarget(rawInput) {
  if (typeof rawInput !== "string" || !rawInput.trim()) {
    return {
      ok: false,
      owner: "",
      repo: "",
      fullName: "",
      error: "Repository target is required (e.g. owner/repo or https://github.com/owner/repo).",
    };
  }

  let cleaned = rawInput.trim();
  if (/[\u0000-\u001f\u007f\u200B-\u200D\uFEFF]/.test(cleaned)) {
    return {
      ok: false,
      owner: "",
      repo: "",
      fullName: "",
      error: "Repository target contains invalid control characters.",
    };
  }

  let segments = [];
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)) {
    let parsedUrl;
    try {
      parsedUrl = new URL(cleaned);
    } catch {
      return {
        ok: false,
        owner: "",
        repo: "",
        fullName: "",
        error: "Invalid GitHub repository URL.",
      };
    }
    if (
      (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") ||
      !/^(?:www\.)?github\.com$/i.test(parsedUrl.hostname)
    ) {
      return {
        ok: false,
        owner: "",
        repo: "",
        fullName: "",
        error: "Only github.com repository URLs are supported.",
      };
    }
    segments = parsedUrl.pathname.split("/").filter(Boolean);
  } else {
    if (/^(?:www\.)?github\.com\//i.test(cleaned)) {
      cleaned = cleaned.replace(/^(?:www\.)?github\.com\//i, "");
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned) || cleaned.startsWith("/") || cleaned.startsWith("\\")) {
      return {
        ok: false,
        owner: "",
        repo: "",
        fullName: "",
        error: "Unsupported repository path or scheme.",
      };
    }
    segments = cleaned.split("/").filter(Boolean);
  }

  if (segments.length < 2) {
    return {
      ok: false,
      owner: "",
      repo: "",
      fullName: "",
      error: "Expected owner/repo format (for example: HTL2910/Know-profile-github).",
    };
  }

  let owner = segments[0];
  let repo = segments[1];
  try {
    owner = decodeURIComponent(owner);
    repo = decodeURIComponent(repo);
  } catch {
    return {
      ok: false,
      owner: "",
      repo: "",
      fullName: "",
      error: "Repository identifier contains malformed percent-encoding.",
    };
  }

  repo = repo.replace(/\.git$/i, "");
  if (
    !Sanitize.isValidGithubUsername(owner) ||
    !REPO_NAME_RE.test(repo) ||
    repo === "." ||
    repo === ".."
  ) {
    return {
      ok: false,
      owner: "",
      repo: "",
      fullName: "",
      error: "Invalid GitHub owner or repository name.",
    };
  }

  return {
    ok: true,
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    error: null,
  };
}

function loadFixture(fixturePath) {
  const resolved = path.resolve(fixturePath);
  const raw = fs.readFileSync(resolved, "utf8");
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object") {
    throw new Error(`Invalid fixture JSON at ${resolved}`);
  }
  return data;
}

function selectReposForEnrichment(analyzedRepos, count) {
  return analyzedRepos
    .slice()
    .sort((a, b) => {
      const origA = a.fork ? 0 : 1;
      const origB = b.fork ? 0 : 1;
      if (origB !== origA) return origB - origA;
      const starsDiff = (b.stargazers_count || 0) - (a.stargazers_count || 0);
      if (starsDiff !== 0) return starsDiff;
      return (Date.parse(b.pushed_at || "") || 0) - (Date.parse(a.pushed_at || "") || 0);
    })
    .slice(0, count);
}

async function analyzeProfile(userInput, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const maxPages =
    Number.isInteger(options.maxPages) && options.maxPages > 0
      ? options.maxPages
      : 10;
  const enrichCount =
    Number.isInteger(options.enrich) && options.enrich > 0 ? options.enrich : 0;

  let profile;
  let rawRepos;
  let rateLimit = { limit: null, remaining: null, resetAt: null, resetIso: null };
  let truncated = false;
  let fixtureEnrichments = null;
  let token = "";
  let fetchImpl = null;

  if (options.fixture) {
    const fx = loadFixture(options.fixture);
    profile = fx.profile || {};
    rawRepos = Array.isArray(fx.repos) ? fx.repos : [];
    fixtureEnrichments = fx.enrichments && typeof fx.enrichments === "object" ? fx.enrichments : {};
    truncated = Boolean(fx.truncated);
  } else {
    const parsed = Sanitize.parseGithubInput(userInput);
    if (!parsed.ok) {
      throw new GitHubApi.GitHubApiError({
        code: "INVALID_INPUT",
        status: null,
        message: parsed.error,
      });
    }
    token = resolveAuthToken(options);
    fetchImpl = createNodeFetch(options.fetchImpl);
    const resp = await GitHubApi.fetchProfileAndRepos(parsed.username, {
      token,
      maxPages,
      forceRefresh: Boolean(options.forceRefresh),
      fetchImpl,
    });
    profile = resp.profile;
    rawRepos = resp.repos;
    rateLimit = resp.rateLimit || rateLimit;
    truncated = Boolean(resp.truncated);
  }

  const analyzedRepos = rawRepos.map((repo) =>
    Analyzer.analyzeRepoCapabilities(repo, null, { nowMs })
  );

  if (enrichCount > 0 && analyzedRepos.length > 0) {
    const candidates = selectReposForEnrichment(analyzedRepos, enrichCount);
    const byName = new Map(analyzedRepos.map((r) => [r.name, r]));
    const ownerLogin =
      (profile && profile.login) ||
      (analyzedRepos[0].owner && analyzedRepos[0].owner.login) ||
      userInput;

    for (const candidate of candidates) {
      const idx = analyzedRepos.indexOf(byName.get(candidate.name));
      if (idx < 0) continue;
      let readmeText = null;
      let languages = {};
      if (fixtureEnrichments) {
        const entry = fixtureEnrichments[candidate.name];
        if (entry && typeof entry === "object") {
          readmeText = typeof entry.readmeText === "string" ? entry.readmeText : null;
          languages = entry.languages && typeof entry.languages === "object" ? entry.languages : {};
        }
      } else {
        const enriched = await GitHubApi.fetchRepoEnrichment(
          (candidate.owner && candidate.owner.login) || ownerLogin,
          candidate.name,
          { token, fetchImpl }
        );
        readmeText = enriched.readmeText;
        languages = enriched.languages || {};
        if (enriched.rateLimit) {
          rateLimit = enriched.rateLimit;
        }
      }
      const rawMatch = rawRepos.find((r) => r && r.name === candidate.name) || candidate;
      const upgraded = Analyzer.analyzeRepoCapabilities(rawMatch, readmeText, {
        nowMs,
        languages,
      });
      upgraded.liveLanguages = languages;
      if (readmeText) {
        upgraded.readmeExcerpt = Formatters.cleanText(readmeText, 400, "");
      }
      analyzedRepos[idx] = upgraded;
    }
  }

  const summary = Analyzer.synthesizeUserProfile(profile, analyzedRepos);
  const username = summary.username || (profile && profile.login) || userInput;

  return {
    username,
    profile: {
      login: profile.login || username,
      name: profile.name || summary.displayName,
      type: profile.type || summary.accountType,
      bio: summary.bio,
      blog: Sanitize.safeHttpUrl(profile.blog) || "",
      html_url: Sanitize.safeHttpUrl(profile.html_url) || `https://github.com/${username}`,
      followers: Number(profile.followers) || 0,
      following: Number(profile.following) || 0,
      public_repos: Number(profile.public_repos) || analyzedRepos.length,
      created_at: profile.created_at || null,
    },
    summary,
    repos: analyzedRepos,
    truncated,
    rateLimit,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

async function matchRepos(userInput, options = {}) {
  const analysis = await analyzeProfile(userInput, options);
  const criteria = {
    need: options.need || "learning",
    domain: options.domain || "all",
    language: options.language || "all",
    origin: options.origin || "all",
    query: options.query || "",
    sort: options.sort || (options.need && options.need !== "all" ? "need" : "updated"),
  };
  const limit =
    Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 15;
  const matched = Analyzer.filterAndSortRepos(analysis.repos, criteria);
  return {
    ...analysis,
    criteria,
    matchedCount: matched.length,
    matches: matched.slice(0, limit),
  };
}

async function inspectRepo(repoInput, options = {}) {
  const parsed = parseRepoTarget(repoInput);
  if (!parsed.ok) {
    throw new GitHubApi.GitHubApiError({
      code: "INVALID_INPUT",
      status: null,
      message: parsed.error,
    });
  }
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();

  let repoData;
  let readmeText = null;
  let languages = {};
  let rateLimit = { limit: null, remaining: null, resetAt: null, resetIso: null };

  if (options.fixture) {
    const fx = loadFixture(options.fixture);
    if (fx.repo && typeof fx.repo === "object") {
      repoData = fx.repo;
      readmeText = typeof fx.readmeText === "string" ? fx.readmeText : null;
      languages = fx.languages && typeof fx.languages === "object" ? fx.languages : {};
    } else if (Array.isArray(fx.repos)) {
      repoData = fx.repos.find(
        (r) =>
          r &&
          (String(r.full_name || "").toLowerCase() === parsed.fullName.toLowerCase() ||
            String(r.name || "").toLowerCase() === parsed.repo.toLowerCase())
      );
      if (!repoData) {
        throw new GitHubApi.GitHubApiError({
          code: "NOT_FOUND",
          status: 404,
          message: `Repository ${parsed.fullName} not found in fixture.`,
        });
      }
      const entry =
        fx.enrichments && typeof fx.enrichments === "object"
          ? fx.enrichments[repoData.name]
          : null;
      if (entry && typeof entry === "object") {
        readmeText = typeof entry.readmeText === "string" ? entry.readmeText : null;
        languages = entry.languages && typeof entry.languages === "object" ? entry.languages : {};
      }
    } else {
      throw new Error("Fixture missing repo or repos array.");
    }
  } else {
    const token = resolveAuthToken(options);
    const fetchImpl = createNodeFetch(options.fetchImpl);
    if (typeof fetchImpl !== "function") {
      throw new GitHubApi.GitHubApiError({
        code: "NETWORK",
        status: null,
        message: "Fetch API unavailable in this Node runtime.",
      });
    }
    const headers = { Accept: "application/vnd.github+json" };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const repoUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;
    let res;
    try {
      res = await fetchImpl(repoUrl, { headers });
    } catch {
      throw new GitHubApi.GitHubApiError({
        code: "NETWORK",
        status: null,
        message: "Unable to connect to GitHub API.",
      });
    }
    rateLimit = GitHubApi.extractRateLimit(res.headers);
    if (!res.ok) {
      if (res.status === 404) {
        throw new GitHubApi.GitHubApiError({
          code: "NOT_FOUND",
          status: 404,
          remaining: rateLimit.remaining,
          resetAt: rateLimit.resetAt,
          message: `Repository ${parsed.fullName} was not found on GitHub.`,
        });
      }
      if (res.status === 401) {
        throw new GitHubApi.GitHubApiError({
          code: "UNAUTHORIZED",
          status: 401,
          remaining: rateLimit.remaining,
          resetAt: rateLimit.resetAt,
          message: "GitHub token is invalid or expired.",
        });
      }
      if (res.status === 429 || (res.status === 403 && rateLimit.remaining === 0)) {
        throw new GitHubApi.GitHubApiError({
          code: "RATE_LIMIT",
          status: res.status,
          remaining: rateLimit.remaining ?? 0,
          resetAt: rateLimit.resetAt,
          message: "GitHub API rate limit exceeded.",
        });
      }
      throw new GitHubApi.GitHubApiError({
        code: "HTTP_ERROR",
        status: res.status,
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
        message: `GitHub API returned HTTP ${res.status} for ${parsed.fullName}.`,
      });
    }
    repoData = await res.json();
    const enrichment = await GitHubApi.fetchRepoEnrichment(parsed.owner, parsed.repo, {
      token,
      fetchImpl,
    });
    readmeText = enrichment.readmeText;
    languages = enrichment.languages || {};
    if (enrichment.rateLimit) {
      rateLimit = enrichment.rateLimit;
    }
  }

  const analyzed = Analyzer.analyzeRepoCapabilities(repoData, readmeText, {
    nowMs,
    languages,
  });

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    fullName: parsed.fullName,
    analyzed,
    languages,
    readmeText,
    rateLimit,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

function intersectOrdered(lists) {
  if (!lists.length) return [];
  const base = lists[0];
  return base.filter((item) =>
    lists.slice(1).every((list) => list.includes(item))
  );
}

async function compareProfiles(userInputs, options = {}) {
  if (!Array.isArray(userInputs) || userInputs.length < 2 || userInputs.length > 4) {
    throw new GitHubApi.GitHubApiError({
      code: "INVALID_INPUT",
      status: null,
      message: "Compare requires between 2 and 4 GitHub usernames or URLs.",
    });
  }

  const fixtures = Array.isArray(options.fixtures) ? options.fixtures : [];
  const profiles = [];
  for (let i = 0; i < userInputs.length; i += 1) {
    const perUserOpts = Object.assign({}, options, {
      fixture: fixtures[i] || undefined,
    });
    const result = await analyzeProfile(userInputs[i], perUserOpts);
    profiles.push(result);
  }

  const sharedDomains = intersectOrdered(
    profiles.map((p) => p.summary.primaryDomains.map((d) => d.domain))
  );
  const sharedLanguages = intersectOrdered(
    profiles.map((p) => p.summary.topLanguages.map((l) => l.language))
  );
  const sharedTechStack = intersectOrdered(
    profiles.map((p) => p.summary.topTechStack.map((t) => t.name))
  );

  return {
    profiles,
    sharedDomains,
    sharedLanguages,
    sharedTechStack,
    generatedAt: new Date(
      typeof options.nowMs === "number" ? options.nowMs : Date.now()
    ).toISOString(),
  };
}

function isRepoTarget(targetInput) {
  const parsedRepo = parseRepoTarget(targetInput);
  return parsedRepo.ok;
}

async function exportArch(targetInput, options = {}) {
  const format = options.format || "svg";
  if (format !== "svg" && format !== "archify-json") {
    throw new Error(`Unsupported arch format "${format}". Expected "svg" or "archify-json".`);
  }

  if (isRepoTarget(targetInput)) {
    const repoResult = await inspectRepo(targetInput, options);
    const content =
      format === "archify-json"
        ? JSON.stringify(
            ArchMap.buildRepoArchifySpec(repoResult.analyzed, {
              enrichment: { languages: repoResult.languages },
            }),
            null,
            2
          ) + "\n"
        : Formatters.renderRepoArchSvg(repoResult.analyzed, repoResult.languages);
    return {
      kind: "repo",
      target: repoResult.fullName,
      format,
      content,
      rateLimit: repoResult.rateLimit,
    };
  }

  const profileResult = await analyzeProfile(targetInput, options);
  const content =
    format === "archify-json"
      ? JSON.stringify(
          Formatters.buildProfileArchifySpec(profileResult.profile, profileResult.repos),
          null,
          2
        ) + "\n"
      : Formatters.renderProfileArchSvg(profileResult.profile, profileResult.repos);
  return {
    kind: "profile",
    target: profileResult.username,
    format,
    content,
    rateLimit: profileResult.rateLimit,
  };
}

module.exports = {
  PACKAGE_VERSION,
  resolveAuthToken,
  createNodeFetch,
  parseRepoTarget,
  analyzeProfile,
  matchRepos,
  inspectRepo,
  compareProfiles,
  exportArch,
  Formatters,
  Sanitize,
  Analyzer,
  GitHubApi,
  ArchMap,
  LangIcons,
};

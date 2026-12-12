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
const DeepAnalysis = require("./deep-analysis.js");
const Discovery = require("./discovery.js");
const HtmlBoard = require("./html-board.js");

const PACKAGE_VERSION = "1.4.0";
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

async function githubGetJson(url, { token = "", fetchImpl, allowNotFound = false, allowConflict = false } = {}) {
  const effectiveFetch = createNodeFetch(fetchImpl);
  if (typeof effectiveFetch !== "function") {
    throw new GitHubApi.GitHubApiError({
      code: "NETWORK",
      status: null,
      message: "Fetch API unavailable in this Node runtime.",
    });
  }
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await effectiveFetch(url, { headers });
  } catch {
    throw new GitHubApi.GitHubApiError({
      code: "NETWORK",
      status: null,
      message: "Unable to connect to GitHub API.",
    });
  }

  const rateLimit = GitHubApi.extractRateLimit(res.headers);
  if (res.status === 404 && allowNotFound) {
    return { notFound: true, empty: false, data: null, rateLimit };
  }
  if (res.status === 409 && allowConflict) {
    return { notFound: false, empty: true, data: null, rateLimit };
  }
  if (!res.ok) {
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
    if (res.status === 404) {
      throw new GitHubApi.GitHubApiError({
        code: "NOT_FOUND",
        status: 404,
        remaining: rateLimit.remaining,
        resetAt: rateLimit.resetAt,
        message: "Requested GitHub resource was not found.",
      });
    }
    throw new GitHubApi.GitHubApiError({
      code: "HTTP_ERROR",
      status: res.status,
      remaining: rateLimit.remaining,
      resetAt: rateLimit.resetAt,
      message: `GitHub API returned HTTP ${res.status}.`,
    });
  }

  const data = await res.json().catch(() => null);
  return { notFound: false, empty: false, data, rateLimit };
}

function getFixtureAuditEntry(fx, owner, repoName) {
  if (!fx || typeof fx !== "object") return null;
  if (fx.audit && typeof fx.audit === "object" && !Array.isArray(fx.audit)) {
    return fx.audit;
  }
  if (fx.audits && typeof fx.audits === "object") {
    return (
      fx.audits[`${owner}/${repoName}`] ||
      fx.audits[repoName] ||
      null
    );
  }
  return null;
}

async function fetchDeepRepoData(owner, repoName, defaultBranch, options = {}) {
  if (options.fixture) {
    const fx = loadFixture(options.fixture);
    const entry = getFixtureAuditEntry(fx, owner, repoName) || {};
    const treeObj = entry.tree;
    const treeItems = Array.isArray(treeObj)
      ? treeObj
      : treeObj && Array.isArray(treeObj.tree)
      ? treeObj.tree
      : [];
    return {
      treeItems,
      treeTruncated: Boolean(treeObj && treeObj.truncated),
      commits: Array.isArray(entry.commits) ? entry.commits : [],
      contributors: Array.isArray(entry.contributors) ? entry.contributors : [],
      issues: Array.isArray(entry.issues) ? entry.issues : [],
      releases: Array.isArray(entry.releases) ? entry.releases : [],
      rateLimit: null,
    };
  }

  const token = resolveAuthToken(options);
  const fetchImpl = options.fetchImpl;
  const encOwner = encodeURIComponent(owner);
  const encRepo = encodeURIComponent(repoName);
  const encBranch = encodeURIComponent(defaultBranch || "main");
  const base = `https://api.github.com/repos/${encOwner}/${encRepo}`;

  const [treeRes, commitsRes, contribRes, issuesRes, releasesRes] = await Promise.allSettled([
    githubGetJson(`${base}/git/trees/${encBranch}?recursive=1`, {
      token,
      fetchImpl,
      allowNotFound: true,
      allowConflict: true,
    }),
    githubGetJson(`${base}/commits?per_page=20`, {
      token,
      fetchImpl,
      allowNotFound: true,
      allowConflict: true,
    }),
    githubGetJson(`${base}/contributors?per_page=10&anon=0`, {
      token,
      fetchImpl,
      allowNotFound: true,
      allowConflict: true,
    }),
    githubGetJson(`${base}/issues?state=open&per_page=30`, {
      token,
      fetchImpl,
      allowNotFound: true,
    }),
    githubGetJson(`${base}/releases?per_page=5`, {
      token,
      fetchImpl,
      allowNotFound: true,
    }),
  ]);

  const settled = [treeRes, commitsRes, contribRes, issuesRes, releasesRes];
  for (const s of settled) {
    if (
      s.status === "rejected" &&
      s.reason &&
      (s.reason.code === "UNAUTHORIZED" || s.reason.code === "RATE_LIMIT")
    ) {
      throw s.reason;
    }
  }

  const okVal = (res) => (res.status === "fulfilled" ? res.value : null);
  const treeVal = okVal(treeRes);
  const treeData = treeVal && treeVal.data && typeof treeVal.data === "object" ? treeVal.data : {};
  const commitsVal = okVal(commitsRes);
  const contribVal = okVal(contribRes);
  const issuesVal = okVal(issuesRes);
  const releasesVal = okVal(releasesRes);

  const latestRateLimit =
    [releasesVal, issuesVal, contribVal, commitsVal, treeVal]
      .find((v) => v && v.rateLimit && v.rateLimit.limit != null)?.rateLimit || null;

  return {
    treeItems: Array.isArray(treeData.tree) ? treeData.tree : [],
    treeTruncated: Boolean(treeData.truncated),
    commits: commitsVal && Array.isArray(commitsVal.data) ? commitsVal.data : [],
    contributors: contribVal && Array.isArray(contribVal.data) ? contribVal.data : [],
    issues: issuesVal && Array.isArray(issuesVal.data) ? issuesVal.data : [],
    releases: releasesVal && Array.isArray(releasesVal.data) ? releasesVal.data : [],
    rateLimit: latestRateLimit,
  };
}

async function probeTreeAndReleases(owner, repoName, defaultBranch, { fx = null, token = "", fetchImpl } = {}) {
  if (fx) {
    const entry = getFixtureAuditEntry(fx, owner, repoName) || {};
    const treeObj = entry.tree;
    const treeItems = Array.isArray(treeObj)
      ? treeObj
      : treeObj && Array.isArray(treeObj.tree)
      ? treeObj.tree
      : [];
    return {
      treeItems,
      treeTruncated: Boolean(treeObj && treeObj.truncated),
      releases: Array.isArray(entry.releases) ? entry.releases : [],
      rateLimit: null,
    };
  }

  const encOwner = encodeURIComponent(owner);
  const encRepo = encodeURIComponent(repoName);
  const encBranch = encodeURIComponent(defaultBranch || "main");
  const baseApi = `https://api.github.com/repos/${encOwner}/${encRepo}`;
  const [treeRes, relRes] = await Promise.allSettled([
    githubGetJson(`${baseApi}/git/trees/${encBranch}?recursive=1`, {
      token,
      fetchImpl,
      allowNotFound: true,
      allowConflict: true,
    }),
    githubGetJson(`${baseApi}/releases?per_page=3`, {
      token,
      fetchImpl,
      allowNotFound: true,
    }),
  ]);
  for (const s of [treeRes, relRes]) {
    if (
      s.status === "rejected" &&
      s.reason &&
      (s.reason.code === "UNAUTHORIZED" || s.reason.code === "RATE_LIMIT")
    ) {
      throw s.reason;
    }
  }
  const tVal = treeRes.status === "fulfilled" ? treeRes.value : null;
  const rVal = relRes.status === "fulfilled" ? relRes.value : null;
  const tData = tVal && tVal.data && typeof tVal.data === "object" ? tVal.data : {};
  return {
    treeItems: Array.isArray(tData.tree) ? tData.tree : [],
    treeTruncated: Boolean(tData.truncated),
    releases: rVal && Array.isArray(rVal.data) ? rVal.data : [],
    rateLimit: (rVal && rVal.rateLimit) || (tVal && tVal.rateLimit) || null,
  };
}

async function findOpportunities(userInput, options = {}) {
  const analysis = await analyzeProfile(userInput, options);
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const limit =
    Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 12;
  const probeCount =
    Number.isInteger(options.probe) && options.probe > 0 ? options.probe : 0;

  const base = DeepAnalysis.findOpportunities(analysis.profile, analysis.repos, {
    nowMs,
    category: options.category || "all",
  });

  let rateLimit = analysis.rateLimit;
  const items = base.opportunities.slice();

  if (probeCount > 0 && items.length > 0) {
    const token = options.fixture ? "" : resolveAuthToken(options);
    const fx = options.fixture ? loadFixture(options.fixture) : null;
    const toProbe = Math.min(probeCount, items.length);

    for (let i = 0; i < toProbe; i += 1) {
      const target = items[i];
      const probed = await probeTreeAndReleases(
        analysis.username,
        target.name,
        target.default_branch,
        { fx, token, fetchImpl: options.fetchImpl }
      );
      if (probed.rateLimit) rateLimit = probed.rateLimit;
      items[i] = DeepAnalysis.applyProbeToOpportunity(target, probed);
    }

    items.sort(
      (a, b) =>
        b.opportunityScore - a.opportunityScore ||
        b.stars - a.stars ||
        b.size - a.size ||
        a.name.localeCompare(b.name)
    );
  }

  return {
    username: analysis.username,
    totalEvaluated: base.totalEvaluated,
    matchedCount: items.length,
    category: base.category,
    probeCount: Math.min(probeCount, items.length),
    bucketCounts: base.bucketCounts,
    opportunities: items.slice(0, limit),
    summaryInsights: base.summaryInsights,
    truncated: analysis.truncated,
    rateLimit,
    generatedAt: analysis.generatedAt,
  };
}

async function runRepoSearch(queryMeta, options = {}) {
  if (options.fixture) {
    const fx = loadFixture(options.fixture);
    const rawItems = Array.isArray(fx.items)
      ? fx.items
      : Array.isArray(fx.repos)
      ? fx.repos
      : [];
    return {
      items: rawItems,
      totalCount: Number(fx.total_count) || rawItems.length,
      rateLimit: { limit: null, remaining: null, resetAt: null, resetIso: null },
      fx,
      token: "",
    };
  }

  const token = resolveAuthToken(options);
  const perPage = 30;
  const searchUrl = (meta) =>
    `https://api.github.com/search/repositories?q=${encodeURIComponent(meta.githubQuery)}&sort=${encodeURIComponent(meta.githubSort)}&order=desc&per_page=${perPage}`;

  let res = await githubGetJson(searchUrl(queryMeta), {
    token,
    fetchImpl: options.fetchImpl,
  });
  let rawItems = res.data && Array.isArray(res.data.items) ? res.data.items : [];

  if (queryMeta.mode === "rising" && rawItems.length < 3) {
    const fallbackMeta = Discovery.buildRepoSearchQuery({
      ...options,
      topic: queryMeta.topic,
      skipCreatedCutoff: true,
    });
    const fbRes = await githubGetJson(searchUrl(fallbackMeta), {
      token,
      fetchImpl: options.fetchImpl,
    });
    const fbItems = fbRes.data && Array.isArray(fbRes.data.items) ? fbRes.data.items : [];
    if (fbItems.length > rawItems.length) {
      res = fbRes;
      rawItems = fbItems;
    }
  }

  return {
    items: rawItems,
    totalCount: Number(res.data && res.data.total_count) || rawItems.length,
    rateLimit: res.rateLimit,
    fx: null,
    token,
  };
}

async function discoverRepos(topicInput, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;
  const probeCount = Number.isInteger(options.probe) && options.probe > 0 ? options.probe : 0;

  const queryMeta = Discovery.buildRepoSearchQuery({
    topic: topicInput,
    lang: options.lang || options.language,
    mode: options.mode || "rising",
    days: options.days,
    minStars: options.minStars,
    maxStars: options.maxStars,
    nowMs,
  });

  const search = await runRepoSearch(queryMeta, options);
  const ranked = Discovery.rankDiscoveredRepos(search.items, queryMeta, { nowMs, limit });
  let rateLimit = search.rateLimit;

  if (probeCount > 0 && ranked.items.length > 0) {
    const toProbe = Math.min(probeCount, ranked.items.length);
    for (let i = 0; i < toProbe; i += 1) {
      const target = ranked.items[i];
      const probed = await probeTreeAndReleases(
        target.owner,
        target.name,
        target.default_branch,
        { fx: search.fx, token: search.token, fetchImpl: options.fetchImpl }
      );
      if (probed.rateLimit) rateLimit = probed.rateLimit;
      const treeSignals = DeepAnalysis.inspectTreeSignals(probed.treeItems, probed.treeTruncated);
      ranked.items[i] = {
        ...target,
        probed: true,
        probeSignals: {
          hasCi: treeSignals.hasCi,
          hasTests: treeSignals.hasTests,
          packagingFiles: treeSignals.packagingFiles,
          releaseCount: probed.releases.length,
          riskyFileCount: treeSignals.riskyFiles.length,
          totalFiles: treeSignals.totalFiles,
        },
      };
    }
    ranked.topPicks = ranked.items.slice(0, 3);
  }

  return {
    ...ranked,
    totalCatalogMatches: search.totalCount,
    probeCount: Math.min(probeCount, ranked.items.length),
    rateLimit,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

async function discoverBuilders(topicInput, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 10;

  const queryMeta = Discovery.buildRepoSearchQuery({
    topic: topicInput,
    lang: options.lang || options.language,
    mode: options.mode || "rising",
    days: options.days,
    skipCreatedCutoff: options.mode ? false : true,
    nowMs,
  });

  const search = await runRepoSearch(queryMeta, options);
  const aggregated = Discovery.aggregateBuildersFromRepos(search.items, queryMeta, {
    nowMs,
    limit,
    includeOrgs: Boolean(options.includeOrgs),
  });

  return {
    ...aggregated,
    rateLimit: search.rateLimit,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

async function auditRepo(repoInput, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const baseResult = await inspectRepo(repoInput, options);
  const deep = await fetchDeepRepoData(
    baseResult.owner,
    baseResult.repo,
    baseResult.analyzed.default_branch || "main",
    options
  );
  const audit = DeepAnalysis.buildRepoAudit(
    baseResult.analyzed,
    baseResult.analyzed,
    {
      ...deep,
      readmeText: baseResult.readmeText || "",
    },
    { nowMs }
  );

  return {
    owner: baseResult.owner,
    repo: baseResult.repo,
    fullName: baseResult.fullName,
    analyzed: baseResult.analyzed,
    languages: baseResult.languages,
    readmeText: baseResult.readmeText,
    audit,
    rateLimit: deep.rateLimit || baseResult.rateLimit,
    generatedAt: baseResult.generatedAt,
  };
}

async function analyzeEcosystem(userInput, options = {}) {
  const analysis = await analyzeProfile(userInput, options);
  const ecosystem = DeepAnalysis.analyzeEcosystem(analysis.profile, analysis.repos);
  return {
    username: analysis.username,
    profile: analysis.profile,
    summary: analysis.summary,
    ecosystem,
    truncated: analysis.truncated,
    rateLimit: analysis.rateLimit,
    generatedAt: analysis.generatedAt,
  };
}

function detectBriefType(targetInput, options = {}) {
  const explicit = options.type && options.type !== "auto" ? String(options.type).toLowerCase() : null;
  if (explicit === "repo" || explicit === "profile" || explicit === "topic") {
    return explicit;
  }
  if (parseRepoTarget(targetInput).ok) {
    return "repo";
  }
  const clean = String(targetInput || "").trim();
  const lower = clean.toLowerCase();
  if (
    Object.prototype.hasOwnProperty.call(Discovery.DOMAIN_PRESETS, lower) ||
    Boolean(options.lang || options.language || options.mode) ||
    /\s/.test(clean) ||
    !Sanitize.parseGithubInput(clean).ok
  ) {
    return "topic";
  }
  return "profile";
}

const BROAD_PEER_TOPICS = new Set([
  "android",
  "ios",
  "linux",
  "windows",
  "macos",
  "web",
  "mobile",
  "ai",
  "cli",
  "app",
  "tool",
  "tools",
  "js",
  "ts",
  "py",
  "cpp",
  "java",
  "rust",
  "go",
  "html",
  "css",
  "nodejs",
  "python",
  "typescript",
  "javascript",
  "browser",
  "framework",
  "sdk",
]);

function domainFallbackQuery(domain) {
  const dom = String(domain || "");
  if (/Security/i.test(dom)) return "security";
  if (/AI/i.test(dom)) return "ai";
  if (/Web/i.test(dom)) return "web";
  if (/Mobile/i.test(dom)) return "mobile";
  if (/CLI/i.test(dom)) return "cli";
  if (/Game/i.test(dom)) return "game";
  if (/Data/i.test(dom)) return "data";
  if (/Automation/i.test(dom)) return "automation";
  return "software";
}

function pickPeerQueryFromRepo(analyzed) {
  const topics = Array.isArray(analyzed.topics) ? analyzed.topics : [];
  const nicheTopics = topics.filter(
    (t) => t && !BROAD_PEER_TOPICS.has(String(t).toLowerCase())
  );
  const compoundFirst = nicheTopics.find((t) => /[-_]/.test(t));
  const specific = compoundFirst || nicheTopics[0];
  const broaderTopic = topics.find((t) => t && String(t).toLowerCase() !== String(specific || "").toLowerCase());
  const domFallback = domainFallbackQuery(analyzed.domain);

  return {
    primaryQuery: specific || broaderTopic || domFallback,
    fallbackQuery: broaderTopic && broaderTopic !== specific ? broaderTopic : domFallback,
  };
}

async function buildBrief(targetInput, options = {}) {
  const nowMs =
    typeof options.nowMs === "number" && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const briefType = detectBriefType(targetInput, options);

  if (briefType === "repo") {
    const repoAudit = await auditRepo(targetInput, options);
    const { analyzed, audit, fullName } = repoAudit;
    let peers = [];
    let rateLimit = repoAudit.rateLimit;

    if (!options.noPeers) {
      const fx = options.fixture ? loadFixture(options.fixture) : null;
      if (!fx || Array.isArray(fx.items)) {
        try {
          const { primaryQuery, fallbackQuery } = pickPeerQueryFromRepo(analyzed);
          const peerSearchOpts = {
            token: options.token,
            noGhAuth: options.noGhAuth,
            fetchImpl: options.fetchImpl,
            fixture: fx && Array.isArray(fx.items) ? options.fixture : undefined,
            mode: "rising",
            days: options.days || 90,
            limit: 5,
            nowMs,
          };
          const primaryRes = await discoverRepos(primaryQuery, peerSearchOpts);
          const seen = new Set([fullName.toLowerCase()]);
          for (const item of primaryRes.items || []) {
            const key = String(item.full_name || "").toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              peers.push(item);
            }
          }
          if (primaryRes.rateLimit) rateLimit = primaryRes.rateLimit;

          if (!fx && peers.length < 2 && fallbackQuery && fallbackQuery !== primaryQuery) {
            const fallbackRes = await discoverRepos(fallbackQuery, peerSearchOpts);
            for (const item of fallbackRes.items || []) {
              const key = String(item.full_name || "").toLowerCase();
              if (!seen.has(key)) {
                seen.add(key);
                peers.push(item);
              }
            }
            if (fallbackRes.rateLimit) rateLimit = fallbackRes.rateLimit;
          }
          peers = peers.slice(0, 3);
        } catch {
          peers = [];
        }
      }
    }

    const peerComparison = Discovery.compareTargetWithPeers(repoAudit, peers, { nowMs });
    const topIssue = audit.pulse.topIssues && audit.pulse.topIssues[0];
    const topAct = audit.upgradeActions && audit.upgradeActions[0];
    const verdict = `${fullName} scores ${audit.healthScore}/100 (Grade ${audit.grade}) with ${analyzed.stargazers_count || 0}★ — ${topAct ? `[${topAct.priority}] ${topAct.title}` : "production-grade across all 5 engineering pillars"}.`;
    const highlights = [
      {
        label: "Health & Tests",
        text: `CI=${audit.tree.hasCi ? "yes" : "missing"}, Tests=${audit.tree.hasTests ? `${audit.tree.testFileCount} file(s)` : "missing"}, Risky files=${audit.tree.riskyFiles.length}.`,
      },
      {
        label: peerComparison.peerCount > 0 ? "Competitive Edge" : "Momentum & Pulse",
        text:
          peerComparison.peerCount > 0
            ? peerComparison.summary.bottomLine
            : `${audit.commits.commitsLast90d} recent commits, Bus factor=${audit.commits.busFactorRisk}, Open issues=${audit.pulse.openIssueCount}, PRs=${audit.pulse.openPrCount}.`,
      },
      {
        label: topAct ? "Priority Upgrade" : "Top Open Task",
        text: topAct
          ? `[${topAct.priority}] ${topAct.title} (${topAct.effort})`
          : topIssue
          ? `Issue #${topIssue.number}: ${topIssue.title}`
          : "All baseline checks passed; ready for feature PRs or reuse.",
      },
    ];

    return {
      briefType: "repo",
      target: fullName,
      verdict,
      highlights,
      repoAudit,
      peers,
      peerComparison,
      rateLimit,
      generatedAt: repoAudit.generatedAt,
    };
  }

  if (briefType === "profile") {
    const profileData = await analyzeProfile(targetInput, options);
    const baseOps = DeepAnalysis.findOpportunities(profileData.profile, profileData.repos, {
      nowMs,
      category: options.category || "all",
    });
    const probeCount = Number.isInteger(options.probe) && options.probe > 0 ? options.probe : 0;
    const opsItems = baseOps.opportunities.slice();
    let rateLimit = profileData.rateLimit;

    if (probeCount > 0 && opsItems.length > 0) {
      const fx = options.fixture ? loadFixture(options.fixture) : null;
      const token = options.fixture ? "" : resolveAuthToken(options);
      const toProbe = Math.min(probeCount, opsItems.length);
      for (let i = 0; i < toProbe; i += 1) {
        const probed = await probeTreeAndReleases(
          profileData.username,
          opsItems[i].name,
          opsItems[i].default_branch,
          { fx, token, fetchImpl: options.fetchImpl }
        );
        if (probed.rateLimit) rateLimit = probed.rateLimit;
        opsItems[i] = DeepAnalysis.applyProbeToOpportunity(opsItems[i], probed);
      }
      opsItems.sort((a, b) => b.opportunityScore - a.opportunityScore || b.stars - a.stars);
    }

    const ecosystem = DeepAnalysis.analyzeEcosystem(profileData.profile, profileData.repos);
    const opportunities = {
      ...baseOps,
      matchedCount: opsItems.length,
      probeCount: Math.min(probeCount, opsItems.length),
      opportunities: opsItems.slice(0, options.limit || 9),
    };
    const s = profileData.summary;
    const origPct = s.stats.totalRepos > 0 ? Math.round((s.stats.originalRepos / s.stats.totalRepos) * 100) : 0;
    const topOp = opportunities.opportunities[0];
    const verdict = `@${s.username} — ${s.archetype} (${s.stats.originalRepos}/${s.stats.totalRepos} original = ${origPct}%, ${s.stats.activeRepos90d} active 90d, ${s.stats.totalStars}★).`;
    const highlights = [
      {
        label: "Core Strengths",
        text: `${s.primaryDomains.slice(0, 2).map((d) => `${d.domain} (${d.count})`).join(", ") || "Multi-domain"} · Top tech: ${s.topTechStack.slice(0, 3).map((t) => t.name).join(", ") || "-"}.`,
      },
      {
        label: "Best Upgrade Target",
        text: topOp
          ? `${topOp.name} (${topOp.opportunityScore}/100, ${topOp.primaryBucket}) -> ${topOp.recommendedActions[0] || "-"}.`
          : "All repositories cleanly packaged.",
      },
      {
        label: "Ecosystem Signal",
        text: (ecosystem.portfolioGaps && ecosystem.portfolioGaps[0]) || (ecosystem.synergies && ecosystem.synergies[0]) || `${ecosystem.clusters.length} project cluster(s) identified.`,
      },
    ];

    return {
      briefType: "profile",
      target: s.username,
      verdict,
      highlights,
      profileData,
      opportunities,
      ecosystem,
      rateLimit,
      generatedAt: profileData.generatedAt,
    };
  }

  // briefType === "topic": execute 1 search call and feed both discovery & builder aggregation
  const limit = Number.isInteger(options.limit) && options.limit > 0 ? options.limit : 9;
  const probeCount = Number.isInteger(options.probe) && options.probe > 0 ? options.probe : 0;
  const queryMeta = Discovery.buildRepoSearchQuery({
    topic: targetInput,
    lang: options.lang || options.language,
    mode: options.mode || "rising",
    days: options.days || 90,
    minStars: options.minStars,
    maxStars: options.maxStars,
    nowMs,
  });
  const search = await runRepoSearch(queryMeta, options);
  const discovery = Discovery.rankDiscoveredRepos(search.items, queryMeta, { nowMs, limit });
  let rateLimit = search.rateLimit;

  if (probeCount > 0 && discovery.items.length > 0) {
    const toProbe = Math.min(probeCount, discovery.items.length);
    for (let i = 0; i < toProbe; i += 1) {
      const target = discovery.items[i];
      const probed = await probeTreeAndReleases(
        target.owner,
        target.name,
        target.default_branch,
        { fx: search.fx, token: search.token, fetchImpl: options.fetchImpl }
      );
      if (probed.rateLimit) rateLimit = probed.rateLimit;
      const sig = DeepAnalysis.inspectTreeSignals(probed.treeItems, probed.treeTruncated);
      discovery.items[i] = {
        ...target,
        probed: true,
        probeSignals: {
          hasCi: sig.hasCi,
          hasTests: sig.hasTests,
          packagingFiles: sig.packagingFiles,
          releaseCount: probed.releases.length,
          riskyFileCount: sig.riskyFiles.length,
          totalFiles: sig.totalFiles,
        },
      };
    }
    discovery.topPicks = discovery.items.slice(0, 3);
  }

  const builders = Discovery.aggregateBuildersFromRepos(search.items, queryMeta, {
    nowMs,
    limit: 6,
    includeOrgs: Boolean(options.includeOrgs),
  });

  const topRepo = discovery.items[0];
  const topDev = builders.builders[0];
  const highlights = [
    {
      label: "#1 Momentum Pick",
      text: topRepo
        ? `${topRepo.full_name} (${topRepo.stars}★, ${topRepo.starsPerDay}★/day, ${topRepo.language})`
        : "No repository matched current filter.",
    },
    {
      label: "Top Active Builder",
      text: topDev
        ? `@${topDev.login} (${topDev.totalStars}★ across ${topDev.matchingRepoCount} match(es), ${topDev.bestVelocity}★/day)`
        : "Mostly organization-owned projects in this slice.",
    },
    {
      label: "Recommended Next Play",
      text: topRepo ? topRepo.nextPlay : "Broaden topic or increase --days window.",
    },
  ];

  return {
    briefType: "topic",
    target: queryMeta.presetLabel || targetInput,
    verdict: discovery.verdict,
    highlights,
    discovery,
    builders,
    rateLimit,
    generatedAt: new Date(nowMs).toISOString(),
  };
}

module.exports = {
  PACKAGE_VERSION,
  resolveAuthToken,
  createNodeFetch,
  parseRepoTarget,
  detectBriefType,
  analyzeProfile,
  matchRepos,
  inspectRepo,
  compareProfiles,
  exportArch,
  findOpportunities,
  auditRepo,
  analyzeEcosystem,
  discoverRepos,
  discoverBuilders,
  buildBrief,
  Formatters,
  DeepAnalysis,
  Discovery,
  HtmlBoard,
  Sanitize,
  Analyzer,
  GitHubApi,
  ArchMap,
  LangIcons,
};

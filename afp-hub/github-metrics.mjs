const API = 'https://api.github.com/repos/Mclement197/hsg-battle-arena';
const FRESH_MS = 10 * 60_000;
const STALE_MS = 24 * 60 * 60_000;
const MAX_BYTES = 64 * 1024;

class UpstreamError extends Error {
  constructor(reason, retryAt = 0) { super(reason); this.reason = reason; this.retryAt = retryAt; }
}

async function readJSON(response) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    throw new UpstreamError('unavailable');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new UpstreamError('unavailable');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// With one item per page, GitHub's last-page number is the exact count.
export function pageCount(body, link, requestURL, repositoryId) {
  if (!Array.isArray(body) || body.length > 1) throw new UpstreamError('unavailable');
  if (!link) return body.length;
  const last = link.split(',').find(part => /;\s*rel="last"/.test(part));
  if (!last || body.length !== 1) throw new UpstreamError('unavailable');
  const match = last.match(/^\s*<([^>]+)>;\s*rel="last"\s*$/);
  if (!match) throw new UpstreamError('unavailable');
  const url = new URL(match[1]);
  const expected = new URL(requestURL);
  const page = url.searchParams.get('page');
  const canonicalPath = '/repositories/' + repositoryId + expected.pathname.slice(new URL(API).pathname.length);
  if (url.origin !== expected.origin || (url.pathname !== expected.pathname && (!Number.isSafeInteger(repositoryId) || url.pathname !== canonicalPath)) ||
      [...expected.searchParams].some(([key, value]) => url.searchParams.get(key) !== value) ||
      url.searchParams.get('per_page') !== '1' || !/^[1-9]\d*$/.test(page ?? '') ||
      !Number.isSafeInteger(Number(page))) throw new UpstreamError('unavailable');
  return Number(page);
}

export function normalizeLanguages(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(body))) throw new UpstreamError('unavailable');
  const entries = Object.entries(body);
  if (entries.length > 100) throw new UpstreamError('unavailable');
  let totalBytes = 0;
  const items = [];
  for (const [name, bytes] of entries) {
    if (!name.trim() || name.length > 128 || /[\x00-\x1f\x7f]/.test(name) ||
        !Number.isSafeInteger(bytes) || bytes < 0) throw new UpstreamError('unavailable');
    totalBytes += bytes;
    if (!Number.isSafeInteger(totalBytes)) throw new UpstreamError('unavailable');
    if (bytes > 0) items.push({ name, bytes });
  }
  items.sort((a, b) => b.bytes - a.bytes || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { items, totalBytes };
}

export function createGitHubMetrics({ fetchImpl = fetch, now = Date.now } = {}) {
  let cached;
  let cachedLanguages;
  let inFlight;
  let retryAt = 0;
  let reason = 'unavailable';
  let languageReason = 'unavailable';

  async function refresh() {
    const signal = AbortSignal.timeout(4000);
    let countsRefreshed = false;
    async function api(path = '', emptyOK = false) {
      const response = await fetchImpl(API + path, {
        signal, redirect: 'error', credentials: 'omit',
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'AFP-project-hub' },
      });
      if (response.status === 404) {
        await response.body?.cancel();
        throw new UpstreamError('not-found');
      }
      if (response.status === 429 || (response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')))) {
        const retry = response.headers.get('retry-after');
        const delay = retry && /^\d+$/.test(retry) ? now() + Number(retry) * 1000 : Date.parse(retry ?? '');
        const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
        await response.body?.cancel();
        throw new UpstreamError('rate-limited', Math.min(now() + STALE_MS, Math.max(now() + FRESH_MS, delay || 0, reset || 0)));
      }
      if (emptyOK && response.status === 204) return { body: [], link: null };
      const body = await readJSON(response);
      if (emptyOK && response.status === 409 && body?.message === 'Git Repository is empty.') return { body: [], link: null };
      if (!response.ok) throw new UpstreamError('unavailable');
      return { body, link: response.headers.get('link') };
    }
    try {
      const { body: repo } = await api();
      if (repo.private !== false || repo.full_name?.toLowerCase() !== 'mclement197/hsg-battle-arena') throw new UpstreamError('not-found');
      if (!Number.isSafeInteger(repo.id) || repo.id <= 0) throw new UpstreamError('unavailable');
      if (typeof repo.default_branch !== 'string' || !repo.default_branch.length || repo.default_branch.length > 256 || /[\x00-\x1f]/.test(repo.default_branch)) throw new UpstreamError('unavailable');
      const commitsPath = '/commits?per_page=1&sha=' + encodeURIComponent(repo.default_branch);
      const contributorsPath = '/contributors?per_page=1&anon=1';
      // Sequential calls stop immediately on a rate limit; the shared deadline bounds the whole refresh.
      try {
        const commits = await api(commitsPath, true);
        const contributors = await api(contributorsPath, true);
        cached = {
          commits: pageCount(commits.body, commits.link, API + commitsPath, repo.id),
          contributors: pageCount(contributors.body, contributors.link, API + contributorsPath, repo.id),
          defaultBranch: repo.default_branch,
          fetchedAt: new Date(now()).toISOString(),
        };
        countsRefreshed = true;
        reason = null;
      } catch (error) {
        if (error.reason === 'not-found' || error.reason === 'rate-limited' || signal.aborted) throw error;
        reason = 'unavailable';
      }
      const languages = await api('/languages');
      cachedLanguages = { ...normalizeLanguages(languages.body), fetchedAt: new Date(now()).toISOString() };
      languageReason = null;
      retryAt = now() + FRESH_MS;
    } catch (error) {
      const failure = error instanceof UpstreamError ? error.reason : 'unavailable';
      languageReason = failure;
      if (!countsRefreshed) reason = failure;
      if (failure === 'not-found') {
        cached = cachedLanguages = undefined;
        reason = failure;
      }
      retryAt = error.retryAt || now() + FRESH_MS;
    }
  }

  return async function getMetrics() {
    if (now() >= retryAt) {
      if (!inFlight) inFlight = refresh().finally(() => { inFlight = undefined; });
      await inFlight;
    }
    const usable = cached && now() - Date.parse(cached.fetchedAt) <= STALE_MS;
    const languagesUsable = cachedLanguages && now() - Date.parse(cachedLanguages.fetchedAt) <= STALE_MS;
    return {
      repository: 'Mclement197/hsg-battle-arena',
      status: usable ? (reason || now() - Date.parse(cached.fetchedAt) > FRESH_MS ? 'stale' : 'fresh') : 'unavailable',
      ...(usable ? cached : { commits: null, contributors: null, defaultBranch: null, fetchedAt: null }),
      reason,
      retryAt: new Date(retryAt).toISOString(),
      languages: {
        status: languagesUsable ? (languageReason || now() - Date.parse(cachedLanguages.fetchedAt) > FRESH_MS ? 'stale' : 'fresh') : 'unavailable',
        ...(languagesUsable ? { ...cachedLanguages, items: cachedLanguages.items.map(item => ({ ...item })) } : { items: null, totalBytes: null, fetchedAt: null }),
        reason: languageReason,
      },
    };
  };
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

const LANGUAGE_COLORS = { JavaScript: '#f1e05a', HTML: '#e34c26', Python: '#3572A5', CSS: '#663399' };
function languageColor(name) {
  return Object.hasOwn(LANGUAGE_COLORS, name) ? LANGUAGE_COLORS[name] : '#8b949e';
}

function renderLanguages(languages) {
  const heading = '<div class="repo-language-heading"><span>Languages</span><span>GitHub · code bytes</span></div>';
  let content;
  if (!languages || languages.status === 'unavailable') {
    content = '<p class="repo-language-note">' + (languages?.reason === 'rate-limited' ? 'Language data unavailable (GitHub rate limit).' : 'Language data temporarily unavailable.') + '</p>';
  } else {
    let offset = 0;
    const rects = languages.items.map(({ name, bytes }) => {
      const rect = '<rect x="' + (offset / languages.totalBytes * 100) + '" y="0" width="' + (bytes / languages.totalBytes * 100) + '" height="8" fill="' + languageColor(name) + '"/>';
      offset += bytes;
      return rect;
    }).join('');
    const legend = languages.items.map(({ name, bytes }) => {
      const percent = bytes / languages.totalBytes * 100;
      const share = percent < 0.1 ? '&lt;0.1%' : percent.toFixed(1) + '%';
      return '<li><svg class="repo-language-swatch" viewBox="0 0 10 10" width="10" height="10" aria-hidden="true" focusable="false"><circle cx="5" cy="5" r="5" fill="' + languageColor(name) + '"/></svg><span class="repo-language-name">' + escapeHTML(name) + '</span><span class="repo-language-share">' + share + '</span></li>';
    }).join('');
    content = languages.totalBytes === 0 ? '<p class="repo-language-note">No language data.</p>' : '<svg class="repo-language-bar" viewBox="0 0 100 8" preserveAspectRatio="none" width="100%" height="8" aria-hidden="true" focusable="false">' + rects + '</svg><ul class="repo-language-list">' + legend + '</ul>';
    const date = escapeHTML(languages.fetchedAt);
    content += '<p class="repo-language-note">' + (languages.status === 'stale' ? 'Stale language data. Last fetched ' : 'Languages fetched ') + '<time datetime="' + date + '" title="' + date + '">' + (languages.status === 'stale' ? date.slice(0, 10) + ' ' : '') + date.slice(11, 16) + ' UTC</time></p>';
  }
  return '<div class="repo-languages">' + heading + content + '</div>';
}

export function renderMetrics(metrics) {
  if (metrics.status === 'unavailable') {
    const message = metrics.reason === 'rate-limited' ? 'GitHub rate limit. Try again later.' : metrics.reason === 'not-found' ? 'Repository private or unavailable.' : 'GitHub stats temporarily unavailable.';
    return '<p class="repo-unavailable">' + message + '</p>' + renderLanguages(metrics.languages);
  }
  const date = escapeHTML(metrics.fetchedAt);
  const branch = escapeHTML(metrics.defaultBranch);
  const time = date.slice(11, 16) + ' UTC';
  return '<div class="repo-counts"><span><strong>' + metrics.commits + '</strong><span>commits (' + branch + ')</span></span><span title="GitHub contributors, including anonymous contributors; GitHub may cache this count"><strong>' + metrics.contributors + '</strong><span>contributors</span></span></div>' + renderLanguages(metrics.languages) + '<p class="repo-updated">' + (metrics.status === 'stale' ? 'Stale data. Last fetched ' : 'Fetched ') + '<time datetime="' + date + '" title="' + date + '">' + (metrics.status === 'stale' ? date.slice(0, 10) + ' ' : '') + time + '</time></p>';
}

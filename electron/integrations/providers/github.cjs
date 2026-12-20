const tokenStore = require('../tokenStore.cjs');

const GITHUB_API = 'https://api.github.com';

const metadata = {
  id: 'github',
  name: 'GitHub',
  description: 'Search repositories, issues, pull requests, and code.',
  permissions: 'Read-only access to repositories and issues (repo, read:user).',
  authType: 'token',
  configured: true,
};

async function fetchWithTimeout(url, token, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'NEXUS-Desktop',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function connect({ token }) {
  if (!token || typeof token !== 'string' || !token.trim()) {
    return { ok: false, error: 'A GitHub Personal Access Token is required.' };
  }
  const cleanToken = token.trim();
  try {
    const res = await fetchWithTimeout(`${GITHUB_API}/user`, cleanToken, 6000);
    if (!res.ok) {
      return {
        ok: false,
        error: res.status === 401 ? 'Invalid or expired GitHub token.' : `GitHub error (${res.status}).`,
      };
    }
    const user = await res.json();
    tokenStore.setToken(metadata.id, {
      accessToken: cleanToken,
      account: user.login,
      connectedAt: Date.now(),
    });
    return { ok: true, account: user.login };
  } catch (err) {
    return { ok: false, error: err?.name === 'AbortError' ? 'GitHub request timed out.' : 'Failed to connect to GitHub.' };
  }
}

async function disconnect() {
  tokenStore.deleteToken(metadata.id);
  return { ok: true };
}

function getStatus() {
  const stored = tokenStore.getToken(metadata.id);
  return {
    ...metadata,
    connected: Boolean(stored?.accessToken),
    account: stored?.account || null,
  };
}

async function search(query, { timeoutMs = 6000 } = {}) {
  const stored = tokenStore.getToken(metadata.id);
  if (!stored?.accessToken) return [];

  const qLower = query.toLowerCase();
  const requests = [
    fetchWithTimeout(
      `${GITHUB_API}/user/repos?per_page=100&sort=updated&visibility=all&affiliation=owner,collaborator,organization_member`,
      stored.accessToken,
      timeoutMs
    ),
  ];
  if (query.trim()) {
    const issueQuery = stored.account ? `${query} involves:${stored.account}` : query;
    requests.push(
      fetchWithTimeout(`${GITHUB_API}/search/issues?q=${encodeURIComponent(issueQuery)}&per_page=5`, stored.accessToken, timeoutMs)
    );
  }
  const [repoRes, issueRes] = await Promise.allSettled(requests);

  const results = [];

  if (repoRes.status === 'fulfilled' && repoRes.value.ok) {
    const repos = await repoRes.value.json();
    for (const repo of Array.isArray(repos) ? repos : []) {
      if (qLower) {
        const hay = `${repo.full_name || ''} ${repo.description || ''}`.toLowerCase();
        if (!hay.includes(qLower)) continue;
      }
      results.push({
        provider: 'github',
        title: repo.full_name,
        description: repo.description || (repo.private ? 'Private repository' : 'GitHub repository'),
        url: repo.html_url,
        resultType: 'code',
        updatedAt: repo.updated_at || null,
        icon: 'github',
      });
      if (results.length >= 6) break;
    }
  }

  if (issueRes && issueRes.status === 'fulfilled' && issueRes.value.ok) {
    const data = await issueRes.value.json();
    for (const issue of data.items || []) {
      results.push({
        provider: 'github',
        title: issue.title,
        description: `${issue.pull_request ? 'Pull Request' : 'Issue'} #${issue.number} · ${issue.state}`,
        url: issue.html_url,
        resultType: 'code',
        updatedAt: issue.updated_at || null,
        icon: 'github',
      });
    }
  }

  return results;
}

module.exports = {
  metadata,
  connect,
  disconnect,
  getStatus,
  search,
};

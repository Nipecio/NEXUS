const crypto = require('node:crypto');
const tokenStore = require('../tokenStore.cjs');
const { REDIRECT_URI, startOAuthFlow } = require('../oauthServer.cjs');

const SLACK_ID = process.env.SLACK_ID || '12992517359648.12967850174932';
const SLACK_SECRET = process.env.SLACK_SECRET || '';

const metadata = {
  id: 'slack',
  name: 'Slack',
  description: 'Search messages, channels, and shared threads.',
  permissions: 'Read-only message search (search:read).',
  authType: 'oauth',
  configured: Boolean(SLACK_ID && SLACK_SECRET),
};

async function connect() {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const params = new URLSearchParams({
      client_id: SLACK_ID,
      user_scope: 'search:read',
      redirect_uri: REDIRECT_URI,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
    });
    const code = await startOAuthFlow(`https://slack.com/oauth/v2/authorize?${params}`, state);

    const body = new URLSearchParams({
      client_id: SLACK_ID,
      code,
      code_verifier: codeVerifier,
      redirect_uri: REDIRECT_URI,
    });
    if (SLACK_SECRET) body.set('client_secret', SLACK_SECRET);
    const res = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const data = await res.json();
    const accessToken = data.authed_user?.access_token || data.access_token;
    if (!data.ok || !accessToken) {
      return { ok: false, error: data.error || 'Failed to exchange Slack token.' };
    }

    tokenStore.setToken(metadata.id, {
      accessToken,
      account: data.team?.name || null,
      connectedAt: Date.now(),
    });
    return { ok: true, account: data.team?.name || undefined };
  } catch (err) {
    return { ok: false, error: err?.message || 'Slack connection failed.' };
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `https://slack.com/api/search.messages?query=${encodeURIComponent(query)}&count=6`,
      {
        headers: { Authorization: `Bearer ${stored.accessToken}` },
        signal: controller.signal,
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.ok) return [];
    return (data.messages?.matches || []).map((m) => ({
      provider: 'slack',
      title: m.text ? m.text.slice(0, 80) : 'Slack message',
      description: `#${m.channel?.name || 'channel'} · ${m.username || 'user'}`,
      url: m.permalink || 'https://slack.com',
      resultType: 'messages',
      updatedAt: m.ts ? new Date(Number(m.ts) * 1000).toISOString() : null,
      icon: 'slack',
    }));
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { metadata, connect, disconnect, getStatus, search };

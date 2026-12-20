const crypto = require('node:crypto');
const tokenStore = require('../tokenStore.cjs');
const { startOAuthFlow } = require('../oauthServer.cjs');

const NOTION_NOTION_REDIRECT_URI = 'https://nexus-xi-coral-98.vercel.app/api/oauth/notion';

const NOTION_CLIENT_ID = process.env.NOTION_CLIENT_ID || '43cd872b-594c-817f-889d-003719c9ad24';
const NOTION_CLIENT_SECRET = process.env.NOTION_CLIENT_SECRET || '';

const metadata = {
  id: 'notion',
  name: 'Notion',
  description: 'Search workspace pages, databases, and notes.',
  permissions: 'Read-only access to pages and databases you share with NEXUS.',
  authType: 'oauth',
  configured: Boolean(NOTION_CLIENT_ID && NOTION_CLIENT_SECRET),
};

async function connect() {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const params = new URLSearchParams({
      client_id: NOTION_CLIENT_ID,
      response_type: 'code',
      owner: 'user',
      redirect_uri: NOTION_REDIRECT_URI,
      state,
    });
    const code = await startOAuthFlow(`https://api.notion.com/v1/oauth/authorize?${params}`, state);

    const basic = Buffer.from(`${NOTION_CLIENT_ID}:${NOTION_CLIENT_SECRET}`).toString('base64');
    const res = await fetch('https://api.notion.com/v1/oauth/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        redirect_uri: NOTION_REDIRECT_URI,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return { ok: false, error: data.error_description || data.error || 'Failed to exchange Notion token.' };
    }

    tokenStore.setToken(metadata.id, {
      accessToken: data.access_token,
      account: data.workspace_name || null,
      connectedAt: Date.now(),
    });
    return { ok: true, account: data.workspace_name || undefined };
  } catch (err) {
    return { ok: false, error: err?.message || 'Notion connection failed.' };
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

function extractNotionTitle(page) {
  const props = page.properties || {};
  for (const key of Object.keys(props)) {
    const prop = props[key];
    if (prop?.type === 'title' && Array.isArray(prop.title) && prop.title.length > 0) {
      return prop.title.map((t) => t.plain_text).join('');
    }
  }
  if (Array.isArray(page.title) && page.title.length > 0) {
    return page.title.map((t) => t.plain_text).join('');
  }
  return 'Untitled Notion Page';
}

async function search(query, { timeoutMs = 6000 } = {}) {
  const stored = tokenStore.getToken(metadata.id);
  if (!stored?.accessToken) return [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch('https://api.notion.com/v1/search', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stored.accessToken}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, page_size: 6 }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((item) => ({
      provider: 'notion',
      title: extractNotionTitle(item),
      description: item.object === 'database' ? 'Notion Database' : 'Notion Page',
      url: item.url || 'https://www.notion.so',
      resultType: 'documents',
      updatedAt: item.last_edited_time || null,
      icon: 'notion',
    }));
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { metadata, connect, disconnect, getStatus, search };

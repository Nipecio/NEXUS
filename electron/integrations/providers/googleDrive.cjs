const crypto = require('node:crypto');
const tokenStore = require('../tokenStore.cjs');
const { REDIRECT_URI, startOAuthFlow } = require('../oauthServer.cjs');

const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID || '447115440484-9bmkev59obheoutkkr3oul7h8b0ccov8.apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

const metadata = {
  id: 'google-drive',
  name: 'Google Drive',
  description: 'Search documents, spreadsheets, PDFs, and shared files.',
  permissions: 'Read-only metadata and file search (drive.metadata.readonly).',
  authType: 'oauth',
  configured: Boolean(GOOGLE_CLIENT_ID),
};

async function connect() {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: REDIRECT_URI,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/drive.metadata.readonly',
      access_type: 'offline',
      prompt: 'consent',
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      state,
    });
    const code = await startOAuthFlow(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, state);

    const res = await fetch('https://nexus-xi-coral-98.vercel.app/api/oauth/google-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, codeVerifier }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return { ok: false, error: data.error_description || data.error || 'Failed to exchange Google token.' };
    }

    tokenStore.setToken(metadata.id, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || null,
      connectedAt: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Google Drive connection failed.' };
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

async function refreshAccessToken(stored) {
  if (!stored?.refreshToken) return null;
  try {
    const res = await fetch('https://nexus-xi-coral-98.vercel.app/api/oauth/google-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: stored.refreshToken }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) return null;
    tokenStore.setToken(metadata.id, {
      ...stored,
      accessToken: data.access_token,
      connectedAt: Date.now(),
    });
    return data.access_token;
  } catch {
    return null;
  }
}

async function search(query, { timeoutMs = 6000 } = {}) {
  const stored = tokenStore.getToken(metadata.id);
  if (!stored?.accessToken) return [];

  const q = query.trim()
    ? `name contains '${query.replace(/'/g, "\\'")}' and trashed = false`
    : 'trashed = false';
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime desc&pageSize=6&fields=files(id,name,mimeType,webViewLink,modifiedTime)`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let token = stored.accessToken;
    let res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (res.status === 401) {
      const refreshed = await refreshAccessToken(stored);
      if (refreshed) {
        token = refreshed;
        res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
      }
    }
    if (!res.ok) throw new Error(`Google Drive HTTP ${res.status}`);
    const data = await res.json();
    return (data.files || []).map((f) => ({
      provider: 'google-drive',
      title: f.name,
      description: f.mimeType || 'Google Drive file',
      url: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
      resultType: 'files',
      updatedAt: f.modifiedTime || null,
      icon: 'googledrive',
    }));
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { metadata, connect, disconnect, getStatus, search };

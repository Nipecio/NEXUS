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

    const body = new URLSearchParams({
      code,
      client_id: GOOGLE_CLIENT_ID,
      code_verifier: codeVerifier,
      redirect_uri: REDIRECT_URI,
      grant_type: 'authorization_code',
    });
    if (GOOGLE_CLIENT_SECRET) body.set('client_secret', GOOGLE_CLIENT_SECRET);

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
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

async function search(query, { timeoutMs = 6000 } = {}) {
  const stored = tokenStore.getToken(metadata.id);
  if (!stored?.accessToken) return [];

  const q = `name contains '${query.replace(/'/g, "\\'")}' and trashed = false`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&pageSize=6&fields=files(id,name,mimeType,webViewLink,modifiedTime)`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${stored.accessToken}` },
      signal: controller.signal,
    });
    if (!res.ok) return [];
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

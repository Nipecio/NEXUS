const crypto = require('node:crypto');
const tokenStore = require('../tokenStore.cjs');
const { REDIRECT_URI, startOAuthFlow } = require('../oauthServer.cjs');

const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID || '447115440484-9bmkev59obheoutkkr3oul7h8b0ccov8.apps.googleusercontent.com';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

const metadata = {
  id: 'gmail',
  name: 'Gmail',
  description: 'Search email threads, subjects, and senders.',
  permissions: 'Read-only email search (gmail.readonly).',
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
      scope: 'https://www.googleapis.com/auth/gmail.readonly',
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
      return { ok: false, error: data.error_description || data.error || 'Failed to exchange Gmail token.' };
    }

    tokenStore.setToken(metadata.id, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || null,
      connectedAt: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Gmail connection failed.' };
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
    const listRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=5`,
      { headers: { Authorization: `Bearer ${stored.accessToken}` }, signal: controller.signal }
    );
    if (!listRes.ok) return [];
    const listData = await listRes.json();
    const messages = listData.messages || [];
    if (messages.length === 0) return [];

    const details = await Promise.allSettled(
      messages.map(async (m) => {
        const r = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${stored.accessToken}` }, signal: controller.signal }
        );
        return r.ok ? r.json() : null;
      })
    );

    const results = [];
    for (const d of details) {
      if (d.status !== 'fulfilled' || !d.value) continue;
      const msg = d.value;
      const headers = msg.payload?.headers || [];
      const subject = headers.find((h) => h.name === 'Subject')?.value || '(No subject)';
      const from = headers.find((h) => h.name === 'From')?.value || 'Gmail';
      const date = headers.find((h) => h.name === 'Date')?.value || null;
      results.push({
        provider: 'gmail',
        title: subject,
        description: from,
        url: `https://mail.google.com/mail/u/0/#inbox/${msg.id}`,
        resultType: 'emails',
        updatedAt: date,
        icon: 'gmail',
      });
    }
    return results;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { metadata, connect, disconnect, getStatus, search };

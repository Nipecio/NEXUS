import type { IncomingMessage, ServerResponse } from 'node:http';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const REDIRECT_URI = 'http://127.0.0.1:3847/oauth/callback';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
  }

  let code = '';
  let codeVerifier = '';
  let refreshToken = '';
  try {
    const parsed = JSON.parse(raw);
    code = parsed.code || '';
    codeVerifier = parsed.codeVerifier || '';
    refreshToken = parsed.refreshToken || '';
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    return;
  }

  if ((!code && !refreshToken) || !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing code/refreshToken or Google OAuth server configuration' }));
    return;
  }

  const body = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    grant_type: refreshToken ? 'refresh_token' : 'authorization_code',
  });
  if (refreshToken) {
    body.set('refresh_token', refreshToken);
  } else {
    body.set('code', code);
    body.set('redirect_uri', REDIRECT_URI);
    if (codeVerifier) body.set('code_verifier', codeVerifier);
  }

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = await tokenRes.json();
  res.writeHead(tokenRes.status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

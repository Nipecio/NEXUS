import type { IncomingMessage, ServerResponse } from 'node:http';

const SLACK_ID = process.env.SLACK_ID || '';
const SLACK_SECRET = process.env.SLACK_SECRET || '';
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
  try {
    const parsed = JSON.parse(raw);
    code = parsed.code || '';
    codeVerifier = parsed.codeVerifier || '';
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Invalid JSON body' }));
    return;
  }

  if (!code || !SLACK_ID || !SLACK_SECRET) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Missing code or Slack OAuth server configuration' }));
    return;
  }

  const body = new URLSearchParams({
    client_id: SLACK_ID,
    client_secret: SLACK_SECRET,
    code,
    redirect_uri: REDIRECT_URI,
  });
  if (codeVerifier) body.set('code_verifier', codeVerifier);

  const tokenRes = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  const data = await tokenRes.json();
  res.writeHead(tokenRes.status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

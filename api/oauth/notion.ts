import type { IncomingMessage, ServerResponse } from 'node:http';

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'https://nexus-xi-coral-98.vercel.app');
  const target = new URL('http://127.0.0.1:3847/oauth/callback');
  for (const key of ['code', 'state', 'error']) {
    const val = url.searchParams.get(key);
    if (val) target.searchParams.set(key, val);
  }
  res.writeHead(302, { Location: target.toString() });
  res.end();
}

const http = require('node:http');
const { shell } = require('electron');

const REDIRECT_URI = 'http://127.0.0.1:3847/oauth/callback';
let activeServer = null;

function startOAuthFlow(authUrl, expectedState, timeoutMs = 120000) {
  if (activeServer) {
    try {
      activeServer.close();
    } catch {
      // ignore
    }
    activeServer = null;
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1:3847');
        if (url.pathname !== '/oauth/callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const error = url.searchParams.get('error');
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');

        if (error) {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<html><body style="background:#000;color:#fff;font-family:sans-serif;padding:40px;"><h2>Authorization cancelled</h2><p>You can close this tab and return to NEXUS.</p></body></html>');
          cleanup();
          reject(new Error(`OAuth error: ${error}`));
          return;
        }

        if (!code || (expectedState && state !== expectedState)) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end('<html><body style="background:#000;color:#fff;font-family:sans-serif;padding:40px;"><h2>Invalid OAuth response</h2><p>Please try again in NEXUS.</p></body></html>');
          cleanup();
          reject(new Error('Invalid OAuth state or missing code.'));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body style="background:#000;color:#fff;font-family:sans-serif;padding:40px;"><h2>Connected to NEXUS</h2><p>You can close this tab and return to NEXUS.</p></body></html>');
        cleanup();
        resolve(code);
      } catch (err) {
        cleanup();
        reject(err);
      }
    });

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('OAuth timed out. Please try again.'));
    }, timeoutMs);

    function cleanup() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      server.close();
    }

    server.on('error', (err) => {
      cleanup();
      reject(err);
    });

    activeServer = server;
    server.listen(3847, '127.0.0.1', () => {
      shell.openExternal(authUrl);
    });
  });
}

module.exports = { REDIRECT_URI, startOAuthFlow };

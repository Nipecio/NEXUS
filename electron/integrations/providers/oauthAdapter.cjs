const tokenStore = require('../tokenStore.cjs');

function createOAuthStubProvider({ id, name, description, permissions, envClientIdKey, resultType }) {
  const configured = Boolean(process.env[envClientIdKey]);

  return {
    metadata: {
      id,
      name,
      description,
      permissions,
      authType: 'oauth',
      configured,
    },
    async connect() {
      if (!configured) {
        return {
          ok: false,
          error: `${name} OAuth is not configured. Set ${envClientIdKey} in your environment to enable ${name} OAuth.`,
        };
      }
      return {
        ok: false,
        error: `${name} OAuth flow requires completing authorization in the browser.`,
      };
    },
    async disconnect() {
      tokenStore.deleteToken(id);
      return { ok: true };
    },
    getStatus() {
      const stored = tokenStore.getToken(id);
      return {
        id,
        name,
        description,
        permissions,
        authType: 'oauth',
        configured,
        connected: Boolean(stored?.accessToken),
        account: stored?.account || null,
      };
    },
    async search() {
      // Only returns results when a real OAuth token is stored
      const stored = tokenStore.getToken(id);
      if (!stored?.accessToken) return [];
      return [];
    },
    resultType,
  };
}

module.exports = { createOAuthStubProvider };

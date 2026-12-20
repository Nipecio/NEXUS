const { PROVIDERS } = require('./registry.cjs');

async function universalSearch(query, options = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) {
    return { results: [], errors: [], connectedProviders: [] };
  }

  const connected = PROVIDERS.filter((p) => p.getStatus().connected);
  const connectedProviders = connected.map((p) => p.metadata.id);

  if (connected.length === 0) {
    return { results: [], errors: [], connectedProviders: [] };
  }

  const settled = await Promise.allSettled(
    connected.map(async (provider) => {
      const items = await provider.search(cleanQuery, { timeoutMs: options.timeoutMs || 6000 });
      return { providerId: provider.metadata.id, items };
    })
  );

  const results = [];
  const errors = [];

  for (let i = 0; i < settled.length; i++) {
    const outcome = settled[i];
    const providerId = connected[i].metadata.id;
    if (outcome.status === 'fulfilled') {
      for (const item of outcome.value.items || []) {
        results.push(item);
      }
    } else {
      errors.push({
        provider: providerId,
        message: outcome.reason?.message || 'Search failed',
      });
    }
  }

  // Filter by resultType if requested
  const filter = options.filter && options.filter !== 'all' ? options.filter : null;
  const filtered = filter ? results.filter((r) => r.resultType === filter) : results;

  // Sort by updatedAt descending when available
  filtered.sort((a, b) => {
    const ta = a.updatedAt ? Date.parse(a.updatedAt) : 0;
    const tb = b.updatedAt ? Date.parse(b.updatedAt) : 0;
    return tb - ta;
  });

  return {
    results: filtered,
    errors,
    connectedProviders,
  };
}

module.exports = { universalSearch };

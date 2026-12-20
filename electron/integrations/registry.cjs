const github = require('./providers/github.cjs');
const googleDrive = require('./providers/googleDrive.cjs');
const notion = require('./providers/notion.cjs');
const gmail = require('./providers/gmail.cjs');
const slack = require('./providers/slack.cjs');

const PROVIDERS = [github, googleDrive, notion, gmail, slack];
const PROVIDER_MAP = new Map(PROVIDERS.map((p) => [p.metadata.id, p]));

function listIntegrations() {
  return PROVIDERS.map((p) => p.getStatus());
}

function getProvider(id) {
  return PROVIDER_MAP.get(id) || null;
}

module.exports = {
  PROVIDERS,
  listIntegrations,
  getProvider,
};

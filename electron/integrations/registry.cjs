const github = require('./providers/github.cjs');
const { createOAuthStubProvider } = require('./providers/oauthAdapter.cjs');

const googleDrive = createOAuthStubProvider({
  id: 'google-drive',
  name: 'Google Drive',
  description: 'Search documents, spreadsheets, PDFs, and shared files.',
  permissions: 'Read-only metadata and file search (drive.metadata.readonly).',
  envClientIdKey: 'GOOGLE_CLIENT_ID',
  resultType: 'files',
});

const notion = createOAuthStubProvider({
  id: 'notion',
  name: 'Notion',
  description: 'Search workspace pages, databases, and notes.',
  permissions: 'Read-only access to pages and databases you share with NEXUS.',
  envClientIdKey: 'NOTION_CLIENT_ID',
  resultType: 'documents',
});

const gmail = createOAuthStubProvider({
  id: 'gmail',
  name: 'Gmail',
  description: 'Search email threads, subjects, and senders.',
  permissions: 'Read-only email search (gmail.readonly).',
  envClientIdKey: 'GOOGLE_CLIENT_ID',
  resultType: 'emails',
});

const slack = createOAuthStubProvider({
  id: 'slack',
  name: 'Slack',
  description: 'Search messages, channels, and shared threads.',
  permissions: 'Read-only message search (search:read).',
  envClientIdKey: 'SLACK_CLIENT_ID',
  resultType: 'messages',
});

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

const { app, safeStorage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const STORE_FILE = () => path.join(app.getPath('userData'), 'nexus-integrations.json');

function readRawStore() {
  try {
    const file = STORE_FILE();
    if (!fs.existsSync(file)) return {};
    return JSON.parse(fs.readFileSync(file, 'utf8')) || {};
  } catch {
    return {};
  }
}

function writeRawStore(data) {
  const file = STORE_FILE();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function setToken(providerId, tokenData) {
  const store = readRawStore();
  const payload = JSON.stringify(tokenData);
  if (safeStorage.isEncryptionAvailable()) {
    const encrypted = safeStorage.encryptString(payload).toString('base64');
    store[providerId] = { encrypted: true, data: encrypted, updatedAt: Date.now() };
  } else {
    store[providerId] = { encrypted: false, data: payload, updatedAt: Date.now() };
  }
  writeRawStore(store);
}

function getToken(providerId) {
  const store = readRawStore();
  const entry = store[providerId];
  if (!entry) return null;
  try {
    if (entry.encrypted) {
      if (!safeStorage.isEncryptionAvailable()) return null;
      const decrypted = safeStorage.decryptString(Buffer.from(entry.data, 'base64'));
      return JSON.parse(decrypted);
    }
    return JSON.parse(entry.data);
  } catch {
    return null;
  }
}

function deleteToken(providerId) {
  const store = readRawStore();
  if (providerId in store) {
    delete store[providerId];
    writeRawStore(store);
  }
}

function hasToken(providerId) {
  return Boolean(getToken(providerId));
}

module.exports = {
  setToken,
  getToken,
  deleteToken,
  hasToken,
};

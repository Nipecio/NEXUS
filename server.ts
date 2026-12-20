import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GroqServiceError,
  callGroqJson,
  getGroqConfig,
  normalizeText,
  sanitizeHttpUrl,
  streamGroqChat,
  type GroqMessage,
} from './server/groqService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const DEFAULT_SUPABASE_URL = 'https://pwdbmdqacppoapakohng.supabase.co';

function stripQuotes(val: string): string {
  return val.trim().replace(/^["']|["']$/g, '').trim();
}

function decodeJwtRole(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as Record<string, unknown>;
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

function isServiceRoleKey(key: string): boolean {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) return true;
  return decodeJwtRole(trimmed) === 'service_role';
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') return true;
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

function getSupabaseServerConfig() {
  const envUrl = stripQuotes(process.env.SUPABASE_URL || '');
  const rawUrl = isValidSupabaseUrl(envUrl) ? envUrl : DEFAULT_SUPABASE_URL;
  const rawKey = stripQuotes(process.env.SUPABASE_KEY || '');
  return { url: rawUrl, anonKey: rawKey };
}

interface AuthenticatedRequest extends Request {
  userId?: string;
}

// Per-user sliding-window rate limiter for AI endpoints
const aiRateMap = new Map<string, number[]>();
const AI_WINDOW_MS = 60_000;
const AI_MAX_REQUESTS = 24;

function checkAiRateLimit(userId: string): boolean {
  const now = Date.now();
  const timestamps = (aiRateMap.get(userId) || []).filter((t) => now - t < AI_WINDOW_MS);
  if (timestamps.length >= AI_MAX_REQUESTS) {
    aiRateMap.set(userId, timestamps);
    return false;
  }
  timestamps.push(now);
  aiRateMap.set(userId, timestamps);
  return true;
}

async function requireSupabaseUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to use NEXUS AI.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 20) {
    res.status(401).json({ error: 'Invalid session token.' });
    return;
  }

  const { url, anonKey } = getSupabaseServerConfig();
  if (!url || !anonKey) {
    res.status(503).json({ error: 'Supabase authentication is not configured on the server.' });
    return;
  }

  try {
    const verifyRes = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Sign in again to continue.' });
      return;
    }
    const userData = (await verifyRes.json()) as { id?: string; email_confirmed_at?: string | null };
    if (!userData.id) {
      res.status(401).json({ error: 'Could not verify authenticated user.' });
      return;
    }
    if (!checkAiRateLimit(userData.id)) {
      res.status(429).json({
        error: 'You have reached the AI request limit for this minute. Please wait a moment.',
      });
      return;
    }
    req.userId = userData.id;
    next();
  } catch {
    res.status(502).json({ error: 'Unable to verify your session with Supabase.' });
  }
}

function sendGroqError(res: Response, err: unknown) {
  if (err instanceof GroqServiceError) {
    res.status(err.status).json({ error: err.message, code: err.code });
    return;
  }
  res.status(500).json({ error: 'An unexpected AI service error occurred.' });
}

interface SnapshotApp {
  id: string;
  name: string;
  url: string;
  description?: string;
  favorite?: boolean;
  collectionIds: string[];
}
interface SnapshotCollection {
  id: string;
  title: string;
  description?: string;
  parentId: string | null;
}
interface SnapshotProject {
  id: string;
  title: string;
  description?: string;
  status: string;
  collectionId: string | null;
  dueDate?: string;
  url?: string;
  urls?: { title: string; url: string }[];
}
interface SnapshotBookmark {
  id: string;
  title: string;
  url: string;
  note?: string;
  collectionId: string | null;
}
interface SnapshotFile {
  id: string;
  name: string;
  kind: string;
  url?: string;
  contentPreview?: string;
  collectionId: string | null;
}
interface WorkspaceSnapshot {
  workspaceName: string;
  applications: SnapshotApp[];
  collections: SnapshotCollection[];
  projects: SnapshotProject[];
  bookmarks: SnapshotBookmark[];
  files: SnapshotFile[];
  recentTitles: string[];
}

function sanitizeSnapshot(raw: unknown): WorkspaceSnapshot {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const arr = (key: string, max: number) =>
    Array.isArray(src[key]) ? (src[key] as Record<string, unknown>[]).slice(0, max) : [];

  return {
    workspaceName: normalizeText(src.workspaceName, 80) || 'Workspace',
    applications: arr('applications', 220)
      .map((a) => ({
        id: normalizeText(a.id, 80),
        name: normalizeText(a.name, 100),
        url: sanitizeHttpUrl(a.url) || '',
        description: normalizeText(a.description, 160) || undefined,
        favorite: Boolean(a.favorite),
        collectionIds: Array.isArray(a.collectionIds)
          ? a.collectionIds.filter((c): c is string => typeof c === 'string').slice(0, 12)
          : [],
      }))
      .filter((a) => a.id && a.name && a.url),
    collections: arr('collections', 100)
      .map((c) => ({
        id: normalizeText(c.id, 80),
        title: normalizeText(c.title, 100),
        description: normalizeText(c.description, 160) || undefined,
        parentId: typeof c.parentId === 'string' && c.parentId.trim() ? c.parentId.trim() : null,
      }))
      .filter((c) => c.id && c.title),
    projects: arr('projects', 100)
      .map((p) => ({
        id: normalizeText(p.id, 80),
        title: normalizeText(p.title, 100),
        description: normalizeText(p.description, 260) || undefined,
        status: normalizeText(p.status, 24) || 'Active',
        collectionId:
          typeof p.collectionId === 'string' && p.collectionId.trim() ? p.collectionId.trim() : null,
        dueDate: normalizeText(p.dueDate, 32) || undefined,
        url: sanitizeHttpUrl(p.url) || undefined,
        urls: Array.isArray(p.urls)
          ? (p.urls as Record<string, unknown>[])
              .slice(0, 20)
              .map((u) => ({
                title: normalizeText(u.title, 80),
                url: sanitizeHttpUrl(u.url) || '',
              }))
              .filter((u) => u.url)
          : [],
      }))
      .filter((p) => p.id && p.title),
    bookmarks: arr('bookmarks', 200)
      .map((b) => ({
        id: normalizeText(b.id, 80),
        title: normalizeText(b.title, 120),
        url: sanitizeHttpUrl(b.url) || '',
        note: normalizeText(b.note, 220) || undefined,
        collectionId:
          typeof b.collectionId === 'string' && b.collectionId.trim() ? b.collectionId.trim() : null,
      }))
      .filter((b) => b.id && b.title && b.url),
    files: arr('files', 150)
      .map((f) => ({
        id: normalizeText(f.id, 80),
        name: normalizeText(f.name, 120),
        kind: normalizeText(f.kind, 16) || 'note',
        url: sanitizeHttpUrl(f.url) || undefined,
        contentPreview: normalizeText(f.contentPreview, 600) || undefined,
        collectionId:
          typeof f.collectionId === 'string' && f.collectionId.trim() ? f.collectionId.trim() : null,
      }))
      .filter((f) => f.id && f.name),
    recentTitles: Array.isArray(src.recentTitles)
      ? src.recentTitles
          .filter((t): t is string => typeof t === 'string')
          .map((t) => normalizeText(t, 80))
          .slice(0, 20)
      : [],
  };
}

const VALID_ICON_NAMES = new Set([
  'layers',
  'folder',
  'code',
  'terminal',
  'globe',
  'book',
  'briefcase',
  'compass',
  'cpu',
  'database',
  'file-text',
  'figma',
  'layout',
  'mail',
  'music',
  'palette',
  'pen-tool',
  'server',
  'shield',
  'sliders',
  'smartphone',
  'star',
  'target',
  'video',
  'zap',
  'archive',
  'box',
  'bookmark',
  'calendar',
  'camera',
  'cloud',
  'command',
  'git-branch',
]);

function safeIcon(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && VALID_ICON_NAMES.has(raw) ? raw : fallback;
}

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options to remain compatible with preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Safe client configuration endpoint reading exact SUPABASE_URL & SUPABASE_KEY env vars.
  app.get('/api/auth/config', (_req, res) => {
    const { url: rawUrl, anonKey: rawKey } = getSupabaseServerConfig();

    if (!rawUrl || !rawKey) {
      const missing: string[] = [];
      if (!rawUrl) missing.push('SUPABASE_URL');
      if (!rawKey) missing.push('SUPABASE_KEY');
      res.json({
        configured: false,
        reason: 'missing_env',
        missing,
        message: `Supabase URL is set to ${rawUrl}, but missing required environment variable: ${missing.join(', ')}. Add your publishable/anon key in Settings -> Secrets to enable authentication.`,
      });
      return;
    }

    if (isServiceRoleKey(rawKey)) {
      res.json({
        configured: false,
        reason: 'service_role_detected',
        message:
          'SUPABASE_KEY appears to be a privileged secret/service_role key. Replace it with your Supabase anon/publishable key so it can safely be used for browser authentication.',
      });
      return;
    }

    res.json({
      configured: true,
      url: rawUrl,
      anonKey: rawKey,
    });
  });

  // Public AI availability metadata (never exposes GROQ_API_KEY)
  app.get('/api/ai/status', (_req, res) => {
    const config = getGroqConfig();
    res.json({
      configured: config.configured,
      provider: 'groq',
      model: config.model || null,
      displayLabel: config.displayLabel,
      missing: config.missing,
    });
  });

  // 1. AI Workspace Builder
  app.post('/api/ai/workspace-builder', requireSupabaseUser, async (req: AuthenticatedRequest, res) => {
    const prompt = normalizeText(req.body?.prompt, 1200);
    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: 'Describe the workspace you want to build.' });
      return;
    }

    const system = `You are the NEXUS AI Workspace Builder.
Return ONLY a strict JSON object designing a clean, practical personal workspace tailored to the user's description.
Rules:
- Use ONLY real, well-known software, web apps, and official HTTPS website URLs (e.g. https://github.com, https://figma.com, https://notion.so, https://linear.app, https://vercel.com, https://supabase.com, https://developer.mozilla.org).
- Never invent download links, fake domains, or claim anything is already installed.
- Organize items into clear, realistic collections (supporting optional parentTitle for nested collections).
- Keep descriptions concise and minimal. No emojis.
- Use icons ONLY from: layers, folder, code, terminal, globe, book, briefcase, compass, cpu, database, file-text, figma, layout, mail, music, palette, pen-tool, server, shield, sliders, smartphone, star, target, video, zap, archive, box, bookmark, calendar, camera, cloud, command, git-branch.

JSON schema:
{
  "workspaceName": "short name (2-3 words max)",
  "description": "one concise sentence",
  "icon": "one valid icon name",
  "collections": [
    { "title": "string", "description": "short string", "parentTitle": null or "existing collection title", "icon": "valid icon" }
  ],
  "applications": [
    { "name": "real app name", "url": "https://official-site", "description": "short role", "collection": "matching collection title", "icon": "valid icon" }
  ],
  "bookmarks": [
    { "title": "real resource title", "url": "https://official-url", "note": "short reason", "collection": "matching collection title" }
  ],
  "projects": [
    { "title": "starter project name", "description": "concise scope", "status": "Active" | "Planning", "collection": "matching collection title", "urls": [{ "title": "site label", "url": "https://official-url" }] }
  ]
}
Include 3-5 collections (1-2 nested if natural), 5-9 applications, 3-6 bookmarks, and 1-3 starter projects.`;

    try {
      const raw = await callGroqJson<Record<string, unknown>>({
        system,
        user: `Design a NEXUS workspace for:\n${prompt}`,
        temperature: 0.3,
        maxTokens: 2800,
      });

      const rawCols = Array.isArray(raw.collections) ? raw.collections.slice(0, 10) : [];
      const collections = rawCols
        .map((c: unknown, idx: number) => {
          const obj = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
          const title = normalizeText(obj.title, 80);
          if (!title) return null;
          return {
            id: `bcol_${idx}_${Date.now().toString(36)}`,
            title,
            description: normalizeText(obj.description, 160),
            parentTitle: normalizeText(obj.parentTitle, 80) || null,
            icon: safeIcon(obj.icon, 'folder'),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const rawApps = Array.isArray(raw.applications) ? raw.applications.slice(0, 14) : [];
      const applications = rawApps
        .map((a: unknown, idx: number) => {
          const obj = (a && typeof a === 'object' ? a : {}) as Record<string, unknown>;
          const name = normalizeText(obj.name, 80);
          const url = sanitizeHttpUrl(obj.url);
          if (!name || !url) return null;
          return {
            id: `bapp_${idx}_${Date.now().toString(36)}`,
            name,
            url,
            description: normalizeText(obj.description, 140),
            collection: normalizeText(obj.collection, 80) || null,
            icon: safeIcon(obj.icon, 'globe'),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const rawBms = Array.isArray(raw.bookmarks) ? raw.bookmarks.slice(0, 10) : [];
      const bookmarks = rawBms
        .map((b: unknown, idx: number) => {
          const obj = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
          const title = normalizeText(obj.title, 100);
          const url = sanitizeHttpUrl(obj.url);
          if (!title || !url) return null;
          return {
            id: `bbm_${idx}_${Date.now().toString(36)}`,
            title,
            url,
            note: normalizeText(obj.note, 180),
            collection: normalizeText(obj.collection, 80) || null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      const rawPrjs = Array.isArray(raw.projects) ? raw.projects.slice(0, 5) : [];
      const projects = rawPrjs
        .map((p: unknown, idx: number) => {
          const obj = (p && typeof p === 'object' ? p : {}) as Record<string, unknown>;
          const title = normalizeText(obj.title, 90);
          if (!title) return null;
          const urls = Array.isArray(obj.urls)
            ? obj.urls
                .slice(0, 8)
                .map((u: unknown) => {
                  const uo = (u && typeof u === 'object' ? u : {}) as Record<string, unknown>;
                  const safe = sanitizeHttpUrl(uo.url);
                  if (!safe) return null;
                  return {
                    title: normalizeText(uo.title, 60) || new URL(safe).hostname.replace(/^www\./, ''),
                    url: safe,
                  };
                })
                .filter((x): x is NonNullable<typeof x> => Boolean(x))
            : [];
          return {
            id: `bprj_${idx}_${Date.now().toString(36)}`,
            title,
            description: normalizeText(obj.description, 220),
            status: obj.status === 'Planning' ? 'Planning' : 'Active',
            collection: normalizeText(obj.collection, 80) || null,
            urls,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      res.json({
        workspaceName: normalizeText(raw.workspaceName, 60) || 'New Workspace',
        description: normalizeText(raw.description, 220) || prompt.slice(0, 180),
        icon: safeIcon(raw.icon, 'layers'),
        collections,
        applications,
        bookmarks,
        projects,
      });
    } catch (err) {
      sendGroqError(res, err);
    }
  });

  // 2. AI Organization
  app.post('/api/ai/organize', requireSupabaseUser, async (req: AuthenticatedRequest, res) => {
    const snapshot = sanitizeSnapshot(req.body?.snapshot);
    const totalItems =
      snapshot.applications.length +
      snapshot.collections.length +
      snapshot.projects.length +
      snapshot.bookmarks.length +
      snapshot.files.length;

    if (totalItems === 0) {
      res.json({
        summary: 'Your workspace is empty. Add applications, bookmarks, or projects to get organization suggestions.',
        recommendations: [],
      });
      return;
    }

    const validAppIds = new Set(snapshot.applications.map((a) => a.id));
    const validColIds = new Set(snapshot.collections.map((c) => c.id));
    const validBmIds = new Set(snapshot.bookmarks.map((b) => b.id));
    const validFileIds = new Set(snapshot.files.map((f) => f.id));

    const system = `You are the NEXUS AI Organization Assistant.
Analyze the user's ACTUAL workspace JSON and propose actionable, non-destructive organization improvements.
Rules:
- ONLY reference real entity IDs that appear in the provided JSON snapshot.
- Never invent resources, duplicates, or IDs.
- Keep recommendations concise, genuinely useful, and limited to 3-10 high-impact suggestions.
- Never propose deleting non-duplicate items.
- For "create_collection", include collectionTitle, description, and optionally targetAppIds / targetBookmarkIds / targetFileIds of existing ungrouped items to place into it.
- Allowed types:
  - "create_collection": create a new collection and optionally assign existing items to it
  - "move_application": move an existing application into an existing collection (requires targetId = app.id, collectionId = col.id)
  - "move_bookmark": move an existing bookmark into an existing collection (requires targetId = bm.id, collectionId = col.id)
  - "rename_collection": suggest a clearer title for an existing collection (requires targetId = col.id, newTitle)
  - "nest_collection": nest an existing collection under another existing collection (requires targetId = child col.id, parentCollectionId = parent col.id)
  - "remove_duplicate": flag a genuine duplicate application/bookmark URL (requires targetId, entityKind = "application" | "bookmark")

Return strict JSON:
{
  "summary": "1-2 sentence overview of workspace organization health",
  "recommendations": [
    {
      "type": "...",
      "title": "short action title",
      "reason": "brief explanation of why",
      "targetId": "optional existing id",
      "entityKind": "application" | "bookmark" | "collection" | "file",
      "collectionId": "optional existing collection id",
      "parentCollectionId": "optional existing parent collection id",
      "collectionTitle": "optional new collection name",
      "description": "optional new collection description",
      "newTitle": "optional renamed collection title",
      "targetAppIds": ["optional existing app ids"],
      "targetBookmarkIds": ["optional existing bookmark ids"],
      "targetFileIds": ["optional existing file ids"]
    }
  ]
}`;

    try {
      const raw = await callGroqJson<Record<string, unknown>>({
        system,
        user: `Analyze this NEXUS workspace:\n${JSON.stringify(snapshot)}`,
        temperature: 0.2,
        maxTokens: 2600,
      });

      const list = Array.isArray(raw.recommendations) ? raw.recommendations.slice(0, 12) : [];
      const recommendations = list
        .map((item: unknown, idx: number) => {
          const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const type = normalizeText(r.type, 40);
          const title = normalizeText(r.title, 120);
          const reason = normalizeText(r.reason, 260);
          if (!title || !reason) return null;

          const base = {
            id: `org_${Date.now().toString(36)}_${idx}`,
            type,
            title,
            reason,
            status: 'pending' as const,
          };

          if (type === 'create_collection') {
            const collectionTitle = normalizeText(r.collectionTitle, 80);
            if (!collectionTitle) return null;
            return {
              ...base,
              type: 'create_collection' as const,
              collectionTitle,
              description: normalizeText(r.description, 160) || undefined,
              targetAppIds: Array.isArray(r.targetAppIds)
                ? r.targetAppIds.filter((id): id is string => typeof id === 'string' && validAppIds.has(id))
                : [],
              targetBookmarkIds: Array.isArray(r.targetBookmarkIds)
                ? r.targetBookmarkIds.filter((id): id is string => typeof id === 'string' && validBmIds.has(id))
                : [],
              targetFileIds: Array.isArray(r.targetFileIds)
                ? r.targetFileIds.filter((id): id is string => typeof id === 'string' && validFileIds.has(id))
                : [],
            };
          }

          if (type === 'move_application') {
            const targetId = normalizeText(r.targetId, 80);
            const collectionId = normalizeText(r.collectionId, 80);
            if (!validAppIds.has(targetId) || !validColIds.has(collectionId)) return null;
            return { ...base, type: 'move_application' as const, targetId, entityKind: 'application' as const, collectionId };
          }

          if (type === 'move_bookmark') {
            const targetId = normalizeText(r.targetId, 80);
            const collectionId = normalizeText(r.collectionId, 80);
            if (!validBmIds.has(targetId) || !validColIds.has(collectionId)) return null;
            return { ...base, type: 'move_bookmark' as const, targetId, entityKind: 'bookmark' as const, collectionId };
          }

          if (type === 'rename_collection') {
            const targetId = normalizeText(r.targetId, 80);
            const newTitle = normalizeText(r.newTitle, 80);
            if (!validColIds.has(targetId) || !newTitle) return null;
            return { ...base, type: 'rename_collection' as const, targetId, entityKind: 'collection' as const, newTitle };
          }

          if (type === 'nest_collection') {
            const targetId = normalizeText(r.targetId, 80);
            const parentCollectionId = normalizeText(r.parentCollectionId, 80);
            if (!validColIds.has(targetId) || !validColIds.has(parentCollectionId) || targetId === parentCollectionId) {
              return null;
            }
            return { ...base, type: 'nest_collection' as const, targetId, entityKind: 'collection' as const, parentCollectionId };
          }

          if (type === 'remove_duplicate') {
            const targetId = normalizeText(r.targetId, 80);
            const entityKind = r.entityKind === 'bookmark' ? 'bookmark' : 'application';
            const exists = entityKind === 'bookmark' ? validBmIds.has(targetId) : validAppIds.has(targetId);
            if (!exists) return null;
            return { ...base, type: 'remove_duplicate' as const, targetId, entityKind };
          }

          return null;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      res.json({
        summary:
          normalizeText(raw.summary, 300) ||
          `Analyzed ${totalItems} workspace items and prepared ${recommendations.length} suggestions.`,
        recommendations,
      });
    } catch (err) {
      sendGroqError(res, err);
    }
  });

  // 3. Natural Language AI Search
  app.post('/api/ai/search', requireSupabaseUser, async (req: AuthenticatedRequest, res) => {
    const query = normalizeText(req.body?.query, 300);
    if (!query) {
      res.status(400).json({ error: 'Enter a search question or phrase.' });
      return;
    }
    const snapshot = sanitizeSnapshot(req.body?.snapshot);

    // Build authoritative lookup map so AI can NEVER fabricate search results
    const lookup = new Map<
      string,
      { entityType: 'application' | 'collection' | 'project' | 'bookmark' | 'file'; title: string; subtitle?: string; url?: string }
    >();
    for (const a of snapshot.applications) {
      lookup.set(a.id, { entityType: 'application', title: a.name, subtitle: a.description, url: a.url });
    }
    for (const c of snapshot.collections) {
      lookup.set(c.id, { entityType: 'collection', title: c.title, subtitle: c.description });
    }
    for (const p of snapshot.projects) {
      lookup.set(p.id, { entityType: 'project', title: p.title, subtitle: p.status, url: p.url });
    }
    for (const b of snapshot.bookmarks) {
      lookup.set(b.id, { entityType: 'bookmark', title: b.title, subtitle: b.note, url: b.url });
    }
    for (const f of snapshot.files) {
      lookup.set(f.id, { entityType: 'file', title: f.name, subtitle: f.kind, url: f.url });
    }

    if (lookup.size === 0) {
      res.json({ intent: 'Your workspace has no saved items to search yet.', results: [] });
      return;
    }

    const system = `You are the NEXUS Natural Language Search Engine.
Given the user's conversational query and their ACTUAL saved workspace snapshot, identify the most relevant existing items.
Rules:
- ONLY return IDs that exist verbatim in the snapshot.
- NEVER invent items or URLs.
- Order results from most relevant to least relevant.
- Return at most 20 results.

JSON schema:
{
  "intent": "short 1-sentence summary of what the user is looking for",
  "results": [
    { "id": "exact existing id", "entityType": "application" | "collection" | "project" | "bookmark" | "file", "reason": "short phrase why it matches", "relevance": 0.0 to 1.0 }
  ]
}`;

    try {
      const raw = await callGroqJson<Record<string, unknown>>({
        system,
        user: `User query: "${query}"\n\nWorkspace snapshot:\n${JSON.stringify(snapshot)}`,
        temperature: 0.1,
        maxTokens: 1600,
      });

      const seen = new Set<string>();
      const rawResults = Array.isArray(raw.results) ? raw.results.slice(0, 25) : [];
      const results = rawResults
        .map((r: unknown) => {
          const obj = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
          const id = normalizeText(obj.id, 80);
          if (!id || seen.has(id)) return null;
          const actual = lookup.get(id);
          if (!actual) return null;
          seen.add(id);
          const relevance =
            typeof obj.relevance === 'number' && Number.isFinite(obj.relevance)
              ? Math.max(0, Math.min(1, obj.relevance))
              : 0.7;
          return {
            id,
            entityType: actual.entityType,
            title: actual.title,
            subtitle: actual.subtitle,
            url: actual.url,
            reason: normalizeText(obj.reason, 120) || 'Matched your search',
            relevance,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .sort((a, b) => b.relevance - a.relevance);

      res.json({
        intent:
          normalizeText(raw.intent, 200) ||
          (results.length > 0 ? `Found ${results.length} relevant workspace items.` : 'No matching items found in your workspace.'),
        results,
      });
    } catch (err) {
      sendGroqError(res, err);
    }
  });

  // 4. AI Project Assistant (real SSE streaming)
  app.post('/api/ai/project-assistant', requireSupabaseUser, async (req: AuthenticatedRequest, res) => {
    const projectContext = req.body?.projectContext;
    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
    const safeMessages: GroqMessage[] = rawMessages
      .map((m: unknown): GroqMessage | null => {
        const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
        const role: GroqMessage['role'] = obj.role === 'assistant' ? 'assistant' : 'user';
        const content = normalizeText(obj.content, 4000);
        if (!content) return null;
        return { role, content };
      })
      .filter((x: GroqMessage | null): x is GroqMessage => x !== null);

    if (safeMessages.length === 0 || safeMessages[safeMessages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Provide a message for the project assistant.' });
      return;
    }

    const config = getGroqConfig();
    if (!config.configured) {
      res.status(503).json({
        error: `Groq AI is not configured. Missing server environment variable: ${config.missing.join(', ')}.`,
        code: 'not_configured',
      });
      return;
    }

    const safeProjectContext = JSON.stringify(
      projectContext && typeof projectContext === 'object' ? projectContext : {}
    ).slice(0, 18_000);

    const system = `You are the NEXUS AI Project Assistant.
Give brief, direct answers using ONLY the project context JSON below.

Style rules (strict):
- Keep replies SHORT: 1-3 concise sentences OR up to 5 brief bullet points (under ~90 words unless the user asks for more detail).
- NO markdown tables, NO section headers, NO emojis.
- Skip filler intros ("Sure!", "Here's...") and closing offers ("Let me know if...").
- Go straight to the answer. Mention only the most relevant items.
- Do not fabricate saved items or claim to have read files without contentPreview. Mark any new tool ideas clearly as suggestions.

Project context JSON:
${safeProjectContext}`;

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      await streamGroqChat({
        messages: [{ role: 'system', content: system }, ...safeMessages],
        temperature: 0.25,
        maxTokens: 450,
        signal: abortController.signal,
        onDelta: (delta) => writeEvent({ type: 'delta', text: delta }),
      });
      writeEvent({ type: 'done' });
    } catch (err) {
      const message =
        err instanceof GroqServiceError
          ? err.message
          : 'Unable to complete AI assistant response.';
      writeEvent({ type: 'error', error: message });
    } finally {
      if (!res.writableEnded) res.end();
    }
  });

  // 5. AI Workspace Recommendations
  app.post('/api/ai/recommendations', requireSupabaseUser, async (req: AuthenticatedRequest, res) => {
    const snapshot = sanitizeSnapshot(req.body?.snapshot);
    const dismissedKeys = Array.isArray(req.body?.dismissedKeys)
      ? req.body.dismissedKeys
          .filter((k: unknown): k is string => typeof k === 'string')
          .map((k: string) => normalizeText(k, 120).toLowerCase())
          .slice(0, 120)
      : [];

    const existingDomains = new Set<string>();
    for (const a of snapshot.applications) {
      try {
        existingDomains.add(new URL(a.url).hostname.replace(/^www\./, '').toLowerCase());
      } catch {
        // ignore
      }
    }
    const existingNames = new Set(snapshot.applications.map((a) => a.name.toLowerCase()));
    const existingCols = new Set(snapshot.collections.map((c) => c.title.toLowerCase()));
    const dismissedSet = new Set(dismissedKeys);

    const system = `You are the NEXUS AI Recommendation Engine.
Analyze the user's actual workspace applications, collections, projects, and bookmarks.
Suggest 4-6 genuinely helpful, complementary resources they do NOT already have and have NOT dismissed.
Rules:
- Use ONLY real applications and valid official HTTPS URLs (for application/website types).
- Never duplicate an existing app, collection, or dismissed key.
- Explain clearly WHY each suggestion is relevant based on the user's actual workspace items.
- Keep descriptions and reasons short (1 sentence each). No emojis.

JSON schema:
{
  "recommendations": [
    {
      "name": "real tool, website, or collection name",
      "kind": "application" | "website" | "collection",
      "url": "https://official-url (omit or null for collection)",
      "description": "short description",
      "reason": "specific tie to items in this workspace"
    }
  ]
}`;

    try {
      const raw = await callGroqJson<Record<string, unknown>>({
        system,
        user: `Workspace snapshot:\n${JSON.stringify(snapshot)}\n\nAlready dismissed (DO NOT suggest these):\n${JSON.stringify(dismissedKeys)}`,
        temperature: 0.35,
        maxTokens: 1600,
      });

      const list = Array.isArray(raw.recommendations) ? raw.recommendations.slice(0, 10) : [];
      const recommendations = list
        .map((item: unknown, idx: number) => {
          const r = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const name = normalizeText(r.name, 80);
          const description = normalizeText(r.description, 160);
          const reason = normalizeText(r.reason, 180);
          const kind: 'application' | 'website' | 'collection' =
            r.kind === 'collection' ? 'collection' : r.kind === 'website' ? 'website' : 'application';
          if (!name || !description || !reason) return null;

          const url = kind === 'collection' ? undefined : sanitizeHttpUrl(r.url) || undefined;
          if (kind !== 'collection' && !url) return null;

          const key = (url ? `${kind}:${new URL(url).hostname.replace(/^www\./, '').toLowerCase()}` : `${kind}:${name.toLowerCase()}`);
          if (dismissedSet.has(key) || dismissedSet.has(name.toLowerCase())) return null;
          if (kind === 'collection' && existingCols.has(name.toLowerCase())) return null;
          if (kind === 'application' && existingNames.has(name.toLowerCase())) return null;
          if (url) {
            const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
            if (kind === 'application' && existingDomains.has(host)) return null;
          }

          return {
            id: `rec_${Date.now().toString(36)}_${idx}`,
            resourceKey: key,
            name,
            kind,
            url,
            description,
            reason,
            status: 'pending' as const,
            createdAt: Date.now(),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 6);

      res.json({ recommendations });
    } catch (err) {
      sendGroqError(res, err);
    }
  });

  // Return 404 JSON for unknown API routes
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const template = fs.readFileSync(indexPath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (/\.(js|css|svg|png|jpg|jpeg|webp|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

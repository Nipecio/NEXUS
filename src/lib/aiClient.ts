import type {
  AiChatMessage,
  AiOrganizeResponse,
  AiRecommendationItem,
  AiSearchResponse,
  AiStatus,
  ApplicationItem,
  BookmarkItem,
  Collection,
  FileItem,
  ProjectItem,
  RecentEntry,
  WorkspaceBlueprint,
} from '../types/nexus';
import { getSupabaseClient } from './supabase';
import { getProjectLaunchSites } from './projectLaunch';

async function getAccessToken(): Promise<string> {
  const client = await getSupabaseClient();
  if (!client) {
    throw new Error('Supabase client is not initialized.');
  }
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Please sign in again to use NEXUS AI.');
  }
  return token;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const msg =
      parsed && typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed with status ${res.status}.`;
    throw new Error(msg);
  }
  if (!parsed) {
    throw new Error('Received an invalid response from the server.');
  }
  return parsed as T;
}

export async function fetchAiStatus(): Promise<AiStatus> {
  try {
    const res = await fetch('/api/ai/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        configured: false,
        provider: 'groq',
        model: null,
        displayLabel: 'Powered by Groq',
        missing: ['GROQ_API_KEY', 'GROQ_MODEL'],
      };
    }
    return (await res.json()) as AiStatus;
  } catch {
    return {
      configured: false,
      provider: 'groq',
      model: null,
      displayLabel: 'Powered by Groq',
      missing: ['GROQ_API_KEY', 'GROQ_MODEL'],
    };
  }
}

export function buildWorkspaceSnapshot(input: {
  workspaceName: string;
  applications: ApplicationItem[];
  collections: Collection[];
  projects: ProjectItem[];
  bookmarks: BookmarkItem[];
  files: FileItem[];
  recent: RecentEntry[];
}) {
  return {
    workspaceName: input.workspaceName,
    applications: input.applications.slice(0, 180).map((a) => ({
      id: a.id,
      name: a.name,
      url: a.url,
      description: a.description,
      favorite: a.favorite,
      collectionIds: a.collectionIds,
    })),
    collections: input.collections.slice(0, 90).map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      parentId: c.parentId,
    })),
    projects: input.projects.slice(0, 80).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description,
      status: p.status,
      collectionId: p.collectionId,
      dueDate: p.dueDate,
      url: p.url,
      urls: (p.urls || []).map((u) => ({ title: u.title, url: u.url })),
    })),
    bookmarks: input.bookmarks.slice(0, 160).map((b) => ({
      id: b.id,
      title: b.title,
      url: b.url,
      note: b.note,
      collectionId: b.collectionId,
    })),
    files: input.files.slice(0, 120).map((f) => ({
      id: f.id,
      name: f.name,
      kind: f.kind,
      url: f.url,
      contentPreview: f.content ? f.content.slice(0, 400) : undefined,
      collectionId: f.collectionId,
    })),
    recentTitles: input.recent.slice(0, 15).map((r) => r.title),
  };
}

export function buildProjectContext(
  project: ProjectItem,
  collections: Collection[],
  applications: ApplicationItem[],
  bookmarks: BookmarkItem[],
  files: FileItem[]
) {
  const collection = project.collectionId
    ? collections.find((c) => c.id === project.collectionId) || null
    : null;
  const linkedApps = project.collectionId
    ? applications.filter((a) => a.collectionIds.includes(project.collectionId!))
    : [];
  const linkedBookmarks = project.collectionId
    ? bookmarks.filter((b) => b.collectionId === project.collectionId)
    : [];
  const linkedFiles = project.collectionId
    ? files.filter((f) => f.collectionId === project.collectionId)
    : [];
  const launchSites = getProjectLaunchSites(project, applications, bookmarks, files);

  return {
    project: {
      id: project.id,
      title: project.title,
      description: project.description || null,
      status: project.status,
      dueDate: project.dueDate || null,
      primaryUrl: project.url || null,
      collectionTitle: collection?.title || null,
    },
    launchWebsites: launchSites.map((s) => ({
      title: s.title,
      url: s.url,
      source: s.source,
    })),
    linkedApplications: linkedApps.map((a) => ({
      name: a.name,
      url: a.url,
      description: a.description || null,
    })),
    linkedBookmarks: linkedBookmarks.map((b) => ({
      title: b.title,
      url: b.url,
      note: b.note || null,
    })),
    linkedNotesAndFiles: linkedFiles.map((f) => ({
      name: f.name,
      kind: f.kind,
      url: f.url || null,
      hasReadableContent: Boolean(f.content && f.content.trim()),
      contentPreview: f.content ? f.content.slice(0, 1800) : null,
    })),
    counts: {
      launchSites: launchSites.length,
      linkedApps: linkedApps.length,
      linkedBookmarks: linkedBookmarks.length,
      linkedFiles: linkedFiles.length,
    },
  };
}

export async function generateWorkspaceBlueprint(
  prompt: string,
  signal?: AbortSignal
): Promise<WorkspaceBlueprint> {
  const token = await getAccessToken();
  const res = await fetch('/api/ai/workspace-builder', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ prompt }),
  });
  return parseJsonResponse<WorkspaceBlueprint>(res);
}

export async function analyzeWorkspaceOrganization(
  snapshot: ReturnType<typeof buildWorkspaceSnapshot>,
  signal?: AbortSignal
): Promise<AiOrganizeResponse> {
  const token = await getAccessToken();
  const res = await fetch('/api/ai/organize', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ snapshot }),
  });
  return parseJsonResponse<AiOrganizeResponse>(res);
}

export async function runAiNaturalSearch(
  query: string,
  snapshot: ReturnType<typeof buildWorkspaceSnapshot>,
  signal?: AbortSignal
): Promise<AiSearchResponse> {
  const token = await getAccessToken();
  const res = await fetch('/api/ai/search', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, snapshot }),
  });
  return parseJsonResponse<AiSearchResponse>(res);
}

export async function fetchAiRecommendations(
  snapshot: ReturnType<typeof buildWorkspaceSnapshot>,
  dismissedKeys: string[],
  signal?: AbortSignal
): Promise<AiRecommendationItem[]> {
  const token = await getAccessToken();
  const res = await fetch('/api/ai/recommendations', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ snapshot, dismissedKeys }),
  });
  const data = await parseJsonResponse<{ recommendations: AiRecommendationItem[] }>(res);
  return Array.isArray(data.recommendations) ? data.recommendations : [];
}

export async function streamProjectAssistantMessage(options: {
  projectContext: ReturnType<typeof buildProjectContext>;
  messages: Pick<AiChatMessage, 'role' | 'content'>[];
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<string> {
  const token = await getAccessToken();
  const res = await fetch('/api/ai/project-assistant', {
    method: 'POST',
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      projectContext: options.projectContext,
      messages: options.messages,
    }),
  });

  if (!res.ok) {
    await parseJsonResponse(res); // throws formatted error
  }
  if (!res.body) {
    throw new Error('Streaming response is unavailable.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let accumulated = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const block of events) {
      const line = block.trim();
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw) continue;
      const evt = JSON.parse(raw) as { type?: string; text?: string; error?: string };
      if (evt.type === 'delta' && typeof evt.text === 'string') {
        accumulated += evt.text;
        options.onDelta(evt.text);
      } else if (evt.type === 'error') {
        throw new Error(evt.error || 'AI assistant stream failed.');
      } else if (evt.type === 'done') {
        return accumulated;
      }
    }
  }

  return accumulated;
}

/* ---------- Best-effort Supabase RLS Persistence ---------- */
// Syncs directly to Supabase tables defined in supabase/nexus_ai_schema.sql
// when those tables exist on the user's Supabase project. Silently no-ops
// if the optional SQL migration has not yet been applied.

export async function syncConversationToSupabase(params: {
  workspaceId: string;
  projectId: string;
  messages: AiChatMessage[];
}): Promise<void> {
  try {
    const client = await getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;

    await client.from('nexus_ai_conversations').upsert({
      id: `${userId}_${params.projectId}`,
      user_id: userId,
      workspace_id: params.workspaceId,
      project_id: params.projectId,
      messages: params.messages.slice(-40),
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Migration not applied yet — local per-user storage remains active
  }
}

export async function deleteConversationFromSupabase(projectId: string): Promise<void> {
  try {
    const client = await getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;
    await client.from('nexus_ai_conversations').delete().eq('id', `${userId}_${projectId}`);
  } catch {
    // ignore if table not created
  }
}

export async function syncRecommendationsToSupabase(
  workspaceId: string,
  items: AiRecommendationItem[]
): Promise<void> {
  try {
    const client = await getSupabaseClient();
    if (!client || items.length === 0) return;
    const { data: userData } = await client.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;

    await client.from('nexus_ai_recommendations').upsert(
      items.map((item) => ({
        id: item.id,
        user_id: userId,
        workspace_id: workspaceId,
        resource_key: item.resourceKey,
        name: item.name,
        kind: item.kind,
        url: item.url || null,
        description: item.description,
        reason: item.reason,
        status: item.status,
        updated_at: new Date().toISOString(),
      }))
    );
  } catch {
    // ignore if table not created
  }
}

export async function logAiHistoryToSupabase(params: {
  workspaceId: string;
  feature: 'workspace_builder' | 'organization' | 'search' | 'project_assistant' | 'recommendations';
  summary: string;
  payload?: unknown;
}): Promise<void> {
  try {
    const client = await getSupabaseClient();
    if (!client) return;
    const { data: userData } = await client.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) return;

    await client.from('nexus_ai_history').insert({
      id: `aih_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      user_id: userId,
      workspace_id: params.workspaceId,
      feature: params.feature,
      summary: params.summary.slice(0, 300),
      payload: params.payload ?? null,
    });
  } catch {
    // ignore if table not created
  }
}

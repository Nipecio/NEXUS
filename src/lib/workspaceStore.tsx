import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AiChatMessage,
  AiProjectConversation,
  AiRecommendationItem,
  ApplicationItem,
  BookmarkItem,
  Collection,
  EntityType,
  FileItem,
  HomeSectionConfig,
  HomeSectionId,
  IconName,
  IndicatorTone,
  OrgRecommendation,
  ProjectItem,
  ProjectLaunchUrl,
  ProjectStatus,
  ToastMessage,
  Workspace,
  WorkspaceBlueprint,
  WorkspaceData,
  WorkspacePreferences,
} from '../types/nexus';
import {
  POPULAR_APPS_CATALOG,
  normalizeAppUrlKey,
  type CatalogApp,
} from './appCatalog';
import {
  deleteConversationFromSupabase,
  logAiHistoryToSupabase,
  syncConversationToSupabase,
  syncRecommendationsToSupabase,
} from './aiClient';
import { fetchWorkspaceFromSupabase, syncWorkspaceToSupabase } from './workspaceSupabaseSync';

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'favorites', label: 'Favorites', visible: true, collapsed: false, order: 0 },
  { id: 'collections', label: 'Collections', visible: true, collapsed: false, order: 1 },
  { id: 'recent', label: 'Recently used', visible: true, collapsed: false, order: 2 },
];

function buildStarterApplications(workspaceId: string): ApplicationItem[] {
  const now = Date.now();
  return POPULAR_APPS_CATALOG.filter((app) => app.starter).map((app, idx) => ({
    id: uid('app'),
    workspaceId,
    name: app.name,
    url: app.url,
    description: app.description,
    icon: app.icon,
    favorite: false,
    favoriteOrder: idx,
    collectionIds: [],
    createdAt: now + idx,
    updatedAt: now + idx,
  }));
}

export function createEmptyWorkspaceData(displayName = '', seedStarters = true): WorkspaceData {
  const defaultWorkspace: Workspace = {
    id: uid('ws'),
    name: 'Personal',
    icon: 'layers',
    createdAt: Date.now(),
  };
  return {
    workspaces: [defaultWorkspace],
    activeWorkspaceId: defaultWorkspace.id,
    collections: [],
    applications: seedStarters ? buildStarterApplications(defaultWorkspace.id) : [],
    projects: [],
    bookmarks: [],
    files: [],
    recent: [],
    catalogSeeded: true,
    aiConversations: {},
    aiRecommendations: [],
    aiDismissedRecKeys: [],
    preferences: {
      displayName,
      collectionsLayout: 'grid',
      applicationsLayout: 'grid',
      sidebarCollapsed: false,
      homeSections: DEFAULT_HOME_SECTIONS,
    },
  };
}

function getStorageKey(userId: string): string {
  return `nexus_workspace_v1_${userId}`;
}

function loadWorkspaceData(userId: string, fallbackDisplayName: string): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return createEmptyWorkspaceData(fallbackDisplayName);
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
    if (!Array.isArray(parsed.workspaces) || parsed.workspaces.length === 0) {
      return createEmptyWorkspaceData(fallbackDisplayName);
    }
    const base = createEmptyWorkspaceData(fallbackDisplayName);
    const activeId = parsed.workspaces.some((w) => w.id === parsed.activeWorkspaceId)
      ? String(parsed.activeWorkspaceId)
      : parsed.workspaces[0].id;
    const savedSections = Array.isArray(parsed.preferences?.homeSections)
      ? parsed.preferences!.homeSections
      : DEFAULT_HOME_SECTIONS;
    const sectionIds = new Set(savedSections.map((s) => s.id));
    const mergedSections = [
      ...savedSections,
      ...DEFAULT_HOME_SECTIONS.filter((s) => !sectionIds.has(s.id)),
    ].sort((a, b) => a.order - b.order);

    const existingApps = Array.isArray(parsed.applications) ? parsed.applications : [];
    const shouldSeed = existingApps.length === 0 && !parsed.catalogSeeded;
    const starterUrls = new Set(
      POPULAR_APPS_CATALOG.filter((a) => a.starter).map((a) => normalizeAppUrlKey(a.url))
    );
    const cleanedOnceKey = `nexus_unfav_seed_v2_${userId}`;
    let cleanedApps = existingApps;
    if (!shouldSeed && existingApps.length > 0) {
      try {
        if (!window.localStorage.getItem(cleanedOnceKey)) {
          // One-time cleanup of previously auto-pinned starter favorites
          cleanedApps = existingApps.map((a) =>
            a.favorite && starterUrls.has(normalizeAppUrlKey(a.url)) && !a.lastOpenedAt
              ? { ...a, favorite: false }
              : a
          );
          window.localStorage.setItem(cleanedOnceKey, '1');
        }
      } catch {
        // ignore storage errors
      }
    }

    return {
      workspaces: parsed.workspaces,
      activeWorkspaceId: activeId,
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      applications: shouldSeed ? buildStarterApplications(activeId) : cleanedApps,
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      files: Array.isArray(parsed.files) ? parsed.files : [],
      recent: Array.isArray(parsed.recent) ? parsed.recent : [],
      catalogSeeded: true,
      aiConversations:
        parsed.aiConversations && typeof parsed.aiConversations === 'object'
          ? parsed.aiConversations
          : {},
      aiRecommendations: Array.isArray(parsed.aiRecommendations) ? parsed.aiRecommendations : [],
      aiDismissedRecKeys: Array.isArray(parsed.aiDismissedRecKeys) ? parsed.aiDismissedRecKeys : [],
      preferences: {
        ...base.preferences,
        ...(parsed.preferences || {}),
        displayName: parsed.preferences?.displayName ?? fallbackDisplayName,
        homeSections: mergedSections,
      },
    };
  } catch {
    return createEmptyWorkspaceData(fallbackDisplayName);
  }
}

function collectDescendantIds(collections: Collection[], rootId: string): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const c of collections) {
      if (c.parentId && result.has(c.parentId) && !result.has(c.id)) {
        result.add(c.id);
        added = true;
      }
    }
  }
  return result;
}

interface WorkspaceContextValue {
  data: WorkspaceData;
  activeWorkspace: Workspace;
  workspaceCollections: Collection[];
  workspaceApplications: ApplicationItem[];
  workspaceProjects: ProjectItem[];
  workspaceBookmarks: BookmarkItem[];
  workspaceFiles: FileItem[];
  workspaceRecent: WorkspaceData['recent'];
  toasts: ToastMessage[];
  pushToast: (title: string, description?: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  // Workspaces
  switchWorkspace: (id: string) => void;
  createWorkspace: (name: string, icon?: IconName, brandSlug?: string, description?: string) => Workspace;
  renameWorkspace: (id: string, name: string) => void;
  updateWorkspace: (id: string, patch: Partial<Pick<Workspace, 'name' | 'description' | 'icon' | 'brandSlug'>>) => void;
  reorderWorkspaces: (orderedIds: string[]) => void;
  deleteWorkspace: (id: string) => void;

  // Preferences & Home Sections
  updatePreferences: (patch: Partial<WorkspacePreferences>) => void;
  toggleSectionVisibility: (id: HomeSectionId) => void;
  toggleSectionCollapse: (id: HomeSectionId) => void;
  moveSection: (id: HomeSectionId, direction: 'up' | 'down') => void;
  reorderSections: (orderedIds: HomeSectionId[]) => void;

  // Collections
  createCollection: (input: {
    title: string;
    description?: string;
    parentId?: string | null;
    icon?: IconName;
    brandSlug?: string;
    tone?: IndicatorTone;
  }) => Collection;
  updateCollection: (id: string, patch: Partial<Omit<Collection, 'id' | 'workspaceId' | 'createdAt'>>) => void;
  duplicateCollection: (id: string) => Collection | null;
  deleteCollection: (id: string) => void;
  moveCollection: (id: string, targetParentId: string | null) => boolean;
  getCollectionItemCount: (id: string, includeChildren?: boolean) => number;
  getCollectionBreadcrumbs: (id: string) => Collection[];

  // Applications
  createApplication: (input: {
    name: string;
    url: string;
    localPath?: string;
    category?: string;
    description?: string;
    icon?: IconName;
    brandSlug?: string;
    favorite?: boolean;
    collectionIds?: string[];
  }) => ApplicationItem;
  updateApplication: (id: string, patch: Partial<Omit<ApplicationItem, 'id' | 'workspaceId' | 'createdAt'>>) => void;
  deleteApplication: (id: string) => void;
  toggleApplicationFavorite: (id: string) => void;
  reorderApplications: (orderedIds: string[], favoritesOnly?: boolean) => void;
  toggleApplicationInCollection: (appId: string, collectionId: string) => void;
  addCatalogApps: (items: CatalogApp[], favorite?: boolean) => number;

  // Projects
  createProject: (input: {
    title: string;
    description?: string;
    status?: ProjectStatus;
    icon?: IconName;
    brandSlug?: string;
    collectionId?: string | null;
    dueDate?: string;
    url?: string;
    urls?: ProjectLaunchUrl[];
  }) => ProjectItem;
  updateProject: (id: string, patch: Partial<Omit<ProjectItem, 'id' | 'workspaceId' | 'createdAt'>>) => void;
  deleteProject: (id: string) => void;

  // Bookmarks
  createBookmark: (input: {
    title: string;
    url: string;
    note?: string;
    collectionId?: string | null;
  }) => BookmarkItem;
  updateBookmark: (id: string, patch: Partial<Omit<BookmarkItem, 'id' | 'workspaceId' | 'createdAt'>>) => void;
  deleteBookmark: (id: string) => void;

  // Files
  createFile: (input: {
    name: string;
    kind: FileItem['kind'];
    content?: string;
    url?: string;
    mimeType?: string;
    sizeBytes?: number;
    collectionId?: string | null;
  }) => FileItem;
  updateFile: (id: string, patch: Partial<Omit<FileItem, 'id' | 'workspaceId' | 'createdAt'>>) => void;
  deleteFile: (id: string) => void;

  // Recent & data management
  recordAccess: (entry: {
    entityType: EntityType;
    entityId: string;
    title: string;
    subtitle?: string;
    icon?: IconName;
    url?: string;
  }) => void;
  clearRecent: () => void;
  exportWorkspaceJson: () => string;
  importWorkspaceJson: (raw: string) => { ok: boolean; message: string };
  resetWorkspaceData: () => void;

  // NEXUS AI persistence & actions
  workspaceRecommendations: AiRecommendationItem[];
  dismissedRecommendationKeys: string[];
  getProjectConversation: (projectId: string) => AiChatMessage[];
  saveProjectConversation: (projectId: string, messages: AiChatMessage[]) => void;
  clearProjectConversation: (projectId: string) => void;
  replaceWorkspaceRecommendations: (items: AiRecommendationItem[]) => void;
  acceptRecommendation: (id: string) => void;
  dismissRecommendation: (id: string) => void;
  applyWorkspaceBlueprint: (blueprint: WorkspaceBlueprint) => Workspace;
  applyOrgRecommendation: (rec: OrgRecommendation) => boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  userId,
  defaultDisplayName,
  children,
}: {
  userId: string;
  defaultDisplayName: string;
  children: React.ReactNode;
}) {
  const [data, setData] = useState<WorkspaceData>(() =>
    loadWorkspaceData(userId, defaultDisplayName)
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const skipNextCloudSyncRef = useRef(false);

  // Switch dataset & hydrate from Supabase when authenticated user changes
  useEffect(() => {
    let cancelled = false;
    const local = loadWorkspaceData(userId, defaultDisplayName);
    skipNextCloudSyncRef.current = true;
    setData(local);

    void fetchWorkspaceFromSupabase(userId).then((remote) => {
      if (cancelled) return;
      if (remote && Array.isArray(remote.workspaces) && remote.workspaces.length > 0) {
        skipNextCloudSyncRef.current = true;
        setData(remote);
      } else {
        void syncWorkspaceToSupabase(userId, local);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userId, defaultDisplayName]);

  // Persist changes locally and sync to Supabase
  useEffect(() => {
    try {
      window.localStorage.setItem(getStorageKey(userId), JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
    if (skipNextCloudSyncRef.current) {
      skipNextCloudSyncRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void syncWorkspaceToSupabase(userId, data);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [data, userId]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, description?: string, tone: ToastMessage['tone'] = 'default') => {
      const id = uid('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3400);
    },
    []
  );

  const activeWorkspace = useMemo(
    () => data.workspaces.find((w) => w.id === data.activeWorkspaceId) || data.workspaces[0],
    [data.workspaces, data.activeWorkspaceId]
  );

  const wsId = activeWorkspace.id;

  const workspaceCollections = useMemo(
    () =>
      data.collections
        .filter((c) => c.workspaceId === wsId)
        .sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
    [data.collections, wsId]
  );

  const workspaceApplications = useMemo(
    () =>
      data.applications
        .filter((a) => a.workspaceId === wsId)
        .sort((a, b) => a.favoriteOrder - b.favoriteOrder || a.createdAt - b.createdAt),
    [data.applications, wsId]
  );

  const workspaceProjects = useMemo(
    () =>
      data.projects
        .filter((p) => p.workspaceId === wsId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [data.projects, wsId]
  );

  const workspaceBookmarks = useMemo(
    () =>
      data.bookmarks
        .filter((b) => b.workspaceId === wsId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [data.bookmarks, wsId]
  );

  const workspaceFiles = useMemo(
    () =>
      data.files
        .filter((f) => f.workspaceId === wsId)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [data.files, wsId]
  );

  const workspaceRecent = useMemo(
    () =>
      data.recent
        .filter((r) => r.workspaceId === wsId)
        .sort((a, b) => b.accessedAt - a.accessedAt)
        .slice(0, 40),
    [data.recent, wsId]
  );

  // Workspaces
  const switchWorkspace = useCallback((id: string) => {
    const now = Date.now();
    setData((prev) =>
      prev.workspaces.some((w) => w.id === id)
        ? {
            ...prev,
            activeWorkspaceId: id,
            workspaces: prev.workspaces.map((w) => (w.id === id ? { ...w, lastOpenedAt: now } : w)),
          }
        : prev
    );
  }, []);

  const createWorkspace = useCallback(
    (name: string, icon: IconName = 'layers', brandSlug?: string, description?: string): Workspace => {
      const now = Date.now();
      const ws: Workspace = {
        id: uid('ws'),
        name: name.trim() || 'Untitled workspace',
        description: description?.trim() || undefined,
        icon,
        brandSlug,
        lastOpenedAt: now,
        createdAt: now,
      };
      setData((prev) => ({
        ...prev,
        workspaces: [...prev.workspaces, ws],
        activeWorkspaceId: ws.id,
      }));
      return ws;
    },
    []
  );

  const renameWorkspace = useCallback((id: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setData((prev) => ({
      ...prev,
      workspaces: prev.workspaces.map((w) => (w.id === id ? { ...w, name: trimmed } : w)),
    }));
  }, []);

  const updateWorkspace = useCallback(
    (id: string, patch: Partial<Pick<Workspace, 'name' | 'description' | 'icon' | 'brandSlug'>>) => {
      setData((prev) => ({
        ...prev,
        workspaces: prev.workspaces.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }));
    },
    []
  );

  const reorderWorkspaces = useCallback((orderedIds: string[]) => {
    setData((prev) => {
      const byId = new Map(prev.workspaces.map((w) => [w.id, w]));
      const reordered: Workspace[] = [];
      orderedIds.forEach((id, idx) => {
        const ws = byId.get(id);
        if (ws) {
          reordered.push({ ...ws, order: idx });
          byId.delete(id);
        }
      });
      for (const ws of byId.values()) {
        reordered.push({ ...ws, order: reordered.length });
      }
      return { ...prev, workspaces: reordered };
    });
  }, []);

  const deleteWorkspace = useCallback((id: string) => {
    setData((prev) => {
      if (prev.workspaces.length <= 1) return prev;
      const nextWorkspaces = prev.workspaces.filter((w) => w.id !== id);
      const nextActive =
        prev.activeWorkspaceId === id ? nextWorkspaces[0].id : prev.activeWorkspaceId;
      return {
        ...prev,
        workspaces: nextWorkspaces,
        activeWorkspaceId: nextActive,
        collections: prev.collections.filter((c) => c.workspaceId !== id),
        applications: prev.applications.filter((a) => a.workspaceId !== id),
        projects: prev.projects.filter((p) => p.workspaceId !== id),
        bookmarks: prev.bookmarks.filter((b) => b.workspaceId !== id),
        files: prev.files.filter((f) => f.workspaceId !== id),
        recent: prev.recent.filter((r) => r.workspaceId !== id),
      };
    });
  }, []);

  // Preferences
  const updatePreferences = useCallback((patch: Partial<WorkspacePreferences>) => {
    setData((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const toggleSectionVisibility = useCallback((id: HomeSectionId) => {
    setData((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        homeSections: prev.preferences.homeSections.map((s) =>
          s.id === id ? { ...s, visible: !s.visible } : s
        ),
      },
    }));
  }, []);

  const toggleSectionCollapse = useCallback((id: HomeSectionId) => {
    setData((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        homeSections: prev.preferences.homeSections.map((s) =>
          s.id === id ? { ...s, collapsed: !s.collapsed } : s
        ),
      },
    }));
  }, []);

  const moveSection = useCallback((id: HomeSectionId, direction: 'up' | 'down') => {
    setData((prev) => {
      const sorted = [...prev.preferences.homeSections].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((s) => s.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return prev;
      [sorted[idx], sorted[swapIdx]] = [sorted[swapIdx], sorted[idx]];
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          homeSections: sorted.map((s, order) => ({ ...s, order })),
        },
      };
    });
  }, []);

  const reorderSections = useCallback((orderedIds: HomeSectionId[]) => {
    setData((prev) => {
      const byId = new Map(prev.preferences.homeSections.map((s) => [s.id, s]));
      const next = orderedIds
        .map((id) => byId.get(id))
        .filter((s): s is HomeSectionConfig => Boolean(s))
        .map((s, order) => ({ ...s, order }));
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          homeSections: next,
        },
      };
    });
  }, []);

  // Collections
  const createCollection = useCallback(
    (input: {
      title: string;
      description?: string;
      parentId?: string | null;
      icon?: IconName;
      brandSlug?: string;
      tone?: IndicatorTone;
    }): Collection => {
      const now = Date.now();
      const collection: Collection = {
        id: uid('col'),
        workspaceId: wsId,
        parentId: input.parentId ?? null,
        title: input.title.trim() || 'Untitled collection',
        description: input.description?.trim() || undefined,
        icon: input.icon || 'folder',
        brandSlug: input.brandSlug,
        tone: input.tone || 'default',
        order: workspaceCollections.length,
        collapsed: false,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        collections: [...prev.collections, collection],
      }));
      return collection;
    },
    [wsId, workspaceCollections.length]
  );

  const updateCollection = useCallback(
    (id: string, patch: Partial<Omit<Collection, 'id' | 'workspaceId' | 'createdAt'>>) => {
      setData((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c
        ),
        recent:
          patch.title !== undefined
            ? prev.recent.map((r) =>
                r.entityType === 'collection' && r.entityId === id
                  ? { ...r, title: patch.title! }
                  : r
              )
            : prev.recent,
      }));
    },
    []
  );

  const duplicateCollection = useCallback(
    (id: string): Collection | null => {
      const source = data.collections.find((c) => c.id === id);
      if (!source) return null;
      const now = Date.now();
      const copy: Collection = {
        ...source,
        id: uid('col'),
        title: `${source.title} (Copy)`,
        order: data.collections.length,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        collections: [...prev.collections, copy],
      }));
      return copy;
    },
    [data.collections]
  );

  const deleteCollection = useCallback((id: string) => {
    setData((prev) => {
      const idsToRemove = collectDescendantIds(prev.collections, id);
      return {
        ...prev,
        collections: prev.collections.filter((c) => !idsToRemove.has(c.id)),
        applications: prev.applications.map((a) => ({
          ...a,
          collectionIds: a.collectionIds.filter((cid) => !idsToRemove.has(cid)),
        })),
        projects: prev.projects.map((p) =>
          p.collectionId && idsToRemove.has(p.collectionId) ? { ...p, collectionId: null } : p
        ),
        bookmarks: prev.bookmarks.map((b) =>
          b.collectionId && idsToRemove.has(b.collectionId) ? { ...b, collectionId: null } : b
        ),
        files: prev.files.map((f) =>
          f.collectionId && idsToRemove.has(f.collectionId) ? { ...f, collectionId: null } : f
        ),
        recent: prev.recent.filter(
          (r) => !(r.entityType === 'collection' && idsToRemove.has(r.entityId))
        ),
      };
    });
  }, []);

  const moveCollection = useCallback(
    (id: string, targetParentId: string | null): boolean => {
      if (id === targetParentId) return false;
      const descendants = collectDescendantIds(data.collections, id);
      if (targetParentId && descendants.has(targetParentId)) {
        return false; // prevent circular nesting
      }
      setData((prev) => ({
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === id ? { ...c, parentId: targetParentId, updatedAt: Date.now() } : c
        ),
      }));
      return true;
    },
    [data.collections]
  );

  const getCollectionItemCount = useCallback(
    (id: string, includeChildren = true): number => {
      const targetIds = includeChildren
        ? collectDescendantIds(workspaceCollections, id)
        : new Set([id]);
      let count = 0;
      for (const a of workspaceApplications) {
        if (a.collectionIds.some((cid) => targetIds.has(cid))) count++;
      }
      for (const p of workspaceProjects) {
        if (p.collectionId && targetIds.has(p.collectionId)) count++;
      }
      for (const b of workspaceBookmarks) {
        if (b.collectionId && targetIds.has(b.collectionId)) count++;
      }
      for (const f of workspaceFiles) {
        if (f.collectionId && targetIds.has(f.collectionId)) count++;
      }
      return count;
    },
    [workspaceCollections, workspaceApplications, workspaceProjects, workspaceBookmarks, workspaceFiles]
  );

  const getCollectionBreadcrumbs = useCallback(
    (id: string): Collection[] => {
      const map = new Map(workspaceCollections.map((c) => [c.id, c]));
      const trail: Collection[] = [];
      let current = map.get(id);
      const visited = new Set<string>();
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        trail.unshift(current);
        current = current.parentId ? map.get(current.parentId) : undefined;
      }
      return trail;
    },
    [workspaceCollections]
  );

  // Applications
  const createApplication = useCallback(
    (input: {
      name: string;
      url: string;
      description?: string;
      icon?: IconName;
      brandSlug?: string;
      favorite?: boolean;
      collectionIds?: string[];
    }): ApplicationItem => {
      const now = Date.now();
      const app: ApplicationItem = {
        id: uid('app'),
        workspaceId: wsId,
        name: input.name.trim() || 'Untitled application',
        url: input.url.trim(),
        description: input.description?.trim() || undefined,
        icon: input.icon || 'globe',
        brandSlug: input.brandSlug,
        favorite: input.favorite ?? false,
        favoriteOrder: workspaceApplications.length,
        collectionIds: input.collectionIds || [],
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        applications: [...prev.applications, app],
      }));
      return app;
    },
    [wsId, workspaceApplications.length]
  );

  const updateApplication = useCallback(
    (id: string, patch: Partial<Omit<ApplicationItem, 'id' | 'workspaceId' | 'createdAt'>>) => {
      setData((prev) => ({
        ...prev,
        applications: prev.applications.map((a) =>
          a.id === id ? { ...a, ...patch, updatedAt: Date.now() } : a
        ),
      }));
    },
    []
  );

  const deleteApplication = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      applications: prev.applications.filter((a) => a.id !== id),
      recent: prev.recent.filter((r) => !(r.entityType === 'application' && r.entityId === id)),
    }));
  }, []);

  const toggleApplicationFavorite = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      applications: prev.applications.map((a) =>
        a.id === id ? { ...a, favorite: !a.favorite, updatedAt: Date.now() } : a
      ),
    }));
  }, []);

  const reorderApplications = useCallback((orderedIds: string[], favoritesOnly = false) => {
    setData((prev) => {
      const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      return {
        ...prev,
        applications: prev.applications.map((a) => {
          if (favoritesOnly && !a.favorite) return a;
          const nextOrder = orderMap.get(a.id);
          return nextOrder !== undefined ? { ...a, favoriteOrder: nextOrder } : a;
        }),
      };
    });
  }, []);

  const toggleApplicationInCollection = useCallback((appId: string, collectionId: string) => {
    setData((prev) => ({
      ...prev,
      applications: prev.applications.map((a) => {
        if (a.id !== appId) return a;
        const exists = a.collectionIds.includes(collectionId);
        return {
          ...a,
          collectionIds: exists
            ? a.collectionIds.filter((cid) => cid !== collectionId)
            : [...a.collectionIds, collectionId],
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const addCatalogApps = useCallback(
    (items: CatalogApp[], favorite = false): number => {
      let addedCount = 0;
      setData((prev) => {
        const existingKeys = new Set(
          prev.applications
            .filter((a) => a.workspaceId === wsId)
            .map((a) => normalizeAppUrlKey(a.url))
        );
        const now = Date.now();
        const baseOrder = prev.applications.filter((a) => a.workspaceId === wsId).length;
        const toAdd: ApplicationItem[] = [];
        for (const item of items) {
          const key = normalizeAppUrlKey(item.url);
          if (existingKeys.has(key)) continue;
          existingKeys.add(key);
          toAdd.push({
            id: uid('app'),
            workspaceId: wsId,
            name: item.name,
            url: item.url,
            description: item.description,
            icon: item.icon,
            favorite,
            favoriteOrder: baseOrder + toAdd.length,
            collectionIds: [],
            createdAt: now + toAdd.length,
            updatedAt: now + toAdd.length,
          });
        }
        addedCount = toAdd.length;
        if (toAdd.length === 0) return prev;
        return {
          ...prev,
          catalogSeeded: true,
          applications: [...prev.applications, ...toAdd],
        };
      });
      return addedCount;
    },
    [wsId]
  );

  // Projects
  const createProject = useCallback(
    (input: {
      title: string;
      description?: string;
      status?: ProjectStatus;
      icon?: IconName;
      brandSlug?: string;
      collectionId?: string | null;
      dueDate?: string;
      url?: string;
      urls?: ProjectLaunchUrl[];
    }): ProjectItem => {
      const now = Date.now();
      const project: ProjectItem = {
        id: uid('prj'),
        workspaceId: wsId,
        title: input.title.trim() || 'Untitled project',
        description: input.description?.trim() || undefined,
        status: input.status || 'Active',
        icon: input.icon || 'briefcase',
        brandSlug: input.brandSlug,
        collectionId: input.collectionId ?? null,
        dueDate: input.dueDate || undefined,
        url: input.url?.trim() || undefined,
        urls: input.urls && input.urls.length > 0 ? input.urls : undefined,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        projects: [...prev.projects, project],
      }));
      return project;
    },
    [wsId]
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Omit<ProjectItem, 'id' | 'workspaceId' | 'createdAt'>>) => {
      setData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p
        ),
      }));
    },
    []
  );

  const deleteProject = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      projects: prev.projects.filter((p) => p.id !== id),
      recent: prev.recent.filter((r) => !(r.entityType === 'project' && r.entityId === id)),
    }));
  }, []);

  // Bookmarks
  const createBookmark = useCallback(
    (input: {
      title: string;
      url: string;
      note?: string;
      collectionId?: string | null;
    }): BookmarkItem => {
      const now = Date.now();
      const bookmark: BookmarkItem = {
        id: uid('bm'),
        workspaceId: wsId,
        title: input.title.trim() || 'Untitled bookmark',
        url: input.url.trim(),
        note: input.note?.trim() || undefined,
        collectionId: input.collectionId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        bookmarks: [...prev.bookmarks, bookmark],
      }));
      return bookmark;
    },
    [wsId]
  );

  const updateBookmark = useCallback(
    (id: string, patch: Partial<Omit<BookmarkItem, 'id' | 'workspaceId' | 'createdAt'>>) => {
      setData((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.map((b) =>
          b.id === id ? { ...b, ...patch, updatedAt: Date.now() } : b
        ),
      }));
    },
    []
  );

  const deleteBookmark = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      bookmarks: prev.bookmarks.filter((b) => b.id !== id),
      recent: prev.recent.filter((r) => !(r.entityType === 'bookmark' && r.entityId === id)),
    }));
  }, []);

  // Files
  const createFile = useCallback(
    (input: {
      name: string;
      kind: FileItem['kind'];
      content?: string;
      url?: string;
      mimeType?: string;
      sizeBytes?: number;
      collectionId?: string | null;
    }): FileItem => {
      const now = Date.now();
      const file: FileItem = {
        id: uid('file'),
        workspaceId: wsId,
        name: input.name.trim() || 'Untitled file',
        kind: input.kind,
        content: input.content,
        url: input.url?.trim() || undefined,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        collectionId: input.collectionId ?? null,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        files: [...prev.files, file],
      }));
      return file;
    },
    [wsId]
  );

  const updateFile = useCallback(
    (id: string, patch: Partial<Omit<FileItem, 'id' | 'workspaceId' | 'createdAt'>>) => {
      setData((prev) => ({
        ...prev,
        files: prev.files.map((f) =>
          f.id === id ? { ...f, ...patch, updatedAt: Date.now() } : f
        ),
      }));
    },
    []
  );

  const deleteFile = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      files: prev.files.filter((f) => f.id !== id),
      recent: prev.recent.filter((r) => !(r.entityType === 'file' && r.entityId === id)),
    }));
  }, []);

  // Recent
  const recordAccess = useCallback(
    (entry: {
      entityType: EntityType;
      entityId: string;
      title: string;
      subtitle?: string;
      icon?: IconName;
      url?: string;
    }) => {
      const now = Date.now();
      setData((prev) => {
        const filtered = prev.recent.filter(
          (r) =>
            !(
              r.workspaceId === wsId &&
              r.entityType === entry.entityType &&
              r.entityId === entry.entityId
            )
        );
        const nextEntry = {
          id: uid('rec'),
          workspaceId: wsId,
          ...entry,
          accessedAt: now,
        };
        return {
          ...prev,
          recent: [nextEntry, ...filtered].slice(0, 60),
          applications:
            entry.entityType === 'application'
              ? prev.applications.map((a) =>
                  a.id === entry.entityId ? { ...a, lastOpenedAt: now } : a
                )
              : prev.applications,
          projects:
            entry.entityType === 'project'
              ? prev.projects.map((p) =>
                  p.id === entry.entityId ? { ...p, lastOpenedAt: now } : p
                )
              : prev.projects,
          bookmarks:
            entry.entityType === 'bookmark'
              ? prev.bookmarks.map((b) =>
                  b.id === entry.entityId ? { ...b, lastOpenedAt: now } : b
                )
              : prev.bookmarks,
          files:
            entry.entityType === 'file'
              ? prev.files.map((f) =>
                  f.id === entry.entityId ? { ...f, lastOpenedAt: now } : f
                )
              : prev.files,
        };
      });
    },
    [wsId]
  );

  const clearRecent = useCallback(() => {
    setData((prev) => ({
      ...prev,
      recent: prev.recent.filter((r) => r.workspaceId !== wsId),
    }));
  }, [wsId]);

  const exportWorkspaceJson = useCallback(() => {
    return JSON.stringify(data, null, 2);
  }, [data]);

  const importWorkspaceJson = useCallback((raw: string) => {
    try {
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>;
      if (!Array.isArray(parsed.workspaces) || parsed.workspaces.length === 0) {
        return { ok: false, message: 'Invalid backup file: missing workspaces.' };
      }
      setData((prev) => ({
        ...prev,
        ...parsed,
        workspaces: parsed.workspaces!,
        activeWorkspaceId: parsed.activeWorkspaceId || parsed.workspaces![0].id,
        collections: Array.isArray(parsed.collections) ? parsed.collections : [],
        applications: Array.isArray(parsed.applications) ? parsed.applications : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
        files: Array.isArray(parsed.files) ? parsed.files : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        preferences: {
          ...prev.preferences,
          ...(parsed.preferences || {}),
        },
      }));
      return { ok: true, message: 'Workspace backup restored.' };
    } catch {
      return { ok: false, message: 'Could not parse JSON backup file.' };
    }
  }, []);

  const resetWorkspaceData = useCallback(() => {
    setData(createEmptyWorkspaceData(defaultDisplayName, false));
  }, [defaultDisplayName]);

  // NEXUS AI persistence & actions
  const workspaceRecommendations = useMemo(
    () =>
      (data.aiRecommendations || []).filter(
        (r) => !r.workspaceId || r.workspaceId === wsId
      ),
    [data.aiRecommendations, wsId]
  );

  const dismissedRecommendationKeys = useMemo(
    () => data.aiDismissedRecKeys || [],
    [data.aiDismissedRecKeys]
  );

  const getProjectConversation = useCallback(
    (projectId: string): AiChatMessage[] => {
      return data.aiConversations?.[projectId]?.messages || [];
    },
    [data.aiConversations]
  );

  const saveProjectConversation = useCallback(
    (projectId: string, messages: AiChatMessage[]) => {
      const nextConv: AiProjectConversation = {
        projectId,
        workspaceId: wsId,
        messages: messages.slice(-40),
        updatedAt: Date.now(),
      };
      setData((prev) => ({
        ...prev,
        aiConversations: {
          ...(prev.aiConversations || {}),
          [projectId]: nextConv,
        },
      }));
      void syncConversationToSupabase({
        workspaceId: wsId,
        projectId,
        messages: nextConv.messages,
      });
    },
    [wsId]
  );

  const clearProjectConversation = useCallback((projectId: string) => {
    setData((prev) => {
      const nextMap = { ...(prev.aiConversations || {}) };
      delete nextMap[projectId];
      return { ...prev, aiConversations: nextMap };
    });
    void deleteConversationFromSupabase(projectId);
  }, []);

  const replaceWorkspaceRecommendations = useCallback(
    (items: AiRecommendationItem[]) => {
      const tagged = items.map((item) => ({ ...item, workspaceId: wsId }));
      setData((prev) => {
        const otherWs = (prev.aiRecommendations || []).filter(
          (r) => r.workspaceId && r.workspaceId !== wsId
        );
        const existingHistory = (prev.aiRecommendations || []).filter(
          (r) => (!r.workspaceId || r.workspaceId === wsId) && r.status !== 'pending'
        );
        const newKeys = new Set(tagged.map((t) => t.resourceKey));
        return {
          ...prev,
          aiRecommendations: [
            ...otherWs,
            ...tagged,
            ...existingHistory.filter((h) => !newKeys.has(h.resourceKey)).slice(0, 40),
          ],
        };
      });
      void syncRecommendationsToSupabase(wsId, tagged);
    },
    [wsId]
  );

  const acceptRecommendation = useCallback(
    (id: string) => {
      const target = (data.aiRecommendations || []).find((r) => r.id === id);
      if (!target) return;
      if (target.kind === 'collection') {
        createCollection({
          title: target.name,
          description: target.description,
          icon: 'folder',
        });
      } else if (target.kind === 'application' && target.url) {
        createApplication({
          name: target.name,
          url: target.url,
          description: target.description,
          icon: 'globe',
          favorite: false,
        });
      } else if (target.kind === 'website' && target.url) {
        createBookmark({
          title: target.name,
          url: target.url,
          note: target.description,
        });
      }

      const updated: AiRecommendationItem = { ...target, status: 'added', workspaceId: wsId };
      setData((prev) => ({
        ...prev,
        aiRecommendations: (prev.aiRecommendations || []).map((r) =>
          r.id === id ? updated : r
        ),
      }));
      void syncRecommendationsToSupabase(wsId, [updated]);
      void logAiHistoryToSupabase({
        workspaceId: wsId,
        feature: 'recommendations',
        summary: `Added recommended ${target.kind}: ${target.name}`,
      });
    },
    [data.aiRecommendations, wsId, createCollection, createApplication, createBookmark]
  );

  const dismissRecommendation = useCallback(
    (id: string) => {
      const target = (data.aiRecommendations || []).find((r) => r.id === id);
      if (!target) return;
      const updated: AiRecommendationItem = { ...target, status: 'dismissed', workspaceId: wsId };
      setData((prev) => ({
        ...prev,
        aiRecommendations: (prev.aiRecommendations || []).map((r) =>
          r.id === id ? updated : r
        ),
        aiDismissedRecKeys: Array.from(
          new Set([...(prev.aiDismissedRecKeys || []), target.resourceKey, target.name.toLowerCase()])
        ).slice(-120),
      }));
      void syncRecommendationsToSupabase(wsId, [updated]);
    },
    [data.aiRecommendations, wsId]
  );

  const applyWorkspaceBlueprint = useCallback((blueprint: WorkspaceBlueprint): Workspace => {
    const now = Date.now();
    const newWs: Workspace = {
      id: uid('ws'),
      name: blueprint.workspaceName.trim() || 'New Workspace',
      icon: blueprint.icon || 'layers',
      createdAt: now,
    };

    const colIdByTitle = new Map<string, string>();
    const newCols: Collection[] = [];
    // Pass 1: root collections
    for (const c of blueprint.collections) {
      const colId = uid('col');
      colIdByTitle.set(c.title.toLowerCase(), colId);
      newCols.push({
        id: colId,
        workspaceId: newWs.id,
        parentId: null,
        title: c.title.trim(),
        description: c.description?.trim() || undefined,
        icon: c.icon || 'folder',
        tone: 'default',
        order: newCols.length,
        collapsed: false,
        createdAt: now + newCols.length,
        updatedAt: now + newCols.length,
      });
    }
    // Pass 2: link nested parentId if parentTitle matches another suggested collection
    for (let i = 0; i < blueprint.collections.length; i++) {
      const parentTitle = blueprint.collections[i].parentTitle;
      if (parentTitle) {
        const parentId = colIdByTitle.get(parentTitle.toLowerCase());
        if (parentId && parentId !== newCols[i].id) {
          newCols[i].parentId = parentId;
        }
      }
    }

    const newApps: ApplicationItem[] = blueprint.applications.map((a, idx) => {
      const cid = a.collection ? colIdByTitle.get(a.collection.toLowerCase()) : undefined;
      return {
        id: uid('app'),
        workspaceId: newWs.id,
        name: a.name.trim(),
        url: a.url.trim(),
        description: a.description?.trim() || undefined,
        icon: a.icon || 'globe',
        favorite: false,
        favoriteOrder: idx,
        collectionIds: cid ? [cid] : [],
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });

    const newBookmarks: BookmarkItem[] = blueprint.bookmarks.map((b, idx) => {
      const cid = b.collection ? colIdByTitle.get(b.collection.toLowerCase()) : undefined;
      return {
        id: uid('bm'),
        workspaceId: newWs.id,
        title: b.title.trim(),
        url: b.url.trim(),
        note: b.note?.trim() || undefined,
        collectionId: cid || null,
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });

    const newProjects: ProjectItem[] = blueprint.projects.map((p, idx) => {
      const cid = p.collection ? colIdByTitle.get(p.collection.toLowerCase()) : undefined;
      return {
        id: uid('prj'),
        workspaceId: newWs.id,
        title: p.title.trim(),
        description: p.description?.trim() || undefined,
        status: p.status === 'Planning' ? 'Planning' : 'Active',
        icon: 'briefcase',
        collectionId: cid || null,
        urls: p.urls.map((u, uIdx) => ({
          id: uid('site') + uIdx,
          title: u.title,
          url: u.url,
        })),
        createdAt: now + idx,
        updatedAt: now + idx,
      };
    });

    setData((prev) => ({
      ...prev,
      workspaces: [...prev.workspaces, newWs],
      activeWorkspaceId: newWs.id,
      collections: [...prev.collections, ...newCols],
      applications: [...prev.applications, ...newApps],
      bookmarks: [...prev.bookmarks, ...newBookmarks],
      projects: [...prev.projects, ...newProjects],
    }));

    void logAiHistoryToSupabase({
      workspaceId: newWs.id,
      feature: 'workspace_builder',
      summary: `Created workspace "${newWs.name}" with ${newCols.length} collections, ${newApps.length} apps, ${newBookmarks.length} bookmarks, ${newProjects.length} projects`,
    });

    return newWs;
  }, []);

  const applyOrgRecommendation = useCallback(
    (rec: OrgRecommendation): boolean => {
      if (rec.type === 'create_collection' && rec.collectionTitle) {
        const created = createCollection({
          title: rec.collectionTitle,
          description: rec.description,
          icon: 'folder',
        });
        const appSet = new Set(rec.targetAppIds || []);
        const bmSet = new Set(rec.targetBookmarkIds || []);
        const fileSet = new Set(rec.targetFileIds || []);
        if (appSet.size || bmSet.size || fileSet.size) {
          setData((prev) => ({
            ...prev,
            applications: prev.applications.map((a) =>
              appSet.has(a.id) && !a.collectionIds.includes(created.id)
                ? { ...a, collectionIds: [...a.collectionIds, created.id], updatedAt: Date.now() }
                : a
            ),
            bookmarks: prev.bookmarks.map((b) =>
              bmSet.has(b.id) ? { ...b, collectionId: created.id, updatedAt: Date.now() } : b
            ),
            files: prev.files.map((f) =>
              fileSet.has(f.id) ? { ...f, collectionId: created.id, updatedAt: Date.now() } : f
            ),
          }));
        }
        void logAiHistoryToSupabase({
          workspaceId: wsId,
          feature: 'organization',
          summary: `Created collection "${rec.collectionTitle}"`,
        });
        return true;
      }

      if (rec.type === 'move_application' && rec.targetId && rec.collectionId) {
        setData((prev) => ({
          ...prev,
          applications: prev.applications.map((a) =>
            a.id === rec.targetId && !a.collectionIds.includes(rec.collectionId!)
              ? { ...a, collectionIds: [...a.collectionIds, rec.collectionId!], updatedAt: Date.now() }
              : a
          ),
        }));
        return true;
      }

      if (rec.type === 'move_bookmark' && rec.targetId && rec.collectionId) {
        updateBookmark(rec.targetId, { collectionId: rec.collectionId });
        return true;
      }

      if (rec.type === 'rename_collection' && rec.targetId && rec.newTitle) {
        updateCollection(rec.targetId, { title: rec.newTitle });
        return true;
      }

      if (rec.type === 'nest_collection' && rec.targetId && rec.parentCollectionId) {
        return moveCollection(rec.targetId, rec.parentCollectionId);
      }

      if (rec.type === 'remove_duplicate' && rec.targetId) {
        if (rec.entityKind === 'bookmark') deleteBookmark(rec.targetId);
        else deleteApplication(rec.targetId);
        return true;
      }

      return false;
    },
    [wsId, createCollection, updateBookmark, updateCollection, moveCollection, deleteBookmark, deleteApplication]
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      activeWorkspace,
      workspaceCollections,
      workspaceApplications,
      workspaceProjects,
      workspaceBookmarks,
      workspaceFiles,
      workspaceRecent,
      toasts,
      pushToast,
      dismissToast,
      switchWorkspace,
      createWorkspace,
      renameWorkspace,
      updateWorkspace,
      reorderWorkspaces,
      deleteWorkspace,
      updatePreferences,
      toggleSectionVisibility,
      toggleSectionCollapse,
      moveSection,
      reorderSections,
      createCollection,
      updateCollection,
      duplicateCollection,
      deleteCollection,
      moveCollection,
      getCollectionItemCount,
      getCollectionBreadcrumbs,
      createApplication,
      updateApplication,
      deleteApplication,
      toggleApplicationFavorite,
      reorderApplications,
      toggleApplicationInCollection,
      addCatalogApps,
      createProject,
      updateProject,
      deleteProject,
      createBookmark,
      updateBookmark,
      deleteBookmark,
      createFile,
      updateFile,
      deleteFile,
      recordAccess,
      clearRecent,
      exportWorkspaceJson,
      importWorkspaceJson,
      resetWorkspaceData,
      workspaceRecommendations,
      dismissedRecommendationKeys,
      getProjectConversation,
      saveProjectConversation,
      clearProjectConversation,
      replaceWorkspaceRecommendations,
      acceptRecommendation,
      dismissRecommendation,
      applyWorkspaceBlueprint,
      applyOrgRecommendation,
    }),
    [
      data,
      activeWorkspace,
      workspaceCollections,
      workspaceApplications,
      workspaceProjects,
      workspaceBookmarks,
      workspaceFiles,
      workspaceRecent,
      toasts,
      pushToast,
      dismissToast,
      switchWorkspace,
      createWorkspace,
      renameWorkspace,
      updateWorkspace,
      reorderWorkspaces,
      deleteWorkspace,
      updatePreferences,
      toggleSectionVisibility,
      toggleSectionCollapse,
      moveSection,
      reorderSections,
      createCollection,
      updateCollection,
      duplicateCollection,
      deleteCollection,
      moveCollection,
      getCollectionItemCount,
      getCollectionBreadcrumbs,
      createApplication,
      updateApplication,
      deleteApplication,
      toggleApplicationFavorite,
      reorderApplications,
      toggleApplicationInCollection,
      addCatalogApps,
      createProject,
      updateProject,
      deleteProject,
      createBookmark,
      updateBookmark,
      deleteBookmark,
      createFile,
      updateFile,
      deleteFile,
      recordAccess,
      clearRecent,
      exportWorkspaceJson,
      importWorkspaceJson,
      resetWorkspaceData,
      workspaceRecommendations,
      dismissedRecommendationKeys,
      getProjectConversation,
      saveProjectConversation,
      clearProjectConversation,
      replaceWorkspaceRecommendations,
      acceptRecommendation,
      dismissRecommendation,
      applyWorkspaceBlueprint,
      applyOrgRecommendation,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return ctx;
}

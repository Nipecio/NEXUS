export type NavRoute =
  | 'home'
  | 'applications'
  | 'collections'
  | 'projects'
  | 'launcher'
  | 'bookmarks'
  | 'files'
  | 'recent'
  | 'ai'
  | 'settings'
  | 'help';

export type IconName =
  | 'layers'
  | 'folder'
  | 'code'
  | 'terminal'
  | 'globe'
  | 'book'
  | 'briefcase'
  | 'compass'
  | 'cpu'
  | 'database'
  | 'file-text'
  | 'figma'
  | 'layout'
  | 'mail'
  | 'music'
  | 'palette'
  | 'pen-tool'
  | 'server'
  | 'shield'
  | 'sliders'
  | 'smartphone'
  | 'star'
  | 'target'
  | 'video'
  | 'zap'
  | 'archive'
  | 'box'
  | 'bookmark'
  | 'calendar'
  | 'camera'
  | 'cloud'
  | 'command'
  | 'git-branch';

export type IndicatorTone =
  | 'default'
  | 'white'
  | 'silver'
  | 'stone'
  | 'zinc'
  | 'amber'
  | 'emerald'
  | 'rose';

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  icon: IconName;
  brandSlug?: string;
  order?: number;
  lastOpenedAt?: number;
  createdAt: number;
}

export interface Collection {
  id: string;
  workspaceId: string;
  parentId: string | null;
  title: string;
  description?: string;
  icon: IconName;
  brandSlug?: string;
  tone: IndicatorTone;
  order: number;
  collapsed: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ApplicationItem {
  id: string;
  workspaceId: string;
  name: string;
  url: string;
  localPath?: string;
  category?: string;
  description?: string;
  icon: IconName;
  brandSlug?: string;
  favorite: boolean;
  favoriteOrder: number;
  collectionIds: string[];
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
}

export type ProjectStatus = 'Active' | 'Planning' | 'Paused' | 'Done';

export interface ProjectLaunchUrl {
  id: string;
  title: string;
  url: string;
  brandSlug?: string;
}

export interface ProjectItem {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  status: ProjectStatus;
  icon: IconName;
  brandSlug?: string;
  collectionId: string | null;
  dueDate?: string;
  url?: string;
  urls?: ProjectLaunchUrl[];
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
}

export interface BookmarkItem {
  id: string;
  workspaceId: string;
  title: string;
  url: string;
  note?: string;
  collectionId: string | null;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
}

export type FileKind = 'note' | 'link' | 'local';

export interface FileItem {
  id: string;
  workspaceId: string;
  name: string;
  kind: FileKind;
  content?: string;
  url?: string;
  mimeType?: string;
  sizeBytes?: number;
  collectionId: string | null;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
}

export type EntityType = 'application' | 'collection' | 'project' | 'bookmark' | 'file';

export interface RecentEntry {
  id: string;
  workspaceId: string;
  entityType: EntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  icon?: IconName;
  url?: string;
  accessedAt: number;
}

export type HomeSectionId = 'favorites' | 'collections' | 'recent';

export interface HomeSectionConfig {
  id: HomeSectionId;
  label: string;
  visible: boolean;
  collapsed: boolean;
  order: number;
}

export interface WorkspacePreferences {
  displayName: string;
  collectionsLayout: 'grid' | 'list';
  applicationsLayout: 'grid' | 'list';
  sidebarCollapsed: boolean;
  homeSections: HomeSectionConfig[];
}

export interface WorkspaceData {
  workspaces: Workspace[];
  activeWorkspaceId: string;
  collections: Collection[];
  applications: ApplicationItem[];
  projects: ProjectItem[];
  bookmarks: BookmarkItem[];
  files: FileItem[];
  recent: RecentEntry[];
  preferences: WorkspacePreferences;
  catalogSeeded?: boolean;
  aiConversations?: Record<string, AiProjectConversation>;
  aiRecommendations?: AiRecommendationItem[];
  aiDismissedRecKeys?: string[];
}

export type AuthView = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';

export type AuthConfigState =
  | { status: 'loading' }
  | { status: 'ready'; url: string; anonKey: string }
  | {
      status: 'error';
      reason: 'missing_env' | 'invalid_url' | 'service_role_detected' | 'network_error';
      message: string;
      missing?: string[];
    };

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone?: 'default' | 'success' | 'error';
}

export interface ContextMenuEntry {
  id: string;
  label: string;
  icon?: IconName | 'open' | 'pin' | 'unpin' | 'folder-plus' | 'edit' | 'trash' | 'copy' | 'palette' | 'duplicate' | 'plus' | 'arrow-up' | 'arrow-down' | 'eye-off' | 'logout';
  danger?: boolean;
  separatorBefore?: boolean;
  shortcut?: string;
  onSelect: () => void;
}

/* ---------- NEXUS AI Types ---------- */

export type AiHubTab =
  | 'builder'
  | 'organize'
  | 'search'
  | 'assistant'
  | 'recommendations';

export interface AiStatus {
  configured: boolean;
  provider: 'groq';
  model: string | null;
  displayLabel: string;
  missing: string[];
}

export interface BlueprintCollection {
  id: string;
  title: string;
  description: string;
  parentTitle: string | null;
  icon: IconName;
}

export interface BlueprintApplication {
  id: string;
  name: string;
  url: string;
  description: string;
  collection: string | null;
  icon: IconName;
}

export interface BlueprintBookmark {
  id: string;
  title: string;
  url: string;
  note: string;
  collection: string | null;
}

export interface BlueprintProject {
  id: string;
  title: string;
  description: string;
  status: 'Active' | 'Planning';
  collection: string | null;
  urls: { title: string; url: string }[];
}

export interface WorkspaceBlueprint {
  workspaceName: string;
  description: string;
  icon: IconName;
  collections: BlueprintCollection[];
  applications: BlueprintApplication[];
  bookmarks: BlueprintBookmark[];
  projects: BlueprintProject[];
}

export interface OrgRecommendation {
  id: string;
  type:
    | 'create_collection'
    | 'move_application'
    | 'move_bookmark'
    | 'rename_collection'
    | 'nest_collection'
    | 'remove_duplicate';
  title: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  targetId?: string;
  entityKind?: 'application' | 'bookmark' | 'collection' | 'file';
  collectionId?: string;
  parentCollectionId?: string;
  collectionTitle?: string;
  description?: string;
  newTitle?: string;
  targetAppIds?: string[];
  targetBookmarkIds?: string[];
  targetFileIds?: string[];
}

export interface AiOrganizeResponse {
  summary: string;
  recommendations: OrgRecommendation[];
}

export interface AiSearchResult {
  id: string;
  entityType: EntityType;
  title: string;
  subtitle?: string;
  url?: string;
  reason: string;
  relevance: number;
}

export interface AiSearchResponse {
  intent: string;
  results: AiSearchResult[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
}

export interface AiProjectConversation {
  projectId: string;
  workspaceId: string;
  messages: AiChatMessage[];
  updatedAt: number;
}

export interface AiRecommendationItem {
  id: string;
  resourceKey: string;
  name: string;
  kind: 'application' | 'website' | 'collection';
  url?: string;
  description: string;
  reason: string;
  status: 'pending' | 'added' | 'dismissed';
  createdAt: number;
  workspaceId?: string;
}

export type DashboardWidgetType =
  | 'quick-notes'
  | 'tasks'
  | 'pinned-websites'
  | 'recently-opened'
  | 'favorite-apps';

export interface DashboardWidgetConfig {
  id: string;
  type: DashboardWidgetType;
  title: string;
  visible: boolean;
  order: number;
}

export interface DashboardTask {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

declare global {
  interface Window {
    nexusDesktop?: {
      isElectron: boolean;
      platform: string;
      launchApp: (payload: {
        url?: string;
        name?: string;
        slug?: string;
        localPath?: string;
      }) => Promise<{ ok: boolean; mode?: string; error?: string }>;
      pickLocalApp?: () => Promise<{
        canceled: boolean;
        filePath?: string;
        name?: string;
      }>;
      openExternal?: (url: string) => Promise<{ ok: boolean; error?: string }>;
      listIntegrations?: () => Promise<IntegrationStatus[]>;
      connectIntegration?: (payload: {
        providerId: string;
        token?: string;
      }) => Promise<{ ok: boolean; account?: string; error?: string }>;
      disconnectIntegration?: (providerId: string) => Promise<{ ok: boolean; error?: string }>;
      universalSearch?: (payload: {
        query: string;
        filter?: UniversalSearchFilter;
      }) => Promise<{
        results: UniversalSearchResult[];
        errors: { provider: string; message: string }[];
        connectedProviders: string[];
      }>;
    };
  }
}

export type UniversalSearchFilter = 'all' | 'files' | 'emails' | 'documents' | 'messages' | 'code';

export interface IntegrationStatus {
  id: string;
  name: string;
  description: string;
  permissions: string;
  authType: 'token' | 'oauth';
  configured: boolean;
  connected: boolean;
  account: string | null;
}

export interface UniversalSearchResult {
  provider: string;
  title: string;
  description: string;
  url: string;
  resultType: Exclude<UniversalSearchFilter, 'all'>;
  updatedAt: string | null;
  icon: string;
}


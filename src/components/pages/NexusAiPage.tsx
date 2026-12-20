import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Briefcase,
  Check,
  ExternalLink,
  FileText,
  Folder,
  FolderTree,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AiHubTab,
  AiSearchResponse,
  AiStatus,
  NavRoute,
  OrgRecommendation,
  WorkspaceBlueprint,
} from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import {
  analyzeWorkspaceOrganization,
  buildWorkspaceSnapshot,
  fetchAiRecommendations,
  fetchAiStatus,
  generateWorkspaceBlueprint,
  runAiNaturalSearch,
} from '../../lib/aiClient';
import { extractDomain, openExternalUrl, sanitizeExternalUrl } from '../../lib/supabase';
import { BrandLogo, FileBrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { WorkspaceIcon } from '../../lib/icons';
import { Button, EmptyState } from '../ui/Primitives';
import { ProjectAssistantPanel } from '../ai/ProjectAssistantPanel';

const BUILDER_EXAMPLES = [
  "I'm starting a web development project.",
  'I need a workspace for school.',
  'Create a workspace for managing my business.',
  'I want to organize my video editing workflow.',
];

const SEARCH_EXAMPLES = [
  'Find my web development tools',
  'Show my school bookmarks',
  'Where is my design or creative collection?',
  'Find everything related to my active project',
];

const ORG_TYPE_LABEL: Record<OrgRecommendation['type'], string> = {
  create_collection: 'New collection',
  move_application: 'Move app',
  move_bookmark: 'Move bookmark',
  rename_collection: 'Rename',
  nest_collection: 'Nest collection',
  remove_duplicate: 'Duplicate',
};

const TABS: { id: AiHubTab; label: string; icon: React.ReactNode }[] = [
  { id: 'builder', label: 'Workspace Builder', icon: <Wand2 className="w-3.5 h-3.5" /> },
  { id: 'organize', label: 'Organization', icon: <FolderTree className="w-3.5 h-3.5" /> },
  { id: 'search', label: 'AI Search', icon: <Search className="w-3.5 h-3.5" /> },
  { id: 'assistant', label: 'Project Assistant', icon: <MessageSquare className="w-3.5 h-3.5" /> },
  { id: 'recommendations', label: 'Recommendations', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

export function NexusAiPage({
  initialTab = 'builder',
  initialProjectId = null,
  onNavigate,
  onOpenCollection,
  onOpenFile,
}: {
  initialTab?: AiHubTab;
  initialProjectId?: string | null;
  onNavigate: (route: NavRoute) => void;
  onOpenCollection: (id: string) => void;
  onOpenFile: (id: string) => void;
}) {
  const {
    activeWorkspace,
    workspaceApplications,
    workspaceCollections,
    workspaceProjects,
    workspaceBookmarks,
    workspaceFiles,
    workspaceRecent,
    workspaceRecommendations,
    dismissedRecommendationKeys,
    replaceWorkspaceRecommendations,
    acceptRecommendation,
    dismissRecommendation,
    applyWorkspaceBlueprint,
    applyOrgRecommendation,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [tab, setTab] = useState<AiHubTab>(initialTab);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    void fetchAiStatus().then((status) => {
      if (active) setAiStatus(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const snapshot = useMemo(
    () =>
      buildWorkspaceSnapshot({
        workspaceName: activeWorkspace.name,
        applications: workspaceApplications,
        collections: workspaceCollections,
        projects: workspaceProjects,
        bookmarks: workspaceBookmarks,
        files: workspaceFiles,
        recent: workspaceRecent,
      }),
    [
      activeWorkspace.name,
      workspaceApplications,
      workspaceCollections,
      workspaceProjects,
      workspaceBookmarks,
      workspaceFiles,
      workspaceRecent,
    ]
  );

  /* ---------- 1. Workspace Builder State ---------- */
  const [builderPrompt, setBuilderPrompt] = useState('');
  const [builderLoading, setBuilderLoading] = useState(false);
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [blueprint, setBlueprint] = useState<WorkspaceBlueprint | null>(null);
  const [newAppName, setNewAppName] = useState('');
  const [newAppUrl, setNewAppUrl] = useState('');
  const [newColTitle, setNewColTitle] = useState('');

  const handleGenerateBlueprint = async (override?: string) => {
    const prompt = (override ?? builderPrompt).trim();
    if (!prompt || builderLoading) return;
    setBuilderPrompt(prompt);
    setBuilderLoading(true);
    setBuilderError(null);
    try {
      const result = await generateWorkspaceBlueprint(prompt);
      setBlueprint(result);
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : 'Could not generate workspace preview.');
    } finally {
      setBuilderLoading(false);
    }
  };

  const handleCreateFromBlueprint = () => {
    if (!blueprint) return;
    const created = applyWorkspaceBlueprint(blueprint);
    pushToast('Workspace created', `${created.name} is ready.`, 'success');
    setBlueprint(null);
    setBuilderPrompt('');
    onNavigate('home');
  };

  const handleAddCustomBlueprintApp = () => {
    if (!blueprint) return;
    const name = newAppName.trim();
    const safeUrl = sanitizeExternalUrl(newAppUrl);
    if (!name || !safeUrl) {
      setBuilderError('Enter both an application name and a valid URL.');
      return;
    }
    setBlueprint({
      ...blueprint,
      applications: [
        ...blueprint.applications,
        {
          id: `custom_app_${Date.now()}`,
          name,
          url: safeUrl,
          description: '',
          collection: blueprint.collections[0]?.title || null,
          icon: 'globe',
        },
      ],
    });
    setNewAppName('');
    setNewAppUrl('');
    setBuilderError(null);
  };

  const handleAddCustomBlueprintCollection = () => {
    if (!blueprint) return;
    const title = newColTitle.trim();
    if (!title) return;
    setBlueprint({
      ...blueprint,
      collections: [
        ...blueprint.collections,
        {
          id: `custom_col_${Date.now()}`,
          title,
          description: '',
          parentTitle: null,
          icon: 'folder',
        },
      ],
    });
    setNewColTitle('');
  };

  /* ---------- 2. Organization State ---------- */
  const [orgLoading, setOrgLoading] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);
  const [orgSummary, setOrgSummary] = useState<string | null>(null);
  const [orgRecs, setOrgRecs] = useState<OrgRecommendation[]>([]);

  const handleAnalyzeOrg = async () => {
    if (orgLoading) return;
    setOrgLoading(true);
    setOrgError(null);
    try {
      const res = await analyzeWorkspaceOrganization(snapshot);
      setOrgSummary(res.summary);
      setOrgRecs(res.recommendations);
    } catch (err) {
      setOrgError(err instanceof Error ? err.message : 'Unable to analyze workspace.');
    } finally {
      setOrgLoading(false);
    }
  };

  const handleApproveOrg = (rec: OrgRecommendation) => {
    const ok = applyOrgRecommendation(rec);
    if (ok) {
      setOrgRecs((prev) => prev.map((r) => (r.id === rec.id ? { ...r, status: 'approved' } : r)));
      pushToast('Change applied', rec.title, 'success');
    } else {
      pushToast('Could not apply change', 'The referenced item may have changed.', 'error');
    }
  };

  const handleRejectOrg = (id: string) => {
    setOrgRecs((prev) => prev.map((r) => (r.id === id ? { ...r, status: 'rejected' } : r)));
  };

  const handleAcceptAllOrg = () => {
    const pending = orgRecs.filter((r) => r.status === 'pending');
    let applied = 0;
    const updatedIds = new Set<string>();
    for (const rec of pending) {
      if (applyOrgRecommendation(rec)) {
        applied++;
        updatedIds.add(rec.id);
      }
    }
    setOrgRecs((prev) =>
      prev.map((r) => (updatedIds.has(r.id) ? { ...r, status: 'approved' } : r))
    );
    if (applied > 0) {
      pushToast('Applied recommendations', `${applied} organization changes saved.`, 'success');
    }
  };

  /* ---------- 3. Natural Language Search State ---------- */
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<AiSearchResponse | null>(null);

  const handleAiSearch = async (override?: string) => {
    const q = (override ?? searchQuery).trim();
    if (!q || searchLoading) return;
    setSearchQuery(q);
    setSearchLoading(true);
    setSearchError(null);
    try {
      const res = await runAiNaturalSearch(q, snapshot);
      setSearchResult(res);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to run AI search.');
    } finally {
      setSearchLoading(false);
    }
  };

  const groupedSearch = useMemo(() => {
    if (!searchResult) return [];
    const groups = new Map<string, AiSearchResponse['results']>();
    for (const item of searchResult.results) {
      const key = item.entityType;
      const list = groups.get(key) || [];
      list.push(item);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [searchResult]);

  const openSearchResult = (item: AiSearchResponse['results'][number]) => {
    if (item.entityType === 'collection') {
      onOpenCollection(item.id);
    } else if (item.entityType === 'file') {
      onOpenFile(item.id);
    } else if (item.url) {
      openExternalUrl(item.url);
      recordAccess({
        entityType: item.entityType,
        entityId: item.id,
        title: item.title,
        subtitle: item.subtitle,
        url: item.url,
      });
    } else if (item.entityType === 'project') {
      onNavigate('projects');
    } else if (item.entityType === 'bookmark') {
      onNavigate('bookmarks');
    } else {
      onNavigate('applications');
    }
  };

  /* ---------- 4. Project Assistant State ---------- */
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    initialProjectId || workspaceProjects[0]?.id || ''
  );

  useEffect(() => {
    if (initialProjectId && workspaceProjects.some((p) => p.id === initialProjectId)) {
      setSelectedProjectId(initialProjectId);
    } else if (!workspaceProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(workspaceProjects[0]?.id || '');
    }
  }, [initialProjectId, workspaceProjects, selectedProjectId]);

  const selectedProject =
    workspaceProjects.find((p) => p.id === selectedProjectId) || null;

  /* ---------- 5. Recommendations State ---------- */
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const pendingRecs = workspaceRecommendations.filter((r) => r.status === 'pending');
  const historyRecs = workspaceRecommendations.filter((r) => r.status !== 'pending');

  const handleRefreshRecommendations = async () => {
    if (recLoading) return;
    setRecLoading(true);
    setRecError(null);
    try {
      const items = await fetchAiRecommendations(snapshot, dismissedRecommendationKeys);
      replaceWorkspaceRecommendations(items);
      pushToast(
        'Recommendations updated',
        items.length > 0 ? `${items.length} suggestions tailored to ${activeWorkspace.name}.` : 'No new suggestions right now.'
      );
    } catch (err) {
      setRecError(err instanceof Error ? err.message : 'Could not fetch recommendations.');
    } finally {
      setRecLoading(false);
    }
  };

  const pendingOrgCount = orgRecs.filter((r) => r.status === 'pending').length;

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      {/* Header */}
      <header className="pb-5 border-b border-[#1C1C1C]">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">NEXUS AI</h1>
      </header>

      {/* Configuration Notice (only shown if server reports missing Groq env vars) */}
      {aiStatus && !aiStatus.configured && (
        <div className="mt-4 flex items-start gap-2.5 px-3.5 py-2.5 rounded-md border border-[#3A2F1F] bg-[#100D08] text-[12.5px] text-[#E0B97C]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            Groq AI is not configured yet. Set{' '}
            <code className="font-mono text-[11.5px] text-white">
              {aiStatus.missing.join(' and ')}
            </code>{' '}
            in your server environment variables (Settings → Secrets) to enable live responses.
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 py-4 overflow-x-auto">
        <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
          {TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 h-7.5 px-3 rounded-[4px] text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ---------- Tab 1: AI Workspace Builder ---------- */}
      {tab === 'builder' && (
        <section className="space-y-6">
          <div className="rounded-md border border-[#1C1C1C] bg-[#080808] p-4 space-y-3">
            <h2 className="text-[14px] font-medium text-white">Describe your workspace</h2>
            <textarea
              rows={3}
              value={builderPrompt}
              onChange={(e) => setBuilderPrompt(e.target.value)}
              placeholder="e.g. I'm starting a full-stack web development project with design, API testing, and docs..."
              className="w-full p-3 rounded-md bg-black border border-[#1C1C1C] focus:border-white/40 text-[13px] text-white placeholder-[#555555] focus:outline-none resize-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {BUILDER_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => void handleGenerateBlueprint(ex)}
                    disabled={builderLoading}
                    className="h-7 px-2.5 rounded-md border border-[#1C1C1C] bg-black hover:bg-[#141414] hover:border-[#2C2C2C] text-[11.5px] text-[#888888] hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleGenerateBlueprint()}
                disabled={builderLoading || builderPrompt.trim().length < 3}
              >
                {builderLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                {builderLoading ? 'Generating...' : 'Generate preview'}
              </Button>
            </div>
            {builderError && (
              <p className="text-[12px] text-[#E57373]">{builderError}</p>
            )}
          </div>

          {/* Preview & Editor */}
          {blueprint && (
            <div className="rounded-md border border-[#1C1C1C] bg-[#060606] overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 border-b border-[#1C1C1C] bg-[#080808]">
                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    value={blueprint.workspaceName}
                    onChange={(e) =>
                      setBlueprint({ ...blueprint, workspaceName: e.target.value })
                    }
                    className="bg-transparent text-[16px] font-semibold text-white border-b border-transparent focus:border-[#333333] focus:outline-none w-full max-w-sm"
                  />
                  <input
                    value={blueprint.description}
                    onChange={(e) =>
                      setBlueprint({ ...blueprint, description: e.target.value })
                    }
                    className="bg-transparent text-[12.5px] text-[#888888] border-b border-transparent focus:border-[#333333] focus:outline-none w-full"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="ghost" size="sm" onClick={() => setBlueprint(null)}>
                    Discard
                  </Button>
                  <Button variant="primary" size="sm" onClick={handleCreateFromBlueprint}>
                    <Check className="w-3.5 h-3.5" />
                    Create workspace
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#1C1C1C]">
                {/* Collections */}
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[12.5px] font-medium text-white flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-[#777777]" />
                      Collections ({blueprint.collections.length})
                    </h3>
                  </div>
                  <div className="space-y-1.5">
                    {blueprint.collections.map((col) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#1C1C1C] bg-[#080808]"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] text-white flex items-center gap-1.5 truncate">
                            <WorkspaceIcon
                              name={col.icon}
                              className="w-3.5 h-3.5 text-[#777777] shrink-0"
                            />
                            <span className="truncate">{col.title}</span>
                            {col.parentTitle && (
                              <span className="text-[10.5px] text-[#666666]">
                                inside {col.parentTitle}
                              </span>
                            )}
                          </div>
                          {col.description && (
                            <p className="text-[11px] text-[#666666] truncate mt-0.5">
                              {col.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setBlueprint({
                              ...blueprint,
                              collections: blueprint.collections.filter((c) => c.id !== col.id),
                            })
                          }
                          aria-label={`Remove ${col.title}`}
                          className="text-[#666666] hover:text-white p-1 cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={newColTitle}
                      onChange={(e) => setNewColTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomBlueprintCollection();
                        }
                      }}
                      placeholder="Add collection..."
                      className="flex-1 h-8 px-2.5 rounded-md bg-black border border-[#1C1C1C] text-[12px] text-white placeholder-[#555555] focus:border-white/40 focus:outline-none"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleAddCustomBlueprintCollection}
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </Button>
                  </div>

                  {/* Starter Projects */}
                  {blueprint.projects.length > 0 && (
                    <div className="pt-3 border-t border-[#141414] space-y-2">
                      <h3 className="text-[12.5px] font-medium text-white flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-[#777777]" />
                        Starter projects ({blueprint.projects.length})
                      </h3>
                      {blueprint.projects.map((prj) => (
                        <div
                          key={prj.id}
                          className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-md border border-[#1C1C1C] bg-[#080808]"
                        >
                          <div className="min-w-0">
                            <div className="text-[12.5px] text-white truncate">{prj.title}</div>
                            {prj.description && (
                              <p className="text-[11px] text-[#666666] mt-0.5">{prj.description}</p>
                            )}
                            {prj.urls.length > 0 && (
                              <p className="text-[10.5px] text-[#555555] mt-1 tabular-nums">
                                {prj.urls.length} launcher {prj.urls.length === 1 ? 'site' : 'sites'}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setBlueprint({
                                ...blueprint,
                                projects: blueprint.projects.filter((p) => p.id !== prj.id),
                              })
                            }
                            aria-label={`Remove ${prj.title}`}
                            className="text-[#666666] hover:text-white p-1 cursor-pointer shrink-0"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Applications & Bookmarks */}
                <div className="p-4 space-y-3">
                  <h3 className="text-[12.5px] font-medium text-white flex items-center gap-1.5">
                    <LayoutGrid className="w-3.5 h-3.5 text-[#777777]" />
                    Applications ({blueprint.applications.length})
                  </h3>
                  <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                    {blueprint.applications.map((app) => (
                      <div
                        key={app.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#1C1C1C] bg-[#080808]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <BrandLogo
                            url={app.url}
                            name={app.name}
                            fallbackIcon={app.icon}
                            className="w-4 h-4 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[12.5px] text-white truncate">{app.name}</div>
                            <div className="text-[11px] text-[#666666] truncate">
                              {extractDomain(app.url)}
                              {app.collection ? ` · ${app.collection}` : ''}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setBlueprint({
                              ...blueprint,
                              applications: blueprint.applications.filter((a) => a.id !== app.id),
                            })
                          }
                          aria-label={`Remove ${app.name}`}
                          className="text-[#666666] hover:text-white p-1 cursor-pointer shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={newAppName}
                      onChange={(e) => setNewAppName(e.target.value)}
                      placeholder="App name..."
                      className="sm:w-32 h-8 px-2.5 rounded-md bg-black border border-[#1C1C1C] text-[12px] text-white placeholder-[#555555] focus:border-white/40 focus:outline-none"
                    />
                    <input
                      value={newAppUrl}
                      onChange={(e) => setNewAppUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomBlueprintApp();
                        }
                      }}
                      placeholder="https://..."
                      className="flex-1 h-8 px-2.5 rounded-md bg-black border border-[#1C1C1C] text-[12px] text-white placeholder-[#555555] focus:border-white/40 focus:outline-none"
                    />
                    <Button variant="secondary" size="sm" onClick={handleAddCustomBlueprintApp}>
                      <Plus className="w-3 h-3" />
                      Add
                    </Button>
                  </div>

                  {blueprint.bookmarks.length > 0 && (
                    <div className="pt-3 border-t border-[#141414] space-y-2">
                      <h3 className="text-[12.5px] font-medium text-white flex items-center gap-1.5">
                        <Bookmark className="w-3.5 h-3.5 text-[#777777]" />
                        Suggested websites &amp; bookmarks ({blueprint.bookmarks.length})
                      </h3>
                      <div className="space-y-1.5">
                        {blueprint.bookmarks.map((bm) => (
                          <div
                            key={bm.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#1C1C1C] bg-[#080808]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <BrandLogo
                                url={bm.url}
                                name={bm.title}
                                fallbackIcon="bookmark"
                                className="w-3.5 h-3.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="text-[12.5px] text-white truncate">{bm.title}</div>
                                <div className="text-[11px] text-[#666666] truncate">
                                  {extractDomain(bm.url)}
                                  {bm.note ? ` · ${bm.note}` : ''}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setBlueprint({
                                  ...blueprint,
                                  bookmarks: blueprint.bookmarks.filter((b) => b.id !== bm.id),
                                })
                              }
                              aria-label={`Remove ${bm.title}`}
                              className="text-[#666666] hover:text-white p-1 cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ---------- Tab 2: AI Organization ---------- */}
      {tab === 'organize' && (
        <section className="space-y-4">
          <div className="rounded-md border border-[#1C1C1C] bg-[#080808] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-medium text-white">Organize {activeWorkspace.name}</h2>
              <p className="text-[12px] text-[#777777] mt-0.5">
                Analyze your existing apps, bookmarks, collections, and duplicates. Review every
                suggestion before applying.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pendingOrgCount > 1 && (
                <Button variant="secondary" size="sm" onClick={handleAcceptAllOrg}>
                  <Check className="w-3.5 h-3.5" />
                  Accept all ({pendingOrgCount})
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => void handleAnalyzeOrg()} disabled={orgLoading}>
                {orgLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FolderTree className="w-3.5 h-3.5" />
                )}
                {orgLoading ? 'Analyzing...' : 'Analyze workspace'}
              </Button>
            </div>
          </div>

          {orgError && (
            <div className="px-3.5 py-2.5 rounded-md border border-[#3A2222] bg-[#140B0B] text-[12px] text-[#E57373]">
              {orgError}
            </div>
          )}

          {orgSummary && (
            <p className="text-[13px] text-[#A1A1A1] px-1">{orgSummary}</p>
          )}

          {orgRecs.length === 0 ? (
            <EmptyState
              icon={<FolderTree className="w-4 h-4" />}
              title={orgSummary ? 'Everything looks organized' : 'No analysis run yet'}
              description={
                orgSummary
                  ? 'No high-impact reorganization changes were suggested right now.'
                  : 'Run an analysis to review collection groupings, naming improvements, nested structures, and duplicates.'
              }
            />
          ) : (
            <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
              {orgRecs.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10.5px] font-medium text-[#888888] border border-[#1C1C1C] bg-[#0D0D0D] rounded px-1.5 py-0.5">
                        {ORG_TYPE_LABEL[rec.type]}
                      </span>
                      <span className="text-[13px] font-medium text-white">{rec.title}</span>
                    </div>
                    <p className="text-[12px] text-[#777777] mt-1">{rec.reason}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {rec.status === 'pending' ? (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => handleRejectOrg(rec.id)}>
                          Reject
                        </Button>
                        <Button variant="primary" size="sm" onClick={() => handleApproveOrg(rec)}>
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </Button>
                      </>
                    ) : (
                      <span className="text-[11.5px] text-[#777777] flex items-center gap-1">
                        {rec.status === 'approved' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#5FA87B]" />
                            Applied
                          </>
                        ) : (
                          'Dismissed'
                        )}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ---------- Tab 3: Natural Language AI Search ---------- */}
      {tab === 'search' && (
        <section className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAiSearch();
            }}
            className="rounded-md border border-[#1C1C1C] bg-[#080808] p-4 space-y-3"
          >
            <div className="flex items-center gap-2.5 h-10 px-3 rounded-md bg-black border border-[#1C1C1C] focus-within:border-white/40 transition-colors">
              <Search className="w-4 h-4 text-[#666666] shrink-0" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ask in plain language across your saved resources..."
                className="flex-1 bg-transparent text-[13px] text-white placeholder-[#555555] focus:outline-none"
              />
              <Button type="submit" variant="primary" size="sm" disabled={searchLoading || !searchQuery.trim()}>
                {searchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Search'}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SEARCH_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => void handleAiSearch(ex)}
                  disabled={searchLoading}
                  className="h-7 px-2.5 rounded-md border border-[#1C1C1C] bg-black hover:bg-[#141414] text-[11.5px] text-[#888888] hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                >
                  {ex}
                </button>
              ))}
            </div>
            {searchError && <p className="text-[12px] text-[#E57373]">{searchError}</p>}
          </form>

          {searchResult && (
            <div className="space-y-3">
              <p className="text-[12.5px] text-[#A1A1A1] px-1">{searchResult.intent}</p>
              {groupedSearch.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-4 h-4" />}
                  title="No matching resources"
                  description="No saved items in this workspace matched your query."
                />
              ) : (
                <div className="space-y-4">
                  {groupedSearch.map(([type, items]) => (
                    <div key={type}>
                      <div className="text-[11.5px] font-medium text-[#666666] capitalize mb-2 px-1">
                        {type}s ({items.length})
                      </div>
                      <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
                        {items.map((item) => (
                          <button
                            key={`${item.entityType}_${item.id}`}
                            type="button"
                            onClick={() => openSearchResult(item)}
                            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#111111] transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {item.entityType === 'file' ? (
                                <FileBrandLogo
                                  name={item.title}
                                  url={item.url}
                                  kind={item.subtitle}
                                  className="w-4 h-4 shrink-0"
                                />
                              ) : hasBrandLogo(undefined, item.url, item.title) ? (
                                <BrandLogo
                                  url={item.url}
                                  name={item.title}
                                  fallbackIcon="globe"
                                  className="w-4 h-4 shrink-0"
                                />
                              ) : item.entityType === 'collection' ? (
                                <Folder className="w-4 h-4 text-[#777777] shrink-0" />
                              ) : item.entityType === 'project' ? (
                                <Briefcase className="w-4 h-4 text-[#777777] shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-[#777777] shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="text-[13px] font-medium text-white truncate">
                                  {item.title}
                                </div>
                                <div className="text-[11.5px] text-[#666666] truncate">
                                  {item.reason}
                                  {item.url ? ` · ${extractDomain(item.url)}` : ''}
                                </div>
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[#555555] shrink-0" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ---------- Tab 4: Project Assistant ---------- */}
      {tab === 'assistant' && (
        <section className="space-y-4">
          {workspaceProjects.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="w-4 h-4" />}
              title="No projects in this workspace"
              description="Create a project first to chat with a contextual AI assistant grounded in its saved tools, links, and notes."
              action={
                <Button variant="primary" size="sm" onClick={() => onNavigate('projects')}>
                  Go to Projects
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4">
              <div className="space-y-1">
                <div className="px-2 pb-1 text-[11px] font-medium text-[#666666]">Projects</div>
                {workspaceProjects.map((prj) => {
                  const active = selectedProject?.id === prj.id;
                  return (
                    <button
                      key={prj.id}
                      type="button"
                      onClick={() => setSelectedProjectId(prj.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 h-9 rounded-md text-left text-[12.5px] transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#141414] text-white border border-[#242424]'
                          : 'text-[#888888] hover:text-white hover:bg-[#0D0D0D] border border-transparent'
                      }`}
                    >
                      {hasBrandLogo(prj.brandSlug, prj.url, prj.title) ? (
                        <BrandLogo
                          slug={prj.brandSlug}
                          url={prj.url}
                          name={prj.title}
                          fallbackIcon={prj.icon}
                          className="w-3.5 h-3.5 shrink-0"
                        />
                      ) : (
                        <WorkspaceIcon name={prj.icon} className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{prj.title}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                {selectedProject && (
                  <ProjectAssistantPanel project={selectedProject} aiStatus={aiStatus} />
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ---------- Tab 5: Workspace Recommendations ---------- */}
      {tab === 'recommendations' && (
        <section className="space-y-5">
          <div className="rounded-md border border-[#1C1C1C] bg-[#080808] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-medium text-white">Recommendations for {activeWorkspace.name}</h2>
              <p className="text-[12px] text-[#777777] mt-0.5">
                Complementary tools, websites, and collections tailored to your current setup.
                Dismissed items will not be suggested again.
              </p>
            </div>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void handleRefreshRecommendations()}
              disabled={recLoading}
            >
              {recLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              {recLoading ? 'Finding suggestions...' : 'Refresh suggestions'}
            </Button>
          </div>

          {recError && (
            <div className="px-3.5 py-2.5 rounded-md border border-[#3A2222] bg-[#140B0B] text-[12px] text-[#E57373]">
              {recError}
            </div>
          )}

          {pendingRecs.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="w-4 h-4" />}
              title="No active recommendations"
              description="Refresh suggestions to analyze your apps, collections, and projects for useful additions."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {pendingRecs.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-col justify-between gap-3 p-4 rounded-md border border-[#1C1C1C] bg-[#060606]"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded-[5px] bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                          {rec.url ? (
                            <BrandLogo
                              url={rec.url}
                              name={rec.name}
                              fallbackIcon="globe"
                              className="w-3.5 h-3.5"
                            />
                          ) : (
                            <Folder className="w-3.5 h-3.5 text-[#A1A1A1]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-medium text-white truncate">
                            {rec.name}
                          </div>
                          <div className="text-[11px] text-[#666666] capitalize">
                            {rec.kind}
                            {rec.url ? ` · ${extractDomain(rec.url)}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="text-[12.5px] text-[#CCCCCC] leading-relaxed">
                      {rec.description}
                    </p>
                    <p className="text-[11.5px] text-[#777777]">{rec.reason}</p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#141414]">
                    {rec.url ? (
                      <button
                        type="button"
                        onClick={() => openExternalUrl(rec.url!)}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[#666666] hover:text-white transition-colors cursor-pointer"
                      >
                        Visit <ExternalLink className="w-3 h-3" />
                      </button>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          dismissRecommendation(rec.id);
                          pushToast('Dismissed', `${rec.name} won't be suggested again.`);
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                        Dismiss
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          acceptRecommendation(rec.id);
                          pushToast('Added to workspace', rec.name, 'success');
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {historyRecs.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="text-[11.5px] font-medium text-[#666666] px-1">
                History ({historyRecs.length})
              </div>
              <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
                {historyRecs.slice(0, 10).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-3 px-3.5 h-9 text-[12px]"
                  >
                    <span className="text-[#A1A1A1] truncate">{rec.name}</span>
                    <span className="text-[#666666] capitalize shrink-0">{rec.status}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

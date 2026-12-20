import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bookmark,
  Briefcase,
  Clock,
  CornerDownLeft,
  FileText,
  Folder,
  HelpCircle,
  Home,
  LayoutGrid,
  Loader2,
  Plus,
  Rocket,
  Search,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { AiSearchResponse, NavRoute, UniversalSearchFilter, UniversalSearchResult } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { buildWorkspaceSnapshot, runAiNaturalSearch } from '../../lib/aiClient';
import { extractDomain, openExternalUrl, openMultipleExternalUrls } from '../../lib/supabase';
import { normalizeAppUrlKey, searchCatalog } from '../../lib/appCatalog';
import { getProjectLaunchSites } from '../../lib/projectLaunch';
import { BrandLogo, FileBrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { WorkspaceIcon } from '../../lib/icons';

interface CommandItem {
  id: string;
  group:
    | 'Recent'
    | 'Actions'
    | 'Navigate'
    | 'Applications'
    | 'Directory'
    | 'Collections'
    | 'Projects'
    | 'Bookmarks'
    | 'Files';
  title: string;
  subtitle?: string;
  shortcut?: string;
  icon: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onOpenCollection,
  onQuickCreate,
  onOpenFile,
}: {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: NavRoute) => void;
  onOpenCollection: (id: string) => void;
  onQuickCreate: (type: 'application' | 'collection' | 'project' | 'bookmark' | 'file') => void;
  onOpenFile: (fileId: string) => void;
}) {
  const {
    activeWorkspace,
    workspaceApplications,
    workspaceCollections,
    workspaceProjects,
    workspaceBookmarks,
    workspaceFiles,
    workspaceRecent,
    recordAccess,
    addCatalogApps,
    pushToast,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResponse, setAiResponse] = useState<AiSearchResponse | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'local' | 'github' | 'google-drive' | 'notion' | 'gmail' | 'slack'>('all');
  const [universalLoading, setUniversalLoading] = useState(false);
  const [universalResults, setUniversalResults] = useState<UniversalSearchResult[]>([]);
  const [universalErrors, setUniversalErrors] = useState<{ provider: string; message: string }[]>([]);
  const [connectedProviders, setConnectedProviders] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    window.nexusDesktop?.listIntegrations?.()
      .then((list) => setConnectedProviders(list.filter((i) => i.connected).map((i) => i.name)))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !window.nexusDesktop?.universalSearch) return;
    const trimmed = query.trim();
    setUniversalLoading(true);
    const timer = setTimeout(() => {
      window.nexusDesktop?.universalSearch?.({ query: trimmed, filter: 'all' })
        .then((res) => {
          setUniversalResults(res.results || []);
          setUniversalErrors(res.errors || []);
        })
        .catch(() => {
          setUniversalResults([]);
          setUniversalErrors([]);
        })
        .finally(() => setUniversalLoading(false));
    }, trimmed ? 250 : 0);
    return () => clearTimeout(timer);
  }, [open, query]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setAiResponse(null);
      setAiError(null);
      setAiLoading(false);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const handleRunAiSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? query).trim();
    if (!q || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    setAiResponse(null);
    try {
      const snapshot = buildWorkspaceSnapshot({
        workspaceName: activeWorkspace.name,
        applications: workspaceApplications,
        collections: workspaceCollections,
        projects: workspaceProjects,
        bookmarks: workspaceBookmarks,
        files: workspaceFiles,
        recent: workspaceRecent,
      });
      const result = await runAiNaturalSearch(q, snapshot);
      setAiResponse(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to run AI search.');
    } finally {
      setAiLoading(false);
    }
  };

  const allItems = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const items: CommandItem[] = [];

    const matches = (title: string, extra?: string) => {
      if (!q) return true;
      return title.toLowerCase().includes(q) || (extra || '').toLowerCase().includes(q);
    };

    // Recently accessed when no query
    if (!q && workspaceRecent.length > 0) {
      for (const rec of workspaceRecent.slice(0, 5)) {
        items.push({
          id: `recent_${rec.id}`,
          group: 'Recent',
          title: rec.title,
          subtitle: rec.entityType.charAt(0).toUpperCase() + rec.entityType.slice(1),
          icon: (() => {
            if (rec.entityType === 'file') {
              const liveFile = workspaceFiles.find((f) => f.id === rec.entityId);
              return (
                <FileBrandLogo
                  name={liveFile?.name || rec.title}
                  url={liveFile?.url || rec.url}
                  kind={liveFile?.kind || rec.subtitle}
                  className="w-3.5 h-3.5 shrink-0"
                />
              );
            }
            if (rec.entityType === 'application') {
              const liveApp = workspaceApplications.find((a) => a.id === rec.entityId);
              return (
                <BrandLogo
                  slug={liveApp?.brandSlug}
                  url={liveApp?.url || rec.url}
                  name={liveApp?.name || rec.title}
                  fallbackIcon={rec.icon}
                  className="w-3.5 h-3.5 shrink-0"
                />
              );
            }
            if (rec.entityType === 'collection') {
              const liveCol = workspaceCollections.find((c) => c.id === rec.entityId);
              if (liveCol?.brandSlug && hasBrandLogo(liveCol.brandSlug)) {
                return (
                  <BrandLogo
                    slug={liveCol.brandSlug}
                    name={liveCol.title}
                    fallbackIcon={liveCol.icon}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                );
              }
            }
            if (rec.entityType === 'project') {
              const livePrj = workspaceProjects.find((p) => p.id === rec.entityId);
              if (
                hasBrandLogo(
                  livePrj?.brandSlug,
                  livePrj?.url || rec.url,
                  livePrj?.title || rec.title
                )
              ) {
                return (
                  <BrandLogo
                    slug={livePrj?.brandSlug}
                    url={livePrj?.url || rec.url}
                    name={livePrj?.title || rec.title}
                    fallbackIcon={rec.icon}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                );
              }
            }
            if (
              rec.entityType === 'bookmark' &&
              hasBrandLogo(undefined, rec.url, rec.title)
            ) {
              return (
                <BrandLogo
                  url={rec.url}
                  name={rec.title}
                  fallbackIcon="bookmark"
                  className="w-3.5 h-3.5 shrink-0"
                />
              );
            }
            return rec.icon ? (
              <WorkspaceIcon name={rec.icon} className="w-3.5 h-3.5" />
            ) : (
              <Clock className="w-3.5 h-3.5" />
            );
          })(),
          onSelect: () => {
            if (rec.entityType === 'collection') {
              onOpenCollection(rec.entityId);
            } else if (rec.entityType === 'file') {
              onOpenFile(rec.entityId);
            } else if (rec.url) {
              openExternalUrl(rec.url);
            } else {
              onNavigate(
                rec.entityType === 'project'
                  ? 'projects'
                  : rec.entityType === 'bookmark'
                    ? 'bookmarks'
                    : 'applications'
              );
            }
          },
        });
      }
    }

    // Quick create actions
    const actions: { type: 'application' | 'collection' | 'project' | 'bookmark' | 'file'; label: string }[] = [
      { type: 'application', label: 'New application' },
      { type: 'collection', label: 'New collection' },
      { type: 'project', label: 'New project' },
      { type: 'bookmark', label: 'New bookmark' },
      { type: 'file', label: 'New file or note' },
    ];
    for (const a of actions) {
      if (matches(a.label, 'create add')) {
        items.push({
          id: `act_${a.type}`,
          group: 'Actions',
          title: a.label,
          icon: <Plus className="w-3.5 h-3.5" />,
          onSelect: () => onQuickCreate(a.type),
        });
      }
    }

    // One-click project launcher actions
    for (const prj of workspaceProjects) {
      const sites = getProjectLaunchSites(
        prj,
        workspaceApplications,
        workspaceBookmarks,
        workspaceFiles
      );
      if (sites.length === 0) continue;
      if (matches(`Launch ${prj.title}`, `open all project launcher ${sites.map((s) => s.title).join(' ')}`)) {
        items.push({
          id: `launch_${prj.id}`,
          group: 'Actions',
          title: `Launch ${prj.title}`,
          subtitle: `${sites.length} ${sites.length === 1 ? 'site' : 'sites'}`,
          icon: <Rocket className="w-3.5 h-3.5" />,
          onSelect: () => {
            const opened = openMultipleExternalUrls(sites.map((s) => s.url));
            recordAccess({
              entityType: 'project',
              entityId: prj.id,
              title: prj.title,
              subtitle: `Launched ${opened} ${opened === 1 ? 'site' : 'sites'}`,
              icon: prj.icon,
              url: sites[0]?.url,
            });
            if (opened > 1) {
              pushToast(
                `Launched ${opened} websites`,
                `${prj.title} — allow pop-ups if extra tabs were blocked.`,
                'success'
              );
            }
          },
        });
      }
    }

    // Saved resources
    for (const app of workspaceApplications) {
      if (matches(app.name, `${app.url} ${app.description || ''}`)) {
        items.push({
          id: `app_${app.id}`,
          group: 'Applications',
          title: app.name,
          subtitle: extractDomain(app.url),
          icon: (
            <BrandLogo
              slug={app.brandSlug}
              url={app.url}
              name={app.name}
              fallbackIcon={app.icon}
              className="w-4 h-4"
            />
          ),
          onSelect: () => {
            openExternalUrl(app.url, { name: app.name, slug: app.brandSlug, isApp: true });
            recordAccess({
              entityType: 'application',
              entityId: app.id,
              title: app.name,
              subtitle: extractDomain(app.url),
              icon: app.icon,
              url: app.url,
            });
          },
        });
      }
    }

    for (const col of workspaceCollections) {
      if (matches(col.title, col.description)) {
        items.push({
          id: `col_${col.id}`,
          group: 'Collections',
          title: col.title,
          subtitle: col.description || 'Collection',
          icon:
            col.brandSlug && hasBrandLogo(col.brandSlug) ? (
              <BrandLogo
                slug={col.brandSlug}
                name={col.title}
                fallbackIcon={col.icon}
                className="w-3.5 h-3.5 shrink-0"
              />
            ) : (
              <WorkspaceIcon name={col.icon} className="w-3.5 h-3.5" />
            ),
          onSelect: () => onOpenCollection(col.id),
        });
      }
    }

    for (const prj of workspaceProjects) {
      if (matches(prj.title, `${prj.status} ${prj.description || ''}`)) {
        items.push({
          id: `prj_${prj.id}`,
          group: 'Projects',
          title: prj.title,
          subtitle: prj.status,
          icon: hasBrandLogo(prj.brandSlug, prj.url, prj.title) ? (
            <BrandLogo
              slug={prj.brandSlug}
              url={prj.url}
              name={prj.title}
              fallbackIcon={prj.icon}
              className="w-3.5 h-3.5 shrink-0"
            />
          ) : (
            <WorkspaceIcon name={prj.icon} className="w-3.5 h-3.5" />
          ),
          onSelect: () => {
            if (prj.url) openExternalUrl(prj.url);
            else onNavigate('projects');
            recordAccess({
              entityType: 'project',
              entityId: prj.id,
              title: prj.title,
              subtitle: prj.status,
              icon: prj.icon,
              url: prj.url,
            });
          },
        });
      }
    }

    for (const bm of workspaceBookmarks) {
      if (matches(bm.title, `${bm.url} ${bm.note || ''}`)) {
        items.push({
          id: `bm_${bm.id}`,
          group: 'Bookmarks',
          title: bm.title,
          subtitle: extractDomain(bm.url),
          icon: hasBrandLogo(undefined, bm.url, bm.title) ? (
            <BrandLogo
              url={bm.url}
              name={bm.title}
              fallbackIcon="bookmark"
              className="w-3.5 h-3.5 shrink-0"
            />
          ) : (
            <Bookmark className="w-3.5 h-3.5" />
          ),
          onSelect: () => {
            openExternalUrl(bm.url);
            recordAccess({
              entityType: 'bookmark',
              entityId: bm.id,
              title: bm.title,
              subtitle: extractDomain(bm.url),
              icon: 'bookmark',
              url: bm.url,
            });
          },
        });
      }
    }

    for (const file of workspaceFiles) {
      if (matches(file.name, file.content || file.url)) {
        items.push({
          id: `file_${file.id}`,
          group: 'Files',
          title: file.name,
          subtitle: file.kind === 'link' ? extractDomain(file.url || '') : file.kind,
          icon: (
            <FileBrandLogo
              name={file.name}
              url={file.url}
              kind={file.kind}
              className="w-3.5 h-3.5 shrink-0"
            />
          ),
          onSelect: () => onOpenFile(file.id),
        });
      }
    }

    // Popular app directory quick-add when searching
    if (q) {
      const existingUrlKeys = new Set(workspaceApplications.map((a) => normalizeAppUrlKey(a.url)));
      const dirMatches = searchCatalog(q, 'All')
        .filter((item) => !existingUrlKeys.has(normalizeAppUrlKey(item.url)))
        .slice(0, 6);
      for (const item of dirMatches) {
        items.push({
          id: `dir_${item.slug}`,
          group: 'Directory',
          title: `Add ${item.name}`,
          subtitle: `${item.category} · ${item.description}`,
          icon: (
            <BrandLogo
              slug={item.slug}
              url={item.url}
              name={item.name}
              fallbackIcon={item.icon}
              className="w-4 h-4"
            />
          ),
          onSelect: () => {
            addCatalogApps([item], false);
            pushToast('Application added', `${item.name} added to Applications`);
          },
        });
      }
    }

    // Navigation pages
    const pages: { route: NavRoute; label: string; icon: React.ReactNode }[] = [
      { route: 'home', label: 'Home', icon: <Home className="w-3.5 h-3.5" /> },
      { route: 'applications', label: 'Applications', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
      { route: 'collections', label: 'Collections', icon: <Folder className="w-3.5 h-3.5" /> },
      { route: 'projects', label: 'Projects', icon: <Briefcase className="w-3.5 h-3.5" /> },
      { route: 'launcher', label: 'Project Launcher', icon: <Rocket className="w-3.5 h-3.5" /> },
      { route: 'ai', label: 'NEXUS AI', icon: <Sparkles className="w-3.5 h-3.5" /> },
      { route: 'bookmarks', label: 'Bookmarks', icon: <Bookmark className="w-3.5 h-3.5" /> },
      { route: 'files', label: 'Files', icon: <FileText className="w-3.5 h-3.5" /> },
      { route: 'recent', label: 'Recent', icon: <Clock className="w-3.5 h-3.5" /> },
      { route: 'settings', label: 'Settings', icon: <Settings className="w-3.5 h-3.5" /> },
      { route: 'help', label: 'Help & shortcuts', icon: <HelpCircle className="w-3.5 h-3.5" /> },
    ];
    for (const p of pages) {
      if (matches(p.label, 'go navigate page')) {
        items.push({
          id: `nav_${p.route}`,
          group: 'Navigate',
          title: `Go to ${p.label}`,
          icon: p.icon,
          onSelect: () => onNavigate(p.route),
        });
      }
    }

    return items;
  }, [
    query,
    workspaceApplications,
    workspaceCollections,
    workspaceProjects,
    workspaceBookmarks,
    workspaceFiles,
    workspaceRecent,
    onNavigate,
    onOpenCollection,
    onQuickCreate,
    onOpenFile,
    recordAccess,
    addCatalogApps,
    pushToast,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (allItems.length === 0 ? 0 : (prev + 1) % allItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        allItems.length === 0 ? 0 : (prev - 1 + allItems.length) % allItems.length
      );
    } else if (e.key === 'Enter' && allItems[activeIndex]) {
      e.preventDefault();
      const target = allItems[activeIndex];
      onClose();
      target.onSelect();
    }
  };

  // Group items preserving order
  const groups = useMemo(() => {
    const map = new Map<CommandItem['group'], { item: CommandItem; idx: number }[]>();
    allItems.forEach((item, idx) => {
      const list = map.get(item.group) || [];
      list.push({ item, idx });
      map.set(item.group, list);
    });
    return Array.from(map.entries());
  }, [allItems]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="absolute inset-0 bg-black/80"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onKeyDown={handleKeyDown}
            className="relative w-full max-w-[760px] max-h-[84vh] flex flex-col rounded-lg bg-[#0D0D0D] border border-[#1C1C1C] shadow-[0_24px_72px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            {/* Input Header */}
            <div className="flex items-center gap-2.5 px-4 h-12 border-b border-[#1C1C1C]">
              <Search className="w-4 h-4 text-[#666666] shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (aiResponse || aiError) {
                    setAiResponse(null);
                    setAiError(null);
                  }
                }}
                placeholder="Search apps, files, or connected services..."
                className="flex-1 bg-transparent text-[13.5px] text-white placeholder-[#555555] border-0 outline-none focus:outline-none focus-visible:outline-none focus:ring-0"
              />
              {query.trim().length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleRunAiSearch()}
                  disabled={aiLoading}
                  className="inline-flex items-center gap-1.5 h-6.5 px-2 rounded border border-[#2A2A2A] bg-[#141414] hover:bg-white hover:text-black text-[11px] font-medium text-[#D4D4D4] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {aiLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  Ask AI
                </button>
              )}
              <kbd className="text-[11px] font-mono text-[#666666] border border-[#1C1C1C] bg-[#080808] rounded px-1.5 py-0.5 shrink-0">
                ESC
              </kbd>
            </div>

            {/* Source Tabs */}
            <div className="flex items-center gap-1 px-4 py-2 border-b border-[#161616] bg-[#080808] overflow-x-auto shrink-0">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'local', label: 'Local' },
                  { id: 'github', label: 'GitHub' },
                  { id: 'google-drive', label: 'Drive' },
                  { id: 'notion', label: 'Notion' },
                  { id: 'gmail', label: 'Gmail' },
                  { id: 'slack', label: 'Slack' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 rounded text-[11.5px] whitespace-nowrap transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-white text-black font-medium'
                      : 'text-[#71717A] hover:text-white hover:bg-[#141414]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Universal Search Results */}
            {activeTab !== 'local' &&
              (universalLoading ||
                universalResults.filter((r) => activeTab === 'all' || r.provider === activeTab).length > 0) && (
                <div className="border-b border-[#161616] bg-[#090909] px-3 py-2 max-h-[260px] overflow-y-auto shrink-0">
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <span className="text-[10.5px] font-medium uppercase tracking-wider text-[#666666]">
                      {activeTab === 'all' ? 'Connected Services' : activeTab}
                    </span>
                    {universalLoading && <Loader2 className="w-3 h-3 animate-spin text-[#666666]" />}
                  </div>
                  {universalErrors
                    .filter((e) => activeTab === 'all' || e.provider === activeTab)
                    .map((err, i) => (
                      <div key={i} className="px-2 py-1 mb-1 text-[11px] text-[#E57373]">
                        {err.provider}: {err.message}
                      </div>
                    ))}
                  <div className="space-y-1">
                    {universalResults
                      .filter((r) => activeTab === 'all' || r.provider === activeTab)
                      .map((item, i) => (
                        <button
                          key={`${item.provider}-${i}`}
                          type="button"
                          onClick={() => {
                            onClose();
                            openExternalUrl(item.url);
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md hover:bg-[#141414] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BrandLogo
                              slug={item.provider === 'google-drive' ? 'googledrive' : item.provider}
                              url={item.url}
                              name={item.provider}
                              className="w-4 h-4 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-[12.5px] text-white truncate">{item.title}</div>
                              <div className="text-[11px] text-[#666666] truncate">{item.description}</div>
                            </div>
                          </div>
                          {item.updatedAt && (
                            <span className="text-[10.5px] text-[#52525B] shrink-0">
                              {new Date(item.updatedAt).toLocaleDateString()}
                            </span>
                          )}
                        </button>
                      ))}
                  </div>
                </div>
              )}

            {/* AI Search Results Mode */}
            {(aiLoading || aiError || aiResponse) && (
              <div className="border-b border-[#1C1C1C] bg-[#080808] px-3 py-2.5 space-y-2">
                {aiLoading && (
                  <div className="flex items-center gap-2 text-[12px] text-[#888888] px-1 py-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Searching your workspace with Groq AI...
                  </div>
                )}
                {aiError && (
                  <p className="text-[12px] text-[#E57373] px-1">{aiError}</p>
                )}
                {aiResponse && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-[11.5px] text-[#A1A1A1] truncate">
                        {aiResponse.intent}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAiResponse(null)}
                        className="text-[11px] text-[#666666] hover:text-white cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                    {aiResponse.results.length > 0 && (
                      <div className="max-h-[200px] overflow-y-auto space-y-0.5">
                        {aiResponse.results.map((item) => (
                          <button
                            key={`ai_${item.entityType}_${item.id}`}
                            type="button"
                            onClick={() => {
                              onClose();
                              if (item.entityType === 'collection') onOpenCollection(item.id);
                              else if (item.entityType === 'file') onOpenFile(item.id);
                              else if (item.url) {
                                openExternalUrl(item.url);
                                recordAccess({
                                  entityType: item.entityType,
                                  entityId: item.id,
                                  title: item.title,
                                  subtitle: item.subtitle,
                                  url: item.url,
                                });
                              } else {
                                onNavigate(
                                  item.entityType === 'project'
                                    ? 'projects'
                                    : item.entityType === 'bookmark'
                                      ? 'bookmarks'
                                      : 'applications'
                                );
                              }
                            }}
                            className="w-full flex items-center justify-between gap-3 px-2.5 h-9 rounded-md text-left hover:bg-[#161616] transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <Sparkles className="w-3 h-3 text-[#777777] shrink-0" />
                              <span className="text-[12.5px] text-white truncate">{item.title}</span>
                              <span className="text-[11px] text-[#666666] truncate hidden sm:inline">
                                {item.reason}
                              </span>
                            </span>
                            <span className="text-[10.5px] text-[#555555] capitalize shrink-0">
                              {item.entityType}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Results */}
            <div ref={listRef} className="max-h-[380px] overflow-y-auto p-1.5">
              {activeTab !== 'all' && activeTab !== 'local' ? null : allItems.length === 0 &&
                universalResults.length === 0 &&
                !universalLoading ? (
                <div className="py-12 text-center">
                  <p className="text-[13px] text-[#888888]">No matches found for &ldquo;{query}&rdquo;.</p>
                </div>
              ) : allItems.length === 0 ? null : (
                groups.map(([groupName, entries]) => (
                  <div key={groupName} className="mb-1.5 last:mb-0">
                    <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-[#666666]">
                      {groupName}
                    </div>
                    {entries.map(({ item, idx }) => {
                      const active = idx === activeIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-idx={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            onClose();
                            item.onSelect();
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-2.5 h-9 rounded-md text-left transition-colors duration-75 cursor-pointer ${
                            active ? 'bg-[#161616] text-white' : 'text-[#CCCCCC] hover:bg-[#121212]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className={active ? 'text-white' : 'text-[#777777]'}>
                              {item.icon}
                            </span>
                            <span className="text-[13px] truncate">{item.title}</span>
                          </span>
                          <span className="flex items-center gap-2 shrink-0">
                            {item.subtitle && (
                              <span className="text-[11.5px] text-[#666666] truncate max-w-[160px]">
                                {item.subtitle}
                              </span>
                            )}
                            {active && <CornerDownLeft className="w-3 h-3 text-[#666666]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-4 h-8 border-t border-[#1C1C1C] bg-[#080808] text-[11px] text-[#666666]">
              <div className="flex items-center gap-3">
                <span>↑↓ Navigate</span>
                <span>↵ Open</span>
              </div>
              <span className="tabular-nums">{allItems.length} results</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

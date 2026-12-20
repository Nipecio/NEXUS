import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Folder,
  Globe,
  Layers,
  LayoutGrid,
  MoreHorizontal,
  Monitor,
  Pin,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AiHubTab,
  ApplicationItem,
  Collection,
  ContextMenuEntry,
  DashboardTask,
  DashboardWidgetConfig,
  DashboardWidgetType,
  NavRoute,
  Workspace,
} from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { WorkspaceIcon } from '../../lib/icons';
import { extractDomain, formatRelativeTime, openExternalUrl } from '../../lib/supabase';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, DropdownMenu, EmptyState, IconButton, InlineRename } from '../ui/Primitives';

interface HomePageProps {
  displayName: string;
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNavigate: (route: NavRoute) => void;
  onOpenCollection: (id: string) => void;
  onOpenFile: (id: string) => void;
  onNewApplication: () => void;
  onEditApplication: (app: ApplicationItem) => void;
  onAssignAppCollection: (app: ApplicationItem) => void;
  onNewCollection: (parentId?: string | null) => void;
  onEditCollection: (col: Collection) => void;
  onConfirmDeleteCollection: (col: Collection) => void;
  onOpenAiHub?: (tab: AiHubTab) => void;
  onOpenSearch?: () => void;
  onNewWorkspace?: () => void;
  onNewWebsite?: () => void;
  onDeleteWorkspace?: (ws: Workspace) => void;
}

const WIDGETS_STORAGE_KEY = 'nexus.dashboard.widgets.v1';
const NOTES_STORAGE_KEY = 'nexus.dashboard.notes.v1';
const TASKS_STORAGE_KEY = 'nexus.dashboard.tasks.v1';

const DEFAULT_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'w-notes', type: 'quick-notes', title: 'Quick Notes', visible: true, order: 0 },
  { id: 'w-tasks', type: 'tasks', title: 'Tasks', visible: true, order: 1 },
  { id: 'w-websites', type: 'pinned-websites', title: 'Pinned Websites', visible: true, order: 2 },
  { id: 'w-recent', type: 'recently-opened', title: 'Recently Opened', visible: false, order: 3 },
  { id: 'w-favs', type: 'favorite-apps', title: 'Favorite Applications', visible: false, order: 4 },
];

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function formatCurrentDate(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
}

function loadWidgets(): DashboardWidgetConfig[] {
  try {
    const raw = localStorage.getItem(WIDGETS_STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGETS;
    const parsed = JSON.parse(raw) as DashboardWidgetConfig[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_WIDGETS;
    return parsed.sort((a, b) => a.order - b.order);
  } catch {
    return DEFAULT_WIDGETS;
  }
}

function loadTasks(): DashboardTask[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DashboardTask[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function HomePage({
  displayName,
  onOpenContextMenu,
  onNavigate,
  onOpenFile,
  onNewApplication,
  onEditApplication,
  onAssignAppCollection,
  onOpenSearch,
  onNewWorkspace,
  onNewWebsite,
  onDeleteWorkspace,
}: HomePageProps) {
  const {
    data,
    activeWorkspace,
    workspaceApplications,
    workspaceBookmarks,
    workspaceRecent,
    switchWorkspace,
    renameWorkspace,
    createApplication,
    toggleApplicationFavorite,
    reorderApplications,
    deleteApplication,
    updateApplication,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [draggedAppId, setDraggedAppId] = useState<string | null>(null);
  const [dragOverAppId, setDragOverAppId] = useState<string | null>(null);
  const [renamingAppId, setRenamingAppId] = useState<string | null>(null);
  const [renamingWsId, setRenamingWsId] = useState<string | null>(null);

  // Productivity widgets state (persisted locally)
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(loadWidgets);
  const [quickNote, setQuickNote] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTES_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [tasks, setTasks] = useState<DashboardTask[]>(loadTasks);
  const [newTaskText, setNewTaskText] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(WIDGETS_STORAGE_KEY, JSON.stringify(widgets));
    } catch {
      // ignore storage errors
    }
  }, [widgets]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, quickNote);
    } catch {
      // ignore storage errors
    }
  }, [quickNote]);

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore storage errors
    }
  }, [tasks]);

  // Quick Access: prioritize favorites, then remaining apps
  const quickAccessApps = useMemo(() => {
    const favs = workspaceApplications
      .filter((a) => a.favorite)
      .sort((a, b) => a.favoriteOrder - b.favoriteOrder);
    const others = workspaceApplications.filter((a) => !a.favorite);
    const combined = [...favs, ...others];
    if (!searchQuery.trim()) return combined.slice(0, 12);
    const q = searchQuery.toLowerCase();
    return combined.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q)
    );
  }, [workspaceApplications, searchQuery]);

  const orderedWorkspaces = useMemo(() => {
    const list = [...data.workspaces].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (w) => w.name.toLowerCase().includes(q) || (w.description || '').toLowerCase().includes(q)
    );
  }, [data.workspaces, searchQuery]);

  const recentItems = useMemo(() => {
    return workspaceRecent.slice(0, 6);
  }, [workspaceRecent]);

  const handleLaunchApp = async (app: ApplicationItem) => {
    if (window.nexusDesktop?.launchApp) {
      try {
        const res = await window.nexusDesktop.launchApp({
          url: app.url,
          name: app.name,
          slug: app.brandSlug,
          localPath: app.localPath,
        });
        if (!res.ok) {
          pushToast(res.error || `Could not launch ${app.name}.`, 'error');
          return;
        }
        recordAccess({ entityType: 'application', entityId: app.id, title: app.name, url: app.url || app.localPath });
        return;
      } catch {
        pushToast(`Failed to launch ${app.name}.`, 'error');
        return;
      }
    }

    if (!app.url) {
      pushToast(`No URL or local path configured for ${app.name}.`, 'error');
      return;
    }

    const ok = openExternalUrl(app.url, {
      name: app.name,
      slug: app.brandSlug,
      isApp: true,
    });
    if (!ok) {
      pushToast(`Invalid URL for ${app.name}.`, 'error');
      return;
    }
    recordAccess({ entityType: 'application', entityId: app.id, title: app.name, url: app.url });
  };

  const handleAddLocalDesktopApp = async () => {
    if (!window.nexusDesktop?.pickLocalApp) {
      onNewApplication();
      return;
    }
    const picked = await window.nexusDesktop.pickLocalApp();
    if (picked.canceled || !picked.filePath) return;
    const created = createApplication({
      name: picked.name || 'Desktop App',
      url: '',
      localPath: picked.filePath,
      category: 'Desktop',
      icon: 'monitor' as never,
      favorite: true,
    });
    if (created) {
      pushToast(`Added ${created.name} to Quick Access`, 'success');
    }
  };

  const handleLaunchWebsite = (url: string, id: string, title: string) => {
    const ok = openExternalUrl(url);
    if (!ok) {
      pushToast(`Invalid URL for ${title}.`, 'error');
      return;
    }
    recordAccess({ entityType: 'bookmark', entityId: id, title, url });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskText.trim();
    if (!trimmed) return;
    setTasks((prev) => [
      { id: `task_${Date.now()}`, text: trimmed, done: false, createdAt: Date.now() },
      ...prev,
    ]);
    setNewTaskText('');
  };

  const toggleWidgetVisibility = (type: DashboardWidgetType) => {
    setWidgets((prev) =>
      prev.map((w) => (w.type === type ? { ...w, visible: !w.visible } : w))
    );
  };

  const moveWidget = (id: string, dir: -1 | 1) => {
    setWidgets((prev) => {
      const visible = prev.filter((w) => w.visible).sort((a, b) => a.order - b.order);
      const idx = visible.findIndex((w) => w.id === id);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= visible.length) return prev;
      const copy = [...visible];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      const orderMap = new Map(copy.map((w, i) => [w.id, i]));
      return prev
        .map((w) => (orderMap.has(w.id) ? { ...w, order: orderMap.get(w.id)! } : w))
        .sort((a, b) => a.order - b.order);
    });
  };

  const visibleWidgets = widgets.filter((w) => w.visible).sort((a, b) => a.order - b.order);
  const hiddenWidgets = widgets.filter((w) => !w.visible);

  const renderWidget = (widget: DashboardWidgetConfig, idx: number, total: number) => {
    const headerControls = (
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {idx > 0 && (
          <IconButton label="Move left" size="sm" onClick={() => moveWidget(widget.id, -1)}>
            <ArrowLeft className="w-3.5 h-3.5" />
          </IconButton>
        )}
        {idx < total - 1 && (
          <IconButton label="Move right" size="sm" onClick={() => moveWidget(widget.id, 1)}>
            <ArrowRight className="w-3.5 h-3.5" />
          </IconButton>
        )}
        <IconButton
          label="Remove widget"
          size="sm"
          onClick={() => toggleWidgetVisibility(widget.type)}
        >
          <X className="w-3.5 h-3.5" />
        </IconButton>
      </div>
    );

    if (widget.type === 'quick-notes') {
      return (
        <div
          key={widget.id}
          className="group rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] p-4 flex flex-col min-h-[200px]"
        >
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
              <StickyNote className="w-3.5 h-3.5 text-[#71717A]" />
              Quick Notes
            </div>
            {headerControls}
          </div>
          <textarea
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="Jot down a thought, command, or reminder..."
            className="flex-1 w-full bg-transparent text-[13px] text-[#E4E4E7] placeholder:text-[#52525B] resize-none focus:outline-none leading-relaxed"
          />
        </div>
      );
    }

    if (widget.type === 'tasks') {
      return (
        <div
          key={widget.id}
          className="group rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] p-4 flex flex-col min-h-[200px]"
        >
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
              <Check className="w-3.5 h-3.5 text-[#71717A]" />
              Tasks
              {tasks.length > 0 && (
                <span className="text-[11px] text-[#52525B] font-mono">
                  {tasks.filter((t) => !t.done).length}
                </span>
              )}
            </div>
            {headerControls}
          </div>
          <form onSubmit={handleAddTask} className="flex items-center gap-1.5 mb-2.5">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              placeholder="Add a task..."
              className="flex-1 h-7 px-2.5 rounded-md bg-[#111111] border border-[#1F1F1F] text-[12.5px] text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#3F3F46]"
            />
            <button
              type="submit"
              className="h-7 px-2.5 rounded-md bg-[#161616] hover:bg-[#202020] border border-[#242424] text-[12px] text-[#D4D4D8] cursor-pointer"
            >
              Add
            </button>
          </form>
          <div className="flex-1 overflow-y-auto space-y-1 max-h-[140px]">
            {tasks.length === 0 ? (
              <p className="text-[12px] text-[#52525B] py-4 text-center">No tasks yet.</p>
            ) : (
              tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center gap-2 py-1 px-1.5 rounded hover:bg-[#121212] group/task"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setTasks((prev) =>
                        prev.map((t) => (t.id === task.id ? { ...t, done: !t.done } : t))
                      )
                    }
                    className={`w-3.5 h-3.5 rounded-sm border flex items-center justify-center shrink-0 cursor-pointer ${
                      task.done
                        ? 'bg-white border-white text-black'
                        : 'border-[#3F3F46] hover:border-[#71717A]'
                    }`}
                  >
                    {task.done && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                  </button>
                  <span
                    className={`text-[12.5px] flex-1 truncate ${
                      task.done ? 'line-through text-[#52525B]' : 'text-[#D4D4D8]'
                    }`}
                  >
                    {task.text}
                  </span>
                  <button
                    type="button"
                    aria-label="Delete task"
                    onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                    className="opacity-0 group-hover/task:opacity-100 text-[#52525B] hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      );
    }

    if (widget.type === 'pinned-websites') {
      const sites = workspaceBookmarks.slice(0, 5);
      return (
        <div
          key={widget.id}
          className="group rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] p-4 flex flex-col min-h-[200px]"
        >
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
              <Globe className="w-3.5 h-3.5 text-[#71717A]" />
              Pinned Websites
            </div>
            <div className="flex items-center gap-1">
              {headerControls}
              {onNewWebsite && (
                <IconButton label="Add website" size="sm" onClick={onNewWebsite}>
                  <Plus className="w-3.5 h-3.5" />
                </IconButton>
              )}
            </div>
          </div>
          {sites.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-4">
              <p className="text-[12px] text-[#52525B] mb-2">No websites saved yet.</p>
              {onNewWebsite && (
                <Button size="sm" variant="secondary" onClick={onNewWebsite}>
                  Add website
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {sites.map((site) => (
                <button
                  key={site.id}
                  type="button"
                  onClick={() => handleLaunchWebsite(site.url, site.id, site.title)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-[#141414] text-left transition-colors cursor-pointer"
                >
                  <span className="text-[12.5px] text-[#D4D4D8] truncate">{site.title}</span>
                  <span className="text-[11px] text-[#52525B] shrink-0">
                    {extractDomain(site.url)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (widget.type === 'recently-opened') {
      return (
        <div
          key={widget.id}
          className="group rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] p-4 flex flex-col min-h-[200px]"
        >
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
              <Clock className="w-3.5 h-3.5 text-[#71717A]" />
              Recently Opened
            </div>
            {headerControls}
          </div>
          {recentItems.length === 0 ? (
            <p className="text-[12px] text-[#52525B] py-6 text-center">No recent activity yet.</p>
          ) : (
            <div className="space-y-1">
              {recentItems.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-[#141414]"
                >
                  <span className="text-[12.5px] text-[#D4D4D8] truncate">{item.title}</span>
                  <span className="text-[11px] text-[#52525B] shrink-0">
                    {formatRelativeTime(item.accessedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // favorite-apps
    const favApps = workspaceApplications.filter((a) => a.favorite).slice(0, 5);
    return (
      <div
        key={widget.id}
        className="group rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] p-4 flex flex-col min-h-[200px]"
      >
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
            <Star className="w-3.5 h-3.5 text-[#71717A]" />
            Favorite Applications
          </div>
          {headerControls}
        </div>
        {favApps.length === 0 ? (
          <p className="text-[12px] text-[#52525B] py-6 text-center">
            Pin applications to see them here.
          </p>
        ) : (
          <div className="space-y-1">
            {favApps.map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={() => handleLaunchApp(app)}
                className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md hover:bg-[#141414] text-left transition-colors cursor-pointer"
              >
                <span className="text-[12.5px] text-[#D4D4D8] truncate">{app.name}</span>
                <ExternalLink className="w-3 h-3 text-[#52525B] shrink-0" />
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-7 space-y-9">
      {/* 1. DASHBOARD HEADER */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-[#181818]">
        <div>
          <p className="text-[12px] text-[#71717A] mb-1">{formatCurrentDate()}</p>
          <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-tight text-white">
            {getGreeting()}, {displayName}.
          </h1>
          <p className="text-[13.5px] text-[#888888] mt-1">
            Everything you need, all in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Small search input */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#52525B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && onOpenSearch) {
                  onOpenSearch();
                }
              }}
              placeholder="Search anything..."
              className="h-8 w-48 sm:w-56 pl-8 pr-3 rounded-md bg-[#0A0A0A] border border-[#1E1E1E] text-[12.5px] text-white placeholder:text-[#52525B] focus:outline-none focus:border-[#3F3F46] transition-colors"
            />
          </div>

          {/* Quick Actions Menu */}
          <DropdownMenu
            align="right"
            trigger={({ toggle }) => (
              <Button variant="secondary" size="sm" onClick={toggle}>
                <Sparkles className="w-3.5 h-3.5" />
                Quick Actions
              </Button>
            )}
            items={[
              {
                id: 'qa-new-ws',
                label: 'New Workspace',
                icon: 'layers',
                onSelect: () => onNewWorkspace?.(),
              },
              {
                id: 'qa-new-app',
                label: 'Add Application',
                icon: 'plus',
                onSelect: onNewApplication,
              },
              {
                id: 'qa-local-app',
                label: 'Add Local Desktop App',
                icon: 'open',
                onSelect: handleAddLocalDesktopApp,
              },
              {
                id: 'qa-new-site',
                label: 'Add Website',
                icon: 'globe',
                onSelect: () => onNewWebsite?.(),
              },
              {
                id: 'qa-settings',
                label: 'Open Settings',
                icon: 'sliders',
                onSelect: () => onNavigate('settings'),
              },
            ]}
          />

          {/* Quick Action: Create Workspace */}
          {onNewWorkspace && (
            <Button variant="primary" size="sm" onClick={onNewWorkspace}>
              <Plus className="w-3.5 h-3.5" />
              New Workspace
            </Button>
          )}
        </div>
      </header>

      {/* 2. QUICK ACCESS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-medium text-[#D4D4D8]">Quick Access</h2>
            <span className="text-[11.5px] text-[#52525B] font-mono">
              {workspaceApplications.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {window.nexusDesktop?.pickLocalApp && (
              <Button variant="ghost" size="sm" onClick={handleAddLocalDesktopApp}>
                <Monitor className="w-3.5 h-3.5" />
                Add Local App
              </Button>
            )}
            {onNewWebsite && (
              <Button variant="ghost" size="sm" onClick={onNewWebsite}>
                <Globe className="w-3.5 h-3.5" />
                Add Website
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={onNewApplication}>
              <Plus className="w-3.5 h-3.5" />
              Add App
            </Button>
          </div>
        </div>

        {quickAccessApps.length === 0 ? (
          <EmptyState
            icon={<LayoutGrid className="w-5 h-5" />}
            title="No applications in Quick Access"
            description="Add web apps, websites, or local desktop applications to launch them from here."
            action={
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={onNewApplication}>
                  <Plus className="w-3.5 h-3.5" />
                  Add Application
                </Button>
                {window.nexusDesktop?.pickLocalApp && (
                  <Button variant="secondary" size="sm" onClick={handleAddLocalDesktopApp}>
                    <Monitor className="w-3.5 h-3.5" />
                    Browse Local App
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {quickAccessApps.map((app) => {
              const isDragging = draggedAppId === app.id;
              const isDragOver = dragOverAppId === app.id;
              return (
                <div
                  key={app.id}
                  draggable
                  onDragStart={() => setDraggedAppId(app.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (draggedAppId && draggedAppId !== app.id) {
                      setDragOverAppId(app.id);
                    }
                  }}
                  onDragLeave={() => setDragOverAppId(null)}
                  onDrop={() => {
                    if (draggedAppId && draggedAppId !== app.id) {
                      const ids = quickAccessApps.map((a) => a.id);
                      const from = ids.indexOf(draggedAppId);
                      const to = ids.indexOf(app.id);
                      if (from !== -1 && to !== -1) {
                        const next = [...ids];
                        const [moved] = next.splice(from, 1);
                        next.splice(to, 0, moved);
                        reorderApplications(next, false);
                      }
                    }
                    setDraggedAppId(null);
                    setDragOverAppId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedAppId(null);
                    setDragOverAppId(null);
                  }}
                  onContextMenu={(e) =>
                    onOpenContextMenu(e, [
                      {
                        id: 'ctx-launch',
                        label: 'Launch',
                        icon: 'open',
                        onSelect: () => handleLaunchApp(app),
                      },
                      {
                        id: 'ctx-pin',
                        label: app.favorite ? 'Unpin from favorites' : 'Pin to favorites',
                        icon: app.favorite ? 'unpin' : 'pin',
                        onSelect: () => toggleApplicationFavorite(app.id),
                      },
                      {
                        id: 'ctx-edit',
                        label: 'Edit',
                        icon: 'edit',
                        onSelect: () => onEditApplication(app),
                      },
                      {
                        id: 'ctx-col',
                        label: 'Add to collection',
                        icon: 'folder-plus',
                        onSelect: () => onAssignAppCollection(app),
                      },
                      {
                        id: 'ctx-del',
                        label: 'Remove',
                        icon: 'trash',
                        danger: true,
                        onSelect: () => deleteApplication(app.id),
                      },
                    ])
                  }
                  onClick={() => handleLaunchApp(app)}
                  className={`group relative rounded-lg bg-[#0A0A0A] border p-3 transition-all duration-150 cursor-pointer select-none ${
                    isDragOver
                      ? 'border-white/50 bg-[#141414]'
                      : isDragging
                      ? 'opacity-40 border-[#2A2A2A]'
                      : 'border-[#1C1C1C] hover:border-[#2E2E2E] hover:bg-[#101010]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2.5">
                    <div className="w-8 h-8 rounded-md bg-[#141414] border border-[#222222] flex items-center justify-center shrink-0">
                      {app.brandSlug && hasBrandLogo(app.brandSlug) ? (
                        <BrandLogo
                          slug={app.brandSlug}
                          name={app.name}
                          fallbackIcon={app.icon}
                          className="w-4 h-4"
                        />
                      ) : (
                        <WorkspaceIcon name={app.icon} className="w-4 h-4 text-[#A1A1AA]" />
                      )}
                    </div>
                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={app.favorite ? 'Unpin' : 'Pin'}
                        onClick={() => toggleApplicationFavorite(app.id)}
                        className={`p-1 rounded hover:bg-[#1E1E1E] cursor-pointer ${
                          app.favorite ? 'text-white' : 'text-[#52525B] hover:text-white'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                      <DropdownMenu
                        align="right"
                        trigger={({ toggle }) => (
                          <button
                            type="button"
                            aria-label="More options"
                            onClick={toggle}
                            className="p-1 rounded text-[#52525B] hover:text-white hover:bg-[#1E1E1E] cursor-pointer"
                          >
                            <MoreHorizontal className="w-3 h-3" />
                          </button>
                        )}
                        items={[
                          {
                            id: 'app-edit',
                            label: 'Edit',
                            icon: 'edit',
                            onSelect: () => onEditApplication(app),
                          },
                          {
                            id: 'app-rename',
                            label: 'Rename',
                            onSelect: () => setRenamingAppId(app.id),
                          },
                          {
                            id: 'app-remove',
                            label: 'Remove',
                            icon: 'trash',
                            danger: true,
                            onSelect: () => deleteApplication(app.id),
                          },
                        ]}
                      />
                    </div>
                  </div>

                  {renamingAppId === app.id ? (
                    <div onClick={(e) => e.stopPropagation()}>
                      <InlineRename
                        value={app.name}
                        editing
                        onSave={(val) => {
                          updateApplication(app.id, { name: val });
                          setRenamingAppId(null);
                        }}
                        onCancel={() => setRenamingAppId(null)}
                      />
                    </div>
                  ) : (
                    <div className="text-[12.5px] font-medium text-[#E4E4E7] truncate">
                      {app.name}
                    </div>
                  )}
                  <div className="text-[11px] text-[#52525B] truncate mt-0.5">
                    {app.category || (app.localPath ? 'Desktop App' : extractDomain(app.url) || 'App')}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. YOUR WORKSPACES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[13px] font-medium text-[#D4D4D8]">Your Workspaces</h2>
            <span className="text-[11.5px] text-[#52525B] font-mono">
              {orderedWorkspaces.length}
            </span>
          </div>
          {onNewWorkspace && (
            <Button variant="secondary" size="sm" onClick={onNewWorkspace}>
              <Plus className="w-3.5 h-3.5" />
              Create Workspace
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {orderedWorkspaces.map((ws) => {
            const appCount = data.applications.filter((a) => a.workspaceId === ws.id).length;
            const isActive = ws.id === activeWorkspace.id;
            return (
              <div
                key={ws.id}
                onClick={() => {
                  switchWorkspace(ws.id);
                  onNavigate('applications');
                }}
                className={`group rounded-lg bg-[#0A0A0A] border p-4 transition-all duration-150 cursor-pointer flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'border-[#3F3F46] bg-[#0F0F0F]'
                    : 'border-[#1C1C1C] hover:border-[#2E2E2E] hover:bg-[#0E0E0E]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-md bg-[#141414] border border-[#222222] flex items-center justify-center shrink-0">
                      <WorkspaceIcon name={ws.icon} className="w-4 h-4 text-[#D4D4D8]" />
                    </div>
                    <div className="min-w-0">
                      {renamingWsId === ws.id ? (
                        <div onClick={(e) => e.stopPropagation()}>
                          <InlineRename
                            value={ws.name}
                            editing
                            onSave={(val) => {
                              renameWorkspace(ws.id, val);
                              setRenamingWsId(null);
                            }}
                            onCancel={() => setRenamingWsId(null)}
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h3 className="text-[13.5px] font-medium text-white truncate">
                            {ws.name}
                          </h3>
                          {isActive && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#18181B] text-[#A1A1AA] border border-[#27272A]">
                              Active
                            </span>
                          )}
                        </div>
                      )}
                      <p className="text-[12px] text-[#71717A] truncate mt-0.5">
                        {ws.description || `${appCount} saved ${appCount === 1 ? 'app' : 'apps'}`}
                      </p>
                    </div>
                  </div>

                  <div onClick={(e) => e.stopPropagation()}>
                    <DropdownMenu
                      align="right"
                      trigger={({ toggle }) => (
                        <IconButton label="Workspace options" size="sm" onClick={toggle}>
                          <MoreHorizontal className="w-4 h-4" />
                        </IconButton>
                      )}
                      items={[
                        {
                          id: 'ws-open',
                          label: 'Open Workspace',
                          icon: 'open',
                          onSelect: () => {
                            switchWorkspace(ws.id);
                            onNavigate('applications');
                          },
                        },
                        {
                          id: 'ws-rename',
                          label: 'Rename',
                          icon: 'edit',
                          onSelect: () => setRenamingWsId(ws.id),
                        },
                        ...(data.workspaces.length > 1 && onDeleteWorkspace
                          ? [
                              {
                                id: 'ws-delete',
                                label: 'Delete Workspace',
                                icon: 'trash' as const,
                                danger: true,
                                onSelect: () => onDeleteWorkspace(ws),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#161616] text-[11.5px] text-[#52525B]">
                  <span>
                    {ws.lastOpenedAt
                      ? `Opened ${formatRelativeTime(ws.lastOpenedAt)}`
                      : `Created ${formatRelativeTime(ws.createdAt)}`}
                  </span>
                  <span className="text-[#A1A1AA] group-hover:text-white transition-colors font-medium">
                    Launch →
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. PRODUCTIVITY WIDGETS */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-[#D4D4D8]">Productivity Widgets</h2>
          {hiddenWidgets.length > 0 && (
            <DropdownMenu
              align="right"
              trigger={({ toggle }) => (
                <Button variant="ghost" size="sm" onClick={toggle}>
                  <Plus className="w-3.5 h-3.5" />
                  Add Widget
                </Button>
              )}
              items={hiddenWidgets.map((w) => ({
                id: `add-widget-${w.type}`,
                label: w.title,
                icon: 'plus' as const,
                onSelect: () => toggleWidgetVisibility(w.type),
              }))}
            />
          )}
        </div>

        {visibleWidgets.length === 0 ? (
          <EmptyState
            icon={<SlidersHorizontal className="w-5 h-5" />}
            title="No widgets enabled"
            description="Add Quick Notes, Tasks, Pinned Websites, or Recently Opened widgets."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setWidgets(DEFAULT_WIDGETS)}
              >
                Restore Default Widgets
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleWidgets.map((w, i) => renderWidget(w, i, visibleWidgets.length))}
          </div>
        )}
      </section>

      {/* 5. RECENT ACTIVITY */}
      <section className="space-y-3 pb-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-[#D4D4D8]">Recent Activity</h2>
          <Button variant="ghost" size="sm" onClick={() => onNavigate('recent')}>
            View all
          </Button>
        </div>

        {recentItems.length === 0 ? (
          <div className="rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] px-4 py-6 text-center text-[12.5px] text-[#52525B]">
            No recent activity recorded yet. Launch an app or open a file to see it here.
          </div>
        ) : (
          <div className="rounded-lg bg-[#0A0A0A] border border-[#1C1C1C] divide-y divide-[#161616]">
            {recentItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.entityType === 'file') {
                    onOpenFile(item.entityId);
                  } else if (item.url) {
                    openExternalUrl(item.url);
                  }
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#111111] transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-[#71717A] shrink-0">
                    {item.entityType === 'file' ? (
                      <FileText className="w-3.5 h-3.5" />
                    ) : item.entityType === 'bookmark' ? (
                      <Bookmark className="w-3.5 h-3.5" />
                    ) : (
                      <LayoutGrid className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <span className="text-[12.5px] text-[#E4E4E7] truncate">{item.title}</span>
                  <span className="text-[11px] text-[#52525B] capitalize shrink-0">
                    {item.entityType}
                  </span>
                </div>
                <span className="text-[11.5px] text-[#52525B] shrink-0">
                  {formatRelativeTime(item.accessedAt)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

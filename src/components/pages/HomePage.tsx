import React, { useState } from 'react';
import {
  Clock,
  ExternalLink,
  Folder,
  LayoutGrid,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AiHubTab,
  ApplicationItem,
  Collection,
  ContextMenuEntry,
  HomeSectionId,
  NavRoute,
} from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { buildWorkspaceSnapshot, fetchAiRecommendations } from '../../lib/aiClient';
import { getToneMeta, WorkspaceIcon } from '../../lib/icons';
import { extractDomain, formatRelativeTime, openExternalUrl } from '../../lib/supabase';
import { BrandLogo, FileBrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, DropdownMenu, EmptyState, IconButton, InlineRename, SectionHeader } from '../ui/Primitives';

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
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage({
  displayName,
  onOpenContextMenu,
  onNavigate,
  onOpenCollection,
  onOpenFile,
  onNewApplication,
  onEditApplication,
  onAssignAppCollection,
  onNewCollection,
  onEditCollection,
  onConfirmDeleteCollection,
  onOpenAiHub,
}: HomePageProps) {
  const {
    data,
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
    toggleApplicationFavorite,
    reorderApplications,
    deleteApplication,
    updateApplication,
    updateCollection,
    duplicateCollection,
    getCollectionItemCount,
    recordAccess,
    toggleSectionCollapse,
    toggleSectionVisibility,
    moveSection,
    pushToast,
  } = useWorkspace();

  const [draggedAppId, setDraggedAppId] = useState<string | null>(null);
  const [dragOverAppId, setDragOverAppId] = useState<string | null>(null);
  const [renamingAppId, setRenamingAppId] = useState<string | null>(null);
  const [renamingColId, setRenamingColId] = useState<string | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  const pendingRecs = workspaceRecommendations.filter((r) => r.status === 'pending').slice(0, 4);

  const handleRefreshRecs = async () => {
    if (recLoading) return;
    setRecLoading(true);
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
      const items = await fetchAiRecommendations(snapshot, dismissedRecommendationKeys);
      replaceWorkspaceRecommendations(items);
      if (items.length > 0) {
        pushToast('Suggestions updated', `${items.length} recommendations ready.`);
      } else {
        pushToast('No new suggestions', 'Your workspace is well covered right now.');
      }
    } catch (err) {
      pushToast(
        'Recommendations unavailable',
        err instanceof Error ? err.message : 'Check Groq AI configuration.',
        'error'
      );
    } finally {
      setRecLoading(false);
    }
  };

  const favoriteApps = workspaceApplications.filter((a) => a.favorite);
  const rootCollections = workspaceCollections.filter((c) => !c.parentId);
  const sections = [...data.preferences.homeSections].sort((a, b) => a.order - b.order);
  const hiddenSections = sections.filter((s) => !s.visible);

  const handleOpenApp = (app: ApplicationItem) => {
    const ok = openExternalUrl(app.url, { name: app.name, slug: app.brandSlug, isApp: true });
    if (!ok) {
      pushToast('Invalid URL', 'Update this application link before opening.', 'error');
      return;
    }
    recordAccess({
      entityType: 'application',
      entityId: app.id,
      title: app.name,
      subtitle: extractDomain(app.url),
      icon: app.icon,
      url: app.url,
    });
  };

  const getAppMenu = (app: ApplicationItem): ContextMenuEntry[] => [
    { id: 'open', label: 'Open application', icon: 'open', onSelect: () => handleOpenApp(app) },
    {
      id: 'pin',
      label: app.favorite ? 'Remove from favorites' : 'Pin to favorites',
      icon: app.favorite ? 'unpin' : 'pin',
      onSelect: () => toggleApplicationFavorite(app.id),
    },
    {
      id: 'col',
      label: 'Add to collection',
      icon: 'folder-plus',
      onSelect: () => onAssignAppCollection(app),
    },
    {
      id: 'rename',
      label: 'Rename',
      icon: 'edit',
      separatorBefore: true,
      onSelect: () => setRenamingAppId(app.id),
    },
    {
      id: 'edit',
      label: 'Edit details',
      icon: 'sliders',
      onSelect: () => onEditApplication(app),
    },
    {
      id: 'remove',
      label: 'Remove shortcut',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        deleteApplication(app.id);
        pushToast('Shortcut removed', app.name);
      },
    },
  ];

  const getCollectionMenu = (col: Collection): ContextMenuEntry[] => [
    { id: 'open', label: 'Open', icon: 'open', onSelect: () => onOpenCollection(col.id) },
    {
      id: 'rename',
      label: 'Rename',
      icon: 'edit',
      onSelect: () => setRenamingColId(col.id),
    },
    {
      id: 'edit',
      label: 'Change icon & color',
      icon: 'palette',
      onSelect: () => onEditCollection(col),
    },
    {
      id: 'nested',
      label: 'New nested collection',
      icon: 'folder-plus',
      onSelect: () => onNewCollection(col.id),
    },
    {
      id: 'dup',
      label: 'Duplicate',
      icon: 'duplicate',
      separatorBefore: true,
      onSelect: () => {
        duplicateCollection(col.id);
        pushToast('Collection duplicated', col.title);
      },
    },
    {
      id: 'del',
      label: 'Delete',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => onConfirmDeleteCollection(col),
    },
  ];

  const handleDropOnApp = (targetId: string) => {
    if (!draggedAppId || draggedAppId === targetId) {
      setDraggedAppId(null);
      setDragOverAppId(null);
      return;
    }
    const ids = favoriteApps.map((a) => a.id);
    const fromIdx = ids.indexOf(draggedAppId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    reorderApplications(next, true);
    setDraggedAppId(null);
    setDragOverAppId(null);
  };

  const renderSectionActions = (id: HomeSectionId, index: number, total: number) => (
    <div className="flex items-center gap-0.5">
      {id === 'favorites' && (
        <Button size="sm" variant="ghost" onClick={onNewApplication}>
          <Plus className="w-3.5 h-3.5" />
          Add
        </Button>
      )}
      {id === 'collections' && (
        <Button size="sm" variant="ghost" onClick={() => onNewCollection(null)}>
          <Plus className="w-3.5 h-3.5" />
          New
        </Button>
      )}
      {id === 'recent' && workspaceRecent.length > 0 && (
        <Button size="sm" variant="ghost" onClick={() => onNavigate('recent')}>
          View all
        </Button>
      )}
      <DropdownMenu
        align="right"
        width="w-44"
        items={[
          ...(index > 0
            ? [
                {
                  id: 'up',
                  label: 'Move section up',
                  icon: 'arrow-up' as const,
                  onSelect: () => moveSection(id, 'up'),
                },
              ]
            : []),
          ...(index < total - 1
            ? [
                {
                  id: 'down',
                  label: 'Move section down',
                  icon: 'arrow-down' as const,
                  onSelect: () => moveSection(id, 'down'),
                },
              ]
            : []),
          {
            id: 'hide',
            label: 'Hide section',
            icon: 'eye-off' as const,
            separatorBefore: true,
            onSelect: () => toggleSectionVisibility(id),
          },
        ]}
        trigger={({ toggle }) => (
          <IconButton label="Section options" size="sm" onClick={toggle}>
            <MoreHorizontal className="w-3.5 h-3.5" />
          </IconButton>
        )}
      />
    </div>
  );

  const visibleSections = sections.filter((s) => s.visible);

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      {/* Understated Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-[-0.025em] text-white leading-tight">
            {getGreeting()}, {displayName || 'there'}.
          </h1>
          <p className="mt-1.5 text-[13.5px] text-[#A1A1A1]">
            Your workspace, ready when you are.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {hiddenSections.length > 0 && (
            <DropdownMenu
              align="right"
              width="w-48"
              items={hiddenSections.map((s) => ({
                id: `show_${s.id}`,
                label: `Show ${s.label}`,
                icon: 'plus' as const,
                onSelect: () => toggleSectionVisibility(s.id),
              }))}
              trigger={({ toggle }) => (
                <Button variant="secondary" size="sm" onClick={toggle}>
                  Sections ({hiddenSections.length} hidden)
                </Button>
              )}
            />
          )}
          <Button variant="secondary" size="sm" onClick={() => onNewCollection(null)}>
            <Plus className="w-3.5 h-3.5" />
            Collection
          </Button>
          <Button variant="primary" size="sm" onClick={onNewApplication}>
            <Plus className="w-3.5 h-3.5" />
            Application
          </Button>
        </div>
      </header>

      {/* Customizable Home Sections */}
      <div className="mt-8 space-y-10">
        {visibleSections.length === 0 ? (
          <EmptyState
            icon={<LayoutGrid className="w-4 h-4" />}
            title="All sections are hidden"
            description="Restore sections to bring your favorites, collections, and recent items back to Home."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => sections.forEach((s) => !s.visible && toggleSectionVisibility(s.id))}
              >
                Show all sections
              </Button>
            }
          />
        ) : (
          visibleSections.map((section, idx) => {
            if (section.id === 'favorites') {
              return (
                <section key={section.id}>
                  <SectionHeader
                    title="Favorites"
                    count={favoriteApps.length}
                    collapsed={section.collapsed}
                    onToggleCollapse={() => toggleSectionCollapse(section.id)}
                    actions={renderSectionActions(section.id, idx, visibleSections.length)}
                  />
                  {!section.collapsed && (
                    <div className="mt-3">
                      {favoriteApps.length === 0 ? (
                        <EmptyState
                          compact
                          icon={<LayoutGrid className="w-4 h-4" />}
                          title="No pinned applications yet"
                          description="Add your daily tools to launch them from Home with one click and reorder them via drag and drop."
                          action={
                            <Button variant="primary" size="sm" onClick={onNewApplication}>
                              <Plus className="w-3.5 h-3.5" />
                              Add application
                            </Button>
                          }
                        />
                      ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                          {favoriteApps.map((app) => {
                            const isDragOver = dragOverAppId === app.id && draggedAppId !== app.id;
                            return (
                              <div
                                key={app.id}
                                draggable
                                onDragStart={() => setDraggedAppId(app.id)}
                                onDragEnd={() => {
                                  setDraggedAppId(null);
                                  setDragOverAppId(null);
                                }}
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  setDragOverAppId(app.id);
                                }}
                                onDrop={() => handleDropOnApp(app.id)}
                                onContextMenu={(e) => onOpenContextMenu(e, getAppMenu(app))}
                                onClick={() => {
                                  if (renamingAppId !== app.id) handleOpenApp(app);
                                }}
                                className={`group relative flex flex-col justify-between h-[96px] p-3.5 rounded-md bg-[#080808] border transition-all duration-150 cursor-pointer ${
                                  isDragOver
                                    ? 'border-white/70 bg-[#141414]'
                                    : 'border-[#1C1C1C] hover:bg-[#111111] hover:border-[#2A2A2A]'
                                } ${draggedAppId === app.id ? 'opacity-40' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="w-8 h-8 rounded-[5px] bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                                    <BrandLogo
                                      slug={app.brandSlug}
                                      url={app.url}
                                      name={app.name}
                                      fallbackIcon={app.icon}
                                      className="w-4.5 h-4.5"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    aria-label="Application menu"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenContextMenu(e, getAppMenu(app));
                                    }}
                                    className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-all cursor-pointer"
                                  >
                                    <MoreHorizontal className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="min-w-0">
                                  <div
                                    className="text-[13px] font-medium text-white truncate"
                                    onDoubleClick={(e) => {
                                      e.stopPropagation();
                                      setRenamingAppId(app.id);
                                    }}
                                  >
                                    <InlineRename
                                      value={app.name}
                                      editing={renamingAppId === app.id}
                                      onSave={(next) => {
                                        updateApplication(app.id, { name: next });
                                        setRenamingAppId(null);
                                      }}
                                      onCancel={() => setRenamingAppId(null)}
                                    />
                                  </div>
                                  <p className="text-[11px] text-[#666666] truncate mt-0.5">
                                    {extractDomain(app.url)}
                                  </p>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            }

            if (section.id === 'collections') {
              return (
                <section key={section.id}>
                  <SectionHeader
                    title="Collections"
                    count={workspaceCollections.length}
                    collapsed={section.collapsed}
                    onToggleCollapse={() => toggleSectionCollapse(section.id)}
                    actions={renderSectionActions(section.id, idx, visibleSections.length)}
                  />
                  {!section.collapsed && (
                    <div className="mt-3">
                      {rootCollections.length === 0 ? (
                        <EmptyState
                          compact
                          icon={<Folder className="w-4 h-4" />}
                          title="No collections yet"
                          description="Group applications, projects, bookmarks, and files into unlimited nested collections."
                          action={
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => onNewCollection(null)}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Create collection
                            </Button>
                          }
                        />
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {rootCollections.map((col) => {
                            const count = getCollectionItemCount(col.id, true);
                            const toneMeta = getToneMeta(col.tone);
                            const subCount = workspaceCollections.filter(
                              (c) => c.parentId === col.id
                            ).length;
                            return (
                              <div
                                key={col.id}
                                onClick={() => {
                                  if (renamingColId !== col.id) onOpenCollection(col.id);
                                }}
                                onContextMenu={(e) =>
                                  onOpenContextMenu(e, getCollectionMenu(col))
                                }
                                className="group flex items-center justify-between gap-3 h-[54px] px-3.5 rounded-md bg-[#080808] border border-[#1C1C1C] hover:bg-[#111111] hover:border-[#2A2A2A] transition-colors cursor-pointer"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-7 h-7 rounded-[5px] bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                                    {col.brandSlug && hasBrandLogo(col.brandSlug) ? (
                                      <BrandLogo
                                        slug={col.brandSlug}
                                        name={col.title}
                                        fallbackIcon={col.icon}
                                        className="w-3.5 h-3.5"
                                      />
                                    ) : (
                                      <WorkspaceIcon
                                        name={col.icon}
                                        className={`w-3.5 h-3.5 ${toneMeta.textClass}`}
                                      />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <div
                                      className="text-[13px] font-medium text-white truncate"
                                      onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setRenamingColId(col.id);
                                      }}
                                    >
                                      <InlineRename
                                        value={col.title}
                                        editing={renamingColId === col.id}
                                        onSave={(next) => {
                                          updateCollection(col.id, { title: next });
                                          setRenamingColId(null);
                                        }}
                                        onCancel={() => setRenamingColId(null)}
                                      />
                                    </div>
                                    <p className="text-[11.5px] text-[#666666] tabular-nums truncate">
                                      {count} {count === 1 ? 'item' : 'items'}
                                      {subCount > 0 && ` · ${subCount} nested`}
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  aria-label="Collection menu"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenContextMenu(e, getCollectionMenu(col));
                                  }}
                                  className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-all cursor-pointer shrink-0"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            }

            // Recently used
            return (
              <section key={section.id}>
                <SectionHeader
                  title="Recently used"
                  count={workspaceRecent.length}
                  collapsed={section.collapsed}
                  onToggleCollapse={() => toggleSectionCollapse(section.id)}
                  actions={renderSectionActions(section.id, idx, visibleSections.length)}
                />
                {!section.collapsed && (
                  <div className="mt-3">
                    {workspaceRecent.length === 0 ? (
                      <div className="rounded-md border border-[#1C1C1C] bg-[#040404] px-4 py-6 flex items-center gap-3">
                        <Clock className="w-4 h-4 text-[#555555] shrink-0" />
                        <p className="text-[13px] text-[#777777]">
                          Items you open across applications, collections, bookmarks, and files will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
                        {workspaceRecent.slice(0, 8).map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() => {
                              if (entry.entityType === 'collection') {
                                onOpenCollection(entry.entityId);
                              } else if (entry.entityType === 'file') {
                                onOpenFile(entry.entityId);
                              } else if (entry.url) {
                                openExternalUrl(entry.url);
                              } else {
                                onNavigate(
                                  entry.entityType === 'project'
                                    ? 'projects'
                                    : entry.entityType === 'bookmark'
                                      ? 'bookmarks'
                                      : 'applications'
                                );
                              }
                            }}
                            className="w-full flex items-center justify-between gap-4 px-3.5 h-10 hover:bg-[#111111] transition-colors text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {(() => {
                                if (entry.entityType === 'file') {
                                  const liveFile = workspaceFiles.find((f) => f.id === entry.entityId);
                                  return (
                                    <FileBrandLogo
                                      name={liveFile?.name || entry.title}
                                      url={liveFile?.url || entry.url}
                                      kind={liveFile?.kind || entry.subtitle}
                                      className="w-4 h-4 shrink-0"
                                    />
                                  );
                                }
                                if (entry.entityType === 'application') {
                                  const liveApp = workspaceApplications.find(
                                    (a) => a.id === entry.entityId
                                  );
                                  return (
                                    <BrandLogo
                                      slug={liveApp?.brandSlug}
                                      url={liveApp?.url || entry.url}
                                      name={liveApp?.name || entry.title}
                                      fallbackIcon={entry.icon}
                                      className="w-4 h-4 shrink-0"
                                    />
                                  );
                                }
                                if (entry.entityType === 'collection') {
                                  const liveCol = workspaceCollections.find(
                                    (c) => c.id === entry.entityId
                                  );
                                  if (liveCol?.brandSlug && hasBrandLogo(liveCol.brandSlug)) {
                                    return (
                                      <BrandLogo
                                        slug={liveCol.brandSlug}
                                        name={liveCol.title}
                                        fallbackIcon={liveCol.icon}
                                        className="w-4 h-4 shrink-0"
                                      />
                                    );
                                  }
                                }
                                if (entry.entityType === 'project') {
                                  const livePrj = workspaceProjects.find(
                                    (p) => p.id === entry.entityId
                                  );
                                  if (
                                    hasBrandLogo(
                                      livePrj?.brandSlug,
                                      livePrj?.url || entry.url,
                                      livePrj?.title || entry.title
                                    )
                                  ) {
                                    return (
                                      <BrandLogo
                                        slug={livePrj?.brandSlug}
                                        url={livePrj?.url || entry.url}
                                        name={livePrj?.title || entry.title}
                                        fallbackIcon={entry.icon}
                                        className="w-4 h-4 shrink-0"
                                      />
                                    );
                                  }
                                }
                                if (
                                  entry.entityType === 'bookmark' &&
                                  hasBrandLogo(undefined, entry.url, entry.title)
                                ) {
                                  return (
                                    <BrandLogo
                                      url={entry.url}
                                      name={entry.title}
                                      fallbackIcon="bookmark"
                                      className="w-4 h-4 shrink-0"
                                    />
                                  );
                                }
                                return (
                                  <WorkspaceIcon
                                    name={entry.icon || 'folder'}
                                    className="w-3.5 h-3.5 text-[#777777] shrink-0"
                                  />
                                );
                              })()}
                              <span className="text-[13px] text-white truncate">{entry.title}</span>
                              <span className="text-[12px] text-[#666666] hidden sm:inline shrink-0">
                                {entry.entityType.charAt(0).toUpperCase() +
                                  entry.entityType.slice(1)}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              {entry.subtitle && (
                                <span className="text-[12px] text-[#666666] hidden md:inline truncate max-w-[180px]">
                                  {entry.subtitle}
                                </span>
                              )}
                              <span className="text-[11.5px] text-[#666666] tabular-nums w-16 text-right">
                                {formatRelativeTime(entry.accessedAt)}
                              </span>
                              {entry.url && (
                                <ExternalLink className="w-3 h-3 text-[#555555]" />
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })
        )}
      </div>

      {/* Compact AI Workspace Recommendations */}
      <section className="mt-10 pt-8 border-t border-[#141414]">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#777777]" />
            <h2 className="text-[14px] font-medium text-white">Recommended for your workspace</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleRefreshRecs()}
              disabled={recLoading}
            >
              {recLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
              {recLoading ? 'Loading...' : pendingRecs.length > 0 ? 'Refresh' : 'Suggest'}
            </Button>
            {onOpenAiHub && (
              <Button variant="ghost" size="sm" onClick={() => onOpenAiHub('recommendations')}>
                Open NEXUS AI
              </Button>
            )}
          </div>
        </div>

        {pendingRecs.length === 0 ? (
          <div className="rounded-md border border-[#1C1C1C] bg-[#040404] px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[12.5px] text-[#777777]">
              Get tailored app, website, and collection suggestions based on{' '}
              <span className="text-[#A1A1A1]">{activeWorkspace.name}</span>. Nothing is added
              without your approval.
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleRefreshRecs()}
              disabled={recLoading}
              className="shrink-0"
            >
              {recLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Get suggestions
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pendingRecs.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between gap-2.5 p-3.5 rounded-md border border-[#1C1C1C] bg-[#080808]"
              >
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
                      <div className="text-[13px] font-medium text-white truncate">{rec.name}</div>
                      <div className="text-[11px] text-[#666666] truncate">{rec.reason}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Dismiss ${rec.name}`}
                    onClick={() => dismissRecommendation(rec.id)}
                    className="w-6 h-6 rounded flex items-center justify-center text-[#555555] hover:text-white hover:bg-[#141414] transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11.5px] text-[#777777] truncate">{rec.description}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      acceptRecommendation(rec.id);
                      pushToast('Added to workspace', rec.name, 'success');
                    }}
                    className="shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    Add
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

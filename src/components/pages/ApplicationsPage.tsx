import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
} from 'lucide-react';
import type { ApplicationItem, ContextMenuEntry } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import {
  CATALOG_CATEGORIES,
  POPULAR_APPS_CATALOG,
  normalizeAppUrlKey,
  searchCatalog,
  type AppCatalogCategory,
  type CatalogApp,
} from '../../lib/appCatalog';
import { extractDomain, formatRelativeTime, openExternalUrl } from '../../lib/supabase';
import { BrandLogo } from '../ui/BrandLogo';
import { Button, EmptyState, InlineRename } from '../ui/Primitives';

export function ApplicationsPage({
  onOpenContextMenu,
  onNewApplication,
  onEditApplication,
  onAssignCollection,
}: {
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewApplication: () => void;
  onEditApplication: (app: ApplicationItem) => void;
  onAssignCollection: (app: ApplicationItem) => void;
}) {
  const {
    data,
    workspaceApplications,
    workspaceCollections,
    updatePreferences,
    updateApplication,
    deleteApplication,
    toggleApplicationFavorite,
    reorderApplications,
    addCatalogApps,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [tab, setTab] = useState<'saved' | 'directory'>('saved');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');
  const [category, setCategory] = useState<'All' | AppCatalogCategory>('All');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const layout = data.preferences.applicationsLayout;
  const colMap = useMemo(
    () => new Map(workspaceCollections.map((c) => [c.id, c.title])),
    [workspaceCollections]
  );

  const existingUrlKeys = useMemo(
    () => new Set(workspaceApplications.map((a) => normalizeAppUrlKey(a.url))),
    [workspaceApplications]
  );

  const filteredSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaceApplications.filter((app) => {
      if (filter === 'favorites' && !app.favorite) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.url.toLowerCase().includes(q) ||
        (app.description || '').toLowerCase().includes(q)
      );
    });
  }, [workspaceApplications, query, filter]);

  const directoryMatches = useMemo(
    () => searchCatalog(query, category),
    [query, category]
  );

  // When searching in "My apps", also surface unadded directory apps so adding is effortless
  const inlineDirectorySuggestions = useMemo(() => {
    if (tab !== 'saved' || !query.trim()) return [];
    return searchCatalog(query, 'All')
      .filter((item) => !existingUrlKeys.has(normalizeAppUrlKey(item.url)))
      .slice(0, 6);
  }, [tab, query, existingUrlKeys]);

  const unaddedInView = useMemo(
    () => directoryMatches.filter((item) => !existingUrlKeys.has(normalizeAppUrlKey(item.url))),
    [directoryMatches, existingUrlKeys]
  );

  const handleOpen = (app: ApplicationItem) => {
    const ok = openExternalUrl(app.url);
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

  const handleAddCatalogApp = (item: CatalogApp, pin = false) => {
    addCatalogApps([item], pin);
    pushToast(
      pin ? 'Added & pinned' : 'Application added',
      pin ? `${item.name} added to Favorites.` : `${item.name} added to Applications.`
    );
  };

  const handleAddAllVisible = () => {
    if (unaddedInView.length === 0) return;
    addCatalogApps(unaddedInView, false);
    pushToast(
      'Applications added',
      `Added ${unaddedInView.length} ${unaddedInView.length === 1 ? 'app' : 'apps'} to your workspace.`
    );
  };

  const getMenu = (app: ApplicationItem): ContextMenuEntry[] => [
    { id: 'open', label: 'Open', icon: 'open', onSelect: () => handleOpen(app) },
    {
      id: 'pin',
      label: app.favorite ? 'Unpin from favorites' : 'Pin to favorites',
      icon: app.favorite ? 'unpin' : 'pin',
      onSelect: () => toggleApplicationFavorite(app.id),
    },
    {
      id: 'col',
      label: 'Add to collection',
      icon: 'folder-plus',
      onSelect: () => onAssignCollection(app),
    },
    {
      id: 'rename',
      label: 'Rename',
      icon: 'edit',
      separatorBefore: true,
      onSelect: () => setRenamingId(app.id),
    },
    {
      id: 'edit',
      label: 'Edit',
      icon: 'sliders',
      onSelect: () => onEditApplication(app),
    },
    {
      id: 'delete',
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

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const ids = workspaceApplications.map((a) => a.id);
    const fromIdx = ids.indexOf(draggedId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const next = [...ids];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    reorderApplications(next, false);
    setDraggedId(null);
    setDragOverId(null);
  };

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Applications</h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Launch saved tools or add from {POPULAR_APPS_CATALOG.length} popular apps.{' '}
            <span className="tabular-nums text-[#666666]">
              {workspaceApplications.length} saved
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`h-7 px-3 rounded-[4px] text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'saved' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
              }`}
            >
              My apps ({workspaceApplications.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('directory')}
              className={`h-7 px-3 rounded-[4px] text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'directory' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
              }`}
            >
              Directory ({POPULAR_APPS_CATALOG.length})
            </button>
          </div>

          <Button variant="primary" size="sm" onClick={onNewApplication}>
            <Plus className="w-3.5 h-3.5" />
            Custom
          </Button>
        </div>
      </header>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-[380px] h-8.5 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] focus-within:border-white/50 transition-colors">
          <Search className="w-3.5 h-3.5 text-[#666666] shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'directory'
                ? 'Search popular apps (Figma, Supabase, Claude...)'
                : 'Search saved apps or type to add new ones...'
            }
            className="flex-1 bg-transparent text-[12.5px] text-white placeholder-[#555555] focus:outline-none"
          />
        </div>

        {tab === 'saved' ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`h-6.5 px-2.5 rounded-[4px] text-[12px] font-medium transition-colors cursor-pointer ${
                  filter === 'all' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setFilter('favorites')}
                className={`h-6.5 px-2.5 rounded-[4px] text-[12px] font-medium transition-colors cursor-pointer ${
                  filter === 'favorites' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
                }`}
              >
                Favorites
              </button>
            </div>

            <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
              <button
                type="button"
                aria-label="Grid layout"
                onClick={() => updatePreferences({ applicationsLayout: 'grid' })}
                className={`w-6.5 h-6.5 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  layout === 'grid' ? 'bg-[#181818] text-white' : 'text-[#666666] hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="List layout"
                onClick={() => updatePreferences({ applicationsLayout: 'list' })}
                className={`w-6.5 h-6.5 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  layout === 'list' ? 'bg-[#181818] text-white' : 'text-[#666666] hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            {unaddedInView.length > 0 && (
              <Button variant="secondary" size="sm" onClick={handleAddAllVisible}>
                <Plus className="w-3.5 h-3.5" />
                Add all ({unaddedInView.length})
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Category Filter Bar for Directory */}
      {tab === 'directory' && (
        <div className="flex items-center gap-1.5 pb-4 overflow-x-auto">
          {CATALOG_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-7 px-3 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors border cursor-pointer ${
                category === cat
                  ? 'bg-white text-black border-white'
                  : 'bg-[#080808] text-[#A1A1A1] border-[#1C1C1C] hover:text-white hover:bg-[#141414]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* ---------------- Saved Apps View ---------------- */}
      {tab === 'saved' && (
        <div className="space-y-8">
          {filteredSaved.length === 0 && inlineDirectorySuggestions.length === 0 ? (
            <EmptyState
              icon={<LayoutGrid className="w-4 h-4" />}
              title={
                workspaceApplications.length === 0
                  ? 'No applications yet'
                  : 'No matching applications'
              }
              description={
                workspaceApplications.length === 0
                  ? 'Browse the popular directory to add tools in one click, or create a custom shortcut.'
                  : 'Try another search term or explore the popular app directory.'
              }
              action={
                <div className="flex items-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => setTab('directory')}>
                    Browse directory
                  </Button>
                  <Button variant="secondary" size="sm" onClick={onNewApplication}>
                    Add custom
                  </Button>
                </div>
              }
            />
          ) : filteredSaved.length > 0 ? (
            layout === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
                {filteredSaved.map((app) => {
                  const colLabel = app.collectionIds.map((id) => colMap.get(id)).filter(Boolean)[0];
                  return (
                    <div
                      key={app.id}
                      draggable
                      onDragStart={() => setDraggedId(app.id)}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverId(app.id);
                      }}
                      onDrop={() => handleDrop(app.id)}
                      onContextMenu={(e) => onOpenContextMenu(e, getMenu(app))}
                      onClick={() => {
                        if (renamingId !== app.id) handleOpen(app);
                      }}
                      className={`group flex flex-col justify-between min-h-[112px] p-4 rounded-md bg-[#080808] border transition-colors cursor-pointer ${
                        dragOverId === app.id && draggedId !== app.id
                          ? 'border-white/70 bg-[#141414]'
                          : 'border-[#1C1C1C] hover:bg-[#111111] hover:border-[#2A2A2A]'
                      } ${draggedId === app.id ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-8 h-8 rounded-md bg-[#111111] border border-[#1C1C1C] flex items-center justify-center">
                          <BrandLogo
                            slug={app.brandSlug}
                            url={app.url}
                            name={app.name}
                            fallbackIcon={app.icon}
                            className="w-4.5 h-4.5"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          {app.favorite && (
                            <Pin className="w-3 h-3 text-[#666666]" aria-label="Pinned" />
                          )}
                          <button
                            type="button"
                            aria-label="More actions"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenContextMenu(e, getMenu(app));
                            }}
                            className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-all cursor-pointer"
                          >
                            <MoreHorizontal className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 min-w-0">
                        <div
                          className="text-[13.5px] font-medium text-white truncate"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(app.id);
                          }}
                        >
                          <InlineRename
                            value={app.name}
                            editing={renamingId === app.id}
                            onSave={(next) => {
                              updateApplication(app.id, { name: next });
                              setRenamingId(null);
                            }}
                            onCancel={() => setRenamingId(null)}
                          />
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#666666] truncate">
                          {extractDomain(app.url)}
                          {colLabel ? ` · ${colLabel}` : ''}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
                {filteredSaved.map((app) => {
                  const colLabel = app.collectionIds.map((id) => colMap.get(id)).filter(Boolean)[0];
                  return (
                    <div
                      key={app.id}
                      onClick={() => {
                        if (renamingId !== app.id) handleOpen(app);
                      }}
                      onContextMenu={(e) => onOpenContextMenu(e, getMenu(app))}
                      className="group flex items-center justify-between gap-4 px-3.5 h-11 hover:bg-[#111111] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-6 h-6 rounded-[4px] bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                          <BrandLogo
                            slug={app.brandSlug}
                            url={app.url}
                            name={app.name}
                            fallbackIcon={app.icon}
                            className="w-3.5 h-3.5"
                          />
                        </span>
                        <div
                          className="text-[13px] font-medium text-white truncate"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(app.id);
                          }}
                        >
                          <InlineRename
                            value={app.name}
                            editing={renamingId === app.id}
                            onSave={(next) => {
                              updateApplication(app.id, { name: next });
                              setRenamingId(null);
                            }}
                            onCancel={() => setRenamingId(null)}
                          />
                        </div>
                        {app.favorite && <Pin className="w-3 h-3 text-[#666666] shrink-0" />}
                      </div>
                      <div className="hidden md:flex items-center gap-4 text-[12px] text-[#666666] shrink-0">
                        <span className="truncate max-w-[180px]">{extractDomain(app.url)}</span>
                        <span className="w-28 truncate">{colLabel || '—'}</span>
                        <span className="w-20 text-right tabular-nums">
                          {app.lastOpenedAt ? formatRelativeTime(app.lastOpenedAt) : '—'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <ExternalLink className="w-3.5 h-3.5 text-[#555555] hidden sm:block" />
                        <button
                          type="button"
                          aria-label="More actions"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenContextMenu(e, getMenu(app));
                          }}
                          className="w-6 h-6 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-colors cursor-pointer"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : null}

          {/* Inline Directory Matches when searching in "My apps" */}
          {inlineDirectorySuggestions.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-[13px] font-medium text-[#A1A1A1]">
                  Available in directory
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('directory')}
                  className="text-[12px] text-[#666666] hover:text-white transition-colors cursor-pointer"
                >
                  Open full directory
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {inlineDirectorySuggestions.map((item) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md bg-[#060606] border border-[#1C1C1C] hover:border-[#2A2A2A] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-[5px] bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                        <BrandLogo
                          slug={item.slug}
                          url={item.url}
                          name={item.name}
                          fallbackIcon={item.icon}
                          className="w-4 h-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-white truncate">{item.name}</p>
                        <p className="text-[11px] text-[#666666] truncate">{item.category}</p>
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleAddCatalogApp(item, false)}
                    >
                      <Plus className="w-3 h-3" />
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}

        </div>
      )}

      {/* ---------------- Directory View ---------------- */}
      {tab === 'directory' && (
        <div>
          {directoryMatches.length === 0 ? (
            <EmptyState
              icon={<Search className="w-4 h-4" />}
              title="No matching apps in directory"
              description="Try another search term, or add a custom application URL directly."
              action={
                <Button variant="primary" size="sm" onClick={onNewApplication}>
                  <Plus className="w-3.5 h-3.5" />
                  Add custom app
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {directoryMatches.map((item) => {
                const isAdded = existingUrlKeys.has(normalizeAppUrlKey(item.url));
                return (
                  <div
                    key={item.slug}
                    className="flex flex-col justify-between p-3.5 rounded-md bg-[#080808] border border-[#1C1C1C] hover:border-[#2A2A2A] transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-md bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                          <BrandLogo
                            slug={item.slug}
                            url={item.url}
                            name={item.name}
                            fallbackIcon={item.icon}
                            className="w-4.5 h-4.5"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium text-white truncate">
                            {item.name}
                          </p>
                          <p className="text-[11.5px] text-[#666666] truncate">
                            {item.category} · {extractDomain(item.url)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        title={`Open ${item.name}`}
                        aria-label={`Open ${item.name}`}
                        onClick={() => openExternalUrl(item.url)}
                        className="text-[#555555] hover:text-white transition-colors shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <p className="mt-2.5 text-[12px] text-[#888888] line-clamp-1">
                      {item.description}
                    </p>

                    <div className="mt-3.5 pt-2.5 border-t border-[#141414] flex items-center justify-between gap-2">
                      {isAdded ? (
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-[#8BC99B]">
                          <Check className="w-3.5 h-3.5" />
                          Added
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleAddCatalogApp(item, false)}
                          >
                            <Plus className="w-3 h-3" />
                            Add
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAddCatalogApp(item, true)}
                          >
                            <Pin className="w-3 h-3" />
                            Pin
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  ExternalLink,
  Folder,
  FolderPlus,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
} from 'lucide-react';
import type {
  ApplicationItem,
  BookmarkItem,
  Collection,
  ContextMenuEntry,
  FileItem,
  ProjectItem,
} from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { getToneMeta, WorkspaceIcon } from '../../lib/icons';
import { extractDomain, formatFileSize, openExternalUrl } from '../../lib/supabase';
import { BrandLogo, FileBrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, DropdownMenu, EmptyState, InlineRename, SectionHeader } from '../ui/Primitives';

interface CollectionsPageProps {
  activeCollectionId: string | null;
  onSelectCollection: (id: string | null) => void;
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewCollection: (parentId?: string | null) => void;
  onEditCollection: (col: Collection) => void;
  onConfirmDeleteCollection: (col: Collection) => void;
  onNewApplication: (collectionId?: string | null) => void;
  onEditApplication: (app: ApplicationItem) => void;
  onNewProject: (collectionId?: string | null) => void;
  onEditProject: (project: ProjectItem) => void;
  onConfirmDeleteProject: (project: ProjectItem) => void;
  onNewBookmark: (collectionId?: string | null) => void;
  onEditBookmark: (bm: BookmarkItem) => void;
  onNewFile: (collectionId?: string | null) => void;
  onOpenFile: (id: string) => void;
}

export function CollectionsPage({
  activeCollectionId,
  onSelectCollection,
  onOpenContextMenu,
  onNewCollection,
  onEditCollection,
  onConfirmDeleteCollection,
  onNewApplication,
  onEditApplication,
  onNewProject,
  onEditProject,
  onConfirmDeleteProject,
  onNewBookmark,
  onEditBookmark,
  onNewFile,
  onOpenFile,
}: CollectionsPageProps) {
  const {
    data,
    workspaceCollections,
    workspaceApplications,
    workspaceProjects,
    workspaceBookmarks,
    workspaceFiles,
    updatePreferences,
    updateCollection,
    duplicateCollection,
    moveCollection,
    getCollectionItemCount,
    getCollectionBreadcrumbs,
    deleteApplication,
    deleteProject,
    deleteBookmark,
    deleteFile,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draggedColId, setDraggedColId] = useState<string | null>(null);
  const [dropTargetColId, setDropTargetColId] = useState<string | null>(null);

  const layout = data.preferences.collectionsLayout;
  const activeCollection = useMemo(
    () => workspaceCollections.find((c) => c.id === activeCollectionId) || null,
    [workspaceCollections, activeCollectionId]
  );

  const breadcrumbs = useMemo(
    () => (activeCollection ? getCollectionBreadcrumbs(activeCollection.id) : []),
    [activeCollection, getCollectionBreadcrumbs]
  );

  const childCollections = useMemo(
    () =>
      workspaceCollections.filter((c) =>
        activeCollection ? c.parentId === activeCollection.id : !c.parentId
      ),
    [workspaceCollections, activeCollection]
  );

  const memberApps = useMemo(
    () =>
      activeCollection
        ? workspaceApplications.filter((a) => a.collectionIds.includes(activeCollection.id))
        : [],
    [workspaceApplications, activeCollection]
  );

  const memberProjects = useMemo(
    () =>
      activeCollection
        ? workspaceProjects.filter((p) => p.collectionId === activeCollection.id)
        : [],
    [workspaceProjects, activeCollection]
  );

  const memberBookmarks = useMemo(
    () =>
      activeCollection
        ? workspaceBookmarks.filter((b) => b.collectionId === activeCollection.id)
        : [],
    [workspaceBookmarks, activeCollection]
  );

  const memberFiles = useMemo(
    () =>
      activeCollection
        ? workspaceFiles.filter((f) => f.collectionId === activeCollection.id)
        : [],
    [workspaceFiles, activeCollection]
  );

  const getColMenu = (col: Collection): ContextMenuEntry[] => [
    { id: 'open', label: 'Open', icon: 'open', onSelect: () => onSelectCollection(col.id) },
    { id: 'rename', label: 'Rename', icon: 'edit', onSelect: () => setRenamingId(col.id) },
    {
      id: 'style',
      label: 'Change icon & color',
      icon: 'palette',
      onSelect: () => onEditCollection(col),
    },
    {
      id: 'child',
      label: 'Add nested collection',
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

  const handleDropIntoCollection = (targetParentId: string) => {
    if (!draggedColId || draggedColId === targetParentId) {
      setDraggedColId(null);
      setDropTargetColId(null);
      return;
    }
    const ok = moveCollection(draggedColId, targetParentId);
    if (ok) {
      pushToast('Collection moved', 'Updated nested structure.');
    }
    setDraggedColId(null);
    setDropTargetColId(null);
  };

  const totalMembers =
    memberApps.length + memberProjects.length + memberBookmarks.length + memberFiles.length;

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      {/* Header & Breadcrumbs */}
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div className="min-w-0">
          {activeCollection && (
            <nav className="flex items-center flex-wrap gap-1 text-[12px] text-[#777777] mb-2">
              <button
                type="button"
                onClick={() => onSelectCollection(null)}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Collections
              </button>
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="w-3 h-3 text-[#444444]" />
                  <button
                    type="button"
                    onClick={() => onSelectCollection(crumb.id)}
                    className={`truncate max-w-[160px] transition-colors cursor-pointer ${
                      idx === breadcrumbs.length - 1 ? 'text-white' : 'hover:text-white'
                    }`}
                  >
                    {crumb.title}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2.5">
            {activeCollection && (
              <div className="w-7 h-7 rounded-md bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                {activeCollection.brandSlug && hasBrandLogo(activeCollection.brandSlug) ? (
                  <BrandLogo
                    slug={activeCollection.brandSlug}
                    name={activeCollection.title}
                    fallbackIcon={activeCollection.icon}
                    className="w-4 h-4"
                  />
                ) : (
                  <WorkspaceIcon
                    name={activeCollection.icon}
                    className={`w-4 h-4 ${getToneMeta(activeCollection.tone).textClass}`}
                  />
                )}
              </div>
            )}
            <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white truncate">
              {activeCollection ? (
                <InlineRename
                  value={activeCollection.title}
                  editing={renamingId === activeCollection.id}
                  onSave={(next) => {
                    updateCollection(activeCollection.id, { title: next });
                    setRenamingId(null);
                  }}
                  onCancel={() => setRenamingId(null)}
                />
              ) : (
                'Collections'
              )}
            </h1>
          </div>

          <p className="mt-1 text-[13px] text-[#888888]">
            {activeCollection
              ? activeCollection.description ||
                `${getCollectionItemCount(activeCollection.id, true)} total items including nested collections.`
              : `Organize resources into unlimited nested collections. ${workspaceCollections.length} total.`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!activeCollection && (
            <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
              <button
                type="button"
                aria-label="Grid layout"
                onClick={() => updatePreferences({ collectionsLayout: 'grid' })}
                className={`w-6.5 h-6.5 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  layout === 'grid' ? 'bg-[#181818] text-white' : 'text-[#666666] hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="List layout"
                onClick={() => updatePreferences({ collectionsLayout: 'list' })}
                className={`w-6.5 h-6.5 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  layout === 'list' ? 'bg-[#181818] text-white' : 'text-[#666666] hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeCollection ? (
            <>
              <DropdownMenu
                align="right"
                width="w-48"
                items={[
                  {
                    id: 'add_col',
                    label: 'Nested collection',
                    icon: 'folder-plus',
                    onSelect: () => onNewCollection(activeCollection.id),
                  },
                  {
                    id: 'add_app',
                    label: 'Application',
                    icon: 'layout',
                    separatorBefore: true,
                    onSelect: () => onNewApplication(activeCollection.id),
                  },
                  {
                    id: 'add_prj',
                    label: 'Project',
                    icon: 'briefcase',
                    onSelect: () => onNewProject(activeCollection.id),
                  },
                  {
                    id: 'add_bm',
                    label: 'Bookmark',
                    icon: 'bookmark',
                    onSelect: () => onNewBookmark(activeCollection.id),
                  },
                  {
                    id: 'add_file',
                    label: 'File or note',
                    icon: 'file-text',
                    onSelect: () => onNewFile(activeCollection.id),
                  },
                ]}
                trigger={({ toggle }) => (
                  <Button variant="primary" size="sm" onClick={toggle}>
                    <Plus className="w-3.5 h-3.5" />
                    Add item
                  </Button>
                )}
              />
              <DropdownMenu
                align="right"
                width="w-48"
                items={getColMenu(activeCollection).slice(1)}
                trigger={({ toggle }) => (
                  <Button variant="secondary" size="sm" onClick={toggle}>
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </Button>
                )}
              />
            </>
          ) : (
            <Button variant="primary" size="sm" onClick={() => onNewCollection(null)}>
              <Plus className="w-3.5 h-3.5" />
              New collection
            </Button>
          )}
        </div>
      </header>

      {/* Nested Collections Section */}
      <div className="mt-7 space-y-8">
        <section>
          {(activeCollection ? childCollections.length > 0 : true) && (
            <SectionHeader
              title={activeCollection ? 'Nested collections' : 'All collections'}
              count={childCollections.length}
              actions={
                activeCollection && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onNewCollection(activeCollection.id)}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Nest collection
                  </Button>
                )
              }
            />
          )}

          {childCollections.length === 0 && !activeCollection ? (
            <div className="mt-3">
              <EmptyState
                icon={<Folder className="w-4 h-4" />}
                title="No collections created yet"
                description="Collections let you nest folders endlessly and group applications, projects, bookmarks, and files together."
                action={
                  <Button variant="primary" size="sm" onClick={() => onNewCollection(null)}>
                    <Plus className="w-3.5 h-3.5" />
                    Create first collection
                  </Button>
                }
              />
            </div>
          ) : childCollections.length > 0 ? (
            layout === 'grid' || activeCollection ? (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {childCollections.map((col) => {
                  const count = getCollectionItemCount(col.id, true);
                  const nestedCount = workspaceCollections.filter(
                    (c) => c.parentId === col.id
                  ).length;
                  const toneMeta = getToneMeta(col.tone);
                  return (
                    <div
                      key={col.id}
                      draggable
                      onDragStart={() => setDraggedColId(col.id)}
                      onDragEnd={() => {
                        setDraggedColId(null);
                        setDropTargetColId(null);
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (draggedColId !== col.id) setDropTargetColId(col.id);
                      }}
                      onDrop={() => handleDropIntoCollection(col.id)}
                      onClick={() => {
                        if (renamingId !== col.id) onSelectCollection(col.id);
                      }}
                      onContextMenu={(e) => onOpenContextMenu(e, getColMenu(col))}
                      className={`group flex flex-col justify-between min-h-[86px] p-3.5 rounded-md bg-[#080808] border transition-colors cursor-pointer ${
                        dropTargetColId === col.id
                          ? 'border-white/70 bg-[#141414]'
                          : 'border-[#1C1C1C] hover:bg-[#111111] hover:border-[#2A2A2A]'
                      } ${draggedColId === col.id ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="w-7 h-7 rounded-[5px] bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center">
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
                        <button
                          type="button"
                          aria-label="Collection menu"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenContextMenu(e, getColMenu(col));
                          }}
                          className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-all cursor-pointer"
                        >
                          <MoreHorizontal className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="mt-3">
                        <div
                          className="text-[13.5px] font-medium text-white truncate"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setRenamingId(col.id);
                          }}
                        >
                          <InlineRename
                            value={col.title}
                            editing={renamingId === col.id}
                            onSave={(next) => {
                              updateCollection(col.id, { title: next });
                              setRenamingId(null);
                            }}
                            onCancel={() => setRenamingId(null)}
                          />
                        </div>
                        <p className="mt-0.5 text-[11.5px] text-[#666666] tabular-nums truncate">
                          {count} {count === 1 ? 'item' : 'items'}
                          {nestedCount > 0 && ` · ${nestedCount} nested`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
                {childCollections.map((col) => {
                  const count = getCollectionItemCount(col.id, true);
                  const nestedCount = workspaceCollections.filter(
                    (c) => c.parentId === col.id
                  ).length;
                  const toneMeta = getToneMeta(col.tone);
                  return (
                    <div
                      key={col.id}
                      onClick={() => {
                        if (renamingId !== col.id) onSelectCollection(col.id);
                      }}
                      onContextMenu={(e) => onOpenContextMenu(e, getColMenu(col))}
                      className="group flex items-center justify-between gap-4 px-3.5 h-11 hover:bg-[#111111] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {col.brandSlug && hasBrandLogo(col.brandSlug) ? (
                          <BrandLogo
                            slug={col.brandSlug}
                            name={col.title}
                            fallbackIcon={col.icon}
                            className="w-4 h-4 shrink-0"
                          />
                        ) : (
                          <WorkspaceIcon
                            name={col.icon}
                            className={`w-4 h-4 shrink-0 ${toneMeta.textClass}`}
                          />
                        )}
                        <span className="text-[13px] font-medium text-white truncate">
                          {col.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-[12px] text-[#666666] tabular-nums shrink-0">
                        {nestedCount > 0 && <span>{nestedCount} nested</span>}
                        <span>
                          {count} {count === 1 ? 'item' : 'items'}
                        </span>
                        <button
                          type="button"
                          aria-label="Collection menu"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenContextMenu(e, getColMenu(col));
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
        </section>

        {/* Active Collection Contents */}
        {activeCollection && (
          <>
            {totalMembers === 0 && childCollections.length === 0 ? (
              <EmptyState
                compact
                icon={<Folder className="w-4 h-4" />}
                title="This collection is empty"
                description="Add a nested collection, application, project, bookmark, or file to start organizing here."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onNewCollection(activeCollection.id)}
                    >
                      Nested collection
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => onNewApplication(activeCollection.id)}
                    >
                      Add application
                    </Button>
                  </div>
                }
              />
            ) : (
              <div className="space-y-6">
                {memberApps.length > 0 && (
                  <section>
                    <SectionHeader title="Applications" count={memberApps.length} />
                    <div className="mt-2 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
                      {memberApps.map((app) => (
                        <div
                          key={app.id}
                          onClick={() => {
                            openExternalUrl(app.url);
                            recordAccess({
                              entityType: 'application',
                              entityId: app.id,
                              title: app.name,
                              subtitle: extractDomain(app.url),
                              icon: app.icon,
                              url: app.url,
                            });
                          }}
                          onContextMenu={(e) =>
                            onOpenContextMenu(e, [
                              {
                                id: 'edit',
                                label: 'Edit',
                                icon: 'edit',
                                onSelect: () => onEditApplication(app),
                              },
                              {
                                id: 'del',
                                label: 'Delete',
                                icon: 'trash',
                                danger: true,
                                onSelect: () => deleteApplication(app.id),
                              },
                            ])
                          }
                          className="flex items-center justify-between gap-3 px-3.5 h-10 hover:bg-[#111111] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BrandLogo
                              slug={app.brandSlug}
                              url={app.url}
                              name={app.name}
                              fallbackIcon={app.icon}
                              className="w-4 h-4"
                            />
                            <span className="text-[13px] text-white truncate">{app.name}</span>
                          </div>
                          <span className="flex items-center gap-2 text-[12px] text-[#666666] shrink-0">
                            <span className="hidden sm:inline">{extractDomain(app.url)}</span>
                            <ExternalLink className="w-3 h-3" />
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {memberProjects.length > 0 && (
                  <section>
                    <SectionHeader title="Projects" count={memberProjects.length} />
                    <div className="mt-2 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
                      {memberProjects.map((prj) => (
                        <div
                          key={prj.id}
                          onClick={() => onEditProject(prj)}
                          onContextMenu={(e) =>
                            onOpenContextMenu(e, [
                              {
                                id: 'edit',
                                label: 'Edit',
                                icon: 'edit',
                                onSelect: () => onEditProject(prj),
                              },
                              {
                                id: 'del',
                                label: 'Delete',
                                icon: 'trash',
                                danger: true,
                                onSelect: () => onConfirmDeleteProject(prj),
                              },
                            ])
                          }
                          className="flex items-center justify-between gap-3 px-3.5 h-10 hover:bg-[#111111] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {hasBrandLogo(prj.brandSlug, prj.url, prj.title) ? (
                              <BrandLogo
                                slug={prj.brandSlug}
                                url={prj.url}
                                name={prj.title}
                                fallbackIcon={prj.icon}
                                className="w-4 h-4 shrink-0"
                              />
                            ) : (
                              <WorkspaceIcon
                                name={prj.icon}
                                className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0"
                              />
                            )}
                            <span className="text-[13px] text-white truncate">{prj.title}</span>
                          </div>
                          <span className="text-[12px] text-[#666666] shrink-0">{prj.status}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {memberBookmarks.length > 0 && (
                  <section>
                    <SectionHeader title="Bookmarks" count={memberBookmarks.length} />
                    <div className="mt-2 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
                      {memberBookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          onClick={() => {
                            openExternalUrl(bm.url);
                            recordAccess({
                              entityType: 'bookmark',
                              entityId: bm.id,
                              title: bm.title,
                              subtitle: extractDomain(bm.url),
                              icon: 'bookmark',
                              url: bm.url,
                            });
                          }}
                          onContextMenu={(e) =>
                            onOpenContextMenu(e, [
                              {
                                id: 'edit',
                                label: 'Edit',
                                icon: 'edit',
                                onSelect: () => onEditBookmark(bm),
                              },
                              {
                                id: 'del',
                                label: 'Delete',
                                icon: 'trash',
                                danger: true,
                                onSelect: () => deleteBookmark(bm.id),
                              },
                            ])
                          }
                          className="flex items-center justify-between gap-3 px-3.5 h-10 hover:bg-[#111111] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {hasBrandLogo(undefined, bm.url, bm.title) ? (
                              <BrandLogo
                                url={bm.url}
                                name={bm.title}
                                fallbackIcon="bookmark"
                                className="w-4 h-4 shrink-0"
                              />
                            ) : (
                              <WorkspaceIcon
                                name="bookmark"
                                className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0"
                              />
                            )}
                            <span className="text-[13px] text-white truncate">{bm.title}</span>
                          </div>
                          <span className="text-[12px] text-[#666666] shrink-0">
                            {extractDomain(bm.url)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {memberFiles.length > 0 && (
                  <section>
                    <SectionHeader title="Files" count={memberFiles.length} />
                    <div className="mt-2 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
                      {memberFiles.map((file: FileItem) => (
                        <div
                          key={file.id}
                          onClick={() => onOpenFile(file.id)}
                          onContextMenu={(e) =>
                            onOpenContextMenu(e, [
                              {
                                id: 'open',
                                label: 'Open',
                                icon: 'open',
                                onSelect: () => onOpenFile(file.id),
                              },
                              {
                                id: 'del',
                                label: 'Delete',
                                icon: 'trash',
                                danger: true,
                                onSelect: () => deleteFile(file.id),
                              },
                            ])
                          }
                          className="flex items-center justify-between gap-3 px-3.5 h-10 hover:bg-[#111111] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileBrandLogo
                              name={file.name}
                              url={file.url}
                              kind={file.kind}
                              className="w-4 h-4 shrink-0"
                            />
                            <span className="text-[13px] text-white truncate">{file.name}</span>
                          </div>
                          <span className="text-[12px] text-[#666666] tabular-nums shrink-0">
                            {file.kind === 'link'
                              ? extractDomain(file.url || '')
                              : formatFileSize(file.sizeBytes)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

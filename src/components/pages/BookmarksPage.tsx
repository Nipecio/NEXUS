import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, MoreHorizontal, Plus, Search } from 'lucide-react';
import type { BookmarkItem, ContextMenuEntry } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { extractDomain, formatRelativeTime, openExternalUrl } from '../../lib/supabase';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, EmptyState, InlineRename } from '../ui/Primitives';

export function BookmarksPage({
  onOpenContextMenu,
  onNewBookmark,
  onEditBookmark,
}: {
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewBookmark: () => void;
  onEditBookmark: (bm: BookmarkItem) => void;
}) {
  const {
    workspaceBookmarks,
    workspaceCollections,
    updateBookmark,
    deleteBookmark,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const colMap = useMemo(
    () => new Map(workspaceCollections.map((c) => [c.id, c.title])),
    [workspaceCollections]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaceBookmarks.filter((b) => {
      if (collectionFilter !== 'all' && b.collectionId !== collectionFilter) return false;
      if (!q) return true;
      return (
        b.title.toLowerCase().includes(q) ||
        b.url.toLowerCase().includes(q) ||
        (b.note || '').toLowerCase().includes(q)
      );
    });
  }, [workspaceBookmarks, query, collectionFilter]);

  const handleOpen = (bm: BookmarkItem) => {
    const ok = openExternalUrl(bm.url);
    if (!ok) {
      pushToast('Invalid URL', 'Update this bookmark link before opening.', 'error');
      return;
    }
    recordAccess({
      entityType: 'bookmark',
      entityId: bm.id,
      title: bm.title,
      subtitle: extractDomain(bm.url),
      icon: 'bookmark',
      url: bm.url,
    });
  };

  const getMenu = (bm: BookmarkItem): ContextMenuEntry[] => [
    { id: 'open', label: 'Open link', icon: 'open', onSelect: () => handleOpen(bm) },
    { id: 'rename', label: 'Rename', icon: 'edit', onSelect: () => setRenamingId(bm.id) },
    { id: 'edit', label: 'Edit bookmark', icon: 'sliders', onSelect: () => onEditBookmark(bm) },
    {
      id: 'del',
      label: 'Delete',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        deleteBookmark(bm.id);
        pushToast('Bookmark removed', bm.title);
      },
    },
  ];

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Bookmarks</h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Save references, articles, and documentation links.{' '}
            <span className="tabular-nums text-[#666666]">{workspaceBookmarks.length} saved</span>
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onNewBookmark}>
          <Plus className="w-3.5 h-3.5" />
          Add bookmark
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-[340px] h-8.5 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] focus-within:border-white/50 transition-colors">
          <Search className="w-3.5 h-3.5 text-[#666666] shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter bookmarks..."
            className="flex-1 bg-transparent text-[12.5px] text-white placeholder-[#555555] focus:outline-none"
          />
        </div>

        {workspaceCollections.length > 0 && (
          <select
            value={collectionFilter}
            onChange={(e) => setCollectionFilter(e.target.value)}
            className="h-8.5 px-2.5 rounded-md bg-[#080808] text-[12.5px] text-[#CCCCCC] border border-[#1C1C1C] focus:border-white/50 focus:outline-none cursor-pointer"
          >
            <option value="all">All collections</option>
            {workspaceCollections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="w-4 h-4" />}
          title={workspaceBookmarks.length === 0 ? 'No bookmarks yet' : 'No matching bookmarks'}
          description={
            workspaceBookmarks.length === 0
              ? 'Save useful web links and organize them into collections for quick retrieval.'
              : 'Try adjusting your search or collection filter.'
          }
          action={
            workspaceBookmarks.length === 0 ? (
              <Button variant="primary" size="sm" onClick={onNewBookmark}>
                <Plus className="w-3.5 h-3.5" />
                Add first bookmark
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
          {filtered.map((bm) => {
            const colTitle = bm.collectionId ? colMap.get(bm.collectionId) : null;
            return (
              <div
                key={bm.id}
                onClick={() => {
                  if (renamingId !== bm.id) handleOpen(bm);
                }}
                onContextMenu={(e) => onOpenContextMenu(e, getMenu(bm))}
                className="group flex items-center justify-between gap-4 px-3.5 py-2.5 hover:bg-[#111111] transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {hasBrandLogo(undefined, bm.url, bm.title) ? (
                    <BrandLogo
                      url={bm.url}
                      name={bm.title}
                      fallbackIcon="bookmark"
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5 text-[#777777] mt-1 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[13px] font-medium text-white truncate"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(bm.id);
                      }}
                    >
                      <InlineRename
                        value={bm.title}
                        editing={renamingId === bm.id}
                        onSave={(next) => {
                          updateBookmark(bm.id, { title: next });
                          setRenamingId(null);
                        }}
                        onCancel={() => setRenamingId(null)}
                      />
                    </div>
                    <p className="text-[11.5px] text-[#666666] truncate mt-0.5">
                      {extractDomain(bm.url)}
                      {bm.note ? ` · ${bm.note}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {colTitle && (
                    <span className="hidden md:inline text-[12px] text-[#666666] truncate max-w-[140px]">
                      {colTitle}
                    </span>
                  )}
                  <span className="hidden sm:inline text-[11.5px] text-[#666666] tabular-nums w-16 text-right">
                    {formatRelativeTime(bm.updatedAt)}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#555555] hidden sm:block" />
                  <button
                    type="button"
                    aria-label="More actions"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenContextMenu(e, getMenu(bm));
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
      )}
    </div>
  );
}

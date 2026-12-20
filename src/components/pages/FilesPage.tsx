import React, { useMemo, useState } from 'react';
import { ExternalLink, FileText, MoreHorizontal, Plus, Search } from 'lucide-react';
import type { ContextMenuEntry, FileItem, FileKind } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { extractDomain, formatFileSize, formatRelativeTime } from '../../lib/supabase';
import { FileBrandLogo } from '../ui/BrandLogo';
import { Button, EmptyState, InlineRename } from '../ui/Primitives';

const KIND_TABS: ('all' | FileKind)[] = ['all', 'note', 'link', 'local'];

export function FilesPage({
  onOpenContextMenu,
  onNewFile,
  onOpenFile,
  onEditFile,
}: {
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewFile: () => void;
  onOpenFile: (id: string) => void;
  onEditFile: (file: FileItem) => void;
}) {
  const { workspaceFiles, workspaceCollections, updateFile, deleteFile, pushToast } = useWorkspace();
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | FileKind>('all');
  const [renamingId, setRenamingId] = useState<string | null>(null);

  const colMap = useMemo(
    () => new Map(workspaceCollections.map((c) => [c.id, c.title])),
    [workspaceCollections]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaceFiles.filter((f) => {
      if (kindFilter !== 'all' && f.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.content || '').toLowerCase().includes(q) ||
        (f.url || '').toLowerCase().includes(q)
      );
    });
  }, [workspaceFiles, query, kindFilter]);

  const getMenu = (file: FileItem): ContextMenuEntry[] => [
    { id: 'open', label: 'Open', icon: 'open', onSelect: () => onOpenFile(file.id) },
    { id: 'rename', label: 'Rename', icon: 'edit', onSelect: () => setRenamingId(file.id) },
    { id: 'edit', label: 'Edit', icon: 'sliders', onSelect: () => onEditFile(file) },
    {
      id: 'del',
      label: 'Delete',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => {
        deleteFile(file.id);
        pushToast('File deleted', file.name);
      },
    },
  ];

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Files</h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Store workspace notes, linked documents, and local file references.{' '}
            <span className="tabular-nums text-[#666666]">{workspaceFiles.length} total</span>
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onNewFile}>
          <Plus className="w-3.5 h-3.5" />
          Add file
        </Button>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-[340px] h-8.5 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] focus-within:border-white/50 transition-colors">
          <Search className="w-3.5 h-3.5 text-[#666666] shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter files and notes..."
            className="flex-1 bg-transparent text-[12.5px] text-white placeholder-[#555555] focus:outline-none"
          />
        </div>

        <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
          {KIND_TABS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKindFilter(k)}
              className={`h-6.5 px-2.5 rounded-[4px] text-[12px] font-medium capitalize transition-colors cursor-pointer ${
                kindFilter === k ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
              }`}
            >
              {k === 'all' ? 'All' : `${k}s`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-4 h-4" />}
          title={workspaceFiles.length === 0 ? 'No files yet' : 'No matching files'}
          description={
            workspaceFiles.length === 0
              ? 'Write a workspace note, link a cloud document, or reference a file from your device.'
              : 'Try adjusting your search or filter.'
          }
          action={
            workspaceFiles.length === 0 ? (
              <Button variant="primary" size="sm" onClick={onNewFile}>
                <Plus className="w-3.5 h-3.5" />
                Add first file
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
          {filtered.map((file) => {
            const colTitle = file.collectionId ? colMap.get(file.collectionId) : null;
            return (
              <div
                key={file.id}
                onClick={() => {
                  if (renamingId !== file.id) onOpenFile(file.id);
                }}
                onContextMenu={(e) => onOpenContextMenu(e, getMenu(file))}
                className="group flex items-center justify-between gap-4 px-3.5 h-11 hover:bg-[#111111] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <FileBrandLogo
                    name={file.name}
                    url={file.url}
                    kind={file.kind}
                    className="w-4 h-4 shrink-0"
                  />
                  <div
                    className="text-[13px] font-medium text-white truncate"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      setRenamingId(file.id);
                    }}
                  >
                    <InlineRename
                      value={file.name}
                      editing={renamingId === file.id}
                      onSave={(next) => {
                        updateFile(file.id, { name: next });
                        setRenamingId(null);
                      }}
                      onCancel={() => setRenamingId(null)}
                    />
                  </div>
                  <span className="text-[11.5px] text-[#666666] capitalize shrink-0">
                    {file.kind}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-[12px] text-[#666666] shrink-0">
                  <span className="hidden md:inline truncate max-w-[150px]">
                    {colTitle || '—'}
                  </span>
                  <span className="hidden sm:inline tabular-nums w-20 text-right">
                    {file.kind === 'link'
                      ? extractDomain(file.url || '')
                      : formatFileSize(file.sizeBytes)}
                  </span>
                  <span className="hidden sm:inline tabular-nums w-16 text-right">
                    {formatRelativeTime(file.updatedAt)}
                  </span>
                  {file.kind === 'link' && (
                    <ExternalLink className="w-3.5 h-3.5 text-[#555555] hidden sm:block" />
                  )}
                  <button
                    type="button"
                    aria-label="More actions"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenContextMenu(e, getMenu(file));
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

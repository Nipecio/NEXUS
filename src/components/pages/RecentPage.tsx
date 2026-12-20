import React, { useMemo, useState } from 'react';
import { Clock, ExternalLink, Trash2 } from 'lucide-react';
import type { EntityType, NavRoute } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { WorkspaceIcon } from '../../lib/icons';
import { formatRelativeTime, openExternalUrl } from '../../lib/supabase';
import { BrandLogo, FileBrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, EmptyState } from '../ui/Primitives';

const TYPE_TABS: ('all' | EntityType)[] = [
  'all',
  'application',
  'collection',
  'project',
  'bookmark',
  'file',
];

export function RecentPage({
  onNavigate,
  onOpenCollection,
  onOpenFile,
}: {
  onNavigate: (route: NavRoute) => void;
  onOpenCollection: (id: string) => void;
  onOpenFile: (id: string) => void;
}) {
  const {
    workspaceApplications,
    workspaceCollections,
    workspaceProjects,
    workspaceFiles,
    workspaceRecent,
    clearRecent,
    pushToast,
  } = useWorkspace();
  const [filter, setFilter] = useState<'all' | EntityType>('all');

  const filtered = useMemo(
    () =>
      filter === 'all'
        ? workspaceRecent
        : workspaceRecent.filter((r) => r.entityType === filter),
    [workspaceRecent, filter]
  );

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Recent</h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Chronological history of items opened in this workspace.{' '}
            <span className="tabular-nums text-[#666666]">{workspaceRecent.length} entries</span>
          </p>
        </div>
        {workspaceRecent.length > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              clearRecent();
              pushToast('History cleared', 'Recent activity list reset.');
            }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear history
          </Button>
        )}
      </header>

      <div className="py-4 overflow-x-auto">
        <div className="inline-flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C]">
          {TYPE_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`h-6.5 px-2.5 rounded-[4px] text-[12px] font-medium capitalize whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All' : `${tab}s`}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-4 h-4" />}
          title="No recent activity"
          description="Open an application, collection, project, bookmark, or file to see it logged here."
        />
      ) : (
        <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
          {filtered.map((entry) => (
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
              className="w-full flex items-center justify-between gap-4 px-3.5 h-10.5 hover:bg-[#111111] transition-colors text-left cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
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
                    const liveApp = workspaceApplications.find((a) => a.id === entry.entityId);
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
                    const liveCol = workspaceCollections.find((c) => c.id === entry.entityId);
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
                    const livePrj = workspaceProjects.find((p) => p.id === entry.entityId);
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
                <span className="text-[12px] text-[#666666] capitalize shrink-0">
                  {entry.entityType}
                </span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {entry.subtitle && (
                  <span className="hidden md:inline text-[12px] text-[#666666] truncate max-w-[180px]">
                    {entry.subtitle}
                  </span>
                )}
                <span className="text-[11.5px] text-[#666666] tabular-nums w-16 text-right">
                  {formatRelativeTime(entry.accessedAt)}
                </span>
                {entry.url && <ExternalLink className="w-3 h-3 text-[#555555]" />}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

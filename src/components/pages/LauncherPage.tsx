import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Info,
  Pencil,
  Plus,
  Rocket,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { ContextMenuEntry, ProjectItem, ProjectStatus } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { WorkspaceIcon } from '../../lib/icons';
import {
  extractDomain,
  openExternalUrl,
  openMultipleExternalUrls,
} from '../../lib/supabase';
import { getProjectLaunchSites, type ProjectLaunchSite } from '../../lib/projectLaunch';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, EmptyState } from '../ui/Primitives';

const STATUS_TABS: ('All' | ProjectStatus)[] = ['All', 'Active', 'Planning', 'Paused', 'Done'];

const STATUS_DOT: Record<ProjectStatus, string> = {
  Active: 'bg-[#5FA87B]',
  Planning: 'bg-[#A1A1A1]',
  Paused: 'bg-[#D99B52]',
  Done: 'bg-white',
};

const SOURCE_LABEL: Record<ProjectLaunchSite['source'], string | null> = {
  project: null,
  primary: 'Main',
  application: 'App',
  bookmark: 'Bookmark',
  file: 'Link',
};

export function LauncherPage({
  onOpenContextMenu,
  onNewProject,
  onEditProject,
  onQuickAddSite,
  onConfirmDeleteProject,
}: {
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewProject: () => void;
  onEditProject: (project: ProjectItem) => void;
  onQuickAddSite: (project: ProjectItem) => void;
  onConfirmDeleteProject: (project: ProjectItem) => void;
}) {
  const {
    workspaceProjects,
    workspaceApplications,
    workspaceBookmarks,
    workspaceFiles,
    workspaceCollections,
    updateProject,
    toggleApplicationInCollection,
    updateBookmark,
    updateFile,
    recordAccess,
    pushToast,
  } = useWorkspace();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('All');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const colMap = useMemo(
    () => new Map(workspaceCollections.map((c) => [c.id, c.title])),
    [workspaceCollections]
  );

  const projectRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaceProjects
      .map((project) => {
        const sites = getProjectLaunchSites(
          project,
          workspaceApplications,
          workspaceBookmarks,
          workspaceFiles
        );
        return { project, sites };
      })
      .filter(({ project, sites }) => {
        if (statusFilter !== 'All' && project.status !== statusFilter) return false;
        if (!q) return true;
        if (
          project.title.toLowerCase().includes(q) ||
          (project.description || '').toLowerCase().includes(q)
        ) {
          return true;
        }
        return sites.some(
          (s) => s.title.toLowerCase().includes(q) || s.url.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Prioritize projects that already have launchable sites
        if ((b.sites.length > 0 ? 1 : 0) !== (a.sites.length > 0 ? 1 : 0)) {
          return (b.sites.length > 0 ? 1 : 0) - (a.sites.length > 0 ? 1 : 0);
        }
        return b.project.updatedAt - a.project.updatedAt;
      });
  }, [
    workspaceProjects,
    workspaceApplications,
    workspaceBookmarks,
    workspaceFiles,
    query,
    statusFilter,
  ]);

  const totalLaunchableSites = useMemo(
    () => projectRows.reduce((sum, row) => sum + row.sites.length, 0),
    [projectRows]
  );

  const handleLaunchAll = (project: ProjectItem, sites: ProjectLaunchSite[]) => {
    if (sites.length === 0) {
      onQuickAddSite(project);
      return;
    }
    const opened = openMultipleExternalUrls(sites.map((s) => s.url));
    recordAccess({
      entityType: 'project',
      entityId: project.id,
      title: project.title,
      subtitle: `Launched ${opened} ${opened === 1 ? 'site' : 'sites'}`,
      icon: project.icon,
      url: sites[0]?.url,
    });
    if (opened > 1) {
      pushToast(
        `Launched ${opened} websites`,
        `${project.title} — allow pop-ups if your browser blocked extra tabs.`,
        'success'
      );
    } else if (opened === 1) {
      pushToast(`Opened ${sites[0].title}`, extractDomain(sites[0].url), 'success');
    } else {
      pushToast('No valid URLs', 'Check the links attached to this project.', 'error');
    }
  };

  const handleCopyUrls = async (project: ProjectItem, sites: ProjectLaunchSite[]) => {
    if (sites.length === 0) return;
    const text = sites.map((s) => s.url).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(project.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === project.id ? null : prev));
      }, 1500);
      pushToast('URLs copied', `${sites.length} ${sites.length === 1 ? 'link' : 'links'} copied`);
    } catch {
      pushToast('Could not copy URLs', 'Copy them manually from Edit project.', 'error');
    }
  };

  const handleRemoveSite = (project: ProjectItem, site: ProjectLaunchSite) => {
    if (site.source === 'project') {
      const nextUrls = (project.urls || []).filter((u) => u.id !== site.id);
      updateProject(project.id, { urls: nextUrls.length > 0 ? nextUrls : undefined });
      pushToast('Website removed', `${site.title} removed from ${project.title}`);
      return;
    }
    if (site.source === 'primary') {
      updateProject(project.id, { url: undefined });
      pushToast('Website removed', `${site.title} main link cleared`);
      return;
    }
    if (site.source === 'application' && project.collectionId) {
      const appId = site.id.replace(/^app_/, '');
      toggleApplicationInCollection(appId, project.collectionId);
      pushToast('Unlinked from project', `${site.title} removed from this project's collection`);
      return;
    }
    if (site.source === 'bookmark') {
      const bmId = site.id.replace(/^bm_/, '');
      updateBookmark(bmId, { collectionId: null });
      pushToast('Unlinked from project', `${site.title} removed from this project's collection`);
      return;
    }
    if (site.source === 'file') {
      const fileId = site.id.replace(/^file_/, '');
      updateFile(fileId, { collectionId: null });
      pushToast('Unlinked from project', `${site.title} removed from this project's collection`);
    }
  };

  const getMenu = (project: ProjectItem, sites: ProjectLaunchSite[]): ContextMenuEntry[] => [
    ...(sites.length > 0
      ? [
          {
            id: 'launch',
            label: `Launch all (${sites.length})`,
            icon: 'open' as const,
            onSelect: () => handleLaunchAll(project, sites),
          },
          {
            id: 'copy',
            label: 'Copy all URLs',
            icon: 'copy' as const,
            onSelect: () => handleCopyUrls(project, sites),
          },
        ]
      : []),
    {
      id: 'add_site',
      label: 'Add website',
      icon: 'plus',
      onSelect: () => onQuickAddSite(project),
    },
    {
      id: 'edit',
      label: 'Edit project',
      icon: 'edit',
      onSelect: () => onEditProject(project),
    },
    {
      id: 'delete',
      label: 'Delete project',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => onConfirmDeleteProject(project),
    },
  ];

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">
            Project Launcher
          </h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Open every website in a project together with one click.{' '}
            <span className="tabular-nums text-[#666666]">
              {workspaceProjects.length} {workspaceProjects.length === 1 ? 'project' : 'projects'} ·{' '}
              {totalLaunchableSites} {totalLaunchableSites === 1 ? 'site' : 'sites'}
            </span>
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onNewProject}>
          <Plus className="w-3.5 h-3.5" />
          New project
        </Button>
      </header>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-[340px] h-8.5 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] focus-within:border-white/50 transition-colors">
          <Search className="w-3.5 h-3.5 text-[#666666] shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects or websites..."
            className="flex-1 bg-transparent text-[12.5px] text-white placeholder-[#555555] focus:outline-none"
          />
        </div>

        <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C] overflow-x-auto">
          {STATUS_TABS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`h-6.5 px-2.5 rounded-[4px] text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-black'
                  : 'text-[#888888] hover:text-white'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Subtle pop-up blocker tip */}
      {workspaceProjects.length > 0 && (
        <div className="mb-4 flex items-center gap-2 px-3 py-2 rounded-md bg-[#080808] border border-[#1C1C1C] text-[12px] text-[#777777]">
          <Info className="w-3.5 h-3.5 shrink-0 text-[#666666]" />
          <span>
            If your browser only opens the first tab, allow pop-ups for this site in your address
            bar to launch all project websites together.
          </span>
        </div>
      )}

      {/* Project Launcher Grid */}
      {projectRows.length === 0 ? (
        <EmptyState
          icon={<Rocket className="w-4 h-4" />}
          title={workspaceProjects.length === 0 ? 'No projects to launch yet' : 'No matching projects'}
          description={
            workspaceProjects.length === 0
              ? 'Create a project and add its websites—or link a collection—to open them all together.'
              : 'Try another filter or search term.'
          }
          action={
            workspaceProjects.length === 0 ? (
              <Button variant="primary" size="sm" onClick={onNewProject}>
                <Plus className="w-3.5 h-3.5" />
                Create first project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {projectRows.map(({ project, sites }) => {
            const expanded = Boolean(expandedIds[project.id]);
            const visibleSites = expanded ? sites : sites.slice(0, 4);
            const hiddenCount = Math.max(0, sites.length - 4);
            const colTitle = project.collectionId ? colMap.get(project.collectionId) : null;
            const isCopied = copiedId === project.id;

            return (
              <article
                key={project.id}
                onContextMenu={(e) => onOpenContextMenu(e, getMenu(project, sites))}
                className="flex flex-col rounded-md border border-[#1C1C1C] bg-[#060606] hover:border-[#2C2C2C] transition-colors overflow-hidden"
              >
                {/* Card Header */}
                <div className="p-3.5 pb-3 border-b border-[#141414]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {hasBrandLogo(project.brandSlug, project.url, project.title) ? (
                        <BrandLogo
                          slug={project.brandSlug}
                          url={project.url}
                          name={project.title}
                          fallbackIcon={project.icon}
                          className="w-4.5 h-4.5 shrink-0"
                        />
                      ) : (
                        <WorkspaceIcon
                          name={project.icon}
                          className="w-4 h-4 text-[#A1A1A1] shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <h2 className="text-[13.5px] font-medium text-white truncate">
                          {project.title}
                        </h2>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px] text-[#666666]">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_DOT[project.status]}`}
                          />
                          <span>{project.status}</span>
                          <span>·</span>
                          <span className="tabular-nums">
                            {sites.length} {sites.length === 1 ? 'site' : 'sites'}
                          </span>
                          {colTitle && (
                            <>
                              <span>·</span>
                              <span className="truncate">{colTitle}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        title="Edit project"
                        aria-label={`Edit ${project.title}`}
                        onClick={() => onEditProject(project)}
                        className="w-6.5 h-6.5 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#141414] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete project"
                        aria-label={`Delete ${project.title}`}
                        onClick={() => onConfirmDeleteProject(project)}
                        className="w-6.5 h-6.5 rounded flex items-center justify-center text-[#666666] hover:text-[#EF4444] hover:bg-[#1A0D0D] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Brand Icon Strip */}
                  {sites.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mt-3">
                      {sites.slice(0, 8).map((site) => (
                        <button
                          key={`icon_${site.id}`}
                          type="button"
                          title={`Open ${site.title} (${extractDomain(site.url)})`}
                          aria-label={`Open ${site.title}`}
                          onClick={() => openExternalUrl(site.url)}
                          className="w-7 h-7 rounded-md bg-[#0D0D0D] border border-[#1C1C1C] hover:border-[#333333] hover:bg-[#141414] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <BrandLogo
                            slug={site.brandSlug}
                            url={site.url}
                            name={site.title}
                            fallbackIcon="globe"
                            className="w-3.5 h-3.5"
                          />
                        </button>
                      ))}
                      {sites.length > 8 && (
                        <span className="px-1.5 text-[11px] tabular-nums text-[#666666]">
                          +{sites.length - 8}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Sites List */}
                <div className="flex-1 p-2">
                  {sites.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => onQuickAddSite(project)}
                      className="w-full h-24 rounded-md border border-dashed border-[#1C1C1C] hover:border-[#333333] hover:bg-[#0C0C0C] flex flex-col items-center justify-center gap-1.5 text-[12px] text-[#666666] hover:text-[#CCCCCC] transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add websites to launch together</span>
                    </button>
                  ) : (
                    <div className="space-y-0.5">
                      {visibleSites.map((site) => {
                        const badge = SOURCE_LABEL[site.source];
                        return (
                          <div
                            key={site.id}
                            className="group flex items-center gap-2 px-2 h-8 rounded-[5px] hover:bg-[#111111] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => openExternalUrl(site.url)}
                              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <BrandLogo
                                slug={site.brandSlug}
                                url={site.url}
                                name={site.title}
                                fallbackIcon="globe"
                                className="w-3.5 h-3.5 shrink-0"
                              />
                              <span className="text-[12.5px] text-[#D4D4D4] group-hover:text-white truncate">
                                {site.title}
                              </span>
                              <span className="text-[11px] text-[#555555] truncate ml-auto hidden sm:inline">
                                {extractDomain(site.url)}
                              </span>
                            </button>
                            {badge && (
                              <span className="text-[10px] text-[#555555] shrink-0">
                                {badge}
                              </span>
                            )}
                            <button
                              type="button"
                              title={
                                site.source === 'project' || site.source === 'primary'
                                  ? 'Remove website'
                                  : "Remove from this project's collection"
                              }
                              aria-label={`Remove ${site.title}`}
                              onClick={() => handleRemoveSite(project, site)}
                              className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-all shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}

                      {hiddenCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedIds((prev) => ({ ...prev, [project.id]: !expanded }))
                          }
                          className="w-full h-7 px-2 rounded-[5px] text-left text-[11.5px] text-[#666666] hover:text-[#CCCCCC] hover:bg-[#0D0D0D] transition-colors cursor-pointer"
                        >
                          {expanded ? 'Show less' : `+${hiddenCount} more ${hiddenCount === 1 ? 'site' : 'sites'}`}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                <div className="flex items-center gap-1.5 px-3 py-2.5 border-t border-[#141414] bg-[#040404]">
                  {sites.length > 0 ? (
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1"
                      onClick={() => handleLaunchAll(project, sites)}
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Launch all ({sites.length})
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => onQuickAddSite(project)}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add website
                    </Button>
                  )}

                  {sites.length > 0 && (
                    <>
                      <button
                        type="button"
                        title="Add website"
                        aria-label={`Add website to ${project.title}`}
                        onClick={() => onQuickAddSite(project)}
                        className="w-7.5 h-7.5 rounded-md border border-[#1C1C1C] bg-[#080808] hover:bg-[#141414] hover:border-[#2C2C2C] text-[#A1A1A1] hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Copy all URLs"
                        aria-label={`Copy all URLs for ${project.title}`}
                        onClick={() => handleCopyUrls(project, sites)}
                        className="w-7.5 h-7.5 rounded-md border border-[#1C1C1C] bg-[#080808] hover:bg-[#141414] hover:border-[#2C2C2C] text-[#A1A1A1] hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                      >
                        {isCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#5FA87B]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

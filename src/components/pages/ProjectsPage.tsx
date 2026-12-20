import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase, ExternalLink, MoreHorizontal, Plus, Rocket, Search, Sparkles, X } from 'lucide-react';
import type { AiStatus, ContextMenuEntry, ProjectItem, ProjectStatus } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { fetchAiStatus } from '../../lib/aiClient';
import { WorkspaceIcon } from '../../lib/icons';
import { formatRelativeTime, openExternalUrl, openMultipleExternalUrls } from '../../lib/supabase';
import { getProjectLaunchSites } from '../../lib/projectLaunch';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { Button, DropdownMenu, EmptyState, InlineRename } from '../ui/Primitives';
import { ProjectAssistantPanel } from '../ai/ProjectAssistantPanel';

const STATUS_TABS: ('All' | ProjectStatus)[] = ['All', 'Active', 'Planning', 'Paused', 'Done'];

const STATUS_DOT: Record<ProjectStatus, string> = {
  Active: 'bg-[#5FA87B]',
  Planning: 'bg-[#A1A1A1]',
  Paused: 'bg-[#D99B52]',
  Done: 'bg-white',
};

export function ProjectsPage({
  onOpenContextMenu,
  onNewProject,
  onEditProject,
  onConfirmDeleteProject,
}: {
  onOpenContextMenu: (e: React.MouseEvent, items: ContextMenuEntry[]) => void;
  onNewProject: () => void;
  onEditProject: (project: ProjectItem) => void;
  onConfirmDeleteProject: (project: ProjectItem) => void;
}) {
  const {
    workspaceProjects,
    workspaceCollections,
    workspaceApplications,
    workspaceBookmarks,
    workspaceFiles,
    updateProject,
    recordAccess,
    pushToast,
  } = useWorkspace();
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('All');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [assistantProject, setAssistantProject] = useState<ProjectItem | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  useEffect(() => {
    if (!assistantProject || aiStatus) return;
    void fetchAiStatus().then(setAiStatus);
  }, [assistantProject, aiStatus]);

  const colMap = useMemo(
    () => new Map(workspaceCollections.map((c) => [c.id, c.title])),
    [workspaceCollections]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return workspaceProjects.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [workspaceProjects, query, statusFilter]);

  const getProjectSites = (p: ProjectItem) =>
    getProjectLaunchSites(p, workspaceApplications, workspaceBookmarks, workspaceFiles);

  const handleLaunchProject = (p: ProjectItem) => {
    const sites = getProjectSites(p);
    if (sites.length === 0) return;
    const opened = openMultipleExternalUrls(sites.map((s) => s.url));
    recordAccess({
      entityType: 'project',
      entityId: p.id,
      title: p.title,
      subtitle: opened > 1 ? `Launched ${opened} sites` : p.status,
      icon: p.icon,
      url: sites[0]?.url,
    });
    if (opened > 1) {
      pushToast(
        `Launched ${opened} websites`,
        `${p.title} — allow pop-ups if extra tabs were blocked.`,
        'success'
      );
    }
  };

  const getMenu = (p: ProjectItem): ContextMenuEntry[] => {
    const sites = getProjectSites(p);
    return [
    ...(sites.length > 0
      ? [
          {
            id: 'launch_all',
            label: sites.length > 1 ? `Launch all (${sites.length})` : 'Open link',
            icon: 'open' as const,
            onSelect: () => handleLaunchProject(p),
          },
        ]
      : []),
    { id: 'ask_ai', label: 'Ask AI assistant', icon: 'zap', onSelect: () => setAssistantProject(p) },
    { id: 'rename', label: 'Rename', icon: 'edit', onSelect: () => setRenamingId(p.id) },
    { id: 'edit', label: 'Edit project', icon: 'sliders', onSelect: () => onEditProject(p) },
    {
      id: 'del',
      label: 'Delete project',
      icon: 'trash',
      danger: true,
      separatorBefore: true,
      onSelect: () => onConfirmDeleteProject(p),
    },
  ];
  };

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1C1C1C]">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Projects</h1>
          <p className="mt-1 text-[13px] text-[#888888]">
            Keep active work organized alongside collections.{' '}
            <span className="tabular-nums text-[#666666]">{workspaceProjects.length} total</span>
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={onNewProject}>
          <Plus className="w-3.5 h-3.5" />
          New project
        </Button>
      </header>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-[320px] h-8.5 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] focus-within:border-white/50 transition-colors">
          <Search className="w-3.5 h-3.5 text-[#666666] shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter projects..."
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

      {/* Table List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-4 h-4" />}
          title={workspaceProjects.length === 0 ? 'No projects yet' : 'No matching projects'}
          description={
            workspaceProjects.length === 0
              ? 'Create a project to track status, target dates, and links across your workspace.'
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
        <div className="rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414] overflow-hidden">
          {filtered.map((project) => {
            const colTitle = project.collectionId ? colMap.get(project.collectionId) : null;
            const sites = getProjectSites(project);
            return (
              <div
                key={project.id}
                onClick={() => {
                  if (renamingId !== project.id) onEditProject(project);
                }}
                onContextMenu={(e) => onOpenContextMenu(e, getMenu(project))}
                className="group flex items-center justify-between gap-4 px-3.5 h-12 hover:bg-[#111111] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {hasBrandLogo(project.brandSlug, project.url, project.title) ? (
                    <BrandLogo
                      slug={project.brandSlug}
                      url={project.url}
                      name={project.title}
                      fallbackIcon={project.icon}
                      className="w-4 h-4 shrink-0"
                    />
                  ) : (
                    <WorkspaceIcon
                      name={project.icon}
                      className="w-4 h-4 text-[#A1A1A1] shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      className="text-[13px] font-medium text-white truncate"
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenamingId(project.id);
                      }}
                    >
                      <InlineRename
                        value={project.title}
                        editing={renamingId === project.id}
                        onSave={(next) => {
                          updateProject(project.id, { title: next });
                          setRenamingId(null);
                        }}
                        onCancel={() => setRenamingId(null)}
                      />
                    </div>
                    {project.description && (
                      <p className="text-[11.5px] text-[#666666] truncate">
                        {project.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div onClick={(e) => e.stopPropagation()} className="w-24">
                    <DropdownMenu
                      align="right"
                      width="w-36"
                      items={(['Active', 'Planning', 'Paused', 'Done'] as ProjectStatus[]).map(
                        (st) => ({
                          id: st,
                          label: st,
                          onSelect: () => updateProject(project.id, { status: st }),
                        })
                      )}
                      trigger={({ toggle }) => (
                        <button
                          type="button"
                          onClick={toggle}
                          className="inline-flex items-center gap-1.5 text-[12px] text-[#A1A1A1] hover:text-white transition-colors cursor-pointer"
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[project.status]}`} />
                          {project.status}
                        </button>
                      )}
                    />
                  </div>

                  <span className="hidden md:inline text-[12px] text-[#666666] w-28 truncate">
                    {colTitle || '—'}
                  </span>
                  <span className="hidden sm:inline text-[12px] text-[#666666] tabular-nums w-20 text-right">
                    {project.dueDate || formatRelativeTime(project.updatedAt)}
                  </span>
                  {sites.length > 0 ? (
                    <button
                      type="button"
                      title={
                        sites.length > 1
                          ? `Launch all ${sites.length} websites`
                          : 'Open project link'
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLaunchProject(project);
                      }}
                      className="inline-flex items-center gap-1.5 h-6.5 px-2 rounded-md border border-[#1C1C1C] bg-[#0D0D0D] hover:bg-white hover:text-black hover:border-white text-[11.5px] font-medium text-[#D4D4D4] transition-colors cursor-pointer shrink-0"
                    >
                      {sites.length > 1 ? (
                        <Rocket className="w-3 h-3" />
                      ) : (
                        <ExternalLink className="w-3 h-3" />
                      )}
                      <span className="tabular-nums">
                        {sites.length > 1 ? `Launch (${sites.length})` : 'Open'}
                      </span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    title="Ask AI assistant about this project"
                    aria-label={`Ask AI about ${project.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setAssistantProject(project);
                    }}
                    className="inline-flex items-center gap-1 h-6.5 px-2 rounded-md border border-[#1C1C1C] bg-[#0D0D0D] hover:border-[#333333] hover:text-white text-[11.5px] text-[#888888] transition-colors cursor-pointer shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span className="hidden sm:inline">AI</span>
                  </button>
                  <button
                    type="button"
                    aria-label="More actions"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenContextMenu(e, getMenu(project));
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

      {/* Contextual AI Project Assistant Drawer */}
      {assistantProject && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setAssistantProject(null)}
          />
          <aside className="relative z-10 w-full max-w-[420px] h-full bg-black border-l border-[#1C1C1C] flex flex-col p-3 gap-2">
            <div className="flex items-center justify-between px-1 shrink-0">
              <div className="flex items-center gap-2 text-[12px] font-medium text-[#A1A1A1]">
                <Sparkles className="w-3.5 h-3.5 text-white" />
                <span>Project Assistant</span>
              </div>
              <button
                type="button"
                aria-label="Close AI assistant"
                onClick={() => setAssistantProject(null)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#141414] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <ProjectAssistantPanel
                project={assistantProject}
                aiStatus={aiStatus}
                compact
              />
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

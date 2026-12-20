import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Session, User } from '@supabase/supabase-js';
import { CheckCircle2, Download, ExternalLink, Layers, Menu, Monitor, Search, ShieldCheck, Zap } from 'lucide-react';
import type {
  AiHubTab,
  ApplicationItem,
  AuthConfigState,
  AuthView,
  BookmarkItem,
  Collection,
  ContextMenuEntry,
  FileItem,
  NavRoute,
  ProjectItem,
  Workspace,
} from './types/nexus';
import {
  deriveDisplayName,
  fetchAuthConfig,
  formatAuthError,
  getSupabaseClient,
  openExternalUrl,
  resetAuthConfigCache,
} from './lib/supabase';
import { WorkspaceProvider, useWorkspace } from './lib/workspaceStore';
import { NexusMark } from './lib/icons';
import { AuthPage } from './components/auth/AuthPage';
import { Sidebar } from './components/layout/Sidebar';
import { CommandPalette } from './components/modals/CommandPalette';
import {
  AddToCollectionModal,
  ApplicationModal,
  BookmarkModal,
  CollectionModal,
  ConfirmModal,
  FileModal,
  ProjectModal,
  QuickAddSiteModal,
  WorkspaceModal,
} from './components/modals/EntityModals';
import { HomePage } from './components/pages/HomePage';
import { ApplicationsPage } from './components/pages/ApplicationsPage';
import { CollectionsPage } from './components/pages/CollectionsPage';
import { ProjectsPage } from './components/pages/ProjectsPage';
import { LauncherPage } from './components/pages/LauncherPage';
import { BookmarksPage } from './components/pages/BookmarksPage';
import { FilesPage } from './components/pages/FilesPage';
import { RecentPage } from './components/pages/RecentPage';
import { NexusAiPage } from './components/pages/NexusAiPage';
import { SettingsPage } from './components/pages/SettingsPage';
import { HelpPage } from './components/pages/HelpPage';
import { FileBrandLogo } from './components/ui/BrandLogo';
import {
  Button,
  ContextMenuOverlay,
  IconButton,
  LoadingScreen,
  Modal,
  ToastContainer,
} from './components/ui/Primitives';

/* ---------- Authenticated Workspace Shell ---------- */

function NexusWorkspaceShell({
  user,
  onSignOut,
}: {
  user: User;
  onSignOut: () => void;
}) {
  const {
    data,
    workspaceFiles,
    toasts,
    dismissToast,
    updatePreferences,
    deleteCollection,
    deleteProject,
    deleteWorkspace,
    toggleApplicationInCollection,
    recordAccess,
    resetWorkspaceData,
    pushToast,
  } = useWorkspace();

  const [route, setRoute] = useState<NavRoute>('home');
  const [aiTab, setAiTab] = useState<AiHubTab>('builder');
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  // Context menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    items: ContextMenuEntry[];
  } | null>(null);

  // Modal states
  const [appModal, setAppModal] = useState<{
    open: boolean;
    editing?: ApplicationItem | null;
    defaultCollectionId?: string | null;
  }>({ open: false });

  const [colModal, setColModal] = useState<{
    open: boolean;
    editing?: Collection | null;
    defaultParentId?: string | null;
  }>({ open: false });

  const [prjModal, setPrjModal] = useState<{
    open: boolean;
    editing?: ProjectItem | null;
    defaultCollectionId?: string | null;
  }>({ open: false });

  const [bmModal, setBmModal] = useState<{
    open: boolean;
    editing?: BookmarkItem | null;
    defaultCollectionId?: string | null;
  }>({ open: false });

  const [fileModal, setFileModal] = useState<{
    open: boolean;
    editing?: FileItem | null;
    defaultCollectionId?: string | null;
  }>({ open: false });

  const [viewingFile, setViewingFile] = useState<FileItem | null>(null);
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [assignApp, setAssignApp] = useState<ApplicationItem | null>(null);
  const [quickAddSiteProject, setQuickAddSiteProject] = useState<ProjectItem | null>(null);
  const [deleteColTarget, setDeleteColTarget] = useState<Collection | null>(null);
  const [deletePrjTarget, setDeletePrjTarget] = useState<ProjectItem | null>(null);
  const [deleteWsTarget, setDeleteWsTarget] = useState<Workspace | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  // Reset main scroll position when switching tabs/collections
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [route, activeCollectionId]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleOpenContextMenu = useCallback(
    (e: React.MouseEvent, items: ContextMenuEntry[]) => {
      e.preventDefault();
      e.stopPropagation();
      setContextMenu({ x: e.clientX, y: e.clientY, items });
    },
    []
  );

  const handleNavigate = useCallback((next: NavRoute) => {
    setRoute(next);
    if (next !== 'collections') {
      setActiveCollectionId(null);
    } else {
      setActiveCollectionId(null);
    }
  }, []);

  const handleOpenCollection = useCallback(
    (id: string) => {
      setRoute('collections');
      setActiveCollectionId(id);
      recordAccess({
        entityType: 'collection',
        entityId: id,
        title:
          data.collections.find((c) => c.id === id)?.title || 'Collection',
        icon: data.collections.find((c) => c.id === id)?.icon || 'folder',
      });
    },
    [data.collections, recordAccess]
  );

  const handleOpenFile = useCallback(
    (fileId: string) => {
      const target = workspaceFiles.find((f) => f.id === fileId);
      if (!target) return;
      recordAccess({
        entityType: 'file',
        entityId: target.id,
        title: target.name,
        subtitle: target.kind,
        icon: 'file-text',
        url: target.url,
      });
      if (target.kind === 'link' && target.url) {
        openExternalUrl(target.url);
      } else {
        setViewingFile(target);
      }
    },
    [workspaceFiles, recordAccess]
  );

  const handleQuickCreate = useCallback(
    (type: 'application' | 'collection' | 'project' | 'bookmark' | 'file') => {
      if (type === 'application') setAppModal({ open: true });
      else if (type === 'collection') setColModal({ open: true });
      else if (type === 'project') setPrjModal({ open: true });
      else if (type === 'bookmark') setBmModal({ open: true });
      else if (type === 'file') setFileModal({ open: true });
    },
    []
  );

  const displayName =
    data.preferences.displayName || deriveDisplayName(user.email, user.user_metadata?.name);

  const isElectron =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { nexusDesktop?: { isElectron?: boolean } }).nexusDesktop?.isElectron);

  return (
    <div className="h-screen w-full bg-black text-white flex flex-col overflow-hidden">
      {isElectron && (
        <div
          className="h-8 shrink-0 bg-black border-b border-zinc-900/80 flex items-center px-3.5 text-[11px] font-medium tracking-wide text-zinc-500 select-none"
          style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
        >
          NEXUS
        </div>
      )}
      <div className="flex-1 min-h-0 w-full flex overflow-hidden">
      <Sidebar
        route={route}
        activeCollectionId={activeCollectionId}
        collapsed={data.preferences.sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        userEmail={user.email || ''}
        onToggleCollapse={() =>
          updatePreferences({ sidebarCollapsed: !data.preferences.sidebarCollapsed })
        }
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={handleNavigate}
        onOpenCollection={handleOpenCollection}
        onOpenSearch={() => setCommandOpen(true)}
        onNewWorkspace={() => setWsModalOpen(true)}
        onDeleteWorkspace={(ws) => setDeleteWsTarget(ws)}
        onNewCollection={(parentId = null) =>
          setColModal({ open: true, defaultParentId: parentId })
        }
        onSignOut={onSignOut}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col bg-black overflow-hidden">
        {/* Mobile Top Bar */}
        <div className="lg:hidden shrink-0 z-20 flex items-center justify-between h-12 px-4 bg-black border-b border-[#1C1C1C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <IconButton label="Open menu" size="sm" onClick={() => setMobileMenuOpen(true)}>
              <Menu className="w-4 h-4" />
            </IconButton>
            <div className="flex items-center gap-2 min-w-0">
              <NexusMark className="w-7 h-6 shrink-0" />
              <span className="text-[13px] font-semibold tracking-[0.04em] text-white truncate">
                NEXUS
              </span>
            </div>
          </div>
          <IconButton label="Search" size="sm" onClick={() => setCommandOpen(true)}>
            <Search className="w-4 h-4" />
          </IconButton>
        </div>

        {/* Active Page View — dedicated scroll region with stable gutter */}
        <main ref={mainRef} className="flex-1 min-w-0 min-h-0 nexus-main-scroll">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${route}_${activeCollectionId || ''}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              {route === 'home' && (
                <HomePage
                  displayName={displayName}
                  onOpenContextMenu={handleOpenContextMenu}
                  onNavigate={handleNavigate}
                  onOpenCollection={handleOpenCollection}
                  onOpenFile={handleOpenFile}
                  onNewApplication={() => setAppModal({ open: true })}
                  onEditApplication={(app) => setAppModal({ open: true, editing: app })}
                  onAssignAppCollection={(app) => setAssignApp(app)}
                  onNewCollection={(parentId = null) =>
                    setColModal({ open: true, defaultParentId: parentId })
                  }
                  onEditCollection={(col) => setColModal({ open: true, editing: col })}
                  onConfirmDeleteCollection={(col) => setDeleteColTarget(col)}
                  onOpenAiHub={(nextTab) => {
                    setAiTab(nextTab);
                    setRoute('ai');
                  }}
                  onOpenSearch={() => setCommandOpen(true)}
                  onNewWorkspace={() => setWsModalOpen(true)}
                  onNewWebsite={() => setBmModal({ open: true })}
                  onDeleteWorkspace={(ws) => setDeleteWsTarget(ws)}
                />
              )}

              {route === 'applications' && (
                <ApplicationsPage
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewApplication={() => setAppModal({ open: true })}
                  onEditApplication={(app) => setAppModal({ open: true, editing: app })}
                  onAssignCollection={(app) => setAssignApp(app)}
                />
              )}

              {route === 'collections' && (
                <CollectionsPage
                  activeCollectionId={activeCollectionId}
                  onSelectCollection={(id) => {
                    if (id) handleOpenCollection(id);
                    else setActiveCollectionId(null);
                  }}
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewCollection={(parentId = null) =>
                    setColModal({ open: true, defaultParentId: parentId })
                  }
                  onEditCollection={(col) => setColModal({ open: true, editing: col })}
                  onConfirmDeleteCollection={(col) => setDeleteColTarget(col)}
                  onNewApplication={(colId) =>
                    setAppModal({ open: true, defaultCollectionId: colId })
                  }
                  onEditApplication={(app) => setAppModal({ open: true, editing: app })}
                  onNewProject={(colId) =>
                    setPrjModal({ open: true, defaultCollectionId: colId })
                  }
                  onEditProject={(prj) => setPrjModal({ open: true, editing: prj })}
                  onConfirmDeleteProject={(prj) => setDeletePrjTarget(prj)}
                  onNewBookmark={(colId) =>
                    setBmModal({ open: true, defaultCollectionId: colId })
                  }
                  onEditBookmark={(bm) => setBmModal({ open: true, editing: bm })}
                  onNewFile={(colId) =>
                    setFileModal({ open: true, defaultCollectionId: colId })
                  }
                  onOpenFile={handleOpenFile}
                />
              )}

              {route === 'projects' && (
                <ProjectsPage
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewProject={() => setPrjModal({ open: true })}
                  onEditProject={(prj) => setPrjModal({ open: true, editing: prj })}
                  onConfirmDeleteProject={(prj) => setDeletePrjTarget(prj)}
                />
              )}

              {route === 'launcher' && (
                <LauncherPage
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewProject={() => setPrjModal({ open: true })}
                  onEditProject={(prj) => setPrjModal({ open: true, editing: prj })}
                  onQuickAddSite={(prj) => setQuickAddSiteProject(prj)}
                  onConfirmDeleteProject={(prj) => setDeletePrjTarget(prj)}
                />
              )}

              {route === 'bookmarks' && (
                <BookmarksPage
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewBookmark={() => setBmModal({ open: true })}
                  onEditBookmark={(bm) => setBmModal({ open: true, editing: bm })}
                />
              )}

              {route === 'files' && (
                <FilesPage
                  onOpenContextMenu={handleOpenContextMenu}
                  onNewFile={() => setFileModal({ open: true })}
                  onOpenFile={handleOpenFile}
                  onEditFile={(file) => setFileModal({ open: true, editing: file })}
                />
              )}

              {route === 'recent' && (
                <RecentPage
                  onNavigate={handleNavigate}
                  onOpenCollection={handleOpenCollection}
                  onOpenFile={handleOpenFile}
                />
              )}

              {route === 'ai' && (
                <NexusAiPage
                  initialTab={aiTab}
                  onNavigate={handleNavigate}
                  onOpenCollection={handleOpenCollection}
                  onOpenFile={handleOpenFile}
                />
              )}

              {route === 'settings' && (
                <SettingsPage
                  user={user}
                  onSignOut={onSignOut}
                  onConfirmDeleteWorkspace={(ws) => setDeleteWsTarget(ws)}
                  onConfirmResetWorkspace={() => setResetConfirmOpen(true)}
                />
              )}

              {route === 'help' && <HelpPage />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Overlays & Modals */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={handleNavigate}
        onOpenCollection={handleOpenCollection}
        onQuickCreate={handleQuickCreate}
        onOpenFile={handleOpenFile}
      />

      <ContextMenuOverlay state={contextMenu} onClose={() => setContextMenu(null)} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <ApplicationModal
        open={appModal.open}
        editing={appModal.editing}
        defaultCollectionId={appModal.defaultCollectionId}
        onClose={() => setAppModal({ open: false })}
      />

      <CollectionModal
        open={colModal.open}
        editing={colModal.editing}
        defaultParentId={colModal.defaultParentId}
        onClose={() => setColModal({ open: false })}
      />

      <ProjectModal
        open={prjModal.open}
        editing={prjModal.editing}
        defaultCollectionId={prjModal.defaultCollectionId}
        onClose={() => setPrjModal({ open: false })}
      />

      <QuickAddSiteModal
        project={quickAddSiteProject}
        onClose={() => setQuickAddSiteProject(null)}
      />

      <BookmarkModal
        open={bmModal.open}
        editing={bmModal.editing}
        defaultCollectionId={bmModal.defaultCollectionId}
        onClose={() => setBmModal({ open: false })}
      />

      <FileModal
        open={fileModal.open}
        editing={fileModal.editing}
        defaultCollectionId={fileModal.defaultCollectionId}
        onClose={() => setFileModal({ open: false })}
      />

      <WorkspaceModal open={wsModalOpen} onClose={() => setWsModalOpen(false)} />

      {assignApp && (
        <AddToCollectionModal
          open={Boolean(assignApp)}
          title={`Choose collections for "${assignApp.name}"`}
          selectedIds={assignApp.collectionIds}
          onSelect={(colId) => {
            toggleApplicationInCollection(assignApp.id, colId);
            setAssignApp((prev) =>
              prev
                ? {
                    ...prev,
                    collectionIds: prev.collectionIds.includes(colId)
                      ? prev.collectionIds.filter((c) => c !== colId)
                      : [...prev.collectionIds, colId],
                  }
                : null
            );
          }}
          onClose={() => setAssignApp(null)}
        />
      )}

      {/* Note / File Quick Viewer */}
      <Modal
        open={Boolean(viewingFile)}
        onClose={() => setViewingFile(null)}
        title={viewingFile?.name || 'File'}
        description={viewingFile?.mimeType || viewingFile?.kind}
        maxWidth="max-w-[560px]"
      >
        {viewingFile && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[12px] text-[#A1A1A1]">
              <FileBrandLogo
                name={viewingFile.name}
                url={viewingFile.url}
                kind={viewingFile.kind}
                className="w-4 h-4 shrink-0"
              />
              <span className="truncate font-medium text-white">{viewingFile.name}</span>
            </div>
            <pre className="p-3.5 rounded-md bg-[#080808] border border-[#1C1C1C] text-[12.5px] font-mono text-[#D4D4D4] whitespace-pre-wrap break-words max-h-[360px] overflow-y-auto">
              {viewingFile.content || 'No text content stored for this file.'}
            </pre>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#1C1C1C]">
              <div>
                {viewingFile.url && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openExternalUrl(viewingFile.url!)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open link
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setViewingFile(null)}>
                  Close
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const target = viewingFile;
                    setViewingFile(null);
                    setFileModal({ open: true, editing: target });
                  }}
                >
                  Edit file
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteColTarget)}
        onClose={() => setDeleteColTarget(null)}
        title="Delete collection"
        description={`Delete "${deleteColTarget?.title || ''}" and any nested collections inside it? Items inside will remain in your library.`}
        confirmLabel="Delete collection"
        onConfirm={() => {
          if (!deleteColTarget) return;
          deleteCollection(deleteColTarget.id);
          if (activeCollectionId === deleteColTarget.id) {
            setActiveCollectionId(null);
          }
          pushToast('Collection deleted', deleteColTarget.title);
          setDeleteColTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deletePrjTarget)}
        onClose={() => setDeletePrjTarget(null)}
        title="Delete project"
        description={`Delete "${deletePrjTarget?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete project"
        requireText="delete this project"
        onConfirm={() => {
          if (!deletePrjTarget) return;
          deleteProject(deletePrjTarget.id);
          pushToast('Project deleted', deletePrjTarget.title);
          setDeletePrjTarget(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteWsTarget)}
        onClose={() => setDeleteWsTarget(null)}
        title="Delete workspace"
        description={`Delete "${deleteWsTarget?.name || ''}" and all collections, applications, projects, bookmarks, and files inside it?`}
        confirmLabel="Delete workspace"
        requireText="delete this project"
        onConfirm={() => {
          if (!deleteWsTarget) return;
          deleteWorkspace(deleteWsTarget.id);
          setActiveCollectionId(null);
          pushToast('Workspace deleted', deleteWsTarget.name);
          setDeleteWsTarget(null);
        }}
      />

      <ConfirmModal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Reset workspace data"
        description="This removes all locally saved applications, collections, projects, bookmarks, and files for this account. Your Supabase account will remain intact."
        confirmLabel="Reset workspace"
        onConfirm={() => {
          resetWorkspaceData();
          setRoute('home');
          setActiveCollectionId(null);
          pushToast('Workspace reset', 'All local items have been cleared.');
        }}
      />
      </div>
    </div>
  );
}

/* ---------- Root Auth Gate ---------- */

const DESKTOP_DOWNLOAD_URL =
  'https://github.com/Nipecio/NEXUS/releases/latest/download/NEXUS.Setup.0.0.0.exe';

function DesktopOnlyScreen({
  title,
  message,
  badge = 'Desktop App · Windows 10 & 11',
  confirmed = false,
  showDownload = true,
}: {
  title: string;
  message: string;
  badge?: string;
  confirmed?: boolean;
  showDownload?: boolean;
}) {
  return (
    <div className="min-h-screen w-full bg-black text-white flex flex-col">
      {/* Top Navigation */}
      <header className="w-full border-b border-[#141414]">
        <div className="max-w-[1040px] mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <NexusMark className="w-7 h-6" />
            <span className="text-[13px] font-semibold tracking-[0.14em] text-white">NEXUS</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-block text-[12px] text-[#666666] font-mono">
              v1.0.0 · win-x64
            </span>
            {showDownload && (
              <a
                href={DESKTOP_DOWNLOAD_URL}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2B2B2B] bg-[#0D0D0D] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#161616] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-[760px] text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1C1C1C] bg-[#080808] px-3.5 py-1 text-[12px] text-[#A1A1A1] mb-7">
            {confirmed ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Monitor className="w-3.5 h-3.5 text-[#A1A1A1]" />
            )}
            <span>{badge}</span>
          </div>

          <h1 className="text-[36px] sm:text-[48px] font-semibold tracking-[-0.03em] leading-[1.1] text-white">
            {title}
          </h1>

          <p className="mt-5 text-[15px] sm:text-[16px] leading-relaxed text-[#888888] max-w-[540px] mx-auto">
            {message}
          </p>

          {showDownload && (
            <div className="mt-9 flex flex-col items-center gap-3">
              <a
                href={DESKTOP_DOWNLOAD_URL}
                className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-white px-6 py-3 text-[14px] font-semibold text-black hover:bg-zinc-200 transition-colors shadow-[0_0_40px_rgba(255,255,255,0.08)]"
              >
                <Download className="w-4 h-4" />
                Download for Windows
              </a>
              <span className="text-[12px] text-[#555555]">
                Windows 10 / 11 (64-bit) · Installer (.exe) · Free
              </span>
            </div>
          )}
        </div>

        {/* Feature Highlights */}
        <div className="mt-16 w-full max-w-[920px] grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#1C1C1C] bg-[#060606] p-5 text-left">
            <div className="w-8 h-8 rounded-md border border-[#1C1C1C] bg-[#0D0D0D] flex items-center justify-center mb-3.5">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <h2 className="text-[14px] font-medium text-white">Native App Launching</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#777777]">
              Launch installed Windows apps directly or open entire project stacks in one click.
            </p>
          </div>

          <div className="rounded-xl border border-[#1C1C1C] bg-[#060606] p-5 text-left">
            <div className="w-8 h-8 rounded-md border border-[#1C1C1C] bg-[#0D0D0D] flex items-center justify-center mb-3.5">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <h2 className="text-[14px] font-medium text-white">Unified Workspace</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#777777]">
              Organize applications, nested collections, bookmarks, and files in a focused interface.
            </p>
          </div>

          <div className="rounded-xl border border-[#1C1C1C] bg-[#060606] p-5 text-left">
            <div className="w-8 h-8 rounded-md border border-[#1C1C1C] bg-[#0D0D0D] flex items-center justify-center mb-3.5">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <h2 className="text-[14px] font-medium text-white">Synced &amp; Verified</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#777777]">
              Cloud-backed workspaces with verified authentication and keyboard-first navigation.
            </p>
          </div>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="w-full border-t border-[#141414]">
        <div className="max-w-[1040px] mx-auto px-6 h-14 flex items-center justify-between text-[12px] text-[#555555]">
          <span>NEXUS Desktop</span>
          <span>Windows x64 · v1.0.0</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const isElectron =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { nexusDesktop?: { isElectron?: boolean } }).nexusDesktop?.isElectron);
  const [authConfig, setAuthConfig] = useState<AuthConfigState>({ status: 'loading' });
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authView, setAuthView] = useState<AuthView>('login');
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [recoveryActive, setRecoveryActive] = useState(false);
  const [emailConfirmedInBrowser, setEmailConfirmedInBrowser] = useState(false);
  const [passwordUpdatedInBrowser, setPasswordUpdatedInBrowser] = useState(false);

  const initializeAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthConfig({ status: 'loading' });

    const cfg = await fetchAuthConfig();
    setAuthConfig(cfg);

    if (cfg.status !== 'ready') {
      setSession(null);
      setAuthLoading(false);
      return;
    }

    const client = await getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      return;
    }

    try {
      const currentPath = window.location.pathname;
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const errorDesc =
        searchParams.get('error_description') || hashParams.get('error_description');
      const flowType = searchParams.get('type') || hashParams.get('type');
      const tokenHash = searchParams.get('token_hash');

      if (errorDesc) {
        setAuthMessage(formatAuthError(decodeURIComponent(errorDesc)));
        window.history.replaceState({}, document.title, '/');
      }

      // Support token_hash email verification / recovery links
      if (tokenHash && (flowType === 'signup' || flowType === 'email' || flowType === 'recovery')) {
        const { data: verifyData, error: verifyErr } = await client.auth.verifyOtp({
          token_hash: tokenHash,
          type: flowType === 'recovery' ? 'recovery' : flowType === 'email' ? 'email' : 'signup',
        });
        if (verifyErr) {
          setAuthMessage(formatAuthError(verifyErr));
        } else if (flowType === 'recovery') {
          setRecoveryActive(true);
          setAuthView('reset');
        } else if (verifyData.session) {
          setSession(verifyData.session);
        }
        window.history.replaceState({}, document.title, '/');
      } else if (currentPath === '/auth/reset-password' || flowType === 'recovery') {
        setRecoveryActive(true);
        setAuthView('reset');
      }

      const { data: sessionData, error: sessionErr } = await client.auth.getSession();
      if (sessionErr) {
        setAuthMessage(formatAuthError(sessionErr));
      } else {
        const activeSession = sessionData.session;
        if (activeSession?.user && !activeSession.user.email_confirmed_at) {
          await client.auth.signOut();
          setSession(null);
          setAuthView('verify');
          setAuthMessage('Please verify your email address before accessing your workspace.');
        } else {
          if (
            !isElectron &&
            (currentPath === '/auth/callback' ||
              searchParams.has('code') ||
              window.location.hash.includes('access_token'))
          ) {
            setEmailConfirmedInBrowser(true);
          }
          setSession(activeSession);
        }
      }

      if (
        currentPath === '/auth/callback' &&
        !searchParams.get('code') &&
        !window.location.hash.includes('access_token')
      ) {
        window.history.replaceState({}, document.title, '/');
      }
    } catch (err) {
      setAuthMessage(formatAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    if (authConfig.status !== 'ready') return;
    let unsub: (() => void) | null = null;
    let mounted = true;

    getSupabaseClient().then((client) => {
      if (!client || !mounted) return;
      const { data: listener } = client.auth.onAuthStateChange((event, nextSession) => {
        if (event === 'PASSWORD_RECOVERY') {
          setRecoveryActive(true);
          setAuthView('reset');
          setSession(nextSession);
          return;
        }
        if (event === 'SIGNED_OUT') {
          setRecoveryActive(false);
          setSession(null);
          setAuthView('login');
          return;
        }
        if (nextSession?.user && !nextSession.user.email_confirmed_at) {
          setSession(null);
          return;
        }
        setSession(nextSession);
        if (
          event === 'SIGNED_IN' &&
          (window.location.pathname === '/auth/callback' ||
            window.location.search.includes('code=') ||
            window.location.hash.includes('access_token'))
        ) {
          if (!isElectron) {
            setEmailConfirmedInBrowser(true);
          }
          window.history.replaceState({}, document.title, '/');
        }
      });
      unsub = () => listener.subscription.unsubscribe();
    });

    return () => {
      mounted = false;
      if (unsub) unsub();
    };
  }, [authConfig.status]);

  const handleRetryConfig = async () => {
    resetAuthConfigCache();
    await initializeAuth();
  };

  const handleSignOut = async () => {
    const client = await getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    setRecoveryActive(false);
    setSession(null);
    setAuthMessage(null);
    setAuthView('login');
  };

  const handlePasswordUpdated = () => {
    setRecoveryActive(false);
    window.history.replaceState({}, document.title, '/');
    if (!isElectron) {
      setPasswordUpdatedInBrowser(true);
      return;
    }
    if (session?.user?.email_confirmed_at) {
      setAuthMessage(null);
    } else {
      setAuthMessage('Password updated. You can now sign in with your new password.');
      setAuthView('login');
    }
  };

  if (authLoading) {
    return <LoadingScreen label="Connecting to NEXUS..." />;
  }

  if (!isElectron && !recoveryActive) {
    if (emailConfirmedInBrowser) {
      return (
        <DesktopOnlyScreen
          badge="Email verified"
          confirmed
          title="Congrats, your email is confirmed."
          message="Your account is ready. Open the NEXUS desktop app to sign in and access your workspace, or download the installer below."
        />
      );
    }
    if (passwordUpdatedInBrowser) {
      return (
        <DesktopOnlyScreen
          badge="Password updated"
          confirmed
          title="Password updated."
          message="Sign in on the NEXUS desktop app with your new password to continue."
        />
      );
    }
    return (
      <DesktopOnlyScreen
        badge="Desktop Application · Windows 10 & 11"
        title="Your workspace, built for the desktop."
        message="NEXUS runs natively on Windows. Download the desktop app to sign in, launch installed tools, and organize your workspace."
      />
    );
  }

  const verifiedUser = session?.user?.email_confirmed_at ? session.user : null;

  if (!verifiedUser || recoveryActive) {
    return (
      <AuthPage
        config={authConfig}
        initialView={recoveryActive ? 'reset' : authView}
        initialEmail={session?.user?.email || ''}
        externalMessage={authMessage}
        onRetryConfig={handleRetryConfig}
        onAuthenticated={async () => {
          setAuthMessage(null);
          setRecoveryActive(false);
          const client = await getSupabaseClient();
          if (client) {
            const { data } = await client.auth.getSession();
            if (data.session?.user?.email_confirmed_at) {
              setSession(data.session);
            }
          }
        }}
        onPasswordUpdated={handlePasswordUpdated}
      />
    );
  }

  return (
    <WorkspaceProvider
      userId={verifiedUser.id}
      defaultDisplayName={deriveDisplayName(verifiedUser.email, verifiedUser.user_metadata?.name)}
    >
      <NexusWorkspaceShell user={verifiedUser} onSignOut={handleSignOut} />
    </WorkspaceProvider>
  );
}

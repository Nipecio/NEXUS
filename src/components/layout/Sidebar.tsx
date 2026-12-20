import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bookmark,
  Briefcase,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  Clock,
  FileText,
  Folder,
  HelpCircle,
  Home,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Rocket,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import type { Collection, NavRoute, Workspace } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { getToneMeta, NexusMark, WorkspaceIcon } from '../../lib/icons';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { DropdownMenu, IconButton } from '../ui/Primitives';

interface SidebarProps {
  route: NavRoute;
  activeCollectionId: string | null;
  collapsed: boolean;
  mobileOpen: boolean;
  userEmail: string;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
  onNavigate: (route: NavRoute) => void;
  onOpenCollection: (id: string) => void;
  onOpenSearch: () => void;
  onNewWorkspace: () => void;
  onDeleteWorkspace: (workspace: Workspace) => void;
  onNewCollection: (parentId?: string | null) => void;
  onSignOut: () => void;
}

export function Sidebar({
  route,
  activeCollectionId,
  collapsed,
  mobileOpen,
  userEmail,
  onToggleCollapse,
  onCloseMobile,
  onNavigate,
  onOpenCollection,
  onOpenSearch,
  onNewWorkspace,
  onDeleteWorkspace,
  onNewCollection,
  onSignOut,
}: SidebarProps) {
  const {
    data,
    activeWorkspace,
    workspaceCollections,
    switchWorkspace,
    updateCollection,
  } = useWorkspace();

  const [collectionsTreeOpen, setCollectionsTreeOpen] = useState(true);

  const rootCollections = workspaceCollections.filter((c) => !c.parentId);
  const childrenByParent = new Map<string, Collection[]>();
  for (const c of workspaceCollections) {
    if (c.parentId) {
      const list = childrenByParent.get(c.parentId) || [];
      list.push(c);
      childrenByParent.set(c.parentId, list);
    }
  }

  const workspaceNav: { id: NavRoute; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" strokeWidth={1.6} /> },
    {
      id: 'applications',
      label: 'Applications',
      icon: <LayoutGrid className="w-4 h-4" strokeWidth={1.6} />,
    },
    {
      id: 'collections',
      label: 'Collections',
      icon: <Folder className="w-4 h-4" strokeWidth={1.6} />,
    },
    {
      id: 'projects',
      label: 'Projects',
      icon: <Briefcase className="w-4 h-4" strokeWidth={1.6} />,
    },
    {
      id: 'launcher',
      label: 'Project Launcher',
      icon: <Rocket className="w-4 h-4" strokeWidth={1.6} />,
    },
    {
      id: 'ai',
      label: 'NEXUS AI',
      icon: <Sparkles className="w-4 h-4" strokeWidth={1.6} />,
    },
  ];

  const libraryNav: { id: NavRoute; label: string; icon: React.ReactNode }[] = [
    {
      id: 'bookmarks',
      label: 'Bookmarks',
      icon: <Bookmark className="w-4 h-4" strokeWidth={1.6} />,
    },
    { id: 'files', label: 'Files', icon: <FileText className="w-4 h-4" strokeWidth={1.6} /> },
    { id: 'recent', label: 'Recent', icon: <Clock className="w-4 h-4" strokeWidth={1.6} /> },
  ];

  const renderCollectionNode = (node: Collection, depth: number) => {
    const children = childrenByParent.get(node.id) || [];
    const hasChildren = children.length > 0;
    const isActive = route === 'collections' && activeCollectionId === node.id;
    const toneMeta = getToneMeta(node.tone);

    return (
      <div key={node.id}>
        <div
          className={`group flex items-center gap-1 h-7 rounded-md pr-1 transition-colors duration-100 cursor-pointer ${
            isActive
              ? 'bg-[#141414] text-white'
              : 'text-[#888888] hover:text-white hover:bg-[#0D0D0D]'
          }`}
          style={{ paddingLeft: `${12 + depth * 12}px` }}
          onClick={() => {
            onOpenCollection(node.id);
            onCloseMobile();
          }}
        >
          <button
            type="button"
            aria-label={node.collapsed ? 'Expand collection' : 'Collapse collection'}
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) updateCollection(node.id, { collapsed: !node.collapsed });
            }}
            className={`w-4 h-4 flex items-center justify-center shrink-0 ${
              hasChildren ? 'text-[#555555] hover:text-white' : 'opacity-0 pointer-events-none'
            }`}
          >
            {node.collapsed ? (
              <ChevronRight className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {node.brandSlug && hasBrandLogo(node.brandSlug) ? (
            <BrandLogo
              slug={node.brandSlug}
              name={node.title}
              fallbackIcon={node.icon}
              className="w-3.5 h-3.5 shrink-0"
            />
          ) : node.tone !== 'default' ? (
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneMeta.dotClass}`} />
          ) : (
            <WorkspaceIcon name={node.icon} className="w-3.5 h-3.5 shrink-0 text-[#666666]" />
          )}
          <span className="text-[12.5px] truncate flex-1 ml-1">{node.title}</span>
          <button
            type="button"
            title="New nested collection"
            aria-label="New nested collection"
            onClick={(e) => {
              e.stopPropagation();
              onNewCollection(node.id);
            }}
            className="opacity-0 group-hover:opacity-100 w-4.5 h-4.5 flex items-center justify-center rounded text-[#666666] hover:text-white transition-opacity shrink-0"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
        {hasChildren && !node.collapsed && (
          <div>{children.map((child) => renderCollectionNode(child, depth + 1))}</div>
        )}
      </div>
    );
  };

  const userInitial = (data.preferences.displayName || userEmail || 'U')
    .trim()
    .charAt(0)
    .toUpperCase();

  const workspaceMenuItems = [
    ...data.workspaces.map((ws) => ({
      id: `ws_${ws.id}`,
      label: ws.name,
      icon: ws.icon,
      shortcut: ws.id === activeWorkspace.id ? '✓' : undefined,
      onSelect: () => switchWorkspace(ws.id),
    })),
    {
      id: 'new_ws',
      label: 'Create workspace',
      icon: 'plus' as const,
      separatorBefore: true,
      onSelect: onNewWorkspace,
    },
    ...(data.workspaces.length > 1
      ? [
          {
            id: 'del_ws',
            label: `Delete "${activeWorkspace.name}"`,
            icon: 'trash' as const,
            danger: true,
            separatorBefore: true,
            onSelect: () => onDeleteWorkspace(activeWorkspace),
          },
        ]
      : []),
  ];

  const renderContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full bg-black border-r border-[#1C1C1C] select-none">
      {/* Header / Workspace Switcher */}
      <div
        className={`flex items-center h-13 px-3 border-b border-[#1C1C1C] shrink-0 ${
          isCompact ? 'justify-center' : 'justify-between gap-1.5'
        }`}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="w-8 h-8 rounded-md flex items-center justify-center text-white hover:bg-[#141414] transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4" strokeWidth={1.6} />
          </button>
        ) : (
          <>
            <DropdownMenu
              align="left"
              width="w-52"
              items={workspaceMenuItems}
              trigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="flex items-center gap-2 min-w-0 flex-1 h-8 px-1.5 rounded-md hover:bg-[#141414] transition-colors cursor-pointer"
                >
                  {activeWorkspace.brandSlug && hasBrandLogo(activeWorkspace.brandSlug) ? (
                    <BrandLogo
                      slug={activeWorkspace.brandSlug}
                      name={activeWorkspace.name}
                      fallbackIcon={activeWorkspace.icon}
                      className="w-4 h-4 shrink-0"
                    />
                  ) : (
                    <NexusMark className="w-7 h-6 shrink-0" />
                  )}
                  <span className="text-[13px] font-semibold text-white truncate">
                    {activeWorkspace.name}
                  </span>
                  <ChevronsUpDown className="w-3.5 h-3.5 text-[#666666] shrink-0 ml-auto" />
                </button>
              )}
            />
            <div className="flex items-center shrink-0">
              <IconButton
                label="Collapse sidebar"
                size="sm"
                onClick={onToggleCollapse}
                className="hidden lg:inline-flex"
              >
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.6} />
              </IconButton>
              <IconButton
                label="Close menu"
                size="sm"
                onClick={onCloseMobile}
                className="lg:hidden"
              >
                <X className="w-4 h-4" strokeWidth={1.6} />
              </IconButton>
            </div>
          </>
        )}
      </div>

      {/* Search Trigger */}
      <div className="px-2.5 pt-3 pb-2 shrink-0">
        {isCompact ? (
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search (Ctrl+K)"
            aria-label="Search"
            className="w-full h-8 rounded-md flex items-center justify-center text-[#888888] hover:text-white hover:bg-[#141414] transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" strokeWidth={1.6} />
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenSearch}
            className="w-full h-8 px-2.5 rounded-md bg-[#080808] border border-[#1C1C1C] hover:border-[#2C2C2C] flex items-center justify-between gap-2 text-[#666666] hover:text-[#A1A1A1] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-[12.5px]">
              <Search className="w-3.5 h-3.5" />
              Search
            </span>
            <kbd className="text-[10.5px] font-mono text-[#555555]">Ctrl K</kbd>
          </button>
        )}
      </div>

      {/* Main Nav Scrollable Area */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5">
        {/* Workspace Group */}
        <div>
          {!isCompact && (
            <div className="px-2 mb-1.5 text-[11px] font-medium text-[#666666]">Workspace</div>
          )}
          <div className="space-y-0.5">
            {workspaceNav.map((item) => {
              const active =
                route === item.id && !(item.id === 'collections' && activeCollectionId);
              return (
                <button
                  key={item.id}
                  type="button"
                  title={isCompact ? item.label : undefined}
                  onClick={() => {
                    onNavigate(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center ${
                    isCompact ? 'justify-center' : 'gap-2.5 px-2'
                  } h-8 rounded-md text-[13px] font-medium transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#141414] text-white'
                      : 'text-[#A1A1A1] hover:text-white hover:bg-[#0C0C0C]'
                  }`}
                >
                  <span className={active ? 'text-white' : 'text-[#777777]'}>{item.icon}</span>
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>

          {/* Inline Nested Collections Tree */}
          {!isCompact && rootCollections.length > 0 && (
            <div className="mt-2 pt-2 border-t border-[#141414]">
              <button
                type="button"
                onClick={() => setCollectionsTreeOpen((v) => !v)}
                className="w-full flex items-center justify-between px-2 py-1 text-[11px] text-[#666666] hover:text-[#A1A1A1] transition-colors cursor-pointer"
              >
                <span>Tree</span>
                {collectionsTreeOpen ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
              </button>
              {collectionsTreeOpen && (
                <div className="mt-0.5 space-y-0.5">
                  {rootCollections.map((col) => renderCollectionNode(col, 0))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Library Group */}
        <div>
          {!isCompact && (
            <div className="px-2 mb-1.5 text-[11px] font-medium text-[#666666]">Library</div>
          )}
          <div className="space-y-0.5">
            {libraryNav.map((item) => {
              const active = route === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={isCompact ? item.label : undefined}
                  onClick={() => {
                    onNavigate(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center ${
                    isCompact ? 'justify-center' : 'gap-2.5 px-2'
                  } h-8 rounded-md text-[13px] font-medium transition-colors duration-120 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#141414] text-white'
                      : 'text-[#A1A1A1] hover:text-white hover:bg-[#0C0C0C]'
                  }`}
                >
                  <span className={active ? 'text-white' : 'text-[#777777]'}>{item.icon}</span>
                  {!isCompact && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Bottom Utilities & Profile */}
      <div className="px-2.5 py-2.5 border-t border-[#1C1C1C] space-y-0.5 shrink-0">
        <button
          type="button"
          title={isCompact ? 'Settings' : undefined}
          onClick={() => {
            onNavigate('settings');
            onCloseMobile();
          }}
          className={`w-full flex items-center ${
            isCompact ? 'justify-center' : 'gap-2.5 px-2'
          } h-8 rounded-md text-[13px] font-medium transition-colors duration-120 cursor-pointer whitespace-nowrap ${
            route === 'settings'
              ? 'bg-[#141414] text-white'
              : 'text-[#A1A1A1] hover:text-white hover:bg-[#0C0C0C]'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0" strokeWidth={1.6} />
          {!isCompact && <span>Settings</span>}
        </button>

        <button
          type="button"
          title={isCompact ? 'Help' : undefined}
          onClick={() => {
            onNavigate('help');
            onCloseMobile();
          }}
          className={`w-full flex items-center ${
            isCompact ? 'justify-center' : 'gap-2.5 px-2'
          } h-8 rounded-md text-[13px] font-medium transition-colors duration-120 cursor-pointer whitespace-nowrap ${
            route === 'help'
              ? 'bg-[#141414] text-white'
              : 'text-[#A1A1A1] hover:text-white hover:bg-[#0C0C0C]'
          }`}
        >
          <HelpCircle className="w-4 h-4 shrink-0" strokeWidth={1.6} />
          {!isCompact && <span>Help</span>}
        </button>

        {/* Profile Dropdown */}
        <div className="pt-1.5 mt-1.5 border-t border-[#141414]">
          <DropdownMenu
            align="left"
            side="top"
            width="w-56"
            items={[
              {
                id: 'profile_email',
                label: userEmail,
                onSelect: () => onNavigate('settings'),
              },
              {
                id: 'profile_settings',
                label: 'Account settings',
                icon: 'sliders',
                separatorBefore: true,
                onSelect: () => onNavigate('settings'),
              },
              {
                id: 'profile_signout',
                label: 'Log out',
                icon: 'logout',
                danger: true,
                separatorBefore: true,
                onSelect: onSignOut,
              },
            ]}
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                title={isCompact ? userEmail : undefined}
                className={`w-full flex items-center ${
                  isCompact ? 'justify-center' : 'gap-2.5 px-2'
                } h-9 rounded-md hover:bg-[#141414] transition-colors cursor-pointer`}
              >
                <span className="w-6 h-6 rounded-full bg-[#181818] border border-[#2A2A2A] text-[11px] font-medium text-white flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                {!isCompact && (
                  <span className="min-w-0 flex-1 text-left">
                    <span className="block text-[12.5px] font-medium text-white truncate leading-tight">
                      {data.preferences.displayName || 'Account'}
                    </span>
                    <span className="block text-[11px] text-[#666666] truncate leading-tight">
                      {userEmail}
                    </span>
                  </span>
                )}
              </button>
            )}
          />
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 56 : 232 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="hidden lg:block shrink-0 h-full z-30 overflow-hidden"
      >
        {renderContent(collapsed)}
      </motion.aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/80" onClick={onCloseMobile} />
          <motion.aside
            initial={{ x: -248 }}
            animate={{ x: 0 }}
            exit={{ x: -248 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-[240px] h-full z-10"
          >
            {renderContent(false)}
          </motion.aside>
        </div>
      )}
    </>
  );
}

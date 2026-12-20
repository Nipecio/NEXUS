import React, { useEffect, useState } from 'react';
import { Check, Plus, Upload, X } from 'lucide-react';
import type {
  ApplicationItem,
  BookmarkItem,
  Collection,
  FileItem,
  FileKind,
  IconName,
  IndicatorTone,
  ProjectItem,
  ProjectLaunchUrl,
  ProjectStatus,
} from '../../types/nexus';
import { ICON_LIST, TONE_OPTIONS, WorkspaceIcon } from '../../lib/icons';
import { useWorkspace } from '../../lib/workspaceStore';
import { extractDomain, sanitizeExternalUrl } from '../../lib/supabase';
import { normalizeLaunchUrlKey } from '../../lib/projectLaunch';
import { normalizeAppUrlKey, searchCatalog, type CatalogApp } from '../../lib/appCatalog';
import {
  BrandLogo,
  searchPickableIcons,
} from '../ui/BrandLogo';
import { Button, Input, Modal, Textarea } from '../ui/Primitives';

/* ---------- Icon Picker (Simple Icons + Minimal) ---------- */

function IconPicker({
  value,
  brandSlug,
  onChange,
  onBrandSlugChange,
}: {
  value: IconName;
  brandSlug?: string;
  onChange: (next: IconName) => void;
  onBrandSlugChange: (next: string | undefined) => void;
}) {
  const [tab, setTab] = useState<'brands' | 'minimal'>('brands');
  const [search, setSearch] = useState('');
  const [visibleCount, setVisibleCount] = useState(140);
  const filteredBrands = React.useMemo(() => searchPickableIcons(search), [search]);

  useEffect(() => {
    setVisibleCount(140);
  }, [search]);

  const displayedBrands = search.trim()
    ? filteredBrands
    : filteredBrands.slice(0, visibleCount);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[12px] font-medium text-[#A1A1A1]">
          Icon{' '}
          {tab === 'brands' && (
            <span className="text-[#555555] font-normal tabular-nums">
              ({filteredBrands.length})
            </span>
          )}
        </label>
        <div className="flex items-center p-0.5 rounded-[5px] bg-[#080808] border border-[#1C1C1C]">
          <button
            type="button"
            onClick={() => setTab('brands')}
            className={`h-5.5 px-2 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer ${
              tab === 'brands' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
            }`}
          >
            Simple Icons
          </button>
          <button
            type="button"
            onClick={() => setTab('minimal')}
            className={`h-5.5 px-2 rounded-[3px] text-[11px] font-medium transition-colors cursor-pointer ${
              tab === 'minimal' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
            }`}
          >
            Minimal
          </button>
        </div>
      </div>

      {tab === 'brands' ? (
        <div className="space-y-1.5">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter 690+ icons (React, Rust, PDF, Arc, Cursor, Blender...)"
            className="w-full h-8 px-2.5 rounded-md bg-[#080808] text-[12px] text-white placeholder-[#555555] border border-[#1C1C1C] focus:border-white/50 focus:outline-none"
          />
          <div
            onScroll={(e) => {
              if (search.trim()) return;
              const el = e.currentTarget;
              if (el.scrollTop + el.clientHeight >= el.scrollHeight - 40) {
                setVisibleCount((prev) => Math.min(filteredBrands.length, prev + 160));
              }
            }}
            className="grid grid-cols-7 sm:grid-cols-10 gap-1 p-2 rounded-md bg-[#080808] border border-[#1C1C1C] max-h-[168px] overflow-y-auto"
          >
            {displayedBrands.map((entry) => {
              const active = brandSlug === entry.slug;
              return (
                <button
                  key={entry.slug}
                  type="button"
                  title={entry.title}
                  onClick={() => onBrandSlugChange(active ? undefined : entry.slug)}
                  className={`h-8 rounded-[5px] flex items-center justify-center transition-colors border cursor-pointer ${
                    active
                      ? 'bg-[#1A1A1A] border-white/70'
                      : 'border-transparent hover:bg-[#141414]'
                  }`}
                >
                  <BrandLogo slug={entry.slug} className="w-4 h-4" />
                </button>
              );
            })}
            {filteredBrands.length === 0 && (
              <p className="col-span-full text-center text-[11.5px] text-[#666666] py-4">
                No matching icons.
              </p>
            )}
            {!search.trim() && visibleCount < filteredBrands.length && (
              <button
                type="button"
                onClick={() => setVisibleCount(filteredBrands.length)}
                className="col-span-full py-1.5 text-[11px] text-[#888888] hover:text-white transition-colors cursor-pointer"
              >
                Show all {filteredBrands.length} icons
              </button>
            )}
          </div>
          {brandSlug && (
            <div className="flex items-center justify-between text-[11px] text-[#888888]">
              <span className="inline-flex items-center gap-1.5">
                <BrandLogo slug={brandSlug} className="w-3.5 h-3.5" />
                Selected: <span className="text-white">{brandSlug}</span>
              </span>
              <button
                type="button"
                onClick={() => onBrandSlugChange(undefined)}
                className="text-[#666666] hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-8 sm:grid-cols-11 gap-1 p-2 rounded-md bg-[#080808] border border-[#1C1C1C] max-h-[120px] overflow-y-auto">
          {ICON_LIST.map((entry) => {
            const active = !brandSlug && value === entry.name;
            return (
              <button
                key={entry.name}
                type="button"
                title={entry.label}
                onClick={() => {
                  onBrandSlugChange(undefined);
                  onChange(entry.name);
                }}
                className={`h-7 rounded-[4px] flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black'
                    : 'text-[#888888] hover:text-white hover:bg-[#141414]'
                }`}
              >
                <WorkspaceIcon name={entry.name} className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ---------- Collection Select ---------- */

function buildFlatCollectionOptions(collections: Collection[], excludeId?: string) {
  const result: { id: string; label: string; depth: number }[] = [];
  const childrenMap = new Map<string | null, Collection[]>();
  for (const c of collections) {
    const list = childrenMap.get(c.parentId) || [];
    list.push(c);
    childrenMap.set(c.parentId, list);
  }
  const visit = (parentId: string | null, depth: number) => {
    const items = (childrenMap.get(parentId) || []).sort((a, b) => a.order - b.order);
    for (const item of items) {
      if (item.id === excludeId) continue;
      result.push({ id: item.id, label: item.title, depth });
      visit(item.id, depth + 1);
    }
  };
  visit(null, 0);
  return result;
}

function CollectionSelect({
  label = 'Collection',
  value,
  onChange,
  excludeId,
  noneLabel = 'No collection',
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  excludeId?: string;
  noneLabel?: string;
}) {
  const { workspaceCollections } = useWorkspace();
  const options = buildFlatCollectionOptions(workspaceCollections, excludeId);
  return (
    <div>
      <label className="block text-[12px] font-medium text-[#A1A1A1] mb-1.5">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9.5 px-3 rounded-md bg-[#080808] text-[13px] text-white border border-[#1C1C1C] hover:border-[#2C2C2C] focus:border-white/60 focus:outline-none cursor-pointer"
      >
        <option value="">{noneLabel}</option>
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {'\u00A0'.repeat(opt.depth * 3)}
            {opt.depth > 0 ? '└ ' : ''}
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ---------- Application Modal ---------- */

export function ApplicationModal({
  open,
  onClose,
  editing,
  defaultCollectionId,
}: {
  open: boolean;
  onClose: () => void;
  editing?: ApplicationItem | null;
  defaultCollectionId?: string | null;
}) {
  const {
    workspaceApplications,
    createApplication,
    updateApplication,
    addCatalogApps,
    pushToast,
  } = useWorkspace();

  const [mode, setMode] = useState<'popular' | 'custom'>('popular');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<IconName>('globe');
  const [brandSlug, setBrandSlug] = useState<string | undefined>(undefined);
  const [collectionId, setCollectionId] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setQuickQuery('');
    if (editing) {
      setMode('custom');
      setName(editing.name);
      setUrl(editing.url);
      setDescription(editing.description || '');
      setIcon(editing.icon);
      setBrandSlug(editing.brandSlug);
      setCollectionId(editing.collectionIds[0] || '');
      setFavorite(editing.favorite);
    } else {
      setMode('popular');
      setName('');
      setUrl('');
      setDescription('');
      setIcon('globe');
      setBrandSlug(undefined);
      setCollectionId(defaultCollectionId || '');
      setFavorite(false);
    }
  }, [open, editing, defaultCollectionId]);

  const existingUrlKeys = React.useMemo(
    () => new Set(workspaceApplications.map((a) => normalizeAppUrlKey(a.url))),
    [workspaceApplications]
  );

  const filteredCatalog = React.useMemo(
    () => searchCatalog(quickQuery, 'All'),
    [quickQuery]
  );

  const handleQuickAdd = (item: CatalogApp) => {
    if (existingUrlKeys.has(normalizeAppUrlKey(item.url))) {
      pushToast('Already added', `${item.name} is already in your workspace.`);
      return;
    }
    if (collectionId) {
      createApplication({
        name: item.name,
        url: item.url,
        description: item.description,
        icon: item.icon,
        brandSlug: item.slug,
        favorite,
        collectionIds: [collectionId],
      });
    } else {
      addCatalogApps([item], favorite);
    }
    pushToast('Application added', item.name);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter an application name.');
      return;
    }
    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) {
      setError('Enter a valid http:// or https:// URL.');
      return;
    }

    if (editing) {
      const nextCollectionIds = collectionId
        ? Array.from(new Set([collectionId, ...editing.collectionIds.slice(1)]))
        : editing.collectionIds.slice(1);
      updateApplication(editing.id, {
        name: name.trim(),
        url: safeUrl,
        description: description.trim() || undefined,
        icon,
        brandSlug,
        favorite,
        collectionIds: collectionId ? nextCollectionIds : [],
      });
      pushToast('Application updated', name.trim());
    } else {
      createApplication({
        name: name.trim(),
        url: safeUrl,
        description: description.trim() || undefined,
        icon,
        brandSlug,
        favorite,
        collectionIds: collectionId ? [collectionId] : [],
      });
      pushToast('Application added', name.trim());
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit application' : 'Add application'}
      description={
        editing
          ? 'Update shortcut details for your workspace.'
          : 'Browse popular apps below or add a custom URL.'
      }
      maxWidth="max-w-[540px]"
    >
      {!editing && (
        <div className="flex items-center p-0.5 rounded-md bg-[#080808] border border-[#1C1C1C] mb-4">
          <button
            type="button"
            onClick={() => setMode('popular')}
            className={`flex-1 h-7.5 rounded-[4px] text-[12.5px] font-medium transition-colors cursor-pointer ${
              mode === 'popular' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
            }`}
          >
            Popular apps
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`flex-1 h-7.5 rounded-[4px] text-[12.5px] font-medium transition-colors cursor-pointer ${
              mode === 'custom' ? 'bg-white text-black' : 'text-[#888888] hover:text-white'
            }`}
          >
            Custom URL
          </button>
        </div>
      )}

      {!editing && mode === 'popular' ? (
        <div className="space-y-3">
          <Input
            placeholder="Search apps (Figma, GitHub, Claude, Slack, Spotify...)"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            autoFocus
          />

          <div className="rounded-md bg-[#080808] border border-[#1C1C1C] max-h-[340px] overflow-y-auto p-1.5">
            {filteredCatalog.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <p className="text-[13px] text-[#888888]">
                  No popular apps match &ldquo;{quickQuery}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setName(quickQuery.trim());
                    setMode('custom');
                  }}
                  className="mt-2.5 text-[12.5px] font-medium text-white underline underline-offset-4 cursor-pointer"
                >
                  Add &ldquo;{quickQuery.trim()}&rdquo; as a custom URL
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {filteredCatalog.map((item) => {
                  const isAdded = existingUrlKeys.has(normalizeAppUrlKey(item.url));
                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => handleQuickAdd(item)}
                      disabled={isAdded}
                      className={`group flex items-center justify-between gap-2.5 px-2.5 h-11 rounded-[5px] text-left transition-colors ${
                        isAdded
                          ? 'opacity-55 cursor-default bg-transparent'
                          : 'hover:bg-[#141414] cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-[5px] bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0">
                          <BrandLogo
                            slug={item.slug}
                            url={item.url}
                            name={item.name}
                            fallbackIcon={item.icon}
                            className="w-4 h-4"
                          />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-medium text-white truncate leading-tight">
                            {item.name}
                          </span>
                          <span className="block text-[11px] text-[#666666] truncate leading-tight mt-0.5">
                            {item.category}
                          </span>
                        </span>
                      </span>
                      <span className="shrink-0 text-[11.5px] pr-0.5">
                        {isAdded ? (
                          <Check className="w-3.5 h-3.5 text-[#8BC99B]" />
                        ) : (
                          <span className="text-[#666666] group-hover:text-white transition-colors">
                            Add
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#1C1C1C]">
            <span className="text-[12px] text-[#666666] tabular-nums">
              {filteredCatalog.length} {filteredCatalog.length === 1 ? 'app' : 'apps'} available
            </span>
            <Button type="button" variant="secondary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Name"
            placeholder="Linear, Figma, GitHub..."
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            autoFocus
          />
          <Input
            label="URL"
            placeholder="https://linear.app"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
          />
          <Input
            label="Description (optional)"
            placeholder="Short label or note"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <IconPicker
            value={icon}
            brandSlug={brandSlug}
            onChange={setIcon}
            onBrandSlugChange={setBrandSlug}
          />
          <CollectionSelect value={collectionId} onChange={setCollectionId} />

          <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              checked={favorite}
              onChange={(e) => setFavorite(e.target.checked)}
              className="sr-only"
            />
            <span
              className={`w-3.5 h-3.5 rounded-[3px] border flex items-center justify-center transition-colors ${
                favorite ? 'bg-white border-white text-black' : 'bg-[#080808] border-[#2B2B2B]'
              }`}
            >
              {favorite && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
            </span>
            <span className="text-[12.5px] text-[#A1A1A1]">Pin to Favorites on Home</span>
          </label>

          {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editing ? 'Save changes' : 'Add application'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

/* ---------- Collection Modal ---------- */

export function CollectionModal({
  open,
  onClose,
  editing,
  defaultParentId = null,
}: {
  open: boolean;
  onClose: () => void;
  editing?: Collection | null;
  defaultParentId?: string | null;
}) {
  const { createCollection, updateCollection, pushToast } = useWorkspace();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [icon, setIcon] = useState<IconName>('folder');
  const [brandSlug, setBrandSlug] = useState<string | undefined>(undefined);
  const [tone, setTone] = useState<IndicatorTone>('default');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description || '');
      setParentId(editing.parentId || '');
      setIcon(editing.icon);
      setBrandSlug(editing.brandSlug);
      setTone(editing.tone);
    } else {
      setTitle('');
      setDescription('');
      setParentId(defaultParentId || '');
      setIcon('folder');
      setBrandSlug(undefined);
      setTone('default');
    }
  }, [open, editing, defaultParentId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a collection title.');
      return;
    }
    if (editing) {
      updateCollection(editing.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        parentId: parentId || null,
        icon,
        brandSlug,
        tone,
      });
      pushToast('Collection updated', title.trim());
    } else {
      createCollection({
        title: title.trim(),
        description: description.trim() || undefined,
        parentId: parentId || null,
        icon,
        brandSlug,
        tone,
      });
      pushToast('Collection created', title.trim());
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit collection' : 'New collection'}
      description="Organize apps, projects, bookmarks, files, and nested collections."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          placeholder="Engineering, Reading, Design..."
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />
        <Input
          label="Description (optional)"
          placeholder="What belongs in this collection"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <CollectionSelect
          label="Parent collection"
          value={parentId}
          onChange={setParentId}
          excludeId={editing?.id}
          noneLabel="Top level (no parent)"
        />
        <IconPicker
          value={icon}
          brandSlug={brandSlug}
          onChange={setIcon}
          onBrandSlugChange={setBrandSlug}
        />

        <div>
          <label className="block text-[12px] font-medium text-[#A1A1A1] mb-1.5">
            Indicator accent
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {TONE_OPTIONS.map((opt) => {
              const active = tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTone(opt.id)}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border text-[12px] transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#141414] border-white/40 text-white'
                      : 'bg-[#080808] border-[#1C1C1C] text-[#A1A1A1] hover:text-white'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${opt.dotClass}`} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {editing ? 'Save changes' : 'Create collection'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Project Modal ---------- */

const PROJECT_STATUSES: ProjectStatus[] = ['Active', 'Planning', 'Paused', 'Done'];

export function ProjectModal({
  open,
  onClose,
  editing,
  defaultCollectionId,
}: {
  open: boolean;
  onClose: () => void;
  editing?: ProjectItem | null;
  defaultCollectionId?: string | null;
}) {
  const { workspaceApplications, createProject, updateProject, pushToast } = useWorkspace();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('Active');
  const [icon, setIcon] = useState<IconName>('briefcase');
  const [brandSlug, setBrandSlug] = useState<string | undefined>(undefined);
  const [collectionId, setCollectionId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [url, setUrl] = useState('');
  const [launchUrls, setLaunchUrls] = useState<ProjectLaunchUrl[]>([]);
  const [siteUrlDraft, setSiteUrlDraft] = useState('');
  const [siteTitleDraft, setSiteTitleDraft] = useState('');
  const [siteError, setSiteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSiteError(null);
    setSiteUrlDraft('');
    setSiteTitleDraft('');
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description || '');
      setStatus(editing.status);
      setIcon(editing.icon);
      setBrandSlug(editing.brandSlug);
      setCollectionId(editing.collectionId || '');
      setDueDate(editing.dueDate || '');
      setUrl(editing.url || '');
      setLaunchUrls(editing.urls ? [...editing.urls] : []);
    } else {
      setTitle('');
      setDescription('');
      setStatus('Active');
      setIcon('briefcase');
      setBrandSlug(undefined);
      setCollectionId(defaultCollectionId || '');
      setDueDate('');
      setUrl('');
      setLaunchUrls([]);
    }
  }, [open, editing, defaultCollectionId]);

  const handleAddLaunchUrl = () => {
    const safe = sanitizeExternalUrl(siteUrlDraft);
    if (!safe) {
      setSiteError('Enter a valid URL (e.g. github.com or https://figma.com).');
      return;
    }
    const key = normalizeLaunchUrlKey(safe);
    if (launchUrls.some((item) => normalizeLaunchUrlKey(item.url) === key)) {
      setSiteError('That website is already in this project.');
      return;
    }
    const nextTitle = siteTitleDraft.trim() || extractDomain(safe);
    setLaunchUrls((prev) => [
      ...prev,
      {
        id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: nextTitle,
        url: safe,
      },
    ]);
    setSiteUrlDraft('');
    setSiteTitleDraft('');
    setSiteError(null);
  };

  const quickAddApps = React.useMemo(() => {
    const existingKeys = new Set(launchUrls.map((u) => normalizeLaunchUrlKey(u.url)));
    if (url.trim()) existingKeys.add(normalizeLaunchUrlKey(url));
    return workspaceApplications
      .filter((app) => !existingKeys.has(normalizeLaunchUrlKey(app.url)))
      .slice(0, 8);
  }, [workspaceApplications, launchUrls, url]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a project title.');
      return;
    }
    let safeUrl: string | undefined;
    if (url.trim()) {
      const parsed = sanitizeExternalUrl(url);
      if (!parsed) {
        setError('Enter a valid http:// or https:// URL.');
        return;
      }
      safeUrl = parsed;
    }

    // If user typed a valid site URL in the inline row without clicking Add, include it cleanly
    let finalLaunchUrls = [...launchUrls];
    if (siteUrlDraft.trim()) {
      const parsedDraft = sanitizeExternalUrl(siteUrlDraft);
      if (parsedDraft) {
        const key = normalizeLaunchUrlKey(parsedDraft);
        if (!finalLaunchUrls.some((item) => normalizeLaunchUrlKey(item.url) === key)) {
          finalLaunchUrls.push({
            id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            title: siteTitleDraft.trim() || extractDomain(parsedDraft),
            url: parsedDraft,
          });
        }
      }
    }

    if (editing) {
      updateProject(editing.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        icon,
        brandSlug,
        collectionId: collectionId || null,
        dueDate: dueDate || undefined,
        url: safeUrl,
        urls: finalLaunchUrls.length > 0 ? finalLaunchUrls : undefined,
      });
      pushToast('Project updated', title.trim());
    } else {
      createProject({
        title: title.trim(),
        description: description.trim() || undefined,
        status,
        icon,
        brandSlug,
        collectionId: collectionId || null,
        dueDate: dueDate || undefined,
        url: safeUrl,
        urls: finalLaunchUrls.length > 0 ? finalLaunchUrls : undefined,
      });
      pushToast('Project created', title.trim());
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit project' : 'New project'}
      description="Track an initiative and group its websites for one-click launching."
      maxWidth="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          placeholder="Q1 redesign, Documentation overhaul..."
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />
        <Textarea
          label="Description (optional)"
          rows={2}
          placeholder="Scope, goals, or next milestone"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#A1A1A1] mb-1.5">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className="w-full h-9.5 px-3 rounded-md bg-[#080808] text-[13px] text-white border border-[#1C1C1C] focus:border-white/60 focus:outline-none cursor-pointer"
            >
              {PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <Input
            label="Target date (optional)"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
        <Input
          label="Primary link (optional)"
          placeholder="https://github.com/..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />

        {/* Launch Websites Manager */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <label className="text-[12px] font-medium text-[#A1A1A1]">
              Launch websites{' '}
              <span className="text-[#666666] font-normal tabular-nums">
                ({launchUrls.length})
              </span>
            </label>
            <span className="text-[11px] text-[#666666]">Opens together in Project Launcher</span>
          </div>

          {launchUrls.length > 0 && (
            <div className="rounded-md border border-[#1C1C1C] bg-[#080808] divide-y divide-[#141414] max-h-36 overflow-y-auto">
              {launchUrls.map((site) => (
                <div
                  key={site.id}
                  className="flex items-center gap-2 px-2.5 h-8.5 text-[12.5px]"
                >
                  <BrandLogo
                    slug={site.brandSlug}
                    url={site.url}
                    name={site.title}
                    fallbackIcon="globe"
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  <span className="text-white truncate">{site.title}</span>
                  <span className="text-[11px] text-[#666666] truncate ml-auto">
                    {extractDomain(site.url)}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${site.title}`}
                    onClick={() =>
                      setLaunchUrls((prev) => prev.filter((item) => item.id !== site.id))
                    }
                    className="w-5 h-5 rounded flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#1C1C1C] transition-colors shrink-0 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="https://figma.com/..."
              value={siteUrlDraft}
              onChange={(e) => {
                setSiteUrlDraft(e.target.value);
                if (siteError) setSiteError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLaunchUrl();
                }
              }}
              className="flex-1 h-8.5 px-2.5 rounded-md bg-[#080808] text-[12.5px] text-white placeholder-[#555555] border border-[#1C1C1C] focus:border-white/50 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Label (optional)"
              value={siteTitleDraft}
              onChange={(e) => setSiteTitleDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLaunchUrl();
                }
              }}
              className="sm:w-36 h-8.5 px-2.5 rounded-md bg-[#080808] text-[12.5px] text-white placeholder-[#555555] border border-[#1C1C1C] focus:border-white/50 focus:outline-none"
            />
            <Button type="button" variant="secondary" size="sm" onClick={handleAddLaunchUrl}>
              <Plus className="w-3.5 h-3.5" />
              Add
            </Button>
          </div>
          {siteError && <p className="text-[11.5px] text-[#E57373]">{siteError}</p>}

          {quickAddApps.length > 0 && (
            <div className="pt-1">
              <div className="text-[11px] text-[#666666] mb-1.5">Quick add from your apps</div>
              <div className="flex flex-wrap gap-1.5">
                {quickAddApps.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() =>
                      setLaunchUrls((prev) => [
                        ...prev,
                        {
                          id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                          title: app.name,
                          url: app.url,
                          brandSlug: app.brandSlug,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-[#080808] border border-[#1C1C1C] hover:border-[#333333] hover:bg-[#141414] text-[11.5px] text-[#A1A1A1] hover:text-white transition-colors cursor-pointer"
                  >
                    <BrandLogo
                      slug={app.brandSlug}
                      url={app.url}
                      name={app.name}
                      fallbackIcon={app.icon}
                      className="w-3 h-3 shrink-0"
                    />
                    <span className="truncate max-w-[110px]">{app.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <CollectionSelect value={collectionId} onChange={setCollectionId} />
        <IconPicker
          value={icon}
          brandSlug={brandSlug}
          onChange={setIcon}
          onBrandSlugChange={setBrandSlug}
        />

        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {editing ? 'Save changes' : 'Create project'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Quick Add Site Modal (Project Launcher) ---------- */

export function QuickAddSiteModal({
  project,
  onClose,
}: {
  project: ProjectItem | null;
  onClose: () => void;
}) {
  const { workspaceApplications, workspaceBookmarks, updateProject, pushToast } = useWorkspace();
  const [siteUrl, setSiteUrl] = useState('');
  const [siteTitle, setSiteTitle] = useState('');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    setSiteUrl('');
    setSiteTitle('');
    setFilter('');
    setError(null);
  }, [project]);

  const existingKeys = React.useMemo(() => {
    const keys = new Set<string>();
    if (!project) return keys;
    if (project.url) keys.add(normalizeLaunchUrlKey(project.url));
    for (const u of project.urls || []) keys.add(normalizeLaunchUrlKey(u.url));
    return keys;
  }, [project]);

  const suggestions = React.useMemo(() => {
    if (!project) return [];
    const q = filter.trim().toLowerCase();
    const list: { id: string; title: string; url: string; brandSlug?: string; fallback: IconName }[] = [];
    for (const app of workspaceApplications) {
      if (existingKeys.has(normalizeLaunchUrlKey(app.url))) continue;
      if (q && !app.name.toLowerCase().includes(q) && !app.url.toLowerCase().includes(q)) continue;
      list.push({ id: `a_${app.id}`, title: app.name, url: app.url, brandSlug: app.brandSlug, fallback: app.icon });
    }
    for (const bm of workspaceBookmarks) {
      if (existingKeys.has(normalizeLaunchUrlKey(bm.url))) continue;
      if (q && !bm.title.toLowerCase().includes(q) && !bm.url.toLowerCase().includes(q)) continue;
      list.push({ id: `b_${bm.id}`, title: bm.title, url: bm.url, fallback: 'bookmark' });
    }
    return list.slice(0, 40);
  }, [project, workspaceApplications, workspaceBookmarks, existingKeys, filter]);

  const addSite = (title: string, rawUrl: string, brandSlug?: string) => {
    if (!project) return;
    const safe = sanitizeExternalUrl(rawUrl);
    if (!safe) {
      setError('Enter a valid URL (e.g. github.com or https://figma.com).');
      return;
    }
    const key = normalizeLaunchUrlKey(safe);
    if ((project.urls || []).some((item) => normalizeLaunchUrlKey(item.url) === key)) {
      setError('That website is already in this project.');
      return;
    }
    const nextEntry: ProjectLaunchUrl = {
      id: `site_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim() || extractDomain(safe),
      url: safe,
      brandSlug,
    };
    updateProject(project.id, { urls: [...(project.urls || []), nextEntry] });
    pushToast('Website added', `${nextEntry.title} added to ${project.title}`, 'success');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addSite(siteTitle, siteUrl);
  };

  return (
    <Modal
      open={Boolean(project)}
      onClose={onClose}
      title={project ? `Add website to ${project.title}` : 'Add website'}
      description="Paste any URL or pick from your saved apps and bookmarks."
      maxWidth="max-w-[460px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Website URL"
          placeholder="https://linear.app/..."
          value={siteUrl}
          onChange={(e) => {
            setSiteUrl(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />
        <Input
          label="Title (optional)"
          placeholder="Defaults to domain name"
          value={siteTitle}
          onChange={(e) => setSiteTitle(e.target.value)}
        />
        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="sm">
            <Plus className="w-3.5 h-3.5" />
            Add website
          </Button>
        </div>

        {(workspaceApplications.length > 0 || workspaceBookmarks.length > 0) && (
          <div className="pt-3 border-t border-[#1C1C1C] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-[#888888]">
                Or pick from your workspace
              </span>
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter..."
                className="w-36 h-7 px-2 rounded bg-[#080808] border border-[#1C1C1C] text-[12px] text-white placeholder-[#555555] focus:border-white/50 focus:outline-none"
              />
            </div>
            <div className="max-h-48 overflow-y-auto rounded-md border border-[#1C1C1C] bg-[#080808] divide-y divide-[#141414]">
              {suggestions.length === 0 ? (
                <div className="py-6 text-center text-[12px] text-[#666666]">
                  No matching websites left to add.
                </div>
              ) : (
                suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addSite(item.title, item.url, item.brandSlug)}
                    className="w-full flex items-center gap-2.5 px-2.5 h-9 text-left hover:bg-[#141414] transition-colors cursor-pointer"
                  >
                    <BrandLogo
                      slug={item.brandSlug}
                      url={item.url}
                      name={item.title}
                      fallbackIcon={item.fallback}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                    <span className="text-[12.5px] text-white truncate">{item.title}</span>
                    <span className="text-[11px] text-[#666666] truncate ml-auto">
                      {extractDomain(item.url)}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ---------- Bookmark Modal ---------- */

export function BookmarkModal({
  open,
  onClose,
  editing,
  defaultCollectionId,
}: {
  open: boolean;
  onClose: () => void;
  editing?: BookmarkItem | null;
  defaultCollectionId?: string | null;
}) {
  const { createBookmark, updateBookmark, pushToast } = useWorkspace();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setTitle(editing.title);
      setUrl(editing.url);
      setNote(editing.note || '');
      setCollectionId(editing.collectionId || '');
    } else {
      setTitle('');
      setUrl('');
      setNote('');
      setCollectionId(defaultCollectionId || '');
    }
  }, [open, editing, defaultCollectionId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Enter a bookmark title.');
      return;
    }
    const safeUrl = sanitizeExternalUrl(url);
    if (!safeUrl) {
      setError('Enter a valid http:// or https:// URL.');
      return;
    }
    if (editing) {
      updateBookmark(editing.id, {
        title: title.trim(),
        url: safeUrl,
        note: note.trim() || undefined,
        collectionId: collectionId || null,
      });
      pushToast('Bookmark updated', title.trim());
    } else {
      createBookmark({
        title: title.trim(),
        url: safeUrl,
        note: note.trim() || undefined,
        collectionId: collectionId || null,
      });
      pushToast('Bookmark saved', title.trim());
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit bookmark' : 'Add bookmark'}
      description="Save a web link with an optional note."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Title"
          placeholder="Article, documentation, reference..."
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />
        <Input
          label="URL"
          placeholder="https://example.com"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
        />
        <Textarea
          label="Note (optional)"
          rows={2}
          placeholder="Context for why you saved this"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <CollectionSelect value={collectionId} onChange={setCollectionId} />

        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {editing ? 'Save changes' : 'Save bookmark'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- File / Note Modal ---------- */

export function FileModal({
  open,
  onClose,
  editing,
  defaultCollectionId,
}: {
  open: boolean;
  onClose: () => void;
  editing?: FileItem | null;
  defaultCollectionId?: string | null;
}) {
  const { createFile, updateFile, pushToast } = useWorkspace();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<FileKind>('note');
  const [content, setContent] = useState('');
  const [url, setUrl] = useState('');
  const [mimeType, setMimeType] = useState<string | undefined>(undefined);
  const [sizeBytes, setSizeBytes] = useState<number | undefined>(undefined);
  const [collectionId, setCollectionId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setName(editing.name);
      setKind(editing.kind);
      setContent(editing.content || '');
      setUrl(editing.url || '');
      setMimeType(editing.mimeType);
      setSizeBytes(editing.sizeBytes);
      setCollectionId(editing.collectionId || '');
    } else {
      setName('');
      setKind('note');
      setContent('');
      setUrl('');
      setMimeType(undefined);
      setSizeBytes(undefined);
      setCollectionId(defaultCollectionId || '');
    }
  }, [open, editing, defaultCollectionId]);

  const handleLocalFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setName(picked.name);
    setMimeType(picked.type || 'application/octet-stream');
    setSizeBytes(picked.size);
    if (picked.type.startsWith('text/') || /\.(md|txt|json|csv)$/i.test(picked.name)) {
      if (picked.size < 200_000) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setContent(reader.result);
          }
        };
        reader.readAsText(picked);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a file name.');
      return;
    }
    let safeUrl: string | undefined;
    if (kind === 'link') {
      const parsed = sanitizeExternalUrl(url);
      if (!parsed) {
        setError('Enter a valid http:// or https:// URL.');
        return;
      }
      safeUrl = parsed;
    }
    if (editing) {
      updateFile(editing.id, {
        name: name.trim(),
        kind,
        content: kind !== 'link' ? content : undefined,
        url: safeUrl,
        mimeType,
        sizeBytes: kind === 'note' ? new Blob([content]).size : sizeBytes,
        collectionId: collectionId || null,
      });
      pushToast('File updated', name.trim());
    } else {
      createFile({
        name: name.trim(),
        kind,
        content: kind !== 'link' ? content : undefined,
        url: safeUrl,
        mimeType: mimeType || (kind === 'note' ? 'text/plain' : undefined),
        sizeBytes: kind === 'note' ? new Blob([content]).size : sizeBytes,
        collectionId: collectionId || null,
      });
      pushToast('File added', name.trim());
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit file' : 'Add file'}
      description="Create a workspace note, link a remote file, or register a local file."
      maxWidth="max-w-[520px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-1 p-1 rounded-md bg-[#080808] border border-[#1C1C1C]">
          {(
            [
              { id: 'note', label: 'Note' },
              { id: 'link', label: 'File link' },
              { id: 'local', label: 'Local file' },
            ] as { id: FileKind; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKind(tab.id)}
              className={`flex-1 h-7 rounded-[4px] text-[12px] font-medium transition-colors cursor-pointer ${
                kind === tab.id ? 'bg-white text-black' : 'text-[#A1A1A1] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {kind === 'local' && (
          <label className="flex items-center justify-center gap-2 h-16 rounded-md border border-dashed border-[#2A2A2A] bg-[#080808] text-[12.5px] text-[#A1A1A1] hover:text-white hover:border-[#444444] transition-colors cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{name ? `Selected: ${name}` : 'Choose a file from your device'}</span>
            <input type="file" onChange={handleLocalFilePick} className="sr-only" />
          </label>
        )}

        <Input
          label="Name"
          placeholder={kind === 'note' ? 'Meeting notes.md' : 'Architecture brief.pdf'}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />

        {kind === 'link' ? (
          <Input
            label="URL"
            placeholder="https://drive.google.com/..."
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
          />
        ) : (
          <Textarea
            label={kind === 'note' ? 'Content' : 'Notes or preview text (optional)'}
            rows={5}
            placeholder="Write plain text or Markdown..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="font-mono text-[12.5px]"
          />
        )}

        <CollectionSelect value={collectionId} onChange={setCollectionId} />

        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {editing ? 'Save changes' : 'Add file'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Workspace Modal ---------- */

export function WorkspaceModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { createWorkspace, pushToast } = useWorkspace();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<IconName>('layers');
  const [brandSlug, setBrandSlug] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setIcon('layers');
    setBrandSlug(undefined);
    setError(null);
  }, [open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a workspace name.');
      return;
    }
    createWorkspace(name.trim(), icon, brandSlug);
    pushToast('Workspace created', name.trim());
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New workspace"
      description="Create a separate workspace with its own apps, collections, and library."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Workspace name"
          placeholder="Studio, Research, Personal..."
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError(null);
          }}
          autoFocus
        />
        <IconPicker
          value={icon}
          brandSlug={brandSlug}
          onChange={setIcon}
          onBrandSlugChange={setBrandSlug}
        />
        {error && <p className="text-[12px] text-[#E57373]">{error}</p>}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Create workspace
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Add to Collection Picker ---------- */

export function AddToCollectionModal({
  open,
  onClose,
  title,
  selectedIds,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  selectedIds: string[];
  onSelect: (collectionId: string) => void;
}) {
  const { workspaceCollections } = useWorkspace();
  const options = buildFlatCollectionOptions(workspaceCollections);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Assign to collection"
      description={title}
      maxWidth="max-w-[380px]"
    >
      {options.length === 0 ? (
        <p className="text-[13px] text-[#888888] py-4 text-center">
          No collections yet. Create a collection first.
        </p>
      ) : (
        <div className="space-y-0.5 max-h-[280px] overflow-y-auto">
          {options.map((opt) => {
            const active = selectedIds.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelect(opt.id)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 h-8.5 rounded-md text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#141414] text-white'
                    : 'text-[#A1A1A1] hover:text-white hover:bg-[#101010]'
                }`}
                style={{ paddingLeft: `${10 + opt.depth * 14}px` }}
              >
                <span className="truncate">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-white shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex justify-end pt-3 mt-3 border-t border-[#1C1C1C]">
        <Button variant="secondary" size="sm" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}

/* ---------- Confirm Delete Modal ---------- */

export function ConfirmModal({
  open,
  onClose,
  title,
  description,
  confirmLabel = 'Delete',
  requireText,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  requireText?: string;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (open) setTyped('');
  }, [open]);

  const matches = !requireText || typed.trim() === requireText;

  const handleConfirm = () => {
    if (!matches) return;
    onConfirm();
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-[420px]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleConfirm();
        }}
      >
        <p className="text-[13px] text-[#A1A1A1] leading-relaxed">{description}</p>
        {requireText && (
          <div className="mt-4 space-y-1.5">
            <label className="block text-[12px] text-[#888888]">
              Type <span className="font-mono text-white">{requireText}</span> to confirm
            </label>
            <input
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={requireText}
              autoFocus
              autoComplete="off"
              className="w-full h-9 px-3 rounded-md bg-[#080808] text-[13px] text-white placeholder-[#555555] border border-[#1C1C1C] focus:border-white/60 focus:outline-none"
            />
          </div>
        )}
        <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-[#1C1C1C]">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" disabled={!matches}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

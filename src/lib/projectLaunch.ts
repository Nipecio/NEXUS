import type {
  ApplicationItem,
  BookmarkItem,
  FileItem,
  ProjectItem,
} from '../types/nexus';
import { sanitizeExternalUrl } from './supabase';

export interface ProjectLaunchSite {
  id: string;
  title: string;
  url: string;
  source: 'project' | 'primary' | 'application' | 'bookmark' | 'file';
  brandSlug?: string;
}

export function normalizeLaunchUrlKey(raw: string): string {
  const safe = sanitizeExternalUrl(raw);
  if (!safe) return raw.trim().toLowerCase();
  try {
    const u = new URL(safe);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}${u.search}`;
  } catch {
    return safe.toLowerCase();
  }
}

/**
 * Collects every launchable website associated with a project, deduplicated by URL:
 * 1. Explicit project.urls entries
 * 2. Primary project.url (if present)
 * 3. Apps, bookmarks, and link files inside project.collectionId (if linked)
 */
export function getProjectLaunchSites(
  project: ProjectItem,
  workspaceApplications: ApplicationItem[],
  workspaceBookmarks: BookmarkItem[],
  workspaceFiles: FileItem[]
): ProjectLaunchSite[] {
  const seen = new Set<string>();
  const sites: ProjectLaunchSite[] = [];

  const pushSite = (site: ProjectLaunchSite) => {
    const safe = sanitizeExternalUrl(site.url);
    if (!safe) return;
    const key = normalizeLaunchUrlKey(safe);
    if (seen.has(key)) return;
    seen.add(key);
    sites.push({ ...site, url: safe });
  };

  // 1. Explicit launch websites stored on the project
  if (Array.isArray(project.urls)) {
    for (const entry of project.urls) {
      if (!entry.url?.trim()) continue;
      pushSite({
        id: entry.id,
        title: entry.title?.trim() || entry.url,
        url: entry.url,
        source: 'project',
        brandSlug: entry.brandSlug,
      });
    }
  }

  // 2. Primary project link
  if (project.url?.trim()) {
    pushSite({
      id: `primary_${project.id}`,
      title: project.title,
      url: project.url,
      source: 'primary',
      brandSlug: project.brandSlug,
    });
  }

  // 3. Websites from linked collection
  if (project.collectionId) {
    const colId = project.collectionId;

    for (const app of workspaceApplications) {
      if (app.collectionIds.includes(colId) && app.url?.trim()) {
        pushSite({
          id: `app_${app.id}`,
          title: app.name,
          url: app.url,
          source: 'application',
          brandSlug: app.brandSlug,
        });
      }
    }

    for (const bm of workspaceBookmarks) {
      if (bm.collectionId === colId && bm.url?.trim()) {
        pushSite({
          id: `bm_${bm.id}`,
          title: bm.title,
          url: bm.url,
          source: 'bookmark',
        });
      }
    }

    for (const file of workspaceFiles) {
      if (file.collectionId === colId && file.kind === 'link' && file.url?.trim()) {
        pushSite({
          id: `file_${file.id}`,
          title: file.name,
          url: file.url,
          source: 'file',
        });
      }
    }
  }

  return sites;
}

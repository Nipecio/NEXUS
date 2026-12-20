import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthConfigState } from '../types/nexus';

const REMEMBER_ME_KEY = 'nexus_auth_remember_me';

let cachedConfig: AuthConfigState | null = null;
let cachedClient: SupabaseClient | null = null;
let configPromise: Promise<AuthConfigState> | null = null;

export function getRememberMePreference(): boolean {
  try {
    const val = window.localStorage.getItem(REMEMBER_ME_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember: boolean) {
  try {
    window.localStorage.setItem(REMEMBER_ME_KEY, String(remember));
  } catch {
    // ignore storage quota errors
  }
}

const adaptiveStorage = {
  getItem: (key: string): string | null => {
    try {
      return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string): void => {
    try {
      const remember = getRememberMePreference();
      if (remember) {
        window.sessionStorage.removeItem(key);
        window.localStorage.setItem(key, value);
      } else {
        window.localStorage.removeItem(key);
        window.sessionStorage.setItem(key, value);
      }
    } catch {
      // ignore storage errors
    }
  },
  removeItem: (key: string): void => {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
  },
};

export async function fetchAuthConfig(): Promise<AuthConfigState> {
  if (cachedConfig && cachedConfig.status === 'ready') {
    return cachedConfig;
  }
  if (configPromise) {
    return configPromise;
  }

  configPromise = (async () => {
    try {
      const res = await fetch('/api/auth/config', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        const next: AuthConfigState = {
          status: 'error',
          reason: 'network_error',
          message: 'Unable to load authentication configuration from server.',
        };
        cachedConfig = next;
        return next;
      }
      const data = (await res.json()) as {
        configured?: boolean;
        url?: string;
        anonKey?: string;
        reason?: 'missing_env' | 'invalid_url' | 'service_role_detected';
        message?: string;
        missing?: string[];
      };

      if (data.configured && data.url && data.anonKey) {
        const next: AuthConfigState = {
          status: 'ready',
          url: data.url,
          anonKey: data.anonKey,
        };
        cachedConfig = next;
        return next;
      }

      const next: AuthConfigState = {
        status: 'error',
        reason: data.reason || 'missing_env',
        message:
          data.message ||
          'Supabase authentication is not configured. Set SUPABASE_URL and SUPABASE_KEY in your environment.',
        missing: data.missing,
      };
      cachedConfig = next;
      return next;
    } catch {
      const next: AuthConfigState = {
        status: 'error',
        reason: 'network_error',
        message: 'Could not reach the server to verify Supabase configuration.',
      };
      cachedConfig = next;
      return next;
    } finally {
      configPromise = null;
    }
  })();

  return configPromise;
}

export async function getSupabaseClient(): Promise<SupabaseClient | null> {
  if (cachedClient) return cachedClient;
  const config = await fetchAuthConfig();
  if (config.status !== 'ready') return null;

  cachedClient = createClient(config.url, config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storage: adaptiveStorage,
    },
  });

  return cachedClient;
}

export function resetAuthConfigCache() {
  cachedConfig = null;
  cachedClient = null;
  configPromise = null;
}

export function getAuthCallbackUrl(): string {
  return `${window.location.origin}/auth/callback`;
}

export function getPasswordResetRedirectUrl(): string {
  return `${window.location.origin}/auth/reset-password`;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function getPasswordChecks(password: string) {
  return {
    length: password.length >= 8,
    letter: /[a-zA-Z]/.test(password),
    number: /\d/.test(password),
    valid: password.length >= 8 && /[a-zA-Z]/.test(password) && /\d/.test(password),
  };
}

export function isEmailNotConfirmedError(message: string): boolean {
  const lower = message.toLowerCase();
  return lower.includes('email not confirmed') || lower.includes('not verified') || lower.includes('email_not_confirmed');
}

export function formatAuthError(error: unknown): string {
  if (!error) return 'An unexpected authentication error occurred.';
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof (error as { message?: unknown }).message === 'string'
          ? String((error as { message: string }).message)
          : 'Authentication request failed.';

  const lower = raw.toLowerCase();
  if (lower.includes('invalid login credentials') || lower.includes('invalid_credentials')) {
    return 'Incorrect email or password. Check your details and try again.';
  }
  if (isEmailNotConfirmedError(raw)) {
    return 'Please verify your email address before signing in. Check your inbox or request a new link below.';
  }
  if (lower.includes('user already registered') || lower.includes('already exists')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Wait a moment and try again.';
  }
  if (lower.includes('expired') || lower.includes('invalid token') || lower.includes('otp_expired')) {
    return 'This verification or reset link has expired. Request a fresh email to continue.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password does not meet the minimum security requirement.';
  }
  if (lower.includes('same_password') || lower.includes('different from the old password')) {
    return 'Choose a new password that is different from your current one.';
  }
  return raw;
}

export function sanitizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractDomain(raw: string): string {
  const safe = sanitizeExternalUrl(raw);
  if (!safe) return raw;
  try {
    return new URL(safe).hostname.replace(/^www\./, '');
  } catch {
    return raw;
  }
}

interface NexusDesktopBridge {
  isElectron?: boolean;
  launchApp?: (payload: { url?: string; name?: string; slug?: string }) => Promise<{ ok: boolean }>;
}

export function openExternalUrl(
  raw: string,
  meta?: { name?: string; slug?: string; isApp?: boolean }
): boolean {
  const safe = sanitizeExternalUrl(raw);
  if (!safe) return false;

  const desktop =
    typeof window !== 'undefined'
      ? (window as unknown as { nexusDesktop?: NexusDesktopBridge }).nexusDesktop
      : undefined;

  if (meta?.isApp && desktop?.launchApp) {
    void desktop.launchApp({ url: safe, name: meta.name, slug: meta.slug });
    return true;
  }

  const anchor = document.createElement('a');
  anchor.href = safe;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}

export function openMultipleExternalUrls(rawUrls: string[]): number {
  const seen = new Set<string>();
  const safeUrls: string[] = [];
  for (const raw of rawUrls) {
    const safe = sanitizeExternalUrl(raw);
    if (!safe || seen.has(safe)) continue;
    seen.add(safe);
    safeUrls.push(safe);
  }
  for (const safe of safeUrls) {
    const anchor = document.createElement('a');
    anchor.href = safe;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }
  return safeUrls.length;
}

export function formatRelativeTime(timestamp: number): string {
  const diff = Math.max(0, Date.now() - timestamp);
  const seconds = Math.floor(diff / 1000);
  if (seconds < 45) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function deriveDisplayName(email?: string | null, metadataName?: unknown): string {
  if (typeof metadataName === 'string' && metadataName.trim()) {
    return metadataName.trim();
  }
  if (!email) return 'there';
  const local = email.split('@')[0] || '';
  const cleaned = local.replace(/[._-]+/g, ' ').trim();
  if (!cleaned) return 'there';
  return cleaned
    .split(/\s+/)
    .slice(0, 1)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

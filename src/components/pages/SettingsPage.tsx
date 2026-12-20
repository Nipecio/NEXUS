import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Eye,
  EyeOff,
  LogOut,
  Trash2,
  Upload,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { Workspace } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { WorkspaceIcon } from '../../lib/icons';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';
import { formatAuthError, getPasswordResetRedirectUrl, getSupabaseClient } from '../../lib/supabase';
import { Button, Input } from '../ui/Primitives';

export function SettingsPage({
  user,
  onSignOut,
  onConfirmDeleteWorkspace,
  onConfirmResetWorkspace,
}: {
  user: User;
  onSignOut: () => void;
  onConfirmDeleteWorkspace: (workspace: Workspace) => void;
  onConfirmResetWorkspace: () => void;
}) {
  const {
    data,
    activeWorkspace,
    switchWorkspace,
    renameWorkspace,
    updatePreferences,
    toggleSectionVisibility,
    moveSection,
    exportWorkspaceJson,
    importWorkspaceJson,
    pushToast,
  } = useWorkspace();

  const [displayName, setDisplayName] = useState(data.preferences.displayName);
  const [wsName, setWsName] = useState(activeWorkspace.name);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setWsName(activeWorkspace.name);
  }, [activeWorkspace.id, activeWorkspace.name]);

  const sortedSections = [...data.preferences.homeSections].sort((a, b) => a.order - b.order);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updatePreferences({ displayName: displayName.trim() });
    if (wsName.trim() && wsName.trim() !== activeWorkspace.name) {
      renameWorkspace(activeWorkspace.id, wsName.trim());
    }
    pushToast('Settings saved', 'Workspace preferences updated.');
  };

  const handleSendPasswordReset = async () => {
    if (!user.email || sendingReset) return;
    setSendingReset(true);
    try {
      const client = await getSupabaseClient();
      if (!client) {
        pushToast('Unavailable', 'Supabase client is not configured.', 'error');
        return;
      }
      const { error } = await client.auth.resetPasswordForEmail(user.email, {
        redirectTo: getPasswordResetRedirectUrl(),
      });
      if (error) {
        pushToast('Error', formatAuthError(error), 'error');
        return;
      }
      setResetSent(true);
      pushToast('Recovery email sent', `Check ${user.email} to update your password.`);
    } catch (err) {
      pushToast('Error', formatAuthError(err), 'error');
    } finally {
      setSendingReset(false);
    }
  };

  const handleExport = () => {
    const json = exportWorkspaceJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexus-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Backup exported', 'Downloaded workspace JSON file.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const result = importWorkspaceJson(reader.result);
        pushToast(result.ok ? 'Backup restored' : 'Import failed', result.message, result.ok ? 'default' : 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 pt-8 pb-5">
      <header className="pb-6 border-b border-[#1C1C1C]">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Settings</h1>
        <p className="mt-1 text-[13px] text-[#888888]">
          Manage your account, Home layout, and workspace backups.
        </p>
      </header>

      <div className="mt-8 space-y-10 max-w-[760px]">
        {/* Account */}
        <section>
          <h2 className="text-[14px] font-medium text-white">Account</h2>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4">
              <div>
                <p className="text-[13px] text-white">Email address</p>
                <p className="text-[12px] text-[#888888] mt-0.5">{user.email}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[12px] text-[#8BC99B]">
                <Check className="w-3.5 h-3.5" />
                {user.email_confirmed_at ? 'Verified' : 'Pending verification'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-white">Password</p>
                <p className="text-[12px] text-[#666666] mt-0.5">
                  Send a secure reset link to your verified email address.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={sendingReset}
                disabled={resetSent}
                onClick={handleSendPasswordReset}
              >
                {resetSent ? 'Email sent' : 'Reset password'}
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-white">Session</p>
                <p className="text-[12px] text-[#666666] mt-0.5">
                  Sign out of NEXUS on this device.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={onSignOut}>
                <LogOut className="w-3.5 h-3.5" />
                Log out
              </Button>
            </div>
          </div>
        </section>

        {/* Profile & Workspace */}
        <section>
          <h2 className="text-[14px] font-medium text-white">Workspace profile</h2>
          <form
            onSubmit={handleSaveProfile}
            className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] p-4 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Display name"
                placeholder="Your name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <Input
                label="Active workspace name"
                placeholder="Personal"
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="sm">
                Save preferences
              </Button>
            </div>
          </form>
        </section>

        {/* Manage Workspaces */}
        <section>
          <h2 className="text-[14px] font-medium text-white">Workspaces</h2>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            {data.workspaces.map((ws) => {
              const isCurrent = ws.id === activeWorkspace.id;
              const canDelete = data.workspaces.length > 1;
              return (
                <div
                  key={ws.id}
                  className="flex items-center justify-between gap-3 px-4 h-12"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ws.brandSlug && hasBrandLogo(ws.brandSlug) ? (
                      <BrandLogo
                        slug={ws.brandSlug}
                        name={ws.name}
                        fallbackIcon={ws.icon}
                        className="w-4 h-4 shrink-0"
                      />
                    ) : (
                      <WorkspaceIcon name={ws.icon} className="w-4 h-4 text-[#A1A1A1] shrink-0" />
                    )}
                    <span className="text-[13px] text-white truncate">{ws.name}</span>
                    {isCurrent && (
                      <span className="text-[11px] text-[#666666] shrink-0">Active</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!isCurrent && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => switchWorkspace(ws.id)}
                      >
                        Switch
                      </Button>
                    )}
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={!canDelete}
                      onClick={() => onConfirmDeleteWorkspace(ws)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Home Sections */}
        <section>
          <h2 className="text-[14px] font-medium text-white">Home sections</h2>
          <p className="mt-1 text-[12px] text-[#666666]">
            Choose which sections appear on Home and adjust their order.
          </p>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            {sortedSections.map((section, idx) => (
              <div
                key={section.id}
                className="flex items-center justify-between gap-3 px-4 h-12"
              >
                <span
                  className={`text-[13px] ${section.visible ? 'text-white' : 'text-[#666666]'}`}
                >
                  {section.label}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={idx === 0}
                    onClick={() => moveSection(section.id, 'up')}
                    aria-label={`Move ${section.label} up`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={idx === sortedSections.length - 1}
                    onClick={() => moveSection(section.id, 'down')}
                    aria-label={`Move ${section.label} down`}
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => toggleSectionVisibility(section.id)}
                  >
                    {section.visible ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Shown
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Hidden
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Data & Backup */}
        <section>
          <h2 className="text-[14px] font-medium text-white">Data management</h2>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-white">Export workspace backup</p>
                <p className="text-[12px] text-[#666666] mt-0.5">
                  Download your applications, collections, projects, bookmarks, and files as JSON.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-white">Import workspace backup</p>
                <p className="text-[12px] text-[#666666] mt-0.5">
                  Restore data from a previously exported NEXUS JSON file.
                </p>
              </div>
              <div>
                <input
                  ref={importRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImport}
                  className="sr-only"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => importRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import JSON
                </Button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div>
                <p className="text-[13px] text-[#E57373]">Reset workspace data</p>
                <p className="text-[12px] text-[#666666] mt-0.5">
                  Remove all locally saved collections, applications, projects, bookmarks, and files.
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={onConfirmResetWorkspace}>
                <Trash2 className="w-3.5 h-3.5" />
                Reset data
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

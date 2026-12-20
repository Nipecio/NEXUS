import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { getAuthCallbackUrl, getPasswordResetRedirectUrl } from '../../lib/supabase';
import { Button } from '../ui/Primitives';

const SHORTCUTS = [
  { keys: 'Ctrl + K', desc: 'Open command palette & global search' },
  { keys: 'Esc', desc: 'Close active dialog, menu, or command palette' },
  { keys: 'Double-click', desc: 'Rename an application, collection, project, bookmark, or file inline' },
  { keys: 'Right-click', desc: 'Open contextual actions menu on any item' },
  { keys: 'Drag & drop', desc: 'Reorder favorite apps or nest collections inside other collections' },
];

export function HelpPage() {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const callbackUrl = getAuthCallbackUrl();
  const resetUrl = getPasswordResetRedirectUrl();

  const copy = (value: string) => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopiedUrl(value);
      window.setTimeout(() => setCopiedUrl(null), 1800);
    });
  };

  return (
    <div className="w-full max-w-[1120px] mx-auto px-5 sm:px-8 py-8">
      <header className="pb-6 border-b border-[#1C1C1C]">
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-white">Help</h1>
        <p className="mt-1 text-[13px] text-[#888888]">
          Keyboard shortcuts, organization basics, and authentication callback URLs.
        </p>
      </header>

      <div className="mt-8 space-y-10 max-w-[760px]">
        <section>
          <h2 className="text-[14px] font-medium text-white">Shortcuts & interactions</h2>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            {SHORTCUTS.map((s) => (
              <div
                key={s.keys}
                className="flex items-center justify-between gap-4 px-4 h-11"
              >
                <span className="text-[13px] text-[#A1A1A1]">{s.desc}</span>
                <kbd className="text-[11px] font-mono text-white border border-[#242424] bg-[#0D0D0D] rounded px-2 py-0.5 shrink-0">
                  {s.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h2 className="text-[14px] font-medium text-white">
            Supabase authentication redirect URLs
          </h2>
          <p className="mt-1 text-[12.5px] text-[#777777] leading-relaxed">
            Ensure these URLs are added under Authentication → URL Configuration → Redirect URLs in your Supabase project dashboard so email verification and password recovery work cleanly.
          </p>
          <div className="mt-3 rounded-md border border-[#1C1C1C] bg-[#060606] divide-y divide-[#141414]">
            {[
              { label: 'Email verification callback', value: callbackUrl },
              { label: 'Password recovery redirect', value: resetUrl },
            ].map((item) => (
              <div
                key={item.value}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
              >
                <div className="min-w-0">
                  <p className="text-[12px] text-[#888888]">{item.label}</p>
                  <p className="mt-0.5 text-[12.5px] font-mono text-white truncate">
                    {item.value}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => copy(item.value)}>
                  {copiedUrl === item.value ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

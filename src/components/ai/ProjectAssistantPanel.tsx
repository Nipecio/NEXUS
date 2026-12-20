import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Briefcase,
  Loader2,
  Square,
  Trash2,
} from 'lucide-react';
import type { AiChatMessage, AiStatus, ProjectItem } from '../../types/nexus';
import { useWorkspace } from '../../lib/workspaceStore';
import { buildProjectContext, streamProjectAssistantMessage } from '../../lib/aiClient';
import { WorkspaceIcon } from '../../lib/icons';
import { BrandLogo, hasBrandLogo } from '../ui/BrandLogo';

const SUGGESTED_PROMPTS = [
  'What tools am I using for this project?',
  "Summarize everything I've saved for this project.",
  'Suggest next tasks based on this project.',
  'What additional websites or tools might help?',
];

function renderInlineFormatted(text: string, keyPrefix: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}_b_${i++}`} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}_c_${i++}`}
          className="px-1 py-0.5 rounded bg-[#141414] border border-[#222222] text-[11.5px] font-mono text-[#E5E5E5]"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function SafeAssistantText({ content }: { content: string }) {
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (key: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={key} className="space-y-1 pl-4 list-disc text-[#D4D4D4]">
        {listItems.map((item, idx) => (
          <li key={`${key}_${idx}`} className="leading-relaxed">
            {renderInlineFormatted(item, `${key}_${idx}`)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`ul_${idx}`);
      return;
    }
    if (/^[-*•]\s+/.test(line)) {
      listItems.push(line.replace(/^[-*•]\s+/, ''));
      return;
    }
    if (/^\d+\.\s+/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s+/, ''));
      return;
    }
    flushList(`ul_${idx}`);
    if (/^#{1,3}\s+/.test(line)) {
      blocks.push(
        <p key={`h_${idx}`} className="font-medium text-white pt-1">
          {renderInlineFormatted(line.replace(/^#{1,3}\s+/, ''), `h_${idx}`)}
        </p>
      );
      return;
    }
    blocks.push(
      <p key={`p_${idx}`} className="leading-relaxed text-[#D4D4D4]">
        {renderInlineFormatted(line, `p_${idx}`)}
      </p>
    );
  });
  flushList('ul_end');

  return <div className="space-y-2 text-[12.5px]">{blocks}</div>;
}

export function ProjectAssistantPanel({
  project,
  aiStatus,
  compact = false,
}: {
  project: ProjectItem;
  aiStatus?: AiStatus | null;
  compact?: boolean;
}) {
  const {
    workspaceCollections,
    workspaceApplications,
    workspaceBookmarks,
    workspaceFiles,
    getProjectConversation,
    saveProjectConversation,
    clearProjectConversation,
    pushToast,
  } = useWorkspace();

  const savedMessages = getProjectConversation(project.id);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [draftReply, setDraftReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const projectContext = useMemo(
    () =>
      buildProjectContext(
        project,
        workspaceCollections,
        workspaceApplications,
        workspaceBookmarks,
        workspaceFiles
      ),
    [project, workspaceCollections, workspaceApplications, workspaceBookmarks, workspaceFiles]
  );

  useEffect(() => {
    setError(null);
    setDraftReply('');
    setInput('');
    return () => {
      abortRef.current?.abort();
    };
  }, [project.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [savedMessages.length, draftReply, streaming]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || streaming) return;
    setError(null);
    setInput('');

    const userMsg: AiChatMessage = {
      id: `msg_u_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: Date.now(),
    };
    const nextThread = [...savedMessages, userMsg];
    saveProjectConversation(project.id, nextThread);
    setStreaming(true);
    setDraftReply('');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      let fullReply = '';
      await streamProjectAssistantMessage({
        projectContext,
        messages: nextThread.slice(-14).map((m) => ({ role: m.role, content: m.content })),
        signal: controller.signal,
        onDelta: (chunk) => {
          fullReply += chunk;
          setDraftReply(fullReply);
        },
      });
      if (fullReply.trim()) {
        const assistantMsg: AiChatMessage = {
          id: `msg_a_${Date.now()}`,
          role: 'assistant',
          content: fullReply.trim(),
          createdAt: Date.now(),
        };
        saveProjectConversation(project.id, [...nextThread, assistantMsg]);
      }
      setDraftReply('');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        if (draftReply.trim()) {
          saveProjectConversation(project.id, [
            ...nextThread,
            {
              id: `msg_a_${Date.now()}`,
              role: 'assistant',
              content: draftReply.trim(),
              createdAt: Date.now(),
            },
          ]);
        }
        setDraftReply('');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach NEXUS AI right now.');
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setDraftReply('');
    setError(null);
    clearProjectConversation(project.id);
    pushToast('Conversation cleared', project.title);
  };

  return (
    <div
      className={`flex flex-col ${
        compact ? 'h-full' : 'h-[560px]'
      } rounded-md border border-[#1C1C1C] bg-[#060606] overflow-hidden`}
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#1C1C1C] bg-[#080808] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {hasBrandLogo(project.brandSlug, project.url, project.title) ? (
            <BrandLogo
              slug={project.brandSlug}
              url={project.url}
              name={project.title}
              fallbackIcon={project.icon}
              className="w-4 h-4 shrink-0"
            />
          ) : (
            <WorkspaceIcon name={project.icon} className="w-4 h-4 text-[#A1A1A1] shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-white truncate">{project.title}</div>
            <div className="text-[11px] text-[#666666] truncate tabular-nums">
              {projectContext.counts.launchSites} sites · {projectContext.counts.linkedApps} apps ·{' '}
              {projectContext.counts.linkedBookmarks} bookmarks ·{' '}
              {projectContext.counts.linkedFiles} files
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {savedMessages.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear conversation"
              aria-label="Clear conversation"
              className="w-7 h-7 rounded-md flex items-center justify-center text-[#666666] hover:text-white hover:bg-[#141414] transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Messages Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4">
        {savedMessages.length === 0 && !streaming ? (
          <div className="space-y-4 pt-2">
            <div className="flex items-start gap-2.5">
              <div className="w-6 h-6 rounded-md bg-[#111111] border border-[#1C1C1C] flex items-center justify-center shrink-0 mt-0.5">
                <Briefcase className="w-3 h-3 text-[#A1A1A1]" />
              </div>
              <div className="min-w-0">
                <p className="text-[13px] text-white font-medium">
                  Ask about &ldquo;{project.title}&rdquo;
                </p>
                <p className="text-[12px] text-[#777777] mt-1 leading-relaxed">
                  Answers use this project&rsquo;s actual status, launch websites, linked
                  applications, bookmarks, and readable notes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {SUGGESTED_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleSend(prompt)}
                  className="w-full text-left px-3 py-2 rounded-md border border-[#1C1C1C] bg-[#080808] hover:bg-[#111111] hover:border-[#2C2C2C] text-[12.5px] text-[#A1A1A1] hover:text-white transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {savedMessages.map((msg) => (
              <div
                key={msg.id}
                className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] px-3 py-2 rounded-md bg-[#161616] border border-[#242424] text-[12.5px] text-white leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </div>
                ) : (
                  <div className="w-full px-3 py-2.5 rounded-md bg-[#0A0A0A] border border-[#1C1C1C]">
                    <SafeAssistantText content={msg.content} />
                  </div>
                )}
              </div>
            ))}

            {streaming && (
              <div className="w-full px-3 py-2.5 rounded-md bg-[#0A0A0A] border border-[#1C1C1C]">
                {draftReply ? (
                  <SafeAssistantText content={draftReply} />
                ) : (
                  <div className="flex items-center gap-2 text-[12px] text-[#777777]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Analyzing project context...
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {error && (
          <div className="px-3 py-2 rounded-md border border-[#3A2222] bg-[#140B0B] text-[12px] text-[#E57373]">
            {error}
          </div>
        )}
      </div>

      {/* Input Footer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="p-2.5 border-t border-[#1C1C1C] bg-[#080808] shrink-0"
      >
        <div className="flex items-center gap-2 px-2.5 h-9.5 rounded-md bg-black border border-[#1C1C1C] focus-within:border-white/40 transition-colors">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${project.title}...`}
            disabled={streaming}
            className="flex-1 bg-transparent text-[12.5px] text-white placeholder-[#555555] focus:outline-none disabled:opacity-60"
          />
          {streaming ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              title="Stop generating"
              aria-label="Stop generating"
              className="w-6.5 h-6.5 rounded bg-white text-black flex items-center justify-center shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              title="Send message"
              aria-label="Send message"
              className="w-6.5 h-6.5 rounded bg-white text-black flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

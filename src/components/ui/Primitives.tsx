import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  EyeOff,
  FolderPlus,
  Loader2,
  LogOut,
  Palette,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ContextMenuEntry, ToastMessage } from '../../types/nexus';
import { WorkspaceIcon } from '../../lib/icons';

/* ---------------- Button ---------------- */

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  fullWidth?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-md whitespace-nowrap shrink-0 select-none transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.985]';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-white text-black hover:bg-[#E5E5E5] border border-white',
    secondary: 'bg-[#0D0D0D] text-white border border-[#1C1C1C] hover:bg-[#141414] hover:border-[#2A2A2A]',
    ghost: 'bg-transparent text-[#A1A1A1] hover:text-white hover:bg-[#141414] border border-transparent',
    danger: 'bg-[#0D0D0D] text-[#E57373] border border-[#2B1A1A] hover:bg-[#1B0E0E] hover:border-[#4A2020]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-7 px-2.5 text-[12px]',
    md: 'h-9 px-3.5 text-[13px]',
    lg: 'h-10 px-4 text-[13px]',
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

/* ---------------- IconButton ---------------- */

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  size?: 'sm' | 'md';
  active?: boolean;
}

export function IconButton({
  label,
  size = 'md',
  active = false,
  className = '',
  children,
  ...props
}: IconButtonProps) {
  const sizes = size === 'sm' ? 'w-6 h-6' : 'w-8 h-8';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-md shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        active
          ? 'bg-[#141414] text-white'
          : 'text-[#A1A1A1] hover:text-white hover:bg-[#141414]'
      } ${sizes} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/* ---------------- Input & Textarea ---------------- */

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, rightElement, className = '', id, ...props },
  ref
) {
  const inputId = id || (label ? `field_${label.toLowerCase().replace(/\s+/g, '_')}` : undefined);
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[12px] font-medium text-[#A1A1A1] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          className={`w-full h-9.5 px-3 rounded-md bg-[#080808] text-[13px] text-white placeholder-[#555555] border transition-colors duration-150 ${
            error ? 'border-[#6E2D2D] focus:border-[#E57373]' : 'border-[#1C1C1C] hover:border-[#2C2C2C] focus:border-[#FFFFFF]/60'
          } focus:outline-none ${rightElement ? 'pr-10' : ''} ${className}`}
          {...props}
        />
        {rightElement && (
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center">
            {rightElement}
          </div>
        )}
      </div>
      {error ? (
        <p className="mt-1.5 text-[12px] text-[#E57373] leading-snug">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12px] text-[#666666] leading-snug">{hint}</p>
      ) : null}
    </div>
  );
});

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({ label, error, className = '', id, ...props }: TextareaProps) {
  const fieldId = id || (label ? `field_${label.toLowerCase().replace(/\s+/g, '_')}` : undefined);
  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={fieldId}
          className="block text-[12px] font-medium text-[#A1A1A1] mb-1.5"
        >
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={`w-full px-3 py-2 rounded-md bg-[#080808] text-[13px] text-white placeholder-[#555555] border transition-colors duration-150 resize-y ${
          error ? 'border-[#6E2D2D] focus:border-[#E57373]' : 'border-[#1C1C1C] hover:border-[#2C2C2C] focus:border-[#FFFFFF]/60'
        } focus:outline-none ${className}`}
        {...props}
      />
      {error && <p className="mt-1.5 text-[12px] text-[#E57373]">{error}</p>}
    </div>
  );
}

/* ---------------- Modal ---------------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  maxWidth = 'max-w-[460px]',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-black/80"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${maxWidth} rounded-lg bg-[#0D0D0D] border border-[#1C1C1C] shadow-[0_24px_64px_rgba(0,0,0,0.85)] overflow-hidden`}
          >
            <div className="flex items-start justify-between gap-4 px-5 pt-4.5 pb-3 border-b border-[#1C1C1C]">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-white tracking-[-0.01em] truncate">
                  {title}
                </h2>
                {description && (
                  <p className="mt-0.5 text-[12px] text-[#888888] leading-snug">{description}</p>
                )}
              </div>
              <IconButton label="Close dialog" size="sm" onClick={onClose} className="-mr-1">
                <X className="w-4 h-4" />
              </IconButton>
            </div>
            <div className="p-5 max-h-[75vh] overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- Context Menu ---------------- */

function renderMenuIcon(icon: ContextMenuEntry['icon']) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (icon) {
    case 'open':
      return <ExternalLink className={cls} />;
    case 'pin':
      return <Pin className={cls} />;
    case 'unpin':
      return <PinOff className={cls} />;
    case 'folder-plus':
      return <FolderPlus className={cls} />;
    case 'edit':
      return <Pencil className={cls} />;
    case 'trash':
      return <Trash2 className={cls} />;
    case 'copy':
    case 'duplicate':
      return <Copy className={cls} />;
    case 'palette':
      return <Palette className={cls} />;
    case 'plus':
      return <Plus className={cls} />;
    case 'arrow-up':
      return <ArrowUp className={cls} />;
    case 'arrow-down':
      return <ArrowDown className={cls} />;
    case 'eye-off':
      return <EyeOff className={cls} />;
    case 'logout':
      return <LogOut className={cls} />;
    default:
      return icon ? <WorkspaceIcon name={icon} className={cls} /> : null;
  }
}

export function ContextMenuOverlay({
  state,
  onClose,
}: {
  state: { x: number; y: number; items: ContextMenuEntry[] } | null;
  onClose: () => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useEffect(() => {
    if (!state) return;
    const width = 208;
    const estimatedHeight = state.items.length * 32 + 12;
    const left = Math.min(Math.max(8, state.x), window.innerWidth - width - 8);
    const top = Math.min(Math.max(8, state.y), window.innerHeight - estimatedHeight - 8);
    setCoords({ left, top });

    const handleDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScroll = () => onClose();

    window.addEventListener('mousedown', handleDown);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [state, onClose]);

  return (
    <AnimatePresence>
      {state && (
        <motion.div
          ref={menuRef}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          style={{ left: coords.left, top: coords.top }}
          className="fixed z-50 w-[208px] rounded-md bg-[#0D0D0D] border border-[#1C1C1C] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.85)]"
          role="menu"
        >
          {state.items.map((item) => (
            <React.Fragment key={item.id}>
              {item.separatorBefore && <div className="my-1 border-t border-[#1C1C1C]" />}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onClose();
                  item.onSelect();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-[5px] text-[12.5px] transition-colors duration-100 cursor-pointer text-left ${
                  item.danger
                    ? 'text-[#E57373] hover:bg-[#1B0E0E]'
                    : 'text-[#D4D4D4] hover:text-white hover:bg-[#161616]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  {renderMenuIcon(item.icon)}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.shortcut && (
                  <span className="text-[11px] font-mono text-[#666666] shrink-0">
                    {item.shortcut}
                  </span>
                )}
              </button>
            </React.Fragment>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------------- DropdownMenu ---------------- */

export function DropdownMenu({
  trigger,
  align = 'right',
  side = 'bottom',
  items,
  width = 'w-48',
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  align?: 'left' | 'right';
  side?: 'top' | 'bottom';
  items: ContextMenuEntry[];
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleClick);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleClick);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative inline-flex w-full">
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: side === 'top' ? 4 : -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: side === 'top' ? 3 : -3, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className={`absolute z-40 ${
              side === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
            } ${width} ${
              align === 'right' ? 'right-0' : 'left-0'
            } rounded-md bg-[#0D0D0D] border border-[#1C1C1C] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.85)]`}
            role="menu"
          >
            {items.map((item) => (
              <React.Fragment key={item.id}>
                {item.separatorBefore && <div className="my-1 border-t border-[#1C1C1C]" />}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    item.onSelect();
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-[5px] text-[12.5px] transition-colors duration-100 cursor-pointer text-left ${
                    item.danger
                      ? 'text-[#E57373] hover:bg-[#1B0E0E]'
                      : 'text-[#D4D4D4] hover:text-white hover:bg-[#161616]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    {renderMenuIcon(item.icon)}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.shortcut && (
                    <span className="text-[11px] font-mono text-[#666666] shrink-0">
                      {item.shortcut}
                    </span>
                  )}
                </button>
              </React.Fragment>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- SectionHeader ---------------- */

export function SectionHeader({
  title,
  count,
  collapsed = false,
  onToggleCollapse,
  actions,
}: {
  title: string;
  count?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="flex items-center gap-2 min-w-0">
        {onToggleCollapse ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex items-center gap-1.5 text-[14px] font-medium text-white hover:text-[#E5E5E5] transition-colors cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="w-3.5 h-3.5 text-[#666666]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#666666]" />
            )}
            <span>{title}</span>
          </button>
        ) : (
          <h2 className="text-[14px] font-medium text-white">{title}</h2>
        )}
        {typeof count === 'number' && (
          <span className="text-[12px] text-[#666666] tabular-nums">{count}</span>
        )}
      </div>
      {actions && <div className="flex items-center gap-1 shrink-0">{actions}</div>}
    </div>
  );
}

/* ---------------- EmptyState ---------------- */

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-[#1C1C1C] bg-[#040404] ${
        compact ? 'py-8 px-4' : 'py-16 px-6'
      }`}
    >
      <div className="w-9 h-9 rounded-md bg-[#0D0D0D] border border-[#1C1C1C] flex items-center justify-center text-[#888888] mb-3">
        {icon}
      </div>
      <p className="text-[13.5px] font-medium text-white">{title}</p>
      <p className="mt-1 text-[12.5px] text-[#777777] max-w-[360px] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* ---------------- InlineRename ---------------- */

export function InlineRename({
  value,
  editing,
  onSave,
  onCancel,
  className = '',
}: {
  value: string;
  editing: boolean;
  onSave: (next: string) => void;
  onCancel: () => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(value);
      window.setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [editing, value]);

  if (!editing) {
    return <span className={className}>{value}</span>;
  }

  return (
    <input
      ref={inputRef}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          const trimmed = draft.trim();
          if (trimmed && trimmed !== value) onSave(trimmed);
          else onCancel();
        } else if (e.key === 'Escape') {
          onCancel();
        }
      }}
      onBlur={() => {
        const trimmed = draft.trim();
        if (trimmed && trimmed !== value) onSave(trimmed);
        else onCancel();
      }}
      className={`bg-[#080808] border border-white/40 rounded px-1.5 py-0.5 text-white outline-none w-full min-w-[80px] ${className}`}
    />
  );
}

/* ---------------- Toasts ---------------- */

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 pointer-events-none max-w-[340px] w-[calc(100vw-2rem)]">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-auto flex items-start justify-between gap-3 px-3.5 py-2.5 rounded-md bg-[#0D0D0D] border border-[#1C1C1C] shadow-[0_12px_32px_rgba(0,0,0,0.85)]"
          >
            <div className="min-w-0">
              <p
                className={`text-[13px] font-medium leading-snug ${
                  toast.tone === 'error' ? 'text-[#E57373]' : 'text-white'
                }`}
              >
                {toast.title}
              </p>
              {toast.description && (
                <p className="mt-0.5 text-[12px] text-[#888888] leading-snug">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#666666] hover:text-white transition-colors shrink-0 mt-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------------- LoadingSkeleton ---------------- */

export function LoadingScreen({ label = 'Loading workspace...' }: { label?: string }) {
  return (
    <div className="min-h-screen w-full bg-black flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center gap-4">
        <Loader2 className="w-5 h-5 text-white animate-spin" />
        <p className="text-[13px] text-[#A1A1A1]">{label}</p>
      </div>
    </div>
  );
}

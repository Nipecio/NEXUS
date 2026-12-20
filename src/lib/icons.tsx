import type { ComponentType } from 'react';
import {
  Archive,
  BookOpen,
  Bookmark,
  Box,
  Briefcase,
  Calendar,
  Camera,
  Cloud,
  Code2,
  Command,
  Compass,
  Cpu,
  Database,
  FileText,
  Folder,
  GitBranch,
  Globe,
  Layers,
  LayoutGrid,
  Mail,
  Music,
  Palette,
  PenTool,
  Server,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Star,
  Target,
  Terminal,
  Video,
  Zap,
} from 'lucide-react';
import type { IconName, IndicatorTone } from '../types/nexus';

export interface IconEntry {
  name: IconName;
  label: string;
  component: ComponentType<{ className?: string; strokeWidth?: number }>;
}

export const ICON_LIST: IconEntry[] = [
  { name: 'layers', label: 'Layers', component: Layers },
  { name: 'folder', label: 'Folder', component: Folder },
  { name: 'code', label: 'Code', component: Code2 },
  { name: 'terminal', label: 'Terminal', component: Terminal },
  { name: 'globe', label: 'Globe', component: Globe },
  { name: 'book', label: 'Book', component: BookOpen },
  { name: 'briefcase', label: 'Work', component: Briefcase },
  { name: 'compass', label: 'Compass', component: Compass },
  { name: 'cpu', label: 'System', component: Cpu },
  { name: 'database', label: 'Database', component: Database },
  { name: 'file-text', label: 'Document', component: FileText },
  { name: 'figma', label: 'Design', component: PenTool },
  { name: 'layout', label: 'Layout', component: LayoutGrid },
  { name: 'mail', label: 'Mail', component: Mail },
  { name: 'music', label: 'Audio', component: Music },
  { name: 'palette', label: 'Studio', component: Palette },
  { name: 'pen-tool', label: 'Vector', component: PenTool },
  { name: 'server', label: 'Server', component: Server },
  { name: 'shield', label: 'Security', component: Shield },
  { name: 'sliders', label: 'Controls', component: SlidersHorizontal },
  { name: 'smartphone', label: 'Mobile', component: Smartphone },
  { name: 'star', label: 'Star', component: Star },
  { name: 'target', label: 'Target', component: Target },
  { name: 'video', label: 'Video', component: Video },
  { name: 'zap', label: 'Quick', component: Zap },
  { name: 'archive', label: 'Archive', component: Archive },
  { name: 'box', label: 'Package', component: Box },
  { name: 'bookmark', label: 'Bookmark', component: Bookmark },
  { name: 'calendar', label: 'Calendar', component: Calendar },
  { name: 'camera', label: 'Media', component: Camera },
  { name: 'cloud', label: 'Cloud', component: Cloud },
  { name: 'command', label: 'Command', component: Command },
  { name: 'git-branch', label: 'Branch', component: GitBranch },
];

const ICON_MAP: Record<IconName, ComponentType<{ className?: string; strokeWidth?: number }>> =
  ICON_LIST.reduce(
    (acc, entry) => {
      acc[entry.name] = entry.component;
      return acc;
    },
    {} as Record<IconName, ComponentType<{ className?: string; strokeWidth?: number }>>
  );

export function WorkspaceIcon({
  name,
  className = 'w-4 h-4',
  strokeWidth = 1.6,
}: {
  name?: IconName;
  className?: string;
  strokeWidth?: number;
}) {
  const Component = (name && ICON_MAP[name]) || Layers;
  return <Component className={className} strokeWidth={strokeWidth} />;
}

export const TONE_OPTIONS: { id: IndicatorTone; label: string; dotClass: string; textClass: string }[] = [
  { id: 'default', label: 'None', dotClass: 'bg-[#666666]', textClass: 'text-[#A1A1A1]' },
  { id: 'white', label: 'White', dotClass: 'bg-white', textClass: 'text-white' },
  { id: 'silver', label: 'Silver', dotClass: 'bg-[#B3B3B3]', textClass: 'text-[#CCCCCC]' },
  { id: 'stone', label: 'Graphite', dotClass: 'bg-[#737373]', textClass: 'text-[#A1A1A1]' },
  { id: 'zinc', label: 'Slate', dotClass: 'bg-[#525252]', textClass: 'text-[#999999]' },
  { id: 'amber', label: 'Amber', dotClass: 'bg-[#D99B52]', textClass: 'text-[#D99B52]' },
  { id: 'emerald', label: 'Green', dotClass: 'bg-[#5FA87B]', textClass: 'text-[#5FA87B]' },
  { id: 'rose', label: 'Rose', dotClass: 'bg-[#D16B7A]', textClass: 'text-[#D16B7A]' },
];

export function getToneMeta(tone: IndicatorTone) {
  return TONE_OPTIONS.find((item) => item.id === tone) || TONE_OPTIONS[0];
}

export function NexusMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center justify-center overflow-hidden shrink-0 ${className}`}>
      <img
        src="/assets/aistudio/Bold_Interwoven_Ribbon_Emblem_865fdc1b.png"
        alt="NEXUS logo"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain scale-[1.48] select-none pointer-events-none"
      />
    </span>
  );
}

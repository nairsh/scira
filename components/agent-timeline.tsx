'use client';

import React from 'react';
import { Search, Check, X, ChevronDown, Code, Clock, Globe, Database } from 'lucide-react';
import { FileMd } from '@phosphor-icons/react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';

import MultiSearch from '@/components/multi-search';
import FileQuerySearch from '@/components/file-query-search';
import { MarkdownRenderer } from '@/components/markdown';
import { NineDotLoader, AgentStatusText } from '@/components/ui/loading';
import { cn } from '@/lib/utils';
import type { ChatMessage, DataQueryCompletionPart } from '@/lib/types';

type Part = ChatMessage['parts'][number];

type TimelineNode =
  | { kind: 'reasoning'; id: string; text: string; loading: boolean }
  | { kind: 'web_search'; id: string; part: any; loading: boolean }
  | { kind: 'file_query_search'; id: string; part: any; loading: boolean }
  | { kind: 'tool'; id: string; toolType: string; part: any; loading: boolean; error: boolean };

// Step-tools the model runs as intermediate agent steps (as opposed to
// "answer" tools like stock_chart / get_weather_data that render full-width
// below the timeline). These live inside the rail as their own nodes so a run
// of reasoning ↔ tool ↔ reasoning stays a single connected timeline.
export const TIMELINE_STEP_TOOL_TYPES = [
  'tool-code_interpreter',
  'tool-retrieve',
  'tool-code_context',
  'tool-datetime',
  'tool-search_memories',
  'tool-add_memory',
] as const;

const STEP_TOOL_TYPE_SET: ReadonlySet<string> = new Set(TIMELINE_STEP_TOOL_TYPES);

// Per-tool icon + label shown on the rail row.
const STEP_TOOL_META: Record<string, { label: string; icon: React.ReactNode }> = {
  'tool-code_interpreter': { label: 'Code', icon: <Code className="h-4 w-4" /> },
  'tool-retrieve': { label: 'Reading page', icon: <Globe className="h-4 w-4" /> },
  'tool-code_context': { label: 'Code context', icon: <Code className="h-4 w-4" /> },
  'tool-datetime': { label: 'Date & time', icon: <Clock className="h-4 w-4" /> },
  'tool-search_memories': { label: 'Memory', icon: <Database className="h-4 w-4" /> },
  'tool-add_memory': { label: 'Saving memory', icon: <Database className="h-4 w-4" /> },
};

// Merge a run of consecutive reasoning parts into a single reasoning node so the
// timeline shows one "Reasoning" step rather than many (matches how the rest of
// the app already merges reasoning — see message-parts merge logic).
function buildNodes(parts: Part[], startIndex: number): TimelineNode[] {
  const nodes: TimelineNode[] = [];
  let i = 0;
  while (i < parts.length) {
    const part = parts[i] as any;
    if (part.type === 'reasoning') {
      const texts: string[] = [];
      const states: string[] = [];
      let j = i;
      while (j < parts.length && (parts[j] as any).type === 'reasoning') {
        const r = parts[j] as any;
        if (typeof r.text === 'string' && r.text.length > 0) texts.push(r.text);
        if (r.state) states.push(r.state);
        j += 1;
      }
      const isChunkBased = texts.some((t) => t.length > 30);
      nodes.push({
        kind: 'reasoning',
        id: `${startIndex + i}-reasoning`,
        text: texts.join(isChunkBased ? '\n\n' : ''),
        loading: states.includes('streaming') && !states.includes('done'),
      });
      i = j;
      continue;
    }
    if (part.type === 'tool-web_search') {
      nodes.push({
        kind: 'web_search',
        id: `${startIndex + i}-web`,
        part,
        loading: part.state !== 'output-available',
      });
    } else if (part.type === 'tool-file_query_search') {
      nodes.push({
        kind: 'file_query_search',
        id: `${startIndex + i}-file-query`,
        part,
        loading: part.state !== 'output-available',
      });
    } else if (STEP_TOOL_TYPE_SET.has(part.type)) {
      nodes.push({
        kind: 'tool',
        id: `${startIndex + i}-${part.type}`,
        toolType: part.type,
        part,
        loading: part.state !== 'output-available' && part.state !== 'output-error',
        error: part.state === 'output-error',
      });
    }
    // Anything else (step-start / source-url / data-* annotations) is a
    // transparent connector — skip it, it doesn't render as a node.
    i += 1;
  }
  return nodes;
}

// Smooth entry + layout for each rail row. `layout` makes existing rows slide
// down gently when a new one is inserted; the fade/slide-in eases new rows in.
const rowVariants = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

/**
 * Vertical rail row: an icon marker on the left connected by a thin line to the
 * next row, with a label + content on the right. Modeled on the existing MCP
 * stepper rail in message-parts/index.tsx.
 */
function RailRow({
  icon,
  label,
  isLast,
  chevron,
  onToggle,
  expanded,
  children,
}: {
  icon: React.ReactNode;
  label: React.ReactNode;
  isLast: boolean;
  chevron?: boolean;
  onToggle?: () => void;
  expanded?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      layout="position"
      variants={rowVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="flex gap-2.5 w-full min-w-0"
    >
      {/* Left rail: icon + connector line */}
      <div className={cn('relative flex flex-col items-center shrink-0', !isLast && 'pb-3')}>
        <div className="relative z-10 flex items-center justify-center w-5 h-6 text-muted-foreground/70">{icon}</div>
        {!isLast && (
          <div className="absolute left-1/2 -translate-x-1/2 w-px bg-border/70" style={{ top: '26px', bottom: '-1px' }} />
        )}
      </div>
      {/* Right: label + content */}
      <div className={cn('flex-1 min-w-0', !isLast && 'pb-3')}>
        <button
          type="button"
          onClick={onToggle}
          disabled={!chevron}
          className={cn(
            'flex items-center gap-1.5 min-w-0 text-left h-6',
            chevron && 'cursor-pointer hover:opacity-80 transition-opacity',
          )}
        >
          <span className="text-sm text-muted-foreground truncate">{label}</span>
          {chevron && (
            <ChevronDown
              className={cn(
                'h-3.5 w-3.5 text-muted-foreground/50 transition-transform shrink-0',
                expanded && 'rotate-180',
              )}
            />
          )}
        </button>
        {children && (
          <motion.div layout="position" className="mt-1.5 min-w-0">
            {children}
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}

export function AgentTimeline({
  parts,
  startIndex,
  isStreaming,
  hasFollowingContent,
  annotations,
  renderStepTool,
}: {
  parts: Part[];
  startIndex: number;
  isStreaming: boolean;
  hasFollowingContent: boolean;
  annotations: DataQueryCompletionPart[];
  renderStepTool?: (part: any) => React.ReactNode;
}) {
  const nodes = React.useMemo(() => buildNodes(parts, startIndex), [parts, startIndex]);
  const hasTools = nodes.some(
    (n) => n.kind === 'web_search' || n.kind === 'file_query_search' || n.kind === 'tool',
  );

  // The turn is "complete" as soon as the model starts producing its answer
  // (follow-up content after the run), even if the chat is still streaming that
  // answer. Otherwise it's still running, or was stopped before any answer.
  const completed = hasFollowingContent;
  const running = !completed && isStreaming;
  const headerLabel = running
    ? hasTools
      ? 'Running tools…'
      : 'Thinking…'
    : completed
      ? 'Scira task complete'
      : 'Task stopped';

  // A step-tool inside the rail can carry a visual deliverable (e.g. a chart
  // from code_interpreter) that the final answer references. Auto-collapsing
  // would hide it, so keep the rail open in that case — reasoning rows still
  // self-collapse, so the rail stays tidy while the deliverable stays visible.
  const hasDeliverable = nodes.some((n) => n.kind === 'tool' && n.part?.output?.chart);

  const [collapsed, setCollapsed] = React.useState(false);
  const userToggledRef = React.useRef(false);
  // Auto-collapse the timeline once the answer starts generating, unless the
  // user has manually toggled it open/closed (their choice wins) or the rail
  // holds a deliverable worth keeping in view.
  React.useEffect(() => {
    if (completed && !userToggledRef.current && !hasDeliverable) setCollapsed(true);
  }, [completed, hasDeliverable]);

  // Reasoning nodes: expanded while streaming, collapsed once done, unless the
  // user has toggled them (their choice wins).
  const [reasoningOpen, setReasoningOpen] = React.useState<Record<string, boolean>>({});

  const isReasoningExpanded = (node: Extract<TimelineNode, { kind: 'reasoning' }>) =>
    reasoningOpen[node.id] ?? node.loading;

  return (
    <LayoutGroup>
      <motion.div layout="position" className="w-full my-3">
        {/* Header */}
        <button
          type="button"
          onClick={() => {
            userToggledRef.current = true;
            setCollapsed((v) => !v);
          }}
          className="flex items-center gap-2 mb-3 group"
        >
          <span className="text-sm font-medium text-foreground">{headerLabel}</span>
          <ChevronDown
            className={cn('h-4 w-4 text-muted-foreground/50 transition-transform', collapsed ? '' : 'rotate-180')}
          />
        </button>

        {/* Rail */}
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              key="rail"
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-col overflow-hidden"
            >
              {nodes.map((node) => {
                // Nodes always connect down to the trailing row (loader/terminal),
                // so no node is ever visually "last".
                if (node.kind === 'reasoning') {
                  const expanded = isReasoningExpanded(node);
                  return (
                    <RailRow
                      key={node.id}
                      icon={<span className="size-1.5 rounded-full bg-muted-foreground/50" />}
                      label={node.loading ? 'Thinking' : 'Thought'}
                      isLast={false}
                      chevron={node.text.length > 0}
                      expanded={expanded}
                      onToggle={() => setReasoningOpen((prev) => ({ ...prev, [node.id]: !expanded }))}
                    >
                      {expanded && node.text.length > 0 ? (
                        <div className="text-sm text-foreground/75 leading-relaxed [&_*]:text-sm!">
                          <MarkdownRenderer content={node.text} />
                        </div>
                      ) : null}
                    </RailRow>
                  );
                }
                if (node.kind === 'tool') {
                  const meta = STEP_TOOL_META[node.toolType] ?? {
                    label: 'Tool',
                    icon: <Search className="h-4 w-4" />,
                  };
                  return (
                    <RailRow
                      key={node.id}
                      icon={node.error ? <X className="h-3.5 w-3.5 text-red-500" /> : meta.icon}
                      label={
                        node.error ? <span className="text-red-600 dark:text-red-400">{meta.label}</span> : meta.label
                      }
                      isLast={false}
                    >
                      {renderStepTool ? renderStepTool(node.part) : null}
                    </RailRow>
                  );
                }
                if (node.kind === 'file_query_search') {
                  return (
                    <RailRow
                      key={node.id}
                      icon={<FileMd className="h-4 w-4" />}
                      label="Document Search"
                      isLast={false}
                    >
                      <FileQuerySearch
                        result={node.part.output || null}
                        args={node.part.input ? node.part.input : {}}
                        annotations={annotations}
                        layout="timeline"
                      />
                    </RailRow>
                  );
                }
                return (
                  <RailRow key={node.id} icon={<Search className="h-4 w-4" />} label="Web Search" isLast={false}>
                    <MultiSearch
                      result={node.part.output || null}
                      args={node.part.input ? node.part.input : {}}
                      annotations={annotations}
                      layout="timeline"
                    />
                  </RailRow>
                );
              })}

              {/* Trailing row: loader while running, terminal marker when done. */}
              {running ? (
                <RailRow key="loader" icon={<NineDotLoader />} label={<AgentStatusText />} isLast />
              ) : completed ? (
                <RailRow
                  key="done"
                  icon={
                    <span className="flex items-center justify-center size-4 rounded-full border border-primary/60 text-primary">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  }
                  label={<span className="text-foreground">Task complete</span>}
                  isLast
                />
              ) : (
                <RailRow
                  key="stopped"
                  icon={
                    <span className="flex items-center justify-center size-4 rounded-full border border-muted-foreground/50 text-muted-foreground">
                      <X className="h-2.5 w-2.5" />
                    </span>
                  }
                  label={<span className="text-muted-foreground">Task stopped</span>}
                  isLast
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </LayoutGroup>
  );
}

export default AgentTimeline;

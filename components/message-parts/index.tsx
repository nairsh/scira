import React, { memo, useState, useRef, useEffect, useMemo, useCallback } from 'react';
import isEqual from 'fast-deep-equal';
import { ReasoningUIPart, isStaticToolUIPart } from 'ai';
import { MarkdownRenderer } from '@/components/markdown';
import { ChatTextHighlighter } from '@/components/chat-text-highlighter';
import { Button } from '@/components/ui/button';
import { deleteTrailingMessages, branchOutChat } from '@/app/actions';
import { sileo } from 'sileo';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/components/ui/hover-card';
import { ShareButton } from '@/components/share';
import { HugeiconsIcon } from '@/components/ui/hugeicons';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerTrigger } from '@/components/ui/drawer';
import { CpuIcon, SplitIcon } from '@hugeicons/core-free-icons';
import {
  ChatMessage,
  DataQueryCompletionPart,
  DataBuildSearchPart,
  DataCouncilPart,
} from '@/lib/types';
import { Council } from '@/components/council';
import {
  BoxExecResult,
  BoxWriteResult,
  BoxReadResult,
  BoxListResult,
  BoxDownloadResult,
  BoxAgentResult,
  BoxCodeResult,
} from '@/components/build-search';
import { SPEC_DATA_PART_TYPE } from '@json-render/core';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

// Extracted sub-components
import { CodeContextTool } from '@/components/message-parts/code-context-tool';
import { getPendingInlineElicitations } from '@/components/message-parts/mcp-inline-elicitation';
export type {
  McpTimelineEntry,
  InlineElicitationData,
  InlineSchemaProperty,
  InlineRequestedSchema,
  SourceUIPart,
  SourceItem,
  SourceMetadata,
  XaiMultiAgentToolPart,
  McpApprovalData,
  McpAppRenderData,
  MessagePartRendererProps,
} from '@/components/message-parts/types';
import type {
  SourceUIPart,
  SourceItem,
  SourceMetadata,
  XaiMultiAgentToolPart,
  MessagePartRendererProps,
  McpTimelineEntry,
} from '@/components/message-parts/types';
import {
  isToolPartType,
  isSourcePartType,
  isXaiMultiAgentToolPart,
} from '@/components/message-parts/utils';
import { IconArrowInbox, CopyIcon, TryAgainIcon } from '@/components/message-parts/icons';
import { InteractiveChart, CryptoChart } from '@/components/message-parts/dynamic-imports';
import { DynamicToolInvocationCard } from '@/components/message-parts/dynamic-tool-card';
import { DynamicToolStepper } from '@/components/message-parts/dynamic-tool-stepper';
import { CanvasSpecRenderer } from '@/components/message-parts/canvas-spec-renderer';
import { renderFindPlaceTool } from '@/components/message-parts/tool-find-place';
import { renderMovieTvSearchTool } from '@/components/message-parts/tool-movie-tv-search';
import { renderStockChartTool } from '@/components/message-parts/tool-stock-chart';
import { renderWeatherTool } from '@/components/message-parts/tool-weather';
import { renderDatetimeTool } from '@/components/message-parts/tool-datetime';
import { renderXaiSearchTool } from '@/components/message-parts/tool-xai-search';
import { renderExtremeSearchTool } from '@/components/message-parts/tool-extreme-search';
import { renderTrackFlightTool } from '@/components/message-parts/tool-track-flight';
import { renderXSearchTool } from '@/components/message-parts/tool-x-search';
import { renderYoutubeSearchTool } from '@/components/message-parts/tool-youtube';
import { renderSearchMemoriesTool, renderAddMemoryTool } from '@/components/message-parts/tool-memories';
import { renderNearbyPlacesTool } from '@/components/message-parts/tool-nearby';
import { renderRetrieveTool } from '@/components/message-parts/tool-retrieve';

// Tool-specific components (eagerly loaded for better UX)
import { SearchLoadingState } from '@/components/tool-invocation-list-view';
import {
  Film,
  Tv,
  DollarSign,
  TrendingUpIcon,
  Loader2,
  Clock,
  Globe,
  Code,
  Copy,
  X,
  AlertCircle,
  User2,
  Info,
} from 'lucide-react';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  SigmaIcon,
  FilePdf,
  FileDoc,
  FileMd,
} from '@phosphor-icons/react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { getModelConfig, getModelProvider } from '@/ai/models';
import { ProviderIcon } from '@/components/ui/model-selector';
import { useIsMobile } from '@/hooks/use-mobile';
import MultiSearch from '@/components/multi-search';
import { AgentTimeline, TIMELINE_STEP_TOOL_TYPES } from '@/components/agent-timeline';
import TrendingResults from '@/components/trending-tv-movies-results';
import AcademicPapersCard from '@/components/academic-papers';
import RedditSearch from '@/components/reddit-search';
import GitHubSearch from '@/components/github-search';
import PredictionSearch from '@/components/prediction-search';
import { TextTranslate } from '@/components/text-translate';
import { CoinData as CryptoCoinsData } from '@/components/crypto-coin-data';
import { CurrencyConverter } from '@/components/currency_conv';
import { SpotifySearchResults } from '@/components/spotify-search-results';
import { ConnectorsSearchResults } from '@/components/connectors-search-results';
import { CodeInterpreterView } from '@/components/tool-invocation-list-view';
import FileQuerySearch from '@/components/file-query-search';
import { useDataStream } from '../data-stream-provider';

const sourceDialogTriggerClassName =
  'h-8 rounded-full border border-border/60 bg-background/70 px-2.5 text-xs font-medium text-foreground shadow-none backdrop-blur-sm transition-colors hover:bg-accent/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 supports-[backdrop-filter]:bg-background/50';

const sourceCardClassName =
  'group block overflow-hidden rounded-xl border border-border/60 bg-card/30 p-3 transition-colors hover:bg-accent/40 hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30';

const sourcePanelBodyClassName = 'overflow-y-auto pb-1';
const sourcePanelListClassName = 'grid gap-2.5';


export const MessagePartRenderer = memo<MessagePartRendererProps>(
  ({
    part,
    messageIndex,
    partIndex,
    parts,
    message,
    status,
    hasActiveToolInvocations,
    messages,
    user,
    isOwner,
    selectedVisibilityType,
    chatId,
    onVisibilityChange,
    setMessages,
    setSuggestedQuestions,
    regenerate,
    stop,
    sendMessage,
    onHighlight,
    annotations,
  }) => {
    const { dataStream } = useDataStream();
    const [isRegenerating, setIsRegenerating] = useState(false);
    const [isBranchingOut, setIsBranchingOut] = useState(false);
    const [inlineElicitationVersion, setInlineElicitationVersion] = useState(0);
    const ignoredInlineElicitationIdsRef = useRef<Set<string>>(new Set());
    const router = useRouter();
    const queryClient = useQueryClient();
    const isMobile = useIsMobile();
    const inlineElicitations = useMemo(
      () => getPendingInlineElicitations(dataStream ?? [], ignoredInlineElicitationIdsRef.current),
      [dataStream, inlineElicitationVersion],
    );
    const meta = message?.metadata;
    const modelConfig = meta?.model ? getModelConfig(meta.model) : null;
    const modelLabel = modelConfig?.label ?? meta?.model ?? null;
    const modelProvider = meta?.model ? getModelProvider(meta.model) : null;
    const tokenTotal = (meta?.totalTokens ?? (meta?.inputTokens ?? 0) + (meta?.outputTokens ?? 0)) || null;
    const inputCount = meta?.inputTokens ?? null;
    const outputCount = meta?.outputTokens ?? null;
    const sourceItems = useMemo(
      () =>
        parts.reduce<SourceItem[]>((acc, messagePart, sourceIndex) => {
          if (messagePart.type !== 'source-url') return acc;
          const sourcePart = messagePart as SourceUIPart;
          const url = sourcePart.url?.trim();
          if (!url) return acc;

          let hostname = url;
          try {
            hostname = new URL(url).hostname.replace(/^www\./, '');
          } catch {}

          const favicon = `/api/proxy-image?url=${encodeURIComponent(
            `https://www.google.com/s2/favicons?domain=${hostname}&sz=64`,
          )}`;

          const rawTitle = sourcePart.title?.trim() || '';
          const displayTitle =
            rawTitle && !/^\d+$/.test(rawTitle) && rawTitle !== url
              ? rawTitle
              : hostname
                  .split('.')
                  .filter(Boolean)
                  .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
                  .join(' · ');

          if (acc.some((existing) => existing.url === url)) {
            return acc;
          }

          acc.push({
            id: sourcePart.id?.trim() || `source-${messageIndex}-${sourceIndex}`,
            url,
            title: rawTitle || hostname,
            hostname,
            favicon,
            displayTitle,
          });
          return acc;
        }, []),
      [parts, messageIndex],
    );
    const [sourceMetadataMap, setSourceMetadataMap] = useState<Record<string, SourceMetadata>>({});
    const renderSourceEntry = useCallback(
      (source: SourceItem, index: number) => {
        const metadata = sourceMetadataMap[source.url];
        const title = metadata?.title?.trim() || metadata?.siteName?.trim() || source.displayTitle;
        const description = metadata?.description?.trim() || '';
        const favicon = metadata?.favicon?.trim()
          ? `/api/proxy-image?url=${encodeURIComponent(metadata.favicon)}`
          : source.favicon;
        const siteName = metadata?.siteName?.trim() || source.hostname;

        return (
          <a
            key={source.id}
            href={source.url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open source ${index + 1}: ${title}`}
            className={sourceCardClassName}
          >
            <div className="flex items-start gap-2.5">
              <div className="flex h-6 min-w-6 items-center justify-center rounded-md bg-muted text-[11px] font-medium text-muted-foreground tabular-nums">
                {index + 1}
              </div>
              <div className="flex h-7 w-7 items-center justify-center rounded-md border border-border/50 bg-background/80 shrink-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={favicon}
                  alt=""
                  className="size-4 rounded shrink-0"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-sm font-medium leading-snug text-foreground">{title}</div>
                    <div className="mt-1 flex items-center gap-1.5 min-w-0 text-[11px] text-muted-foreground">
                      <span className="truncate">{siteName}</span>
                      <span aria-hidden="true">•</span>
                      <span className="truncate tabular-nums">{source.hostname}</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-[10px] font-medium text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100">
                    Open
                  </div>
                </div>

                {description && description !== siteName && description !== source.hostname && (
                  <div className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{description}</div>
                )}

                <div className="mt-2 truncate text-[11px] text-muted-foreground/80" title={source.url}>
                  {source.url}
                </div>
              </div>
            </div>
          </a>
        );
      },
      [sourceMetadataMap],
    );

    useEffect(() => {
      if (sourceItems.length === 0) {
        setSourceMetadataMap({});
        return;
      }

      let cancelled = false;

      const loadSourceMetadata = async () => {
        const entries = await Promise.all(
          sourceItems.map(async (source) => {
            try {
              const response = await fetch(`https://metadata.scira.app/?url=${encodeURIComponent(source.url)}`, {
                cache: 'force-cache',
              });

              if (!response.ok) {
                return [source.url, {} satisfies SourceMetadata] as const;
              }

              const payload = (await response.json()) as SourceMetadata;
              return [source.url, payload] as const;
            } catch {
              return [source.url, {} satisfies SourceMetadata] as const;
            }
          }),
        );

        if (cancelled) return;

        setSourceMetadataMap(Object.fromEntries(entries));
      };

      void loadSourceMetadata();

      return () => {
        cancelled = true;
      };
    }, [sourceItems]);

    const xaiToolParts = useMemo(() => parts.filter(isXaiMultiAgentToolPart) as XaiMultiAgentToolPart[], [parts]);
    const firstXaiToolIndex = useMemo(() => parts.findIndex(isXaiMultiAgentToolPart), [parts]);
    const lastXaiToolIndex = useMemo(() => parts.findLastIndex(isXaiMultiAgentToolPart), [parts]);
    const isWithinXaiToolRun =
      firstXaiToolIndex !== -1 &&
      lastXaiToolIndex !== -1 &&
      partIndex >= firstXaiToolIndex &&
      partIndex <= lastXaiToolIndex;

    // Renders an intermediate step-tool (Python, retrieve, code_context, …)
    // inside the AgentTimeline rail. Reuses the same components as the
    // full-width static-tool switch below so there's a single source of truth.
    const renderStepTool = useCallback(
      (toolPart: any): React.ReactNode => {
        switch (toolPart.type) {
          case 'tool-code_interpreter':
            return (
              <div className="space-y-3 w-full overflow-hidden">
                <CodeInterpreterView
                  code={toolPart.input?.code || ''}
                  output={toolPart.output?.message}
                  error={toolPart.output && 'error' in toolPart.output ? String(toolPart.output.error) : undefined}
                  language="python"
                  title={toolPart.input?.title || 'Code Execution'}
                  status={
                    toolPart.output && 'error' in toolPart.output && toolPart.output.error
                      ? 'error'
                      : toolPart.output
                        ? 'completed'
                        : 'running'
                  }
                />
                {toolPart.output?.chart && (
                  <div className="pt-1 overflow-x-auto">
                    <InteractiveChart chart={toolPart.output.chart} />
                  </div>
                )}
              </div>
            );
          case 'tool-retrieve':
            return renderRetrieveTool(toolPart, messageIndex, partIndex);
          case 'tool-code_context':
            if (toolPart.state === 'output-available') {
              return <CodeContextTool args={toolPart.input} result={toolPart.output} />;
            }
            return <SearchLoadingState icon={Code} text="Getting code context..." color="blue" />;
          case 'tool-datetime':
            return renderDatetimeTool(toolPart, messageIndex, partIndex);
          case 'tool-search_memories':
            return renderSearchMemoriesTool(toolPart, messageIndex, partIndex);
          case 'tool-add_memory':
            return renderAddMemoryTool(toolPart, messageIndex, partIndex);
          default:
            return null;
        }
      },
      [messageIndex, partIndex],
    );

    // --- Agent working timeline ---------------------------------------------
    // Group a run of consecutive reasoning + web_search parts into a single
    // connected timeline (header + rail + nodes) instead of separate stacked
    // boxes. Only activates when the run actually contains a web search — pure
    // reasoning runs (thinking models, MCP-adjacent reasoning) fall through to
    // the existing handlers below.
    // A run is made of "nodes" (reasoning / web_search) plus transparent
    // "connectors" (step-start / source-url that the SDK inserts between agent
    // steps). Connectors keep the run contiguous but don't render as nodes.
    // --- Model Council ------------------------------------------------------
    // Council messages are made entirely of data-council parts; render them
    // once as a single dashboard (progress cards → synthesis → full answers).
    if (part.type === 'data-council') {
      const firstCouncilIndex = parts.findIndex((p) => p.type === 'data-council');
      if (partIndex !== firstCouncilIndex) return null;
      const councilParts = parts
        .filter((p) => p.type === 'data-council')
        .map((p) => (p as { data: DataCouncilPart['data'] }).data);
      return (
        <Council
          key={`${messageIndex}-council`}
          parts={councilParts}
          isStreaming={status === 'streaming' || status === 'submitted'}
        />
      );
    }

    const stepToolTypeSet = TIMELINE_STEP_TOOL_TYPES as readonly string[];
    const isTimelineNode = (p: ChatMessage['parts'][number]) =>
      p.type === 'reasoning' ||
      p.type === 'tool-web_search' ||
      p.type === 'tool-file_query_search' ||
      stepToolTypeSet.includes(p.type);
    const isTimelineConnector = (p: ChatMessage['parts'][number]) =>
      p.type === 'step-start' || p.type === 'source-url' || p.type.startsWith('data-');
    const isTimelinePart = (p: ChatMessage['parts'][number]) => isTimelineNode(p) || isTimelineConnector(p);
    if (isTimelinePart(part)) {
      let runStart = partIndex;
      while (runStart > 0 && isTimelinePart(parts[runStart - 1])) runStart -= 1;
      let runEnd = partIndex;
      while (runEnd < parts.length - 1 && isTimelinePart(parts[runEnd + 1])) runEnd += 1;
      // Trim trailing connectors so the run ends on a real node.
      while (runEnd > runStart && isTimelineConnector(parts[runEnd])) runEnd -= 1;
      const run = parts.slice(runStart, runEnd + 1);
      // A genuinely completed turn ends with a real answer after the run (a
      // non-empty text part, or another tool). If the run is the tail and the
      // chat is no longer streaming, the turn was interrupted/stopped.
      // The turn is "complete" only once a real answer follows the run: a
      // non-empty text answer, or an "answer" tool (charts/weather/etc.) that
      // isn't itself a timeline step. Intermediate step-tools no longer count —
      // keying on them is what used to collapse the timeline mid-turn.
      const hasFollowingContent = parts.some(
        (p, i) =>
          i > runEnd &&
          ((p.type === 'text' && ((p as any).text ?? '').trim().length > 0) ||
            (isToolPartType(p.type) && !isTimelineNode(p))),
      );
      // MCP dynamic tools own their own timeline — never steal their reasoning.
      const messageHasDynamicTool = parts.some((p) => p.type === 'dynamic-tool');
      const isStreamingNow = status === 'streaming' || status === 'submitted';
      // Always use the unified timeline rail for reasoning/search runs (not only
      // while streaming or when a search tool is present). Pure reasoning used to
      // fall through to the old boxed ReasoningPartView once the answer started,
      // which swapped the normal timeline into a collapsible card mid-turn.
      const hasTimelineNode = run.some(isTimelineNode);
      const qualifiesForTimeline = !messageHasDynamicTool && hasTimelineNode;
      if (qualifiesForTimeline) {
        // Render the whole run once, at its first index; skip the rest.
        if (partIndex !== runStart) return null;
        return (
          <AgentTimeline
            key={`${messageIndex}-${runStart}-agent-timeline`}
            parts={run}
            startIndex={runStart}
            isStreaming={isStreamingNow}
            hasFollowingContent={hasFollowingContent}
            annotations={annotations as DataQueryCompletionPart[]}
            renderStepTool={renderStepTool}
          />
        );
      }
    }

    // Handle text parts
    if (part.type === 'text') {
      // Check if there are any reasoning parts in the message
      const hasReasoningParts = parts.some((p) => p.type === 'reasoning');

      // For empty text parts in a streaming message, show loading animation only if no tool invocations and no reasoning parts are present
      if (
        (!part.text || part.text.trim() === '') &&
        (status === 'streaming' || status === 'submitted') &&
        !hasActiveToolInvocations &&
        !hasReasoningParts
      ) {
        return (
          <div
            key={`${messageIndex}-${partIndex}-loading`}
            className="flex flex-col min-h-[calc(100vh-18rem)] m-0! p-0! mt-4!"
          >
            <div className="flex space-x-2 ml-8 mt-2">
              <div
                className="w-2 h-2 rounded-full bg-muted-foreground dark:bg-muted-foreground animate-bounce"
                style={{ animationDelay: '0ms' }}
              ></div>
              <div
                className="w-2 h-2 rounded-full bg-muted-foreground dark:bg-muted-foreground animate-bounce"
                style={{ animationDelay: '150ms' }}
              ></div>
              <div
                className="w-2 h-2 rounded-full bg-muted-foreground dark:bg-muted-foreground animate-bounce"
                style={{ animationDelay: '300ms' }}
              ></div>
            </div>
          </div>
        );
      }

      // Skip empty text parts entirely for non-streaming states, but allow them during streaming with active tool invocations
      if (!part.text || part.text.trim() === '') {
        // Only skip if we're not streaming or if there are no active tool invocations
        if (status !== 'streaming' || !hasActiveToolInvocations) {
          return null;
        }
        // If we're streaming with active tool invocations, don't render anything for empty text but don't block other parts
        return <div key={`${messageIndex}-${partIndex}-empty`}></div>;
      }

      // Detect text sandwiched between step-start and tool/source-invocation
      const prevPart = parts[partIndex - 1];
      const nextPart = parts[partIndex + 1];
      if (
        prevPart?.type === 'step-start' &&
        nextPart &&
        (isToolPartType(nextPart.type) || isSourcePartType(nextPart.type))
      ) {
        return null;
      }

      if (
        part.type === 'text' &&
        isWithinXaiToolRun &&
        (!part.text || part.text.trim() === '' || part.text.trim() === '<|im_end|>')
      ) {
        return null;
      }

      // Detect text sandwiched between reasoning and tool/source-invocation
      if (
        prevPart?.type === 'reasoning' &&
        nextPart &&
        (isToolPartType(nextPart.type) || isSourcePartType(nextPart.type))
      ) {
        return null;
      }

      // Skip text parts that are ONLY <|im_end|> after a tool call/source
      const hasToolInvocationBefore = parts
        .slice(0, partIndex)
        .some((p) => isToolPartType(p.type) || isSourcePartType(p.type));
      if (hasToolInvocationBefore && part.text.trim() === '<|im_end|>') {
        return null;
      }

      // Determine if this is the last assistant message
      const isLastAssistantMessage = messageIndex === messages.length - 1 && message.role === 'assistant';
      // Show action buttons when:
      // 1. Status is ready (no streaming happening), OR
      // 2. This is NOT the last assistant message (previous messages keep their buttons)
      const shouldShowActionButtons = status === 'ready' || !isLastAssistantMessage;

      // Clean the text by removing box markers and special tokens
      const cleanText = part.text
        .replace(/<\|begin_of_box\|>/g, '')
        .replace(/<\|end_of_box\|>/g, '')
        .replace(/<\|im_end\|>/g, '');

      const actionIconButtonClassName =
        'h-8 w-8 rounded-sm border border-border bg-background/40 text-muted-foreground shadow-none backdrop-blur-sm transition-colors hover:bg-accent/60 hover:text-foreground supports-[backdrop-filter]:bg-background/30';

      // Check if the message has canvas spec data parts — only render after the LAST text part
      const lastTextIndex = parts.reduce((acc, p, idx) => (p.type === 'text' ? idx : acc), -1);
      const hasCanvasSpec = partIndex === lastTextIndex && parts.some((p) => p.type === SPEC_DATA_PART_TYPE);

      // While the last text part is actively streaming, softly fade its bottom edge so
      // newly-arriving lines rise into view instead of snapping in.
      const isStreamingReveal =
        (status === 'streaming' || status === 'submitted') &&
        isLastAssistantMessage &&
        partIndex === lastTextIndex;

      return (
        <div key={`${messageIndex}-${partIndex}-text`} className="mt-2">
          <div className={isStreamingReveal ? 'streaming-text-reveal' : undefined}>
            <ChatTextHighlighter onHighlight={onHighlight} removeHighlightOnClick={true}>
              <MarkdownRenderer content={cleanText} />
            </ChatTextHighlighter>
          </div>

          {/* Canvas spec rendering (between text and action buttons) */}
          {hasCanvasSpec && <CanvasSpecRenderer parts={parts} isStreaming={status === 'streaming'} />}

          {/* Action buttons below the text */}
          {shouldShowActionButtons && (
            <div className="flex items-center justify-between mt-3 mb-4">
              {/* Left side - Action buttons */}
              <div className="flex items-center gap-1.5">
                {/* Rewrite button - only for owners or unauthenticated users on private chats, and only on last assistant message */}
                {((user && isOwner) || (!user && selectedVisibilityType === 'private')) && isLastAssistantMessage && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={isRegenerating}
                          onClick={async () => {
                            if (isRegenerating) return;

                            try {
                              setIsRegenerating(true);
                              const lastUserMessage = messages.findLast((m) => m.role === 'user');
                              if (!lastUserMessage) return;

                              // Step 1: Stop any in-flight stream first to prevent the old response's
                              // onFinish from saving stale messages to DB after we delete them
                              await stop();

                              // Step 2: Small delay to allow the abort to propagate and any in-flight
                              // server-side onFinish to complete before we delete
                              await new Promise((resolve) => setTimeout(resolve, 100));

                              // Step 3: Delete trailing messages from DB
                              if (user && lastUserMessage.id) {
                                await deleteTrailingMessages({
                                  id: lastUserMessage.id,
                                });
                              }

                              // Step 4: Update local state to remove assistant messages
                              const newMessages = [];
                              for (let i = 0; i < messages.length; i++) {
                                newMessages.push(messages[i]);
                                if (messages[i].id === lastUserMessage.id) {
                                  break;
                                }
                              }

                              setMessages(newMessages);
                              setSuggestedQuestions([]);

                              // Step 5: Regenerate
                              await regenerate();
                            } catch (error) {
                              console.error('Error in reload:', error);
                            } finally {
                              setIsRegenerating(false);
                            }
                          }}
                          className={actionIconButtonClassName}
                        >
                          <TryAgainIcon className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="bottom" sideOffset={4}>
                        Try Again
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}

                {/* Share button */}
                {onVisibilityChange && (
                  <ShareButton
                    chatId={chatId || null}
                    selectedVisibilityType={selectedVisibilityType || 'private'}
                    onVisibilityChange={async (visibility) => {
                      await Promise.resolve(onVisibilityChange(visibility));
                    }}
                    isOwner={isOwner}
                    user={user}
                    variant="icon"
                    size="sm"
                    className={actionIconButtonClassName}
                  />
                )}

                {/* Copy button */}
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          navigator.clipboard.writeText(cleanText);
                          sileo.success({
                            title: 'Copied to clipboard',
                            description: 'You can now paste it anywhere',
                            icon: <Copy className="h-4 w-4" />,
                          });
                        }}
                        className={actionIconButtonClassName}
                      >
                        <CopyIcon className="h-[18px] w-[18px]" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" sideOffset={4}>
                      Copy
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>

                {/* Branch Out button - only for owners or unauthenticated users on private chats, and only on assistant messages */}
                {((user && isOwner) || (!user && selectedVisibilityType === 'private')) &&
                  message.role === 'assistant' && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isBranchingOut}
                            onClick={async () => {
                              if (isBranchingOut) return;

                              try {
                                setIsBranchingOut(true);

                                // Find the corresponding user message (the one before this assistant message)
                                const currentMessageIndex = messages.findIndex((m) => m.id === message.id);
                                if (currentMessageIndex === -1) {
                                  sileo.error({ title: 'Could not find message' });
                                  return;
                                }

                                // Find the last user message before this assistant message
                                let userMessage: ChatMessage | undefined;
                                for (let i = currentMessageIndex - 1; i >= 0; i--) {
                                  if (messages[i].role === 'user') {
                                    userMessage = messages[i];
                                    break;
                                  }
                                }

                                if (!userMessage) {
                                  sileo.error({ title: 'Could not find corresponding user message' });
                                  return;
                                }

                                // Branch out the chat
                                const result = await branchOutChat({
                                  userMessage: userMessage as any,
                                  assistantMessage: message as any,
                                });

                                if (result.success && result.chatId) {
                                  // Invalidate recent chats cache to show the new chat in sidebar
                                  if (user?.id) {
                                    queryClient.refetchQueries({ queryKey: ['recent-chats', user.id] });
                                  }
                                  sileo.success({ title: 'Chat branched out successfully' });
                                  await new Promise((resolve) => setTimeout(resolve, 100));
                                  // Navigate to the new chat
                                  router.push(`/search/${result.chatId}`);
                                } else {
                                  sileo.error({ title: result.error || 'Failed to branch out chat' });
                                }
                              } catch (error) {
                                console.error('Error branching out chat:', error);
                                sileo.error({ title: 'Failed to branch out chat' });
                              } finally {
                                setIsBranchingOut(false);
                              }
                            }}
                            className={actionIconButtonClassName}
                          >
                            {isBranchingOut ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <HugeiconsIcon icon={SplitIcon} size={16} color="currentColor" className="rotate-90" />
                            )}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={4}>
                          Branch Out
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}

                {/* Export dropdown */}
                {message.role === 'assistant' && (
                  <DropdownMenu>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className={actionIconButtonClassName}>
                              <IconArrowInbox className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                        </TooltipTrigger>
                        <TooltipContent side="bottom" sideOffset={4}>
                          Export
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                    <DropdownMenuContent className="min-w-[140px]" align="start" sideOffset={4}>
                      <DropdownMenuItem
                        className="cursor-pointer gap-2"
                        onClick={async () => {
                          try {
                            const textParts = (message.parts || [])
                              .filter((p) => p.type === 'text' && (p as any).text)
                              .map((p: any) => String(p.text).trim())
                              .filter((s: string) => s.length > 0);
                            const content = textParts.join('\n\n');
                            if (!content) {
                              sileo.error({
                                title: 'Nothing to export',
                                description: 'No content found in this message',
                                icon: <AlertCircle className="h-4 w-4" />,
                              });
                              return;
                            }

                            const payload = {
                              title: 'Scira AI',
                              content,
                              meta: {
                                modelLabel: modelLabel || null,
                                createdAt: (message as any)?.createdAt || Date.now(),
                              },
                            };

                            const res = await fetch('/api/export/pdf', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify(payload),
                            });
                            if (!res.ok) {
                              const errText = await res.text();
                              throw new Error(errText || 'Failed to generate PDF');
                            }
                            const blob = await res.blob();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `scira-export-${message.id || Date.now()}.pdf`;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            URL.revokeObjectURL(url);
                            sileo.success({
                              title: 'PDF downloaded',
                              description: 'Your PDF file is ready',
                              icon: <FilePdf className="h-4 w-4" />,
                            });
                          } catch (e) {
                            console.error('Export PDF error:', e);
                            sileo.error({
                              title: 'Failed to export PDF',
                              description: 'Please try again',
                              icon: <X className="h-4 w-4" />,
                            });
                          }
                        }}
                      >
                        <FilePdf className="h-4 w-4" />
                        <span>PDF</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="cursor-pointer gap-2"
                        onClick={async () => {
                          try {
                            const textParts = (message.parts || [])
                              .filter((p) => p.type === 'text' && (p as any).text)
                              .map((p: any) => String(p.text).trim())
                              .filter((s: string) => s.length > 0);
                            const content = textParts.join('\n\n');
                            if (!content) {
                              sileo.error({
                                title: 'Nothing to export',
                                description: 'No content found in this message',
                                icon: <AlertCircle className="h-4 w-4" />,
                              });
                              return;
                            }

                            const payload = {
                              title: 'Scira AI',
                              content,
                              meta: {
                                modelLabel: modelLabel || null,
                                createdAt: (message as any)?.createdAt || Date.now(),
                              },
                            };

                            const res = await fetch('/api/export/docx', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify(payload),
                            });
                            if (!res.ok) {
                              const errText = await res.text();
                              throw new Error(errText || 'Failed to generate Word document');
                            }
                            const blob = await res.blob();
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `scira-export-${message.id || Date.now()}.docx`;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            URL.revokeObjectURL(url);
                            sileo.success({
                              title: 'Word document downloaded',
                              description: 'Your Word file is ready',
                              icon: <FileDoc className="h-4 w-4" />,
                            });
                          } catch (e) {
                            console.error('Export Word error:', e);
                            sileo.error({
                              title: 'Failed to export Word document',
                              description: 'Please try again',
                              icon: <X className="h-4 w-4" />,
                            });
                          }
                        }}
                      >
                        <FileDoc className="h-4 w-4" />
                        <span>Word</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="cursor-pointer gap-2"
                        onClick={() => {
                          try {
                            const textParts = (message.parts || [])
                              .filter((p) => p.type === 'text' && (p as any).text)
                              .map((p: any) => String(p.text).trim())
                              .filter((s: string) => s.length > 0);
                            const content = textParts.join('\n\n');
                            if (!content) {
                              sileo.error({
                                title: 'Nothing to export',
                                description: 'No content found in this message',
                                icon: <AlertCircle className="h-4 w-4" />,
                              });
                              return;
                            }

                            const links: { text: string; url: string }[] = [];
                            const seen = new Set<string>();

                            const inlineLinkRegex = /\[([^\]]+)]\((https?:\/\/[^\s)]+)\)/g;
                            let m: RegExpExecArray | null;
                            while ((m = inlineLinkRegex.exec(content)) !== null) {
                              const text = m[1];
                              const url = m[2].replace(/[.,;:]+$/, '');
                              if (!seen.has(url)) {
                                seen.add(url);
                                links.push({ text, url });
                              }
                            }

                            const bareUrlRegex = /(?:^|\s)(https?:\/\/[^\s)]+)(?=$|\s)/g;
                            while ((m = bareUrlRegex.exec(content)) !== null) {
                              const url = m[1].replace(/[.,;:]+$/, '');
                              if (!seen.has(url)) {
                                seen.add(url);
                                links.push({ text: url, url });
                              }
                            }

                            const references =
                              links.length > 0
                                ? '\n\n## References\n\n' + links.map((l) => `- [${l.text}](${l.url})`).join('\n')
                                : '';

                            const finalMd = content + references;

                            const blob = new Blob([finalMd], { type: 'text/markdown;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `scira-export-${message.id || Date.now()}.md`;
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            URL.revokeObjectURL(url);
                            sileo.success({
                              title: 'Markdown downloaded',
                              description: 'Your Markdown file is ready',
                              icon: <FileMd className="h-4 w-4" />,
                            });
                          } catch (e) {
                            console.error('Export Markdown error:', e);
                            sileo.error({
                              title: 'Failed to export Markdown',
                              description: 'Please try again',
                              icon: <X className="h-4 w-4" />,
                            });
                          }
                        }}
                      >
                        <FileMd className="h-4 w-4" />
                        <span>Markdown</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                {/* Response info — sits beside Export; trigger shows the model provider icon */}
                {meta && (
                  <HoverCard openDelay={0} closeDelay={100}>
                    <HoverCardTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className={cn(actionIconButtonClassName, 'touch-manipulation lg:pointer-events-auto')}
                        onTouchStart={() => {}}
                        aria-label="Response info"
                      >
                        {modelProvider ? (
                          <ProviderIcon provider={modelProvider} size={16} />
                        ) : (
                          <Info className="h-4 w-4" />
                        )}
                      </Button>
                    </HoverCardTrigger>
                    <HoverCardContent
                      className="w-72 max-w-[calc(100vw-2rem)]"
                      side="top"
                      align="start"
                      sideOffset={8}
                      alignOffset={-8}
                      avoidCollisions={true}
                      collisionPadding={16}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          {modelProvider ? (
                            <ProviderIcon provider={modelProvider} size={16} />
                          ) : (
                            <Info className="h-4 w-4" />
                          )}
                          <h4 className="font-semibold text-sm">Response Info</h4>
                        </div>

                        {modelLabel && (
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Model</span>
                            <div className="flex items-center gap-1 text-xs bg-primary text-primary-foreground rounded-lg px-2 py-1">
                              <HugeiconsIcon icon={CpuIcon} size={12} />
                              {modelLabel}
                            </div>
                          </div>
                        )}

                        {typeof meta.completionTime === 'number' && (
                          <div className="flex items-center justify-between">
                            <span className="text-sm text-muted-foreground">Generation Time</span>
                            <div className="flex items-center gap-1 text-xs">
                              <Clock className="h-3 w-3" />
                              {meta.completionTime.toFixed(1)}s
                            </div>
                          </div>
                        )}

                        {(inputCount != null || outputCount != null) && (
                          <div className="space-y-2">
                            <span className="text-sm text-muted-foreground">Token Usage</span>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              {inputCount != null && (
                                <div className="flex items-center justify-between bg-muted rounded-lg px-2 py-1">
                                  <span className="flex items-center gap-1">
                                    <ArrowLeftIcon weight="regular" className="h-3 w-3" />
                                    Input
                                  </span>
                                  <span className="font-medium">{inputCount.toLocaleString()}</span>
                                </div>
                              )}
                              {outputCount != null && (
                                <div className="flex items-center justify-between bg-muted rounded-lg px-2 py-1">
                                  <span className="flex items-center gap-1">
                                    <ArrowRightIcon weight="regular" className="h-3 w-3" />
                                    Output
                                  </span>
                                  <span className="font-medium">{outputCount.toLocaleString()}</span>
                                </div>
                              )}
                            </div>
                            {tokenTotal != null && (
                              <div className="flex items-center justify-between bg-accent rounded-lg px-2 py-1 text-xs">
                                <span className="flex items-center gap-1 font-medium">
                                  <SigmaIcon className="h-3 w-3" weight="regular" />
                                  Total
                                </span>
                                <span className="font-semibold">{tokenTotal.toLocaleString()}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </HoverCardContent>
                  </HoverCard>
                )}
              </div>

              {/* Right side - Message metadata */}
              <div className="flex items-center gap-1.5">
                {sourceItems.length > 0 &&
                  (isMobile ? (
                    <Drawer>
                      <DrawerTrigger asChild>
                        <Button variant="ghost" className={cn(sourceDialogTriggerClassName, 'w-auto gap-1.5')}>
                          <Globe className="h-3.5 w-3.5" />
                          <span>Sources</span>
                          <span className="text-[11px] text-muted-foreground tabular-nums">{sourceItems.length}</span>
                        </Button>
                      </DrawerTrigger>
                      <DrawerContent className="max-h-[85vh]">
                        <DrawerHeader>
                          <DrawerTitle className="flex items-center gap-2 text-base">
                            <Globe className="h-4 w-4 text-muted-foreground" />
                            Sources
                          </DrawerTitle>
                          <p className="text-sm text-muted-foreground text-pretty">
                            References used to generate this response.
                          </p>
                        </DrawerHeader>
                        <div className={cn(sourcePanelBodyClassName, 'px-4')}>
                          <div className={sourcePanelListClassName}>
                            {sourceItems.map((source, index) => renderSourceEntry(source, index))}
                          </div>
                        </div>
                      </DrawerContent>
                    </Drawer>
                  ) : (
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button variant="ghost" className={cn(sourceDialogTriggerClassName, 'w-auto gap-1.5')}>
                          <Globe className="h-3.5 w-3.5" />
                          <span>Sources</span>
                          <span className="text-[11px] text-muted-foreground tabular-nums">{sourceItems.length}</span>
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-xl">
                        <DialogHeader>
                          <DialogTitle className="flex items-center gap-2 text-base">
                            <Globe className="h-4 w-4 text-muted-foreground" />
                            Sources
                          </DialogTitle>
                          <p className="text-sm text-muted-foreground text-pretty">
                            References used to generate this response.
                          </p>
                        </DialogHeader>
                        <div className={cn(sourcePanelBodyClassName, 'max-h-[60vh] pr-1')}>
                          <div className={sourcePanelListClassName}>
                            {sourceItems.map((source, index) => renderSourceEntry(source, index))}
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  ))}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Handle reasoning parts that did not join the unified AgentTimeline above
    // (e.g. messages that also contain MCP dynamic tools). Always render via the
    // timeline rail — never the old boxed ReasoningPartView card.
    if (part.type === 'reasoning') {
      const mcpDynamicToolIndices = parts
        .map((messagePart, index) =>
          messagePart.type === 'dynamic-tool' && (messagePart as any).toolName?.startsWith('mcp_') ? index : -1,
        )
        .filter((index) => index >= 0);

      if (mcpDynamicToolIndices.length > 0) {
        const firstMcpToolIndex = mcpDynamicToolIndices[0]!;
        const lastMcpToolIndex = mcpDynamicToolIndices[mcpDynamicToolIndices.length - 1]!;

        let mcpTimelineStartIndex = firstMcpToolIndex;
        for (let i = firstMcpToolIndex - 1; i >= 0; i--) {
          const p = parts[i];
          if (!p) break;
          if (p.type === 'reasoning' || p.type === 'step-start' || p.type === 'text') {
            mcpTimelineStartIndex = i;
          } else {
            break;
          }
        }

        const finalTextIndex = parts.findIndex(
          (messagePart, index) =>
            index > lastMcpToolIndex &&
            messagePart.type === 'text' &&
            typeof (messagePart as any).text === 'string' &&
            (messagePart as any).text.trim().length > 50,
        );
        const mcpTimelineEndIndex = finalTextIndex === -1 ? parts.length - 1 : finalTextIndex - 1;

        if (partIndex >= mcpTimelineStartIndex && partIndex <= mcpTimelineEndIndex) {
          return null;
        }
      }

      const prevPart = parts[partIndex - 1];
      if (prevPart && prevPart.type === 'reasoning') {
        return null;
      }

      // Collect consecutive reasoning (+ transparent connectors) for the rail.
      let runEnd = partIndex;
      while (runEnd < parts.length - 1) {
        const next = parts[runEnd + 1];
        if (
          next?.type === 'reasoning' ||
          next?.type === 'step-start' ||
          next?.type === 'source-url' ||
          next?.type?.startsWith('data-')
        ) {
          runEnd += 1;
        } else {
          break;
        }
      }
      while (runEnd > partIndex && parts[runEnd]?.type !== 'reasoning') runEnd -= 1;

      const run = parts.slice(partIndex, runEnd + 1);
      const hasFollowingContent = parts.some(
        (p, i) =>
          i > runEnd &&
          ((p.type === 'text' && ((p as any).text ?? '').trim().length > 0) || isToolPartType(p.type)),
      );
      const isStreamingNow = status === 'streaming' || status === 'submitted';

      return (
        <AgentTimeline
          key={`${messageIndex}-${partIndex}-reasoning-timeline`}
          parts={run}
          startIndex={partIndex}
          isStreaming={isStreamingNow}
          hasFollowingContent={hasFollowingContent}
          annotations={annotations as DataQueryCompletionPart[]}
          renderStepTool={renderStepTool}
        />
      );
    }

    // Handle step-start parts
    if (part.type === 'step-start') {
      const firstStepStartIndex = parts.findIndex((p) => p.type === 'step-start');
      if (partIndex === firstStepStartIndex) {
        return <div key={`${messageIndex}-${partIndex}-step-start-logo`} className="p-0 py-1.5" />;
      }
      return <div key={`${messageIndex}-${partIndex}-step-start`}></div>;
    }

    // Skip canvas spec data parts (rendered inline after text via CanvasSpecRenderer)
    if (part.type === SPEC_DATA_PART_TYPE) {
      return null;
    }

    if (part.type === 'source-url') {
      return null;
    }

    if (part.type === 'dynamic-tool') {
      const mcpDynamicToolIndices = parts
        .map((messagePart, index) =>
          messagePart.type === 'dynamic-tool' && (messagePart as any).toolName?.startsWith('mcp_') ? index : -1,
        )
        .filter((index) => index >= 0);

      if (mcpDynamicToolIndices.length > 0) {
        const firstMcpToolIndex = mcpDynamicToolIndices[0]!;
        const lastMcpToolIndex = mcpDynamicToolIndices[mcpDynamicToolIndices.length - 1]!;

        let mcpTimelineStartIndex = firstMcpToolIndex;
        for (let i = firstMcpToolIndex - 1; i >= 0; i--) {
          const p = parts[i];
          if (!p) break;
          if (p.type === 'reasoning' || p.type === 'step-start' || p.type === 'text') {
            mcpTimelineStartIndex = i;
          } else {
            break;
          }
        }

        const finalTextIndex = parts.findIndex(
          (messagePart, index) =>
            index > lastMcpToolIndex &&
            messagePart.type === 'text' &&
            typeof (messagePart as any).text === 'string' &&
            (messagePart as any).text.trim().length > 50,
        );
        const mcpTimelineEndIndex = finalTextIndex === -1 ? parts.length - 1 : finalTextIndex - 1;
        const currentPartIsMcpTool = (part as any).toolName?.startsWith('mcp_');

        if (!currentPartIsMcpTool) {
          return <DynamicToolInvocationCard part={part} />;
        }

        if (partIndex !== firstMcpToolIndex) {
          return null;
        }

        const entries: McpTimelineEntry[] = [];
        let cursor = mcpTimelineStartIndex;

        while (cursor <= mcpTimelineEndIndex) {
          const currentPart = parts[cursor] as any;

          if (currentPart?.type === 'dynamic-tool' && currentPart?.toolName?.startsWith('mcp_')) {
            entries.push({
              kind: 'tool',
              part: currentPart,
              originalIndex: cursor,
              id: currentPart.toolCallId || `mcp-tool-${messageIndex}-${cursor}`,
            });
            cursor += 1;
            continue;
          }

          if (currentPart?.type === 'reasoning') {
            const reasoningTexts: string[] = [];
            const reasoningStates: Array<ReasoningUIPart['state']> = [];
            const reasoningStartIndex = cursor;

            while (cursor <= mcpTimelineEndIndex && parts[cursor]?.type === 'reasoning') {
              const reasoningPart = parts[cursor] as unknown as ReasoningUIPart;
              if (typeof reasoningPart.text === 'string' && reasoningPart.text.length > 0) {
                reasoningTexts.push(reasoningPart.text);
              }
              if (reasoningPart.state) {
                reasoningStates.push(reasoningPart.state);
              }
              cursor += 1;
            }

            if (reasoningTexts.length > 0) {
              const isChunkBased = reasoningTexts.some((text) => text.length > 30);
              const mergedText = reasoningTexts.join(isChunkBased ? '\n\n' : '');
              const mergedState: ReasoningUIPart['state'] = reasoningStates.includes('streaming')
                ? 'streaming'
                : reasoningStates.includes('done')
                  ? 'done'
                  : undefined;

              entries.push({
                kind: 'reasoning',
                text: mergedText,
                state: mergedState,
                id: `mcp-reasoning-${messageIndex}-${reasoningStartIndex}`,
              });
            }
            continue;
          }

          if (currentPart?.type === 'text') {
            const textStartIndex = cursor;
            const textChunks: string[] = [];

            while (cursor <= mcpTimelineEndIndex && parts[cursor]?.type === 'text') {
              const textPart = parts[cursor] as { text?: string };
              if (typeof textPart.text === 'string' && textPart.text.length > 0) {
                const cleaned = textPart.text
                  .replace(/<\|begin_of_box\|>/g, '')
                  .replace(/<\|end_of_box\|>/g, '')
                  .replace(/<\|im_end\|>/g, '')
                  .trim();
                if (cleaned.length > 0) {
                  textChunks.push(cleaned);
                }
              }
              cursor += 1;
            }

            const isBetweenTools = textStartIndex > firstMcpToolIndex && textStartIndex < lastMcpToolIndex;

            if (isBetweenTools && textChunks.length > 0) {
              entries.push({
                kind: 'text',
                text: textChunks.join('\n\n'),
                id: `mcp-text-${messageIndex}-${textStartIndex}`,
              });
            }
            continue;
          }

          cursor += 1;
        }

        const resolveInlineElicitation = (elicitationId: string) => {
          ignoredInlineElicitationIdsRef.current.add(elicitationId);
          setInlineElicitationVersion((v) => v + 1);
        };

        if (entries.length > 1 || inlineElicitations.length > 0) {
          return (
            <DynamicToolStepper
              entries={entries}
              messageIndex={messageIndex}
              startIndex={partIndex}
              sendMessage={sendMessage}
              inlineElicitations={inlineElicitations}
              onInlineElicitationResolved={resolveInlineElicitation}
            />
          );
        }

        const onlyEntry = entries[0];
        if (onlyEntry?.kind === 'tool') {
          return <DynamicToolInvocationCard part={onlyEntry.part} sendMessage={sendMessage} />;
        }

        if (onlyEntry?.kind === 'reasoning') {
          return (
            <div className="rounded-xl border border-border/60 overflow-hidden bg-card/30 mt-1">
              <div className="px-3.5 py-2.5 text-[12px] text-foreground/80 leading-relaxed whitespace-pre-wrap">
                <MarkdownRenderer content={onlyEntry.text} />
              </div>
            </div>
          );
        }

        if (onlyEntry?.kind === 'text') {
          return (
            <div className="rounded-xl border border-border/60 overflow-hidden bg-card/30 mt-1">
              <div className="px-3.5 py-2.5 text-[12px] text-foreground/80 leading-relaxed whitespace-pre-wrap wrap-break-word">
                <MarkdownRenderer content={onlyEntry.text} />
              </div>
            </div>
          );
        }
      }

      const firstDynamicToolIndex = parts.findIndex((messagePart) => messagePart.type === 'dynamic-tool');
      if (partIndex !== firstDynamicToolIndex) {
        return null;
      }

      const dynamicSequenceEntries = parts
        .map((messagePart, index) =>
          messagePart.type === 'dynamic-tool'
            ? {
                kind: 'tool' as const,
                part: messagePart,
                originalIndex: index,
                id: (messagePart as any).toolCallId || `dynamic-tool-${messageIndex}-${index}`,
              }
            : null,
        )
        .filter((entry): entry is { kind: 'tool'; part: any; originalIndex: number; id: string } => Boolean(entry));

      if (dynamicSequenceEntries.length > 1) {
        return (
          <DynamicToolStepper
            entries={dynamicSequenceEntries}
            messageIndex={messageIndex}
            startIndex={partIndex}
            sendMessage={sendMessage}
          />
        );
      }

      return <DynamicToolInvocationCard part={part} sendMessage={sendMessage} />;
    }

    // Handle tool parts with new granular states system
    if (isStaticToolUIPart(part)) {
      // Check if this part has the new state system
      if ('state' in part && part.state) {
        switch (part.type) {
          case 'tool-find_place_on_map':
            return renderFindPlaceTool(part, messageIndex, partIndex);

          case 'tool-movie_or_tv_search':
            return renderMovieTvSearchTool(part, messageIndex, partIndex);

          case 'tool-stock_chart':
            return renderStockChartTool(part, messageIndex, partIndex);

          case 'tool-get_weather_data':
            return renderWeatherTool(part, messageIndex, partIndex);

          case 'tool-web_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                return (
                  <MultiSearch
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={part.output || null}
                    args={part.input ? part.input : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-datetime':
            return renderDatetimeTool(part, messageIndex, partIndex);

          case 'tool-xai_web_search':
          case 'tool-xai_x_search':
            return renderXaiSearchTool(part, parts, messageIndex, partIndex);

          case 'tool-extreme_search':
            return renderExtremeSearchTool(part, messageIndex, partIndex, annotations);

          case 'tool-text_translate':
            switch (part.state) {
              case 'input-streaming':
                return (
                  <div key={`${messageIndex}-${partIndex}-tool`} className="text-sm text-neutral-500">
                    Preparing translation...
                  </div>
                );
              case 'input-available':
              case 'output-available':
                return (
                  <TextTranslate key={`${messageIndex}-${partIndex}-tool`} args={part.input} result={part.output} />
                );
            }
            break;

          case 'tool-code_context':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={Code}
                    text="Getting code context..."
                    color="blue"
                  />
                );
              case 'output-available':
                return (
                  <CodeContextTool key={`${messageIndex}-${partIndex}-tool`} args={part.input} result={part.output} />
                );
            }
            break;

          case 'tool-file_query_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                const fileQuerySearchInput = part.input;
                const fileQuerySearchOutput = part.output;
                return (
                  <FileQuerySearch
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={fileQuerySearchOutput || null}
                    args={fileQuerySearchInput ? fileQuerySearchInput : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-trending_movies':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={Film}
                    text="Loading trending movies..."
                    color="blue"
                  />
                );
              case 'output-available':
                return <TrendingResults result={part.output} type="movie" key={`${messageIndex}-${partIndex}-tool`} />;
            }
            break;

          case 'tool-trending_tv':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={Tv}
                    text="Loading trending TV shows..."
                    color="blue"
                  />
                );
              case 'output-available':
                return <TrendingResults result={part.output} type="tv" key={`${messageIndex}-${partIndex}-tool`} />;
            }
            break;

          case 'tool-academic_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                const academicSearchInput = part.input;
                const academicSearchOutput = part.output;
                return (
                  <AcademicPapersCard
                    key={`${messageIndex}-${partIndex}-tool`}
                    response={academicSearchOutput || null}
                    args={academicSearchInput ? academicSearchInput : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-track_flight':
            return renderTrackFlightTool(part, messageIndex, partIndex);

          case 'tool-reddit_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                const redditSearchInput = part.input;
                const redditSearchOutput = part.output;
                return (
                  <RedditSearch
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={redditSearchOutput || null}
                    args={redditSearchInput ? redditSearchInput : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-github_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                const githubSearchInput = part.input;
                const githubSearchOutput = part.output;
                return (
                  <GitHubSearch
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={githubSearchOutput || null}
                    args={githubSearchInput ? githubSearchInput : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-prediction_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                const predictionSearchInput = part.input;
                const predictionSearchOutput = part.output;
                return (
                  <PredictionSearch
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={predictionSearchOutput || null}
                    args={predictionSearchInput ? predictionSearchInput : {}}
                    annotations={annotations as DataQueryCompletionPart[]}
                  />
                );
            }
            break;

          case 'tool-x_search':
            return renderXSearchTool(part, messageIndex, partIndex, annotations);

          case 'tool-youtube_search':
            return renderYoutubeSearchTool(part, messageIndex, partIndex);

          case 'tool-spotify_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SpotifySearchResults
                    key={`${messageIndex}-${partIndex}-tool`}
                    result={{
                      success: true,
                      query: part.input?.query || '',
                      searchTypes: ['track'],
                      tracks: [],
                      artists: [],
                      albums: [],
                      playlists: [],
                      totals: { tracks: 0, artists: 0, albums: 0, playlists: 0 },
                    }}
                    isLoading={true}
                  />
                );
              case 'output-available':
                return <SpotifySearchResults key={`${messageIndex}-${partIndex}-tool`} result={part.output} />;
            }
            break;

          case 'tool-search_memories':
            return renderSearchMemoriesTool(part, messageIndex, partIndex);

          case 'tool-add_memory':
            return renderAddMemoryTool(part, messageIndex, partIndex);

          case 'tool-connectors_search':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <ConnectorsSearchResults
                    key={`${messageIndex}-${partIndex}-tool`}
                    results={[]}
                    query={part.input?.query || ''}
                    totalResults={0}
                    isLoading={true}
                  />
                );
              case 'output-available':
                return (
                  <ConnectorsSearchResults
                    key={`${messageIndex}-${partIndex}-tool`}
                    results={part.output?.success ? part.output.results : []}
                    query={part.output?.success ? part.output.query : ''}
                    totalResults={part.output?.success ? part.output.count : 0}
                  />
                );
            }
            break;

          case 'tool-nearby_places_search':
            return renderNearbyPlacesTool(part, messageIndex, partIndex);

          case 'tool-currency_converter':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                return (
                  <CurrencyConverter
                    key={`${messageIndex}-${partIndex}-tool`}
                    toolInvocation={{
                      toolName: 'currency_converter',
                      input: part.input || {},
                      result: part.output || null,
                    }}
                    result={part.output}
                  />
                );
            }
            break;

          case 'tool-code_interpreter':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
              case 'output-available':
                return (
                  <div key={`${messageIndex}-${partIndex}-tool`} className="space-y-3 w-full overflow-hidden">
                    <CodeInterpreterView
                      code={part.input?.code || ''}
                      output={part.output?.message}
                      error={part.output && 'error' in part.output ? String(part.output.error) : undefined}
                      language="python"
                      title={part.input?.title || 'Code Execution'}
                      status={
                        part.output && 'error' in part.output && part.output.error
                          ? 'error'
                          : part.output
                            ? 'completed'
                            : 'running'
                      }
                    />

                    {part.output?.chart && (
                      <div className="pt-1 overflow-x-auto">
                        <InteractiveChart chart={part.output.chart} />
                      </div>
                    )}
                  </div>
                );
            }
            break;

          case 'tool-retrieve':
            return renderRetrieveTool(part, messageIndex, partIndex);

          case 'tool-coin_ohlc':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={TrendingUpIcon}
                    text="Loading OHLC candlestick data..."
                    color="green"
                  />
                );
              case 'output-available':
                return (
                  <CryptoChart
                    result={part.output}
                    coinId={part.input.coinId}
                    chartType="candlestick"
                    key={`${messageIndex}-${partIndex}-tool`}
                  />
                );
            }
            break;

          case 'tool-coin_data':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={DollarSign}
                    text="Fetching comprehensive coin data..."
                    color="blue"
                  />
                );
              case 'output-available':
                return (
                  <CryptoCoinsData
                    result={part.output}
                    coinId={part.input.coinId}
                    key={`${messageIndex}-${partIndex}-tool`}
                  />
                );
            }
            break;

          case 'tool-coin_data_by_contract':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={DollarSign}
                    text="Fetching token data by contract..."
                    color="violet"
                  />
                );
              case 'output-available':
                return (
                  <CryptoCoinsData
                    result={part.output}
                    contractAddress={part.input.contractAddress}
                    key={`${messageIndex}-${partIndex}-tool`}
                  />
                );
            }
            break;

          case 'tool-greeting':
            switch (part.state) {
              case 'input-streaming':
              case 'input-available':
                return (
                  <SearchLoadingState
                    key={`${messageIndex}-${partIndex}-tool`}
                    icon={User2}
                    text="Preparing greeting..."
                    color="gray"
                  />
                );
              case 'output-available':
                return (
                  <div
                    key={`${messageIndex}-${partIndex}-tool`}
                    className="group my-2 rounded-md border border-neutral-200/60 dark:border-neutral-700/60 bg-white/50 dark:bg-neutral-900/50 backdrop-blur-sm hover:border-neutral-300 dark:hover:border-neutral-600 transition-all duration-200"
                  >
                    <div className="p-3">
                      <div className="flex items-start gap-3">
                        {part.output.timeEmoji && (
                          <div className="mt-0.5 w-5 h-5 rounded-md bg-neutral-600 flex items-center justify-center">
                            <span className="text-xs">{part.output.timeEmoji}</span>
                          </div>
                        )}
                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-medium text-neutral-900 dark:text-neutral-100">
                              {part.output.greeting}
                            </span>
                            <span className="text-neutral-400">•</span>
                            <span className="text-neutral-500 dark:text-neutral-400">{part.output.dayOfWeek}</span>
                          </div>
                          <div className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
                            {part.output.professionalMessage}
                          </div>
                          {part.output.helpfulTip && (
                            <div className="text-xs text-neutral-500 dark:text-neutral-400">
                              {part.output.helpfulTip}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
            }
            break;
          case 'tool-box_exec': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const execAnns = buildAnnotations.filter((a) => a.data.kind === 'exec');
            const latestAnn = execAnns[execAnns.length - 1]?.data;
            return (
              <BoxExecResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_write': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const writeAnns = buildAnnotations.filter((a) => a.data.kind === 'write');
            const latestAnn = writeAnns[writeAnns.length - 1]?.data;
            return (
              <BoxWriteResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_read': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const readAnns = buildAnnotations.filter((a) => a.data.kind === 'read');
            const latestAnn = readAnns[readAnns.length - 1]?.data;
            return (
              <BoxReadResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_list_files': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const listAnns = buildAnnotations.filter((a) => a.data.kind === 'list');
            const latestAnn = listAnns[listAnns.length - 1]?.data;
            return (
              <BoxListResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_download': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const dlAnns = buildAnnotations.filter((a) => a.data.kind === 'download');
            const latestAnn = dlAnns[dlAnns.length - 1]?.data;
            return (
              <BoxDownloadResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_agent': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const agentAnns = buildAnnotations.filter((a) => a.data.kind === 'agent');
            return (
              <BoxAgentResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotations={agentAnns}
              />
            );
          }

          case 'tool-box_code': {
            const buildAnnotations =
              (annotations?.filter((a) => a.type === 'data-build_search') as DataBuildSearchPart[]) || [];
            const codeAnns = buildAnnotations.filter((a) => a.data.kind === 'code');
            const latestAnn = codeAnns[codeAnns.length - 1]?.data;
            return (
              <BoxCodeResult
                key={`${messageIndex}-${partIndex}-tool`}
                input={part.input}
                result={part.output}
                state={part.state}
                annotation={latestAnn}
              />
            );
          }

          case 'tool-box_browse_page': {
            return (
              <SearchLoadingState
                key={`${messageIndex}-${partIndex}-tool`}
                icon={Globe}
                text={part.state === 'output-available' ? 'Browsed pages' : 'Browsing pages...'}
                color="blue"
              />
            );
          }

          default:
            return <DynamicToolInvocationCard part={part} compact={true} />;
        }
      } else {
        // Legacy tool invocation without state - show as loading or fallback
        console.warn('Legacy tool part without state:', part);
        return (
          <div
            key={`${messageIndex}-${partIndex}-tool-legacy`}
            className="my-4 p-4 bg-neutral-50 dark:bg-neutral-900 rounded-lg"
          >
            <h3 className="font-medium mb-2">Tool: Unknown</h3>
            <pre className="text-xs overflow-auto">{JSON.stringify(part, null, 2)}</pre>
          </div>
        );
      }
    }

    // Log unhandled part types for debugging
    console.log(
      'Unhandled part type:',
      typeof part === 'object' && part !== null && 'type' in part ? part.type : 'unknown',
      part,
    );

    return null;
  },
  (prevProps: MessagePartRendererProps, nextProps: MessagePartRendererProps) => {
    const areEqual =
      isEqual(prevProps.part, nextProps.part) &&
      prevProps.messageIndex === nextProps.messageIndex &&
      prevProps.partIndex === nextProps.partIndex &&
      isEqual(prevProps.parts, nextProps.parts) &&
      isEqual(prevProps.message, nextProps.message) &&
      prevProps.status === nextProps.status &&
      prevProps.hasActiveToolInvocations === nextProps.hasActiveToolInvocations &&
      prevProps.user?.id === nextProps.user?.id &&
      prevProps.isOwner === nextProps.isOwner &&
      prevProps.selectedVisibilityType === nextProps.selectedVisibilityType &&
      prevProps.chatId === nextProps.chatId &&
      isEqual(prevProps.annotations, nextProps.annotations);

    // Debug logging (can be removed in production)
    if (!areEqual) {
      console.log('MessagePartRenderer re-rendering');
    }

    return areEqual;
  },
);

MessagePartRenderer.displayName = 'MessagePartRenderer';

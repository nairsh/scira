// /components/message-parts/mcp-structured-content.tsx
// MCP structured content rendering: formatDynamicToolName, getDynamicStepState, getDynamicOutputText,
// McpInputPill, StructuredContentTable, StructuredContentView, McpOutputBlock
import React, { useState, useMemo } from 'react';
import { MarkdownRenderer } from '@/components/markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { cn } from '@/lib/utils';

export function formatDynamicToolName(partType: string, dynamicToolName?: string) {
  const normalizedName =
    partType === 'dynamic-tool' ? dynamicToolName || 'dynamic_tool' : partType.replace(/^tool-/, '');
  if (normalizedName.startsWith('mcp_')) {
    // Strip mcp_<server_slug>_ prefix, keep just the tool name
    const withoutMcp = normalizedName.replace(/^mcp_[^_]+_/, '');
    return withoutMcp.replace(/_/g, ' ');
  }
  return normalizedName.replace(/_/g, ' ');
}

export function getDynamicStepState(part: any): 'loading' | 'done' | 'error' {
  if (part.state === 'output-error') return 'error';
  if (part.state === 'output-available') return 'done';
  return 'loading';
}

export function getDynamicOutputText(output: any): string | null {
  if (!output) return null;
  if (typeof output === 'string') return output;
  if (typeof output?.text === 'string') return output.text;

  if (Array.isArray(output?.content)) {
    const textParts = output.content
      .map((contentPart: any) => {
        if (typeof contentPart === 'string') return contentPart;
        if (contentPart?.type === 'text' && typeof contentPart?.text === 'string') return contentPart.text;
        return null;
      })
      .filter((value: string | null): value is string => Boolean(value));

    if (textParts.length > 0) {
      return textParts.join('\n\n');
    }
  }

  return null;
}

// Pill that shows inline input params (e.g. query="…") like other tool headers
export const McpInputPill = ({ input }: { input: Record<string, unknown> }) => {
  const entries = Object.entries(input).slice(0, 3);
  if (!entries.length) return null;

  function formatValue(val: unknown): string {
    if (val === null || val === undefined) return 'null';
    if (typeof val === 'string') return val;
    if (typeof val === 'number' || typeof val === 'boolean') return String(val);
    try {
      return JSON.stringify(val);
    } catch {
      return String(val);
    }
  }

  return (
    <div className="flex items-center gap-1.5 flex-wrap mt-1.5 mb-2">
      {entries.map(([key, val]) => (
        <span
          key={key}
          className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted px-1.5 py-0.5 text-[10px] text-foreground max-w-[220px] truncate"
        >
          <span className="text-muted-foreground">{key}</span>
          <span className="truncate">{formatValue(val).slice(0, 60)}</span>
        </span>
      ))}
    </div>
  );
};

export const STRUCTURED_CONTENT_BLOCKLIST = new Set([
  '__scira_mcp_app',
  'SYSTEM_MESSAGE',
  'system_message',
  'systemMessage',
  '_meta',
  '__meta',
  '__internal',
  'requiresApproval',
  'approvalToken',
  'instructions',
]);

export function extractStructuredContent(output: unknown): Record<string, unknown> | null {
  if (!output || typeof output !== 'object') return null;
  const obj = output as Record<string, unknown>;
  const sc = obj.structuredContent;
  if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return null;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sc as Record<string, unknown>)) {
    if (!STRUCTURED_CONTENT_BLOCKLIST.has(k) && !k.startsWith('__')) {
      cleaned[k] = v;
    }
  }
  if (Object.keys(cleaned).length === 0) return null;
  return cleaned;
}

export function isMarkdownLike(val: unknown): val is string {
  if (typeof val !== 'string' || val.length < 10) return false;
  return /[*_`#\n\[\]]/.test(val) || val.includes('\n');
}

export function isTableLike(val: unknown): val is Record<string, unknown>[] {
  if (!Array.isArray(val) || val.length === 0) return false;
  return val.every((item) => item !== null && typeof item === 'object' && !Array.isArray(item));
}

export const StructuredContentTable = ({ rows }: { rows: Record<string, unknown>[] }) => {
  const cols = useMemo(() => {
    const keys = new Set<string>();
    rows.slice(0, 20).forEach((row) => Object.keys(row).forEach((k) => keys.add(k)));
    return Array.from(keys).slice(0, 8);
  }, [rows]);

  return (
    <div className="overflow-x-auto rounded-md border border-border/50">
      <table className="w-full text-[11px] border-collapse">
        <thead>
          <tr className="bg-muted/40 border-b border-border/50">
            {cols.map((col) => (
              <th
                key={col}
                className="px-2.5 py-1.5 text-left font-medium text-muted-foreground uppercase tracking-wide whitespace-nowrap"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 50).map((row, i) => (
            <tr key={i} className={cn('border-b border-border/30 last:border-0', i % 2 === 0 ? '' : 'bg-muted/20')}>
              {cols.map((col) => {
                const val = row[col];
                const display =
                  val === null || val === undefined ? '—' : typeof val === 'object' ? JSON.stringify(val) : String(val);
                return (
                  <td key={col} className="px-2.5 py-1.5 text-foreground/80 max-w-[200px] truncate">
                    {display}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 50 && (
        <div className="px-2.5 py-1.5 text-[10px] text-muted-foreground/60 border-t border-border/30">
          Showing 50 of {rows.length} rows
        </div>
      )}
    </div>
  );
};

export const StructuredContentView = ({ data }: { data: Record<string, unknown> }) => {
  const entries = Object.entries(data);

  // Single markdown string value
  if (entries.length === 1 && isMarkdownLike(entries[0][1])) {
    return (
      <div className="px-3.5 py-2.5 text-[12px] leading-relaxed text-foreground/85 prose-sm max-w-none">
        <MarkdownRenderer content={entries[0][1] as string} />
      </div>
    );
  }

  return (
    <div className="px-3.5 py-2.5 space-y-2.5">
      {entries.map(([key, val]) => {
        if (isTableLike(val)) {
          return (
            <div key={key} className="space-y-1.5">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide block">{key}</span>
              <StructuredContentTable rows={val as Record<string, unknown>[]} />
            </div>
          );
        }

        if (isMarkdownLike(val)) {
          return (
            <div key={key} className="space-y-0.5">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{key}</span>
              <div className="text-[12px] leading-relaxed text-foreground/85 pl-0.5">
                <MarkdownRenderer content={val} />
              </div>
            </div>
          );
        }

        if (Array.isArray(val)) {
          return (
            <div key={key} className="space-y-1">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{key}</span>
              <div className="flex flex-wrap gap-1">
                {(val as unknown[]).slice(0, 30).map((item, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center rounded-sm border border-border bg-muted px-1.5 py-0.5 text-[10px] text-foreground/80 max-w-[180px] truncate"
                  >
                    {typeof item === 'object' ? JSON.stringify(item) : String(item)}
                  </span>
                ))}
                {val.length > 30 && (
                  <span className="text-[10px] text-muted-foreground/60">+{val.length - 30} more</span>
                )}
              </div>
            </div>
          );
        }

        if (typeof val === 'boolean') {
          return (
            <div key={key} className="flex items-center gap-2">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{key}</span>
              <span
                className={cn(
                  'text-[10px] font-medium rounded px-1.5 py-0.5 border',
                  val
                    ? 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                    : 'text-muted-foreground bg-muted/50 border-border/50',
                )}
              >
                {String(val)}
              </span>
            </div>
          );
        }

        if (typeof val === 'number') {
          return (
            <div key={key} className="flex items-baseline gap-2">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide shrink-0">
                {key}
              </span>
              <span className="text-[12px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">{val}</span>
            </div>
          );
        }

        if (typeof val === 'object' && val !== null) {
          return (
            <div key={key} className="space-y-0.5">
              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">{key}</span>
              <div className="rounded-md bg-muted/40 border border-border/40 px-2.5 py-1.5 text-[11px] text-foreground/80 font-mono whitespace-pre-wrap break-all">
                {JSON.stringify(val, null, 2)}
              </div>
            </div>
          );
        }

        // Plain string / null / undefined
        const display = val === null || val === undefined ? '—' : String(val);
        return (
          <div key={key} className="flex gap-3 items-start">
            <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide shrink-0 pt-px min-w-[80px]">
              {key}
            </span>
            <span className="text-[12px] text-foreground/85 break-all">{display}</span>
          </div>
        );
      })}
    </div>
  );
};

export const McpOutputBlock = ({ output }: { output: unknown }) => {
  const [showRaw, setShowRaw] = useState(false);
  const structuredContent = useMemo(() => extractStructuredContent(output), [output]);

  const codeString = useMemo(() => (typeof output === 'string' ? output : JSON.stringify(output, null, 2)), [output]);

  if (structuredContent && !showRaw) {
    return (
      <div>
        <StructuredContentView data={structuredContent} />
        <div className="px-3.5 pb-2.5">
          <button
            type="button"
            onClick={() => setShowRaw(true)}
            className="text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
          >
            Show raw
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="px-3.5 py-2.5 max-h-64 overflow-y-auto">
      {structuredContent && (
        <div className="mb-1.5 flex justify-end">
          <button
            type="button"
            onClick={() => setShowRaw(false)}
            className="text-[10px] text-muted-foreground/50 hover:text-muted-foreground transition-colors"
          >
            Show structured
          </button>
        </div>
      )}
      <SyntaxHighlighter
        language="json"
        useInlineStyles={false}
        customStyle={{
          margin: 0,
          padding: '0.625rem',
          fontSize: '11px',
          lineHeight: '1.5',
          borderRadius: '0.375rem',
          background: 'transparent',
        }}
        className="bg-muted/50! rounded-md **:text-shadow-none! [&_.token.property]:text-primary [&_.token.string]:text-emerald-600 dark:[&_.token.string]:text-emerald-400 [&_.token.number]:text-amber-600 dark:[&_.token.number]:text-amber-400 [&_.token.boolean]:text-violet-600 dark:[&_.token.boolean]:text-violet-400 [&_.token.null]:text-muted-foreground [&_.token.punctuation]:text-muted-foreground [&_.token.operator]:text-muted-foreground [&_code]:text-foreground/80 [&_pre]:whitespace-pre-wrap! [&_pre]:wrap-break-word! [&_pre]:overflow-wrap-anywhere! [&_code]:whitespace-pre-wrap! [&_code]:wrap-break-word! [&_code]:overflow-wrap-anywhere!"
        wrapLongLines
      >
        {codeString}
      </SyntaxHighlighter>
    </div>
  );
};


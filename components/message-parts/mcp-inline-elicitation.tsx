// /components/message-parts/mcp-inline-elicitation.tsx
// MCP inline elicitation types, helpers, and McpInlineElicitationCard component
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { sileo } from 'sileo';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { ReasoningUIPart, DataUIPart } from 'ai';
import type { ChatMessage, CustomUIDataTypes } from '@/lib/types';
import type { UseChatHelpers } from '@ai-sdk/react';

export type McpTimelineEntry =
  | { kind: 'tool'; part: any; originalIndex: number; id: string }
  | { kind: 'reasoning'; text: string; state?: ReasoningUIPart['state']; id: string }
  | { kind: 'text'; text: string; id: string };

export interface InlineElicitationData {
  elicitationId: string;
  serverName: string;
  message: string;
  mode: 'form' | 'url';
  requestedSchema?: unknown;
  url?: string;
}

export interface InlineSchemaProperty {
  type?: string;
  title?: string;
  description?: string;
  default?: unknown;
  enum?: string[];
  oneOf?: Array<{ const: string; title: string }>;
  format?: string;
}

export interface InlineRequestedSchema {
  type?: string;
  properties?: Record<string, InlineSchemaProperty>;
  required?: string[];
}

export function parseInlineSchema(raw: unknown): InlineRequestedSchema {
  if (!raw || typeof raw !== 'object') return {};
  return raw as InlineRequestedSchema;
}

export function getInlineDefaultValue(prop: InlineSchemaProperty): unknown {
  if (prop.default !== undefined) return prop.default;
  if (prop.type === 'boolean') return false;
  if (prop.type === 'number' || prop.type === 'integer') return undefined;
  return '';
}

export function buildInlineElicitationContent(
  values: Record<string, unknown>,
  properties: Record<string, InlineSchemaProperty>,
) {
  const content: Record<string, unknown> = {};

  for (const [name, prop] of Object.entries(properties)) {
    const raw = values[name];
    if (raw === undefined || raw === null || raw === '') continue;

    if (prop.type === 'boolean') {
      content[name] = Boolean(raw);
      continue;
    }
    if (prop.type === 'number' || prop.type === 'integer') {
      const numeric = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(numeric)) continue;
      content[name] = prop.type === 'integer' ? Math.trunc(numeric) : numeric;
      continue;
    }
    content[name] = String(raw);
  }

  return content;
}

export function getPendingInlineElicitations(
  dataStream: DataUIPart<CustomUIDataTypes>[],
  ignoredIds: Set<string>,
): InlineElicitationData[] {
  const doneIds = new Set<string>();
  const seenIds = new Set<string>();
  const pending: InlineElicitationData[] = [];

  // First pass: collect all done IDs
  for (const part of dataStream) {
    if (part?.type === 'data-mcp_elicitation_done') {
      const doneId = part.data?.elicitationId;
      if (doneId) doneIds.add(doneId);
    }
  }

  // Second pass: collect unique pending elicitations in order
  for (const part of dataStream) {
    if (part?.type !== 'data-mcp_elicitation') continue;
    const elicitation = part.data as InlineElicitationData;
    if (!elicitation?.elicitationId) continue;
    if (ignoredIds.has(elicitation.elicitationId)) continue;
    if (doneIds.has(elicitation.elicitationId)) continue;
    if (seenIds.has(elicitation.elicitationId)) continue;
    seenIds.add(elicitation.elicitationId);
    pending.push(elicitation);
  }

  return pending;
}

export function McpInlineElicitationCard({
  elicitation,
  onResolved,
}: {
  elicitation: InlineElicitationData;
  onResolved: (elicitationId: string) => void;
}) {
  const [submitting, setSubmitting] = useState<'accept' | 'decline' | 'cancel' | null>(null);
  const schema = useMemo(() => parseInlineSchema(elicitation.requestedSchema), [elicitation.requestedSchema]);
  const properties = schema.properties ?? {};
  const requiredFields = schema.required ?? [];
  const hasFields = elicitation.mode === 'form' && Object.keys(properties).length > 0;
  const [values, setValues] = useState<Record<string, unknown>>({});

  useEffect(() => {
    const nextValues = Object.fromEntries(Object.entries(properties).map(([k, p]) => [k, getInlineDefaultValue(p)]));
    setValues(nextValues);
  }, [elicitation.elicitationId, properties]);

  const respond = async (action: 'accept' | 'decline' | 'cancel') => {
    if (submitting) return;
    setSubmitting(action);
    try {
      if (action === 'accept' && elicitation.mode === 'url' && elicitation.url) {
        window.open(elicitation.url, '_blank', 'noopener,noreferrer');
      }
      const content =
        action === 'accept' && elicitation.mode === 'form'
          ? buildInlineElicitationContent(values, properties)
          : undefined;
      const response = await fetch('/api/mcp/elicitation/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          elicitationId: elicitation.elicitationId,
          action,
          content,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = payload?.error || payload?.message || 'Could not submit approval response.';
        // Server-side resolver already gone (timed out / already handled). Remove stale inline card.
        if (response.status === 404 && /not found|already resolved/i.test(String(message))) {
          onResolved(elicitation.elicitationId);
          return;
        }
        throw new Error(message);
      }
      onResolved(elicitation.elicitationId);
    } catch (error) {
      sileo.error({
        title: 'Action failed',
        description: error instanceof Error ? error.message : 'Could not submit approval response.',
      });
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="space-y-2.5 pt-0.5">
      <p className="text-[12px] text-foreground/80 leading-relaxed text-pretty">{elicitation.message}</p>

      {hasFields && (
        <div className="space-y-2.5">
          {Object.entries(properties).map(([name, prop]) => {
            const label = prop.title || name;
            const value = values[name];
            const isEnum = Array.isArray(prop.enum) && prop.enum.length > 0;
            const isOneOf = Array.isArray(prop.oneOf) && prop.oneOf.length > 0;

            if (prop.type === 'boolean') {
              return (
                <div
                  key={name}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border/50 bg-muted/20 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-foreground/90 leading-snug">
                      {label}
                      {requiredFields.includes(name) ? <span className="text-destructive ml-1">*</span> : null}
                    </p>
                    {prop.description ? (
                      <p className="text-[11px] text-muted-foreground text-pretty mt-0.5">{prop.description}</p>
                    ) : null}
                  </div>
                  <Switch
                    checked={Boolean(value ?? false)}
                    onCheckedChange={(checked) => setValues((prev) => ({ ...prev, [name]: checked }))}
                  />
                </div>
              );
            }

            if (isEnum || isOneOf) {
              const options = isEnum
                ? prop.enum!.map((opt) => ({ value: opt, label: opt }))
                : prop.oneOf!.map((opt) => ({ value: opt.const, label: opt.title }));
              return (
                <div key={name} className="space-y-1.5">
                  <p className="text-[11px] text-muted-foreground">
                    {label}
                    {requiredFields.includes(name) ? <span className="text-destructive ml-1">*</span> : null}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setValues((prev) => ({ ...prev, [name]: opt.value }))}
                        className={cn(
                          'px-2.5 py-1 rounded-md text-[11px] border transition-colors',
                          value === opt.value
                            ? 'bg-foreground text-background border-foreground'
                            : 'bg-background/60 text-muted-foreground border-border/60 hover:border-foreground/30',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            }

            const inputType =
              prop.type === 'number' || prop.type === 'integer'
                ? 'number'
                : prop.format === 'email'
                  ? 'email'
                  : prop.format === 'uri'
                    ? 'url'
                    : 'text';

            return (
              <div key={name} className="space-y-1.5">
                <p className="text-[11px] text-muted-foreground">
                  {label}
                  {requiredFields.includes(name) ? <span className="text-destructive ml-1">*</span> : null}
                </p>
                {prop.description ? (
                  <p className="text-[11px] text-muted-foreground/60 text-pretty">{prop.description}</p>
                ) : null}
                <Input
                  type={inputType}
                  className="h-7 text-[12px] bg-background/60"
                  value={String(value ?? '')}
                  onChange={(e) => setValues((prev) => ({ ...prev, [name]: e.target.value }))}
                />
              </div>
            );
          })}
        </div>
      )}

      {elicitation.mode === 'url' && elicitation.url && (
        <p className="text-[11px] text-muted-foreground/70 break-all font-mono">{elicitation.url}</p>
      )}

      <div className="flex items-center gap-1.5 pt-0.5">
        <Button
          size="sm"
          className="h-7 px-3 text-[11px] rounded-lg"
          disabled={Boolean(submitting)}
          onClick={() => respond('accept')}
        >
          {submitting === 'accept' ? <Loader2 className="size-3 animate-spin" /> : <Check className="size-3" />}
          {elicitation.mode === 'url' ? 'Open' : hasFields ? 'Submit' : 'Approve'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 px-3 text-[11px] rounded-lg"
          disabled={Boolean(submitting)}
          onClick={() => respond('decline')}
        >
          {submitting === 'decline' ? <Loader2 className="size-3 animate-spin" /> : null}
          Decline
        </Button>
        <button
          type="button"
          disabled={Boolean(submitting)}
          onClick={() => respond('cancel')}
          className="text-[11px] text-muted-foreground/60 hover:text-muted-foreground transition-colors disabled:opacity-40 px-1"
        >
          {submitting === 'cancel' ? <Loader2 className="size-3 animate-spin inline mr-1" /> : null}
          Cancel
        </button>
      </div>
    </div>
  );
}


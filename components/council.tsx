'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Loader2, XCircle } from 'lucide-react';
import { sileo } from 'sileo';

import { MarkdownRenderer } from '@/components/markdown';
import { ProviderIcon } from '@/components/ui/model-selector';
import { getModelProvider } from '@/ai/models';
import { cn } from '@/lib/utils';
import type { DataCouncilPart, CouncilSynthesis } from '@/lib/types';

type CouncilData = DataCouncilPart['data'];
type MemberStatus = Extract<CouncilData, { kind: 'member_status' }>;
type MemberResponse = Extract<CouncilData, { kind: 'member_response' }>;
type SynthesisStatus = Extract<CouncilData, { kind: 'synthesis_status' }>;

interface CouncilState {
  statuses: MemberStatus[];
  responses: Map<string, MemberResponse>;
  synthesisStatus: SynthesisStatus | null;
  synthesis: CouncilSynthesis | null;
}

function reduceCouncilParts(parts: CouncilData[]): CouncilState {
  const statuses = new Map<string, MemberStatus>();
  const responses = new Map<string, MemberResponse>();
  let synthesisStatus: SynthesisStatus | null = null;
  let synthesis: CouncilSynthesis | null = null;

  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    switch (part.kind) {
      case 'member_status':
        statuses.set(part.memberId, part);
        break;
      case 'member_response':
        responses.set(part.memberId, part);
        break;
      case 'synthesis_status':
        synthesisStatus = part;
        break;
      case 'synthesis':
        synthesis = part.synthesis;
        break;
    }
  }

  return { statuses: Array.from(statuses.values()), responses, synthesisStatus, synthesis };
}

function memberDisplayName(status: MemberStatus | MemberResponse): string {
  return status.reasoning ? `${status.label} · Reasoning` : status.label;
}

function MemberCard({
  status,
  hasResponse,
  isOpen,
  onViewResponse,
}: {
  status: MemberStatus;
  hasResponse: boolean;
  isOpen: boolean;
  onViewResponse: () => void;
}) {
  const provider = getModelProvider(status.model);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-card px-3.5 py-3">
      <div className="flex items-center justify-center size-8 rounded-lg bg-secondary/60 shrink-0">
        <ProviderIcon provider={provider} size={16} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium truncate">{memberDisplayName(status)}</div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-muted-foreground">
          {status.status === 'running' && <Loader2 className="size-3 animate-spin shrink-0" />}
          {status.status === 'completed' && <Check className="size-3 text-emerald-500 shrink-0" />}
          {status.status === 'error' && <XCircle className="size-3 text-destructive shrink-0" />}
          <span className="truncate">
            {status.status === 'error'
              ? status.error || 'Failed'
              : status.status === 'completed'
                ? 'Completed'
                : status.statusText || 'Working…'}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {typeof status.steps === 'number' && status.steps > 0 && (
          <span className="text-[10px] text-muted-foreground/70 tabular-nums">
            {status.steps} {status.steps === 1 ? 'step' : 'steps'}
          </span>
        )}
        {status.status === 'completed' && hasResponse && (
          <button
            type="button"
            onClick={onViewResponse}
            className="text-[11px] font-medium text-primary hover:underline whitespace-nowrap"
          >
            {isOpen ? 'Hide response' : 'View response ›'}
          </button>
        )}
      </div>
    </div>
  );
}

function SectionTable({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border/60">
      <table className="w-full text-[12px] border-collapse [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground [&_th]:px-3 [&_th]:py-2 [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_tr]:border-b [&_tr]:border-border/40 [&_tbody_tr:last-child]:border-0">
        {children}
      </table>
    </div>
  );
}

/** Inline markdown (links, bold) inside table cells. */
function CellMarkdown({ text }: { text: string }) {
  return (
    <div className="prose-sm [&_p]:m-0 [&_a]:text-primary [&_a]:no-underline hover:[&_a]:underline">
      <MarkdownRenderer content={text} />
    </div>
  );
}

function replaceMemberIds(text: string, memberById: Map<string, MemberStatus>): string {
  return text.replace(/\bm\d+\b/g, (memberId) => memberById.get(memberId)?.label ?? memberId);
}

function SynthesisDashboard({
  synthesis,
  statuses,
}: {
  synthesis: CouncilSynthesis;
  statuses: MemberStatus[];
}) {
  const memberById = useMemo(() => new Map(statuses.map((status) => [status.memberId, status])), [statuses]);
  const labelOf = (memberId: string) => memberById.get(memberId)?.label ?? memberId;
  const prose = (text: string) => replaceMemberIds(text, memberById);

  return (
    <div className="space-y-5">
      {synthesis.agreements.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Where models agree</h3>
          <SectionTable>
            <thead>
              <tr>
                <th className="min-w-40">Finding</th>
                {statuses.map((status) => (
                  <th key={status.memberId} className="w-8 text-center!">
                    <span className="inline-flex justify-center" title={status.label}>
                      <ProviderIcon provider={getModelProvider(status.model)} size={13} />
                    </span>
                  </th>
                ))}
                <th className="min-w-56">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {synthesis.agreements.map((agreement, index) => (
                <tr key={index}>
                  <td className="font-medium">{agreement.finding}</td>
                  {statuses.map((status) => (
                    <td key={status.memberId} className="text-center">
                      {agreement.members.includes(status.memberId) ? (
                        <Check className="size-3.5 text-emerald-500 inline" />
                      ) : (
                        <span className="text-muted-foreground/40">—</span>
                      )}
                    </td>
                  ))}
                  <td className="text-muted-foreground">
                    <CellMarkdown text={prose(agreement.evidence)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </SectionTable>
        </section>
      )}

      {synthesis.disagreements.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Where models disagree</h3>
          <SectionTable>
            <thead>
              <tr>
                <th className="min-w-32">Topic</th>
                {statuses.map((status) => (
                  <th key={status.memberId} className="min-w-40">
                    <span className="inline-flex items-center gap-1.5">
                      <ProviderIcon provider={getModelProvider(status.model)} size={12} />
                      {status.label}
                    </span>
                  </th>
                ))}
                <th className="min-w-40">Why they differ</th>
              </tr>
            </thead>
            <tbody>
              {synthesis.disagreements.map((disagreement, index) => {
                const positionByMember = new Map(
                  disagreement.positions.map((position) => [position.memberId, position.summary]),
                );
                return (
                  <tr key={index}>
                    <td className="font-medium">{disagreement.topic}</td>
                    {statuses.map((status) => (
                      <td key={status.memberId} className="text-muted-foreground">
                        {positionByMember.get(status.memberId) ? (
                          prose(positionByMember.get(status.memberId)!)
                        ) : (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </td>
                    ))}
                    <td className="text-muted-foreground">{prose(disagreement.whyTheyDiffer)}</td>
                  </tr>
                );
              })}
            </tbody>
          </SectionTable>
        </section>
      )}

      {synthesis.uniqueFindings.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Unique discoveries</h3>
          <SectionTable>
            <thead>
              <tr>
                <th className="min-w-28">Model</th>
                <th className="min-w-56">Unique finding</th>
                <th className="min-w-40">Why it matters</th>
              </tr>
            </thead>
            <tbody>
              {synthesis.uniqueFindings.map((finding, index) => (
                <tr key={index}>
                  <td>
                    <span className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap">
                      <ProviderIcon
                        provider={getModelProvider(memberById.get(finding.memberId)?.model ?? finding.memberId)}
                        size={12}
                      />
                      {labelOf(finding.memberId)}
                    </span>
                  </td>
                  <td className="text-muted-foreground">
                    <CellMarkdown text={prose(finding.finding)} />
                  </td>
                  <td className="text-muted-foreground">{prose(finding.whyItMatters)}</td>
                </tr>
              ))}
            </tbody>
          </SectionTable>
        </section>
      )}

      {synthesis.highConfidence && (
        <section className="rounded-lg border border-border/60 px-4 py-3">
          <p className="text-[13px] leading-relaxed">
            <span className="font-semibold">High confidence: </span>
            {prose(synthesis.highConfidence)}
          </p>
        </section>
      )}

      <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground border-t border-border/40 pt-3">
        <span className="truncate">
          Report prepared by comparing {statuses.map((status) => status.label).join(', ')}
        </span>
        {synthesis.totalSources > 0 && (
          <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 font-medium">
            {synthesis.totalSources} sources
          </span>
        )}
      </div>
    </div>
  );
}

function FullResponse({
  response,
  refCallback,
}: {
  response: MemberResponse;
  refCallback: (element: HTMLDivElement | null) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div ref={refCallback} className="rounded-xl border border-border/60 overflow-hidden scroll-mt-20">
      <div className="flex items-center gap-2.5 px-4 py-2.5 bg-secondary/40 border-b border-border/40">
        <ProviderIcon provider={getModelProvider(response.model)} size={14} />
        <span className="text-[13px] font-medium flex-1 truncate">{memberDisplayName(response)}</span>
        {response.sourceCount > 0 && (
          <span className="text-[10px] text-muted-foreground">{response.sourceCount} sources</span>
        )}
        <button
          type="button"
          aria-label="Copy response"
          className="text-muted-foreground hover:text-foreground transition-colors p-1"
          onClick={() => {
            navigator.clipboard.writeText(response.text);
            sileo.success({ title: 'Response copied' });
          }}
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={collapsed ? 'Expand response' : 'Collapse response'}
          className="text-muted-foreground hover:text-foreground transition-colors p-1"
          onClick={() => setCollapsed((value) => !value)}
        >
          <ChevronDown className={cn('size-3.5 transition-transform', collapsed && '-rotate-90')} />
        </button>
      </div>
      {!collapsed && (
        <div className="px-4 py-3">
          <MarkdownRenderer content={response.text} />
        </div>
      )}
    </div>
  );
}

export function Council({ parts, isStreaming }: { parts: CouncilData[]; isStreaming: boolean }) {
  const { statuses, responses, synthesisStatus, synthesis } = useMemo(() => reduceCouncilParts(parts), [parts]);
  const [openMemberId, setOpenMemberId] = useState<string | null>(null);
  const responseRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const scrollToResponse = (memberId: string) => {
    setOpenMemberId((current) => (current === memberId ? null : memberId));
    window.setTimeout(() => {
      responseRefs.current.get(memberId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 0);
  };

  if (statuses.length === 0) {
    return isStreaming ? (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
        <Loader2 className="size-4 animate-spin" />
        Convening the model council…
      </div>
    ) : null;
  }

  return (
    <div className="space-y-4 my-2">
      <div className="space-y-2">
        {statuses.map((status) => {
          const response = responses.get(status.memberId);
          const isOpen = openMemberId === status.memberId;
          return (
            <div key={status.memberId} className="space-y-2">
              <MemberCard
                status={status}
                hasResponse={Boolean(response)}
                isOpen={isOpen}
                onViewResponse={() => scrollToResponse(status.memberId)}
              />
              {isOpen && response && (
                <FullResponse
                  response={response}
                  refCallback={(element) => {
                    if (element) responseRefs.current.set(response.memberId, element);
                    else responseRefs.current.delete(response.memberId);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {synthesisStatus?.status === 'running' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-border/60 bg-card px-3.5 py-3 text-[13px] text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Synthesizing responses…
        </div>
      )}
      {synthesisStatus?.status === 'error' && (
        <div className="flex items-center gap-2.5 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-3 text-[13px] text-destructive">
          <XCircle className="size-4" />
          {synthesisStatus.error || 'Synthesis failed'}
        </div>
      )}

      {synthesis && <SynthesisDashboard synthesis={synthesis} statuses={statuses} />}

    </div>
  );
}

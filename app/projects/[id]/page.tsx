'use client';

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, FileText, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { sileo } from 'sileo';
import { v7 as uuidv7 } from 'uuid';
import { useLocalStorage } from '@/hooks/use-local-storage';

import { SidebarLayout } from '@/components/sidebar-layout';
import { useUser } from '@/contexts/user-context';
import FormComponent from '@/components/ui/form-component';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, detectFileType, inferDocumentMediaType, type SearchGroupId } from '@/lib/utils';
import { finalizeDocumentUpload } from '@/lib/finalize-document-upload';
import type { ReasoningEffortPreference } from '@/ai/models';
import type { CouncilModelChoice } from '@/lib/types';
import type { LucideIcon } from 'lucide-react';

// Matches FormComponent's local attachment shape (uploaded file metadata).
interface ComposerAttachment {
  name: string;
  contentType?: string;
  mediaType?: string;
  url: string;
  size: number;
  fileId?: string;
}
import { setPendingChatMessage } from '@/lib/pending-chat-message';
import {
  addProjectFileAction,
  deleteProjectFileAction,
  getProjectDetailsAction,
  updateProjectAction,
} from '../actions';

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string | Date): string {
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getProjectFilePresentation(
  mediaType: string | null | undefined,
  fileName: string,
): {
  icon: LucideIcon;
  badgeClassName: string;
  label: string;
} {
  switch (detectFileType(mediaType, fileName)) {
    case 'pdf':
      return { icon: FileText, badgeClassName: 'bg-red-500/10 text-red-600', label: 'PDF' };
    case 'docx':
      return { icon: FileText, badgeClassName: 'bg-blue-500/10 text-blue-600', label: 'DOC' };
    case 'xlsx':
      return { icon: FileText, badgeClassName: 'bg-emerald-500/10 text-emerald-600', label: 'XLS' };
    case 'csv':
      return { icon: FileText, badgeClassName: 'bg-green-500/10 text-green-600', label: 'CSV' };
    default:
      return { icon: FileText, badgeClassName: 'bg-muted text-muted-foreground', label: 'FILE' };
  }
}

/**
 * The real chat composer (FormComponent — model selector, modes, attachments,
 * council picker) hosted on the project page. On submit the composed message
 * is stashed and the user lands in a fresh chat with this project's context,
 * where ChatInterface sends it through the normal streaming flow.
 */
function ProjectComposer({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { user, subscriptionData } = useUser();
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null!);
  const inputRef = useRef<HTMLTextAreaElement>(null!);
  const lastSubmittedQueryRef = useRef<string>('');
  const chatId = useMemo(() => uuidv7(), []);

  // Same persisted keys as ChatInterface so model/mode choices stay in sync.
  const [selectedModel, setSelectedModel] = useLocalStorage('scira-selected-model', 'scira-default');
  const [reasoningEffort, setReasoningEffort] = useLocalStorage<ReasoningEffortPreference>(
    'scira-reasoning-effort',
    'medium',
  );
  const [selectedGroup, setSelectedGroup] = useLocalStorage<SearchGroupId>('scira-selected-group', 'chat');
  const [isMultiAgentModeEnabled, setIsMultiAgentModeEnabled] = useLocalStorage('scira-multi-agent-enabled', false);
  const [councilModels, setCouncilModels] = useLocalStorage<CouncilModelChoice[]>('scira-council-models', []);

  const sendMessage = useCallback(
    async (message: { parts?: Array<Record<string, unknown> & { type: string }> }) => {
      const parts = message?.parts ?? [];
      if (parts.length === 0) return;
      setPendingChatMessage(parts);
      router.push(`/?project=${encodeURIComponent(projectId)}`);
    },
    [projectId, router],
  );

  return (
    <FormComponent
      chatId={chatId}
      user={user ?? null}
      subscriptionData={subscriptionData}
      input={input}
      setInput={setInput}
      attachments={attachments}
      setAttachments={setAttachments}
      fileInputRef={fileInputRef}
      inputRef={inputRef}
      stop={() => {}}
      messages={[]}
      sendMessage={sendMessage as never}
      selectedModel={selectedModel}
      setSelectedModel={setSelectedModel}
      reasoningEffort={reasoningEffort}
      setReasoningEffort={setReasoningEffort}
      resetSuggestedQuestions={() => {}}
      lastSubmittedQueryRef={lastSubmittedQueryRef}
      selectedGroup={selectedGroup}
      setSelectedGroup={setSelectedGroup}
      showExperimentalModels={true}
      status="ready"
      setHasSubmitted={() => {}}
      isTemporaryChatEnabled={false}
      isTemporaryChat={false}
      isTemporaryChatLocked={true}
      setIsTemporaryChatEnabled={() => {}}
      isMultiAgentModeEnabled={Boolean(isMultiAgentModeEnabled)}
      setIsMultiAgentModeEnabled={(value) => {
        const next = typeof value === 'function' ? value(Boolean(isMultiAgentModeEnabled)) : value;
        setIsMultiAgentModeEnabled(Boolean(next));
      }}
      councilModels={councilModels}
      setCouncilModels={setCouncilModels}
    />
  );
}

function InstructionsSection({
  projectId,
  instructions,
  onSaved,
}: {
  projectId: string;
  instructions: string;
  onSaved: () => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(instructions);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isEditing) setDraft(instructions);
  }, [instructions, isEditing]);

  const save = async () => {
    setIsSaving(true);
    const result = await updateProjectAction({ id: projectId, instructions: draft });
    setIsSaving(false);
    if (!result.success) {
      sileo.error({ title: 'Failed to save instructions', description: result.error });
      return;
    }
    setIsEditing(false);
    onSaved();
  };

  return (
    <div className="p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Instructions</h2>
        {!isEditing && (
          <button
            type="button"
            aria-label="Edit instructions"
            onClick={() => setIsEditing(true)}
            className="text-muted-foreground hover:text-foreground transition-colors p-1"
          >
            <Pencil className="size-3.5" />
          </button>
        )}
      </div>
      {isEditing ? (
        <div className="mt-2 space-y-2">
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Instructions the model should follow in every chat of this project…"
            rows={5}
            autoFocus
            className="text-xs"
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={save} disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </div>
      ) : (
        <p
          className={cn(
            'mt-1.5 text-xs leading-relaxed whitespace-pre-wrap',
            instructions ? 'text-muted-foreground' : 'text-muted-foreground/50 italic',
          )}
        >
          {instructions || 'No instructions yet. They apply to every chat in this project.'}
        </p>
      )}
    </div>
  );
}

function ProjectDetail({ projectId }: { projectId: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const queryKey = ['project', projectId] as const;
  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () => getProjectDetailsAction(projectId),
    staleTime: 15 * 1000,
  });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data?.project && hydratedFor !== data.project.id) {
      setName(data.project.name);
      setDescription(data.project.description ?? '');
      setHydratedFor(data.project.id);
    }
  }, [data, hydratedFor]);

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-8 flex gap-6">
        <div className="flex-1 space-y-4">
          <Skeleton className="h-6 w-28 rounded" />
          <Skeleton className="h-9 w-64 rounded" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-40 w-full rounded-lg" />
        </div>
        <Skeleton className="hidden lg:block w-80 h-72 rounded-xl shrink-0" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto w-full px-4 md:px-6 py-16 text-center">
        <p className="text-sm text-muted-foreground">Project not found.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={() => router.push('/projects')}>
          <ArrowLeft className="size-4 mr-1.5" />
          Back to projects
        </Button>
      </div>
    );
  }

  const { project, files, chats } = data;

  const saveMeta = async (updates: { name?: string; description?: string }) => {
    const result = await updateProjectAction({ id: project.id, ...updates });
    if (!result.success) {
      sileo.error({ title: 'Failed to save', description: result.error });
      return;
    }
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ['projects'] });
  };

  const handleUpload = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    const mediaType = inferDocumentMediaType(file.type, file.name) ?? file.type;
    setIsUploading(true);
    try {
      const presignResponse = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name, contentType: mediaType, size: file.size }),
      });
      if (!presignResponse.ok) {
        const body = await presignResponse.json().catch(() => null);
        throw new Error(body?.error || 'Failed to prepare upload');
      }
      const { presignedUrl, url, key, authenticated } = await presignResponse.json();
      const putResponse = await fetch(presignedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mediaType },
        body: file,
      });
      if (!putResponse.ok) throw new Error('Upload failed');
      await finalizeDocumentUpload({
        authenticated,
        key,
        url,
        filename: file.name,
        contentType: mediaType,
        size: file.size,
      });
      const result = await addProjectFileAction({
        projectId: project.id,
        fileName: file.name,
        url,
        mediaType: mediaType || undefined,
        size: file.size,
      });
      if (!result.success) throw new Error(result.error);
      queryClient.invalidateQueries({ queryKey });
    } catch (error) {
      sileo.error({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    const result = await deleteProjectFileAction(fileId);
    if (!result.success) {
      sileo.error({ title: 'Failed to remove file', description: result.error });
      return;
    }
    queryClient.invalidateQueries({ queryKey });
  };

  return (
    <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-6">
      <Link
        href="/projects"
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors rounded-md border border-border/60 px-2.5 py-1.5"
      >
        <ArrowLeft className="size-3" />
        All projects
      </Link>

      <div className="mt-6 flex flex-col lg:flex-row gap-8">
        {/* ── Main column ─────────────────────────────────────────────── */}
        <div className="flex-1 min-w-0">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              if (name.trim() && name !== project.name) saveMeta({ name });
            }}
            className="text-2xl! font-semibold border-transparent px-0 shadow-none focus-visible:border-input focus-visible:px-3 h-auto py-1"
            aria-label="Project name"
          />
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() => {
              if (description !== (project.description ?? '')) saveMeta({ description });
            }}
            placeholder="Add a description…"
            className="mt-0.5 text-sm text-muted-foreground border-transparent px-0 shadow-none focus-visible:border-input focus-visible:px-3 h-auto py-1"
            aria-label="Project description"
          />

          <div className="mt-5">
            <ProjectComposer projectId={project.id} />
          </div>

          <div className="mt-8">
            {chats.length === 0 ? (
              <p className="text-xs text-muted-foreground/70 py-6 text-center border border-dashed rounded-xl">
                No chats yet. Ask something above to start the first one.
              </p>
            ) : (
              <div className="space-y-0.5">
                {chats.map((chat) => (
                  <Link
                    key={chat.id}
                    href={`/search/${chat.id}`}
                    className="flex flex-col justify-center gap-0.5 min-h-14 px-3 py-2.5 hover:bg-secondary/30 rounded-xl transition-colors"
                  >
                    <div className="text-sm font-medium truncate leading-snug">{chat.title}</div>
                    <p className="text-[11px] text-muted-foreground/70 leading-snug">
                      Last message {formatDate(chat.updatedAt)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Right sidebar ───────────────────────────────────────────── */}
        <aside className="w-full lg:w-80 shrink-0">
          <div className="rounded-xl border border-border/60 bg-card divide-y divide-border/50">
            <InstructionsSection
              projectId={project.id}
              instructions={project.instructions ?? ''}
              onSaved={() => queryClient.invalidateQueries({ queryKey })}
            />

            <div className="p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Files</h2>
                <button
                  type="button"
                  aria-label="Upload file"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="text-muted-foreground hover:text-foreground transition-colors p-1 disabled:opacity-50"
                >
                  {isUploading ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.csv,.docx,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files)}
                />
              </div>
              {files.length === 0 ? (
                <p className="mt-1.5 text-xs text-muted-foreground/50 italic">
                  No files yet. The model can search them in every chat of this project.
                </p>
              ) : (
                <div className="mt-2.5 space-y-1.5">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className="group flex items-center gap-2.5 rounded-lg border border-border/50 px-2.5 py-2"
                    >
                      {(() => {
                        const presentation = getProjectFilePresentation(file.mediaType, file.fileName);
                        const Icon = presentation.icon;

                        return (
                          <>
                            <div
                              className={cn(
                                'flex size-9 shrink-0 items-center justify-center rounded-lg border border-black/5 dark:border-white/5',
                                presentation.badgeClassName,
                              )}
                              aria-hidden="true"
                            >
                              <Icon className="size-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <a
                                href={file.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-medium truncate block hover:underline"
                              >
                                {file.fileName}
                              </a>
                              <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground/70">
                                <span className="font-medium tracking-wide">{presentation.label}</span>
                                {file.size ? <span>{formatBytes(file.size)}</span> : null}
                              </div>
                            </div>
                          </>
                        );
                      })()}
                      <button
                        type="button"
                        aria-label={`Remove ${file.fileName}`}
                        onClick={() => handleDeleteFile(file.id)}
                        className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all p-1"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user, isLoading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push('/sign-in');
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <SidebarLayout>
        <div className="max-w-6xl mx-auto w-full px-4 md:px-8 py-8 space-y-4">
          <Skeleton className="h-6 w-28 rounded" />
          <Skeleton className="h-9 w-64 rounded" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </SidebarLayout>
    );
  }

  if (!user) return null;

  return (
    <SidebarLayout>
      <ProjectDetail projectId={id} />
    </SidebarLayout>
  );
}

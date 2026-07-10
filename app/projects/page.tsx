'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, Folder, MessageSquare, FileText, Trash2 } from 'lucide-react';
import { sileo } from 'sileo';

import { SidebarLayout } from '@/components/sidebar-layout';
import { useUser } from '@/contexts/user-context';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { createProjectAction, deleteProjectAction, listProjectsAction } from './actions';

const PROJECTS_QUERY_KEY = ['projects'] as const;

function CreateProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setIsSaving(true);
    const result = await createProjectAction({ name, description, instructions });
    setIsSaving(false);
    if (!result.success) {
      sileo.error({ title: 'Failed to create project', description: result.error });
      return;
    }
    queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
    onOpenChange(false);
    setName('');
    setDescription('');
    setInstructions('');
    router.push(`/projects/${result.project.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New project</DialogTitle>
          <DialogDescription>
            Group chats around a topic with shared files and custom instructions.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="project-name">Name</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Thesis research"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreate();
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-description">Description (optional)</Label>
            <Input
              id="project-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this project about?"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-instructions">Custom instructions (optional)</Label>
            <Textarea
              id="project-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Instructions the model should follow in every chat of this project…"
              rows={4}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={!name.trim() || isSaving}>
            {isSaving ? 'Creating…' : 'Create project'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ProjectsList() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const { data: projects, isLoading } = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: () => listProjectsAction(),
    staleTime: 30 * 1000,
  });

  const handleDelete = async (e: React.MouseEvent, projectId: string, name: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Delete project "${name}"? Chats are kept but detached; project files are removed.`)) return;
    const result = await deleteProjectAction(projectId);
    if (!result.success) {
      sileo.error({ title: 'Failed to delete project', description: result.error });
      return;
    }
    sileo.success({ title: 'Project deleted' });
    queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
  };

  return (
    <div className="w-full min-h-dvh">
      <div className="max-w-3xl mx-auto w-full px-4 md:px-6 py-8">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="text-xl font-semibold">Projects</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Shared context, files, and instructions for related chats.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <FolderPlus className="size-4 mr-1.5" />
            New project
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-2.5">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        ) : !projects || projects.length === 0 ? (
          <Card className="p-10 flex flex-col items-center text-center shadow-none border-dashed">
            <Folder className="size-8 text-muted-foreground/50 mb-3" />
            <p className="text-sm font-medium">No projects yet</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm">
              Create a project to keep related chats together and give the model shared files and instructions.
            </p>
            <Button className="mt-4" size="sm" onClick={() => setCreateOpen(true)}>
              <FolderPlus className="size-4 mr-1.5" />
              Create your first project
            </Button>
          </Card>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {projects.map((project) => (
              <Link key={project.id} href={`/projects/${project.id}`}>
                <Card className="group p-4 shadow-none border-border/60 hover:border-border transition-colors h-full">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex items-center justify-center size-8 rounded-lg bg-secondary/60 shrink-0">
                        <Folder className="size-4 text-foreground/70" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{project.name}</div>
                        {project.description && (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">{project.description}</p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${project.name}`}
                      onClick={(e) => handleDelete(e, project.id, project.name)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive p-1"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-3 mt-3 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="size-3" />
                      {project.chatCount} {project.chatCount === 1 ? 'chat' : 'chats'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileText className="size-3" />
                      {project.fileCount} {project.fileCount === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

export default function ProjectsPage() {
  const { user, isLoading } = useUser();
  const router = useRouter();

  React.useEffect(() => {
    if (!isLoading && !user) {
      router.push('/sign-in');
    }
  }, [user, isLoading, router]);

  if (isLoading) {
    return (
      <SidebarLayout>
        <div className="max-w-3xl mx-auto w-full px-4 md:px-6 py-8 space-y-3">
          <Skeleton className="h-8 w-40 rounded" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </div>
      </SidebarLayout>
    );
  }

  if (!user) return null;

  return (
    <SidebarLayout>
      <ProjectsList />
    </SidebarLayout>
  );
}

'use server';

import { getLightweightUserAuth } from '@/lib/user-data-server';
import {
  addProjectFile,
  createProject,
  deleteProject,
  deleteProjectFile,
  getChatsByProjectId,
  getProjectById,
  getProjectFiles,
  getProjectsByUserId,
  updateChatProject,
  updateProject,
} from '@/lib/db/queries';
import type { Project, ProjectFile } from '@/lib/db/schema';
import { inferDocumentMediaType } from '@/lib/utils';

async function requireUserId(): Promise<string | null> {
  const auth = await getLightweightUserAuth();
  return auth?.userId ?? null;
}

export async function listProjectsAction() {
  const userId = await requireUserId();
  if (!userId) return [];
  return getProjectsByUserId({ userId });
}

export async function createProjectAction(input: { name: string; description?: string; instructions?: string }) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  const name = input.name?.trim();
  if (!name) return { success: false as const, error: 'Project name is required' };
  const project = await createProject({
    userId,
    name: name.slice(0, 120),
    description: input.description?.trim() || null,
    instructions: input.instructions?.trim() || null,
  });
  return { success: true as const, project };
}

export interface ProjectDetails {
  project: Project;
  files: ProjectFile[];
  chats: Awaited<ReturnType<typeof getChatsByProjectId>>;
}

export async function getProjectDetailsAction(projectId: string): Promise<ProjectDetails | null> {
  const userId = await requireUserId();
  if (!userId) return null;
  const project = await getProjectById({ id: projectId, userId });
  if (!project) return null;
  const [files, chats] = await Promise.all([
    getProjectFiles({ projectId }),
    getChatsByProjectId({ projectId, userId }),
  ]);
  return { project, files, chats };
}

export async function updateProjectAction(input: {
  id: string;
  name?: string;
  description?: string | null;
  instructions?: string | null;
}) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  if (input.name !== undefined && !input.name.trim()) {
    return { success: false as const, error: 'Project name cannot be empty' };
  }
  const project = await updateProject({
    id: input.id,
    userId,
    name: input.name?.trim().slice(0, 120),
    description: input.description === undefined ? undefined : input.description?.trim() || null,
    instructions: input.instructions === undefined ? undefined : input.instructions?.trim() || null,
  });
  if (!project) return { success: false as const, error: 'Project not found' };
  return { success: true as const, project };
}

export async function deleteProjectAction(projectId: string) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  const deleted = await deleteProject({ id: projectId, userId });
  return deleted ? { success: true as const } : { success: false as const, error: 'Project not found' };
}

/** Registers an already-uploaded file (via /api/upload) with a project. */
export async function addProjectFileAction(input: {
  projectId: string;
  fileName: string;
  url: string;
  mediaType?: string;
  size?: number;
}) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  const project = await getProjectById({ id: input.projectId, userId });
  if (!project) return { success: false as const, error: 'Project not found' };
  const file = await addProjectFile({
    projectId: input.projectId,
    userId,
    fileName: input.fileName,
    url: input.url,
    mediaType: inferDocumentMediaType(input.mediaType, input.fileName),
    size: input.size ?? null,
  });
  return { success: true as const, file };
}

export async function deleteProjectFileAction(fileId: string) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  const deleted = await deleteProjectFile({ id: fileId, userId });
  if (!deleted) return { success: false as const, error: 'File not found' };
  return { success: true as const, file: deleted };
}

export async function moveChatToProjectAction(input: { chatId: string; projectId: string | null }) {
  const userId = await requireUserId();
  if (!userId) return { success: false as const, error: 'Not signed in' };
  if (input.projectId) {
    const project = await getProjectById({ id: input.projectId, userId });
    if (!project) return { success: false as const, error: 'Project not found' };
  }
  const moved = await updateChatProject({ chatId: input.chatId, userId, projectId: input.projectId });
  return moved ? { success: true as const } : { success: false as const, error: 'Chat not found' };
}

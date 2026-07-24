import 'server-only';

import { createHash } from 'node:crypto';

import { google } from '@ai-sdk/google';
import { CSVReader } from '@vectorstores/readers/csv';
import { DocxReader } from '@vectorstores/readers/docx';
import { PDFReader } from '@vectorstores/readers/pdf';
import { ExcelReader } from '@vectorstores/excel';
import { SentenceSplitter } from '@vectorstores/core';
import { embed, embedMany, generateId } from 'ai';
import { and, cosineDistance, eq, inArray, or, sql } from 'drizzle-orm';

import { maindb } from '@/lib/db';
import { documentIndexChunk, documentIndexFile } from '@/lib/db/schema';

export const DOCUMENT_EMBEDDING_MODEL = 'gemini-embedding-2-preview';
export const DOCUMENT_EMBEDDING_DIMENSIONS = 768;
export const DOCUMENT_CHUNKING_VERSION = 'sentence-v1-size1024-overlap20';

const DOCUMENT_CHUNK_SIZE = 1024;
const DOCUMENT_CHUNK_OVERLAP = 20;
const EMBEDDING_BATCH_SIZE = 100;
const INSERT_BATCH_SIZE = 100;

const FILE_READERS = {
  'application/pdf': () => new PDFReader(),
  'text/csv': () => new CSVReader(),
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': () => new DocxReader(),
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': () =>
    new ExcelReader({
      sheetSpecifier: 0,
      concatRows: true,
      fieldSeparator: ',',
      keyValueSeparator: ':',
    }),
  'application/vnd.ms-excel': () =>
    new ExcelReader({
      sheetSpecifier: 0,
      concatRows: true,
      fieldSeparator: ',',
      keyValueSeparator: ':',
    }),
} as const;

export type SupportedDocumentMimeType = keyof typeof FILE_READERS;

export interface DocumentAttachment {
  url: string;
  contentType: string;
  name?: string;
  fileId?: string;
}

export interface IndexedDocumentAttachment extends DocumentAttachment {
  fileId: string;
}

export interface DocumentSearchResult {
  fileId: string;
  fileName: string;
  url: string;
  content: string;
  score: number;
}

export function isSupportedDocumentMimeType(contentType: string): contentType is SupportedDocumentMimeType {
  return contentType in FILE_READERS;
}

function buildIndexKey(contentHash: string) {
  return `${contentHash}:${DOCUMENT_EMBEDDING_MODEL}:${DOCUMENT_CHUNKING_VERSION}`;
}

function getGoogleEmbeddingOptions(taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY') {
  return {
    google: {
      outputDimensionality: DOCUMENT_EMBEDDING_DIMENSIONS,
      taskType,
    },
  };
}

async function downloadAndChunkDocument(input: { url: string; contentType: SupportedDocumentMimeType }) {
  const response = await fetch(input.url);
  if (!response.ok) {
    throw new Error(`Failed to fetch uploaded document: ${response.status} ${response.statusText}`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentHash = createHash('sha256').update(bytes).digest('hex');
  const documents = await FILE_READERS[input.contentType]().loadDataAsContent(bytes);
  const splitter = new SentenceSplitter({
    chunkSize: DOCUMENT_CHUNK_SIZE,
    chunkOverlap: DOCUMENT_CHUNK_OVERLAP,
  });
  const nodes = splitter.getNodesFromDocuments(documents);
  const chunks = nodes.map((node) => node.text.trim()).filter(Boolean);

  if (chunks.length === 0) {
    throw new Error('The uploaded document did not contain any searchable text');
  }

  return { contentHash, chunks };
}

export async function indexUploadedDocument(input: {
  userId: string;
  url: string;
  fileName: string;
  contentType: string;
}) {
  if (!isSupportedDocumentMimeType(input.contentType)) {
    throw new Error(`Unsupported document type: ${input.contentType}`);
  }

  const [existing] = await maindb
    .select({
      id: documentIndexFile.id,
      indexKey: documentIndexFile.indexKey,
      status: documentIndexFile.status,
      chunkCount: documentIndexFile.chunkCount,
    })
    .from(documentIndexFile)
    .where(
      and(
        eq(documentIndexFile.userId, input.userId),
        eq(documentIndexFile.url, input.url),
        eq(documentIndexFile.embeddingModel, DOCUMENT_EMBEDDING_MODEL),
        eq(documentIndexFile.chunkingVersion, DOCUMENT_CHUNKING_VERSION),
      ),
    )
    .limit(1);

  if (existing?.status === 'ready') {
    return {
      fileId: existing.id,
      indexKey: existing.indexKey,
      chunkCount: existing.chunkCount,
      reused: true,
    };
  }

  const { contentHash, chunks } = await downloadAndChunkDocument({
    url: input.url,
    contentType: input.contentType,
  });
  const indexKey = buildIndexKey(contentHash);
  const proposedFileId = existing?.id ?? generateId();
  const now = new Date();

  const [indexedFile] = await maindb
    .insert(documentIndexFile)
    .values({
      id: proposedFileId,
      userId: input.userId,
      url: input.url,
      fileName: input.fileName,
      contentType: input.contentType,
      contentHash,
      embeddingModel: DOCUMENT_EMBEDDING_MODEL,
      chunkingVersion: DOCUMENT_CHUNKING_VERSION,
      indexKey,
      status: 'indexing',
      chunkCount: 0,
      error: null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        documentIndexFile.userId,
        documentIndexFile.url,
        documentIndexFile.embeddingModel,
        documentIndexFile.chunkingVersion,
      ],
      set: {
        fileName: input.fileName,
        contentType: input.contentType,
        contentHash,
        indexKey,
        status: 'indexing',
        chunkCount: 0,
        error: null,
        updatedAt: now,
      },
    })
    .returning({ id: documentIndexFile.id });

  const fileId = indexedFile.id;

  try {
    await maindb.delete(documentIndexChunk).where(eq(documentIndexChunk.fileId, fileId));

    for (let batchStart = 0; batchStart < chunks.length; batchStart += EMBEDDING_BATCH_SIZE) {
      const values = chunks.slice(batchStart, batchStart + EMBEDDING_BATCH_SIZE);
      const { embeddings } = await embedMany({
        model: google.embedding(DOCUMENT_EMBEDDING_MODEL),
        values,
        maxParallelCalls: 3,
        providerOptions: getGoogleEmbeddingOptions('RETRIEVAL_DOCUMENT'),
      });

      const rows = values.map((content, offset) => ({
        id: generateId(),
        userId: input.userId,
        fileId,
        chunkIndex: batchStart + offset,
        content,
        embedding: embeddings[offset],
      }));

      for (let insertStart = 0; insertStart < rows.length; insertStart += INSERT_BATCH_SIZE) {
        await maindb.insert(documentIndexChunk).values(rows.slice(insertStart, insertStart + INSERT_BATCH_SIZE));
      }
    }

    await maindb
      .update(documentIndexFile)
      .set({
        status: 'ready',
        chunkCount: chunks.length,
        error: null,
        updatedAt: new Date(),
      })
      .where(eq(documentIndexFile.id, fileId));

    return { fileId, indexKey, chunkCount: chunks.length, reused: false };
  } catch (error) {
    await maindb
      .update(documentIndexFile)
      .set({
        status: 'failed',
        error: error instanceof Error ? error.message.slice(0, 1000) : 'Unknown indexing error',
        updatedAt: new Date(),
      })
      .where(eq(documentIndexFile.id, fileId));
    throw error;
  }
}

export async function resolveIndexedDocumentAttachments(
  userId: string,
  attachments: DocumentAttachment[],
): Promise<{
  indexed: IndexedDocumentAttachment[];
  missing: DocumentAttachment[];
}> {
  if (attachments.length === 0) return { indexed: [], missing: [] };

  const urls = [...new Set(attachments.map((file) => file.url))];
  const requestedFileIds = [
    ...new Set(attachments.map((file) => file.fileId).filter((fileId): fileId is string => Boolean(fileId))),
  ];
  const attachmentFilter =
    requestedFileIds.length > 0
      ? or(inArray(documentIndexFile.id, requestedFileIds), inArray(documentIndexFile.url, urls))
      : inArray(documentIndexFile.url, urls);
  const rows = await maindb
    .select({
      id: documentIndexFile.id,
      url: documentIndexFile.url,
    })
    .from(documentIndexFile)
    .where(
      and(
        eq(documentIndexFile.userId, userId),
        attachmentFilter,
        eq(documentIndexFile.embeddingModel, DOCUMENT_EMBEDDING_MODEL),
        eq(documentIndexFile.chunkingVersion, DOCUMENT_CHUNKING_VERSION),
        eq(documentIndexFile.status, 'ready'),
      ),
    );

  const idByUrl = new Map(rows.map((row) => [row.url, row.id]));
  const urlById = new Map(rows.map((row) => [row.id, row.url]));
  const indexed: IndexedDocumentAttachment[] = [];
  const missing: DocumentAttachment[] = [];

  for (const attachment of attachments) {
    const fileId =
      attachment.fileId && urlById.get(attachment.fileId) === attachment.url
        ? attachment.fileId
        : idByUrl.get(attachment.url);
    if (fileId) indexed.push({ ...attachment, fileId });
    else missing.push(attachment);
  }

  return { indexed, missing };
}

export async function searchDocumentIndex(input: {
  userId: string;
  fileIds: string[];
  query: string;
  limit?: number;
}): Promise<DocumentSearchResult[]> {
  const fileIds = [...new Set(input.fileIds)];
  if (fileIds.length === 0) return [];

  const { embedding } = await embed({
    model: google.embedding(DOCUMENT_EMBEDDING_MODEL),
    value: input.query,
    providerOptions: getGoogleEmbeddingOptions('RETRIEVAL_QUERY'),
  });

  const distance = cosineDistance(documentIndexChunk.embedding, embedding);
  const rows = await maindb
    .select({
      fileId: documentIndexChunk.fileId,
      fileName: documentIndexFile.fileName,
      url: documentIndexFile.url,
      content: documentIndexChunk.content,
      score: sql<number>`1 - (${distance})`,
    })
    .from(documentIndexChunk)
    .innerJoin(
      documentIndexFile,
      and(eq(documentIndexFile.id, documentIndexChunk.fileId), eq(documentIndexFile.userId, documentIndexChunk.userId)),
    )
    .where(
      and(
        eq(documentIndexChunk.userId, input.userId),
        inArray(documentIndexChunk.fileId, fileIds),
        eq(documentIndexFile.embeddingModel, DOCUMENT_EMBEDDING_MODEL),
        eq(documentIndexFile.chunkingVersion, DOCUMENT_CHUNKING_VERSION),
        eq(documentIndexFile.status, 'ready'),
      ),
    )
    .orderBy(distance)
    .limit(input.limit ?? 10);

  return rows.map((row) => ({
    ...row,
    score: Number(row.score),
  }));
}

export async function deleteDocumentIndexByUrl(userId: string, url: string) {
  await maindb
    .delete(documentIndexFile)
    .where(and(eq(documentIndexFile.userId, userId), eq(documentIndexFile.url, url)));
}

import { rerank, tool, UIMessageStreamWriter } from 'ai';
import { z } from 'zod';
import { cohere } from '@ai-sdk/cohere';
import { all } from 'better-all';
import { ChatMessage } from '@/lib/types';
import { getBetterAllOptions } from '@/lib/better-all';
import {
  DocumentAttachment,
  IndexedDocumentAttachment,
  isSupportedDocumentMimeType,
  resolveIndexedDocumentAttachments,
  searchDocumentIndex,
} from '@/lib/document-index';

type FileContext = DocumentAttachment;

interface FileQueryResult {
  fileName: string;
  content: string;
  score: number;
}

interface QuerySearchResult {
  query: string;
  results: FileQueryResult[];
}

async function searchFiles(
  query: string,
  userId: string,
  indexedFiles: IndexedDocumentAttachment[],
  maxResults: number = 5,
  shouldRerank: boolean = false,
): Promise<FileQueryResult[]> {
  const candidateCount = shouldRerank ? Math.max(maxResults * 4, 20) : maxResults;
  const allResults = await searchDocumentIndex({
    userId,
    fileIds: indexedFiles.map((file) => file.fileId),
    query,
    limit: candidateCount,
  });

  if (shouldRerank && allResults.length > 0) {
    const { ranking } = await rerank({
      model: cohere.reranking('rerank-v4.0-pro'),
      query,
      documents: allResults.map((r) => r.content),
      topN: maxResults,
    });

    return ranking.map((r) => ({
      ...allResults[r.originalIndex],
      score: r.score,
    }));
  }

  return allResults.slice(0, maxResults);
}

export function createFileQuerySearchTool(
  files: FileContext[],
  dataStream?: UIMessageStreamWriter<ChatMessage>,
  userId?: string,
) {
  const supportedFiles = files.filter((f) => isSupportedDocumentMimeType(f.contentType));
  const indexedFilesPromise = userId
    ? resolveIndexedDocumentAttachments(userId, supportedFiles)
    : Promise.resolve({ indexed: [], missing: supportedFiles });

  if (supportedFiles.length === 0) {
    // Return a dummy tool that explains no files are available
    return tool({
      description: 'Query uploaded files to find relevant information. No supported files are currently available.',
      inputSchema: z.object({
        queries: z.array(z.string()).describe('Array of search queries to find information in the uploaded files'),
      }),
      execute: async () => {
        return {
          success: false,
          error: 'No supported files available. Supported file types: PDF, CSV, DOCX, XLSX',
          searches: [],
          filesSearched: [],
        };
      },
    });
  }

  return tool({
    description: `Query uploaded files to find relevant information. Use this tool to search through the content of uploaded documents (${supportedFiles.map((f) => f.name || 'file').join(', ')}). Supports multiple queries for comprehensive search. This tool uses semantic search to find the most relevant content based on your queries.`,
    inputSchema: z.object({
      queries: z
        .array(z.string())
        .min(1)
        .max(5)
        .describe(
          'Array of search queries (1-5) to find information in the uploaded files. Use multiple queries to search for different aspects or topics.',
        ),
      maxResults: z.number().min(1).max(20).optional().default(10).describe('Maximum results per query (default: 10)'),
      rerank: z
        .boolean()
        .optional()
        .default(false)
        .describe('Whether to rerank results using Cohere rerank-v4.0-pro when configured (adds ~100-300ms latency)'),
    }),
    execute: async ({ queries, maxResults = 10, rerank: shouldRerank = false }) => {
      try {
        if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
          throw new Error('Document search is not configured: GOOGLE_GENERATIVE_AI_API_KEY is missing');
        }
        if (!userId) {
          throw new Error('Document search requires an authenticated user');
        }

        const rerankEnabled = shouldRerank && Boolean(process.env.COHERE_API_KEY);
        console.log('🔍 [FileQuerySearch] Reranking:', rerankEnabled);
        const { indexed, missing } = await indexedFilesPromise;
        if (indexed.length === 0) {
          throw new Error('These documents have not been indexed yet. Upload them again to create the search index.');
        }

        const searchPromises = queries.map(async (query, index) => {
          try {
            // Send start notification
            dataStream?.write({
              type: 'data-query_completion',
              data: {
                query,
                index,
                total: queries.length,
                status: 'started',
                resultsCount: 0,
                imagesCount: 0,
              },
            });

            const results = await searchFiles(query, userId, indexed, maxResults, rerankEnabled);

            // Send completion notification
            dataStream?.write({
              type: 'data-query_completion',
              data: {
                query,
                index,
                total: queries.length,
                status: 'completed',
                resultsCount: results.length,
                imagesCount: 0,
              },
            });

            return { query, results } satisfies QuerySearchResult;
          } catch (error) {
            console.error(`File query search error for query "${query}":`, error);

            // Send error notification
            dataStream?.write({
              type: 'data-query_completion',
              data: {
                query,
                index,
                total: queries.length,
                status: 'error',
                resultsCount: 0,
                imagesCount: 0,
              },
            });

            return { query, results: [] } satisfies QuerySearchResult;
          }
        });

        const searchMap = await all(
          Object.fromEntries(searchPromises.map((promise, index) => [`q:${index}`, async () => promise])),
          getBetterAllOptions(),
        );
        const searches = queries.map((_, index) => searchMap[`q:${index}`]);

        // Calculate total results
        const totalResults = searches.reduce((sum, s) => sum + s.results.length, 0);

        return {
          success: true,
          searches,
          totalResults,
          filesSearched: indexed.map((f) => f.name || 'file'),
          filesNotIndexed: missing.map((f) => f.name || 'file'),
          reranked: rerankEnabled,
        };
      } catch (error) {
        console.error('File query search error:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error occurred',
          searches: [],
          filesSearched: [],
        };
      }
    },
  });
}

export const fileQuerySearchTool = createFileQuerySearchTool;

const INDEXED_DOCUMENT_TYPES = new Set([
  'application/pdf',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
]);

export async function finalizeDocumentUpload(input: {
  authenticated: boolean;
  key: string;
  url: string;
  filename: string;
  contentType: string;
  size: number;
}): Promise<string | undefined> {
  if (!input.authenticated || !INDEXED_DOCUMENT_TYPES.has(input.contentType)) {
    return undefined;
  }

  const response = await fetch('/api/upload', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || `Failed to index uploaded document (${response.status})`);
  }

  const body = await response.json();
  return body.fileId;
}

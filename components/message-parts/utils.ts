// /components/message-parts/utils.ts
import { getToolUiResourceUri } from '@modelcontextprotocol/ext-apps/app-bridge';
import type { ChatMessage } from '@/lib/types';
import type { McpApprovalData, McpAppRenderData, XaiMultiAgentToolPart } from '@/components/message-parts/types';

export function isToolPartType(partType: string) {
  return partType.startsWith('tool-') || partType === 'dynamic-tool';
}

export function isSourcePartType(partType: string) {
  return partType === 'source-url';
}

export function isXaiMultiAgentToolPart(part: ChatMessage['parts'][number]) {
  return part.type === 'tool-xai_web_search' || part.type === 'tool-xai_x_search';
}

export function getXaiMultiAgentToolLabel(partType: XaiMultiAgentToolPart['type']) {
  return partType === 'tool-xai_x_search' ? 'X Search' : 'Web Search';
}

export function extractApprovalData(output: unknown): McpApprovalData | null {
  if (!output) return null;
  // Try structuredContent directly
  const check = (obj: any): McpApprovalData | null => {
    if (obj?.requiresApproval === true && obj?.approvalToken) return obj as McpApprovalData;
    if (obj?.structuredContent?.requiresApproval === true && obj?.structuredContent?.approvalToken)
      return obj.structuredContent as McpApprovalData;
    return null;
  };
  if (typeof output === 'object') return check(output);
  if (typeof output === 'string') {
    try {
      return check(JSON.parse(output));
    } catch {
      return null;
    }
  }
  return null;
}

export const SANDBOX_ORIGIN = process.env.NEXT_PUBLIC_MCP_SANDBOX_ORIGIN || '';

export function getSandboxUrl(resourceUri: string): string | null {
  if (!SANDBOX_ORIGIN) return null;
  return SANDBOX_ORIGIN.replace(/\/+$/, '');
}

export function getSafeToolUiResourceUri(candidate: unknown): string | undefined {
  if (!candidate || typeof candidate !== 'object') return undefined;
  try {
    return getToolUiResourceUri(candidate as { _meta?: Record<string, unknown> });
  } catch {
    return undefined;
  }
}

export function logMcpAppDebug(event: string, details?: Record<string, unknown>) {
  console.debug('[mcp-app]', event, details ?? {});
}

export function extractMcpAppRenderData(output: unknown): McpAppRenderData | null {
  if (!output) return null;

  const check = (obj: any): McpAppRenderData | null => {
    if (!obj || typeof obj !== 'object') return null;

    // Direct URL-style app outputs
    const directUrl = obj?.structuredContent?.appUrl || obj?.structuredContent?.ui?.url || obj?.appUrl || obj?.url;
    const stampedAppMeta = obj?.structuredContent?.__scira_mcp_app;
    if (
      stampedAppMeta &&
      typeof stampedAppMeta === 'object' &&
      typeof stampedAppMeta?.resourceUri === 'string' &&
      stampedAppMeta.resourceUri.startsWith('ui://')
    ) {
      return {
        kind: 'ui-resource',
        resourceUri: stampedAppMeta.resourceUri,
        serverId: typeof stampedAppMeta.serverId === 'string' ? stampedAppMeta.serverId : undefined,
        serverName: typeof stampedAppMeta.serverName === 'string' ? stampedAppMeta.serverName : undefined,
        toolName: typeof stampedAppMeta.toolName === 'string' ? stampedAppMeta.toolName : undefined,
      };
    }

    if (typeof directUrl === 'string' && /^https?:\/\//i.test(directUrl)) {
      return { kind: 'iframe-url', url: directUrl };
    }

    // Prefer the SDK helper so we stay compatible with both current and
    // legacy tool metadata formats while still supporting our stamped fallback.
    const uiResourceUri =
      getSafeToolUiResourceUri(obj) || getSafeToolUiResourceUri({ _meta: obj?.meta }) || obj?.resourceUri;
    if (typeof uiResourceUri === 'string' && uiResourceUri.startsWith('ui://')) {
      return { kind: 'ui-resource', resourceUri: uiResourceUri };
    }

    // Content array variants
    if (Array.isArray(obj?.content)) {
      for (const item of obj.content) {
        if (!item || typeof item !== 'object') continue;
        const candidateUri = item?.uri || item?.resource?.uri;
        if (typeof candidateUri === 'string') {
          if (/^https?:\/\//i.test(candidateUri)) return { kind: 'iframe-url', url: candidateUri };
          if (candidateUri.startsWith('ui://')) return { kind: 'ui-resource', resourceUri: candidateUri };
        }
        const mime = item?.mimeType || item?.resource?.mimeType;
        const html = item?.text || item?.resource?.text;
        if (typeof html === 'string' && typeof mime === 'string' && mime.includes('text/html')) {
          return { kind: 'iframe-html', html };
        }
      }
    }

    return null;
  };

  if (typeof output === 'object') return check(output);
  if (typeof output === 'string') {
    try {
      return check(JSON.parse(output));
    } catch {
      return null;
    }
  }
  return null;
}

export function normalizeMcpAppToolResult(
  output: unknown,
): { content: Array<Record<string, unknown>>; [key: string]: unknown } | null {
  if (output === null || output === undefined) return null;

  if (typeof output === 'string') {
    return { content: [{ type: 'text', text: output }] };
  }

  if (typeof output !== 'object') {
    return { content: [{ type: 'text', text: String(output) }] };
  }

  const record = output as Record<string, unknown>;
  if (record.toolResult && typeof record.toolResult === 'object') {
    const toolResult = record.toolResult as Record<string, unknown>;
    if (Array.isArray(toolResult.content)) {
      return toolResult as { content: Array<Record<string, unknown>>; [key: string]: unknown };
    }
    return {
      ...toolResult,
      content: [],
    };
  }

  if (Array.isArray(record.content) || 'structuredContent' in record || 'isError' in record || '_meta' in record) {
    if (Array.isArray(record.content))
      return record as { content: Array<Record<string, unknown>>; [key: string]: unknown };
    return {
      ...record,
      content: [],
    };
  }

  try {
    return {
      structuredContent: record,
      content: [{ type: 'text', text: JSON.stringify(record, null, 2) }],
    };
  } catch {
    return {
      content: [{ type: 'text', text: String(record) }],
    };
  }
}

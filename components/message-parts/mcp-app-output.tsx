// /components/message-parts/mcp-app-output.tsx
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { UseChatHelpers } from '@ai-sdk/react';
import {
  AppBridge,
  PostMessageTransport,
  buildAllowAttribute,
  type McpUiHostContext,
  type McpUiResourceMeta,
} from '@modelcontextprotocol/ext-apps/app-bridge';
import { useTheme } from 'next-themes';
import { Loader2, X } from 'lucide-react';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import { isDarkTheme } from '@/lib/theme-config';
import type { ChatMessage } from '@/lib/types';
import type { McpAppRenderData } from '@/components/message-parts/types';
import { getSandboxUrl, logMcpAppDebug, normalizeMcpAppToolResult } from '@/components/message-parts/utils';

// Module-level cache: serverId:resourceUri -> { html, resourceMeta }
// Survives accordion close/reopen and tab switches without re-fetching
const mcpHtmlCache = new Map<string, { html: string; resourceMeta: McpUiResourceMeta | null }>();

export function McpAppOutputBlock({
  app,
  toolInput,
  toolOutput,
  sendMessage,
}: {
  app: McpAppRenderData;
  toolInput?: Record<string, unknown>;
  toolOutput?: unknown;
  sendMessage?: UseChatHelpers<ChatMessage>['sendMessage'];
}) {
  const { resolvedTheme } = useTheme();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bridgeRef = useRef<AppBridge | null>(null);
  const sentInputRef = useRef<string | null>(null);
  const sentResultRef = useRef<string | null>(null);
  // Stable refs for callbacks and data — prevents bridge from rebuilding on every render
  const sendMessageRef = useRef(sendMessage);
  const closeFullscreenRef = useRef<() => void>(() => {});
  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);
  const [resolvedHtml, setResolvedHtml] = useState<string | null>(
    app.kind === 'iframe-html' ? (app.html ?? null) : null,
  );
  const [resourceMeta, setResourceMeta] = useState<McpUiResourceMeta | null>(null);
  // resourceMeta ref — read at call time in bridge so it doesn't re-trigger the bridge effect
  const resourceMetaRef = useRef<McpUiResourceMeta | null>(null);
  useEffect(() => {
    resourceMetaRef.current = resourceMeta;
  }, [resourceMeta]);
  const [isBridgeReady, setIsBridgeReady] = useState(false);
  const [iframeHeight, setIframeHeight] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(app.kind === 'ui-resource');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isClosingFullscreen, setIsClosingFullscreen] = useState(false);
  const buildHostContextRef = useRef<() => McpUiHostContext>(() => ({
    displayMode: 'inline',
  }));

  const closeFullscreen = useCallback(() => {
    setIsClosingFullscreen(true);
    setTimeout(() => {
      setIsFullscreen(false);
      setIsClosingFullscreen(false);
    }, 180);
  }, []);

  useEffect(() => {
    closeFullscreenRef.current = closeFullscreen;
  }, [closeFullscreen]);
  const sandboxUrl = useMemo(
    () => (app.kind === 'ui-resource' && app.resourceUri ? getSandboxUrl(app.resourceUri) : null),
    [app.kind, app.resourceUri],
  );
  const useSandbox = !!sandboxUrl;
  const buildHostContext = useCallback((): McpUiHostContext => {
    const inlineHeight = iframeHeight ? Math.max(320, iframeHeight - 2) : 420;
    const inlineWidth = iframeRef.current?.clientWidth;

    return {
      theme: isDarkTheme(resolvedTheme) ? 'dark' : 'light',
      displayMode: isFullscreen ? 'fullscreen' : 'inline',
      availableDisplayModes: ['inline', 'fullscreen'],
      platform: 'web',
      locale: navigator.language,
      userAgent: 'scira-web',
      containerDimensions: isFullscreen
        ? { width: window.innerWidth, height: window.innerHeight }
        : typeof inlineWidth === 'number' && inlineWidth > 0
          ? { width: inlineWidth, height: inlineHeight }
          : undefined,
      toolInfo: app.toolName
        ? {
            tool: {
              name: app.toolName,
              title: app.toolName,
              inputSchema: { type: 'object', additionalProperties: true },
            } as NonNullable<McpUiHostContext['toolInfo']>['tool'],
          }
        : undefined,
    };
  }, [app.toolName, iframeHeight, isFullscreen, resolvedTheme]);
  useEffect(() => {
    buildHostContextRef.current = buildHostContext;
  }, [buildHostContext]);

  const proxyBridgeRequest = useCallback(
    async (method: string, params: Record<string, unknown> = {}) => {
      if (!app.serverId) throw new Error('Missing MCP server metadata for app bridge');
      const response = await fetch('/api/mcp/apps/bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId: app.serverId,
          method,
          params,
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.cause || payload?.message || `Bridge request failed: ${method}`);
      }
      return payload?.result;
    },
    [app.serverId],
  );

  useEffect(() => {
    if (app.kind === 'iframe-html') {
      logMcpAppDebug('using-inline-html-app', {
        toolName: app.toolName,
      });
      setResolvedHtml(app.html ?? null);
      setResourceMeta(null);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    if (app.kind !== 'ui-resource' || !app.resourceUri || !app.serverId) return;

    // Check module-level cache first — avoids re-fetching on accordion reopen
    const cacheKey = `${app.serverId}:${app.resourceUri}`;
    const cached = mcpHtmlCache.get(cacheKey);
    if (cached) {
      logMcpAppDebug('resource-cache-hit', {
        serverId: app.serverId,
        resourceUri: app.resourceUri,
      });
      setResolvedHtml(cached.html);
      setResourceMeta(cached.resourceMeta);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    setResolvedHtml(null);
    setResourceMeta(null);

    void (async () => {
      try {
        logMcpAppDebug('resource-read-start', {
          serverId: app.serverId,
          resourceUri: app.resourceUri,
        });
        const response = await fetch('/api/mcp/apps/resource/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serverId: app.serverId,
            resourceUri: app.resourceUri,
          }),
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload?.cause || payload?.message || 'Failed to load MCP app resource');
        }
        if (cancelled) return;
        const html = typeof payload?.html === 'string' ? payload.html : null;
        const meta = (payload?.resourceMeta ?? null) as McpUiResourceMeta | null;
        logMcpAppDebug('resource-read-success', {
          serverId: app.serverId,
          resourceUri: app.resourceUri,
          htmlLength: html?.length ?? 0,
          useSandbox: !!sandboxUrl,
          sandboxUrl,
          hasCsp: !!meta?.csp,
          hasPermissions: !!meta?.permissions,
        });
        if (html) mcpHtmlCache.set(cacheKey, { html, resourceMeta: meta });
        setResolvedHtml(html);
        setResourceMeta(meta);
      } catch (error) {
        if (!cancelled) {
          logMcpAppDebug('resource-read-error', {
            serverId: app.serverId,
            resourceUri: app.resourceUri,
            error: error instanceof Error ? error.message : String(error),
          });
          setLoadError(error instanceof Error ? error.message : 'Failed to load MCP app resource');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [app.kind, app.resourceUri, app.serverId, app.html]);

  useEffect(() => {
    if (app.kind !== 'ui-resource' || !app.serverId) return;
    // Sandbox mode: wait for iframe to load the proxy page (no resolvedHtml needed)
    // srcDoc mode: need resolvedHtml
    if (!useSandbox && !resolvedHtml) return;
    const iframe = iframeRef.current;
    const targetWindow = iframe?.contentWindow;
    if (!iframe || !targetWindow) return;

    let cancelled = false;
    logMcpAppDebug('bridge-effect-start', {
      toolName: app.toolName,
      serverId: app.serverId,
      resourceUri: app.resourceUri,
      useSandbox,
      sandboxUrl,
      hasResolvedHtml: !!resolvedHtml,
    });
    setIsBridgeReady(false);
    sentInputRef.current = null;
    sentResultRef.current = null;

    const bridge = new AppBridge(
      null,
      { name: 'Scira', version: '1.0.0' },
      {
        openLinks: {},
        downloadFile: {},
        serverTools: {},
        serverResources: {},
        updateModelContext: { text: {}, structuredContent: {} },
        message: { text: {}, structuredContent: {} },
        logging: {},
        ...(resourceMetaRef.current
          ? {
              sandbox: {
                csp: resourceMetaRef.current.csp,
                permissions: resourceMetaRef.current.permissions,
              },
            }
          : {}),
      },
      {
        hostContext: buildHostContextRef.current(),
      },
    );

    bridge.oninitialized = () => {
      logMcpAppDebug('bridge-initialized', {
        toolName: app.toolName,
        useSandbox,
      });
      if (!cancelled) setIsBridgeReady(true);
    };

    bridge.onsizechange = ({ width: _w, height }) => {
      logMcpAppDebug('bridge-size-change', {
        toolName: app.toolName,
        height,
        isFullscreen,
      });
      if (cancelled || !Number.isFinite(height) || !height) return;
      // Ignore size updates while fullscreen — the app reports viewport height
      // which would corrupt the inline height on close
      setIframeHeight((prev) => {
        if (isFullscreen) return prev;
        return Math.max(450, Number(height));
      });
    };

    bridge.onopenlink = async ({ url }) => {
      try {
        window.open(url, '_blank', 'noopener,noreferrer');
        return {};
      } catch {
        return { isError: true };
      }
    };

    bridge.onmessage = async ({ role, content }) => {
      const sm = sendMessageRef.current;
      if (role !== 'user' || !sm || !Array.isArray(content)) return {};
      const text = content
        .filter(
          (part) =>
            part && typeof part === 'object' && (part as any).type === 'text' && typeof (part as any).text === 'string',
        )
        .map((part) => (part as any).text as string)
        .join('\n')
        .trim();
      if (!text) return {};
      sm({ text });
      return {};
    };

    bridge.ondownloadfile = async ({ contents }) => {
      try {
        const item = contents?.[0] as any;
        if (!item) return { isError: true };

        const resource = item?.resource ?? item;
        const filename = typeof resource?.name === 'string' ? resource.name : 'mcp-app-download';
        const mimeType = typeof resource?.mimeType === 'string' ? resource.mimeType : 'application/octet-stream';
        const hrefData =
          typeof resource?.text === 'string'
            ? `data:${mimeType};charset=utf-8,${encodeURIComponent(resource.text)}`
            : typeof resource?.blob === 'string'
              ? `data:${mimeType};base64,${resource.blob}`
              : null;

        if (!hrefData) return { isError: true };
        const anchor = document.createElement('a');
        anchor.href = hrefData;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        return {};
      } catch {
        return { isError: true };
      }
    };

    bridge.onupdatemodelcontext = async () => ({});
    bridge.onrequestdisplaymode = async ({ mode }) => {
      if (mode === 'fullscreen') setIsFullscreen(true);
      else if (mode === 'inline') closeFullscreenRef.current();
      return { mode: mode ?? 'inline' };
    };
    bridge.oncalltool = async (params) => proxyBridgeRequest('tools/call', params as Record<string, unknown>);
    bridge.onlistresources = async (params) => proxyBridgeRequest('resources/list', params as Record<string, unknown>);
    bridge.onreadresource = async (params) => proxyBridgeRequest('resources/read', params as Record<string, unknown>);
    bridge.onlistresourcetemplates = async (params) =>
      proxyBridgeRequest('resources/templates/list', params as Record<string, unknown>);
    bridge.onlistprompts = async (params) => proxyBridgeRequest('prompts/list', params as Record<string, unknown>);

    bridgeRef.current = bridge;

    if (useSandbox) {
      // Sandbox proxy mode: wait for proxy-ready, send HTML, then connect bridge
      bridge.onsandboxready = () => {
        logMcpAppDebug('sandbox-proxy-ready', {
          toolName: app.toolName,
          sandboxUrl,
          hasResolvedHtml: !!resolvedHtml,
        });
        if (cancelled || !resolvedHtml) return;
        logMcpAppDebug('sandbox-resource-ready-send', {
          toolName: app.toolName,
          sandboxUrl,
          htmlLength: resolvedHtml.length,
          hasCsp: !!resourceMetaRef.current?.csp,
          hasPermissions: !!resourceMetaRef.current?.permissions,
        });
        void bridge
          .sendSandboxResourceReady({
            html: resolvedHtml,
            sandbox: 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads',
            csp: resourceMetaRef.current?.csp,
            permissions: resourceMetaRef.current?.permissions,
          })
          .then(() => {
            logMcpAppDebug('sandbox-resource-ready-sent', {
              toolName: app.toolName,
              sandboxUrl,
            });
          })
          .catch((error) => {
            logMcpAppDebug('sandbox-resource-ready-error', {
              toolName: app.toolName,
              sandboxUrl,
              error: error instanceof Error ? error.message : String(error),
            });
          });
      };

      void (async () => {
        try {
          logMcpAppDebug('bridge-connect-start', {
            toolName: app.toolName,
            mode: 'sandbox',
            sandboxUrl,
          });
          const transport = new PostMessageTransport(targetWindow, targetWindow);
          await bridge.connect(transport);
          logMcpAppDebug('bridge-connect-success', {
            toolName: app.toolName,
            mode: 'sandbox',
            sandboxUrl,
          });
        } catch (error) {
          if (!cancelled) {
            logMcpAppDebug('bridge-connect-error', {
              toolName: app.toolName,
              mode: 'sandbox',
              sandboxUrl,
              error: error instanceof Error ? error.message : String(error),
            });
            setLoadError(error instanceof Error ? error.message : 'Failed to initialize MCP App bridge');
          }
        }
      })();
    } else {
      // srcDoc fallback: connect directly
      void (async () => {
        try {
          logMcpAppDebug('bridge-connect-start', {
            toolName: app.toolName,
            mode: 'srcdoc',
          });
          const transport = new PostMessageTransport(targetWindow, targetWindow);
          await bridge.connect(transport);
          logMcpAppDebug('bridge-connect-success', {
            toolName: app.toolName,
            mode: 'srcdoc',
          });
        } catch (error) {
          if (!cancelled) {
            logMcpAppDebug('bridge-connect-error', {
              toolName: app.toolName,
              mode: 'srcdoc',
              error: error instanceof Error ? error.message : String(error),
            });
            setLoadError(error instanceof Error ? error.message : 'Failed to initialize MCP App bridge');
          }
        }
      })();
    }

    return () => {
      cancelled = true;
      logMcpAppDebug('bridge-effect-cleanup', {
        toolName: app.toolName,
        useSandbox,
      });
      setIsBridgeReady(false);
      const currentBridge = bridgeRef.current;
      bridgeRef.current = null;
      if (currentBridge) {
        void currentBridge.teardownResource({}).catch(() => {});
        void (currentBridge as any).close?.();
      }
    };
  }, [app.kind, app.serverId, resolvedHtml, useSandbox, proxyBridgeRequest]);

  // Keep the app in sync when the host theme or display mode changes
  useEffect(() => {
    if (!isBridgeReady || !bridgeRef.current) return;
    const syncHostContext = () => bridgeRef.current?.setHostContext(buildHostContext());
    syncHostContext();
    window.addEventListener('resize', syncHostContext);
    return () => window.removeEventListener('resize', syncHostContext);
  }, [buildHostContext, isBridgeReady]);

  useEffect(() => {
    if (!isBridgeReady || !bridgeRef.current) return;
    const serializedInput = JSON.stringify(toolInput ?? {});
    if (sentInputRef.current === serializedInput) return;
    sentInputRef.current = serializedInput;
    void bridgeRef.current
      .sendToolInput({
        arguments: (toolInput ?? {}) as Record<string, unknown>,
      })
      .catch(() => {});
  }, [isBridgeReady, toolInput]);

  useEffect(() => {
    if (!isBridgeReady || !bridgeRef.current) return;
    const resultPayload = normalizeMcpAppToolResult(toolOutput);
    if (!resultPayload) return;

    const serializedResult = JSON.stringify(resultPayload);
    if (sentResultRef.current === serializedResult) return;
    sentResultRef.current = serializedResult;

    void bridgeRef.current.sendToolResult(resultPayload as any).catch(() => {});
  }, [isBridgeReady, toolOutput]);

  if (isLoading) {
    return (
      <div className="px-3.5 py-2.5">
        <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-3 text-[11px] text-muted-foreground flex items-center gap-2">
          <Loader2 className="size-3 animate-spin" />
          Loading app UI…
        </div>
      </div>
    );
  }

  if (resolvedHtml || (useSandbox && sandboxUrl)) {
    const permissionAllow = buildAllowAttribute(resourceMeta?.permissions);
    const resolvedHeight = iframeHeight ? iframeHeight - 2 : 420;

    const iframeProps: Record<string, unknown> =
      useSandbox && sandboxUrl ? { src: sandboxUrl } : { srcDoc: resolvedHtml! };

    if (!useSandbox) {
      iframeProps.sandbox = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads';
    }

    return (
      <div
        className={cn(
          'bg-background relative group',
          isFullscreen
            ? isClosingFullscreen
              ? 'fixed inset-0 z-50 flex flex-col overflow-hidden animate-out fade-out zoom-out-95 duration-180'
              : 'fixed inset-0 z-50 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200'
            : 'w-full overflow-hidden',
        )}
      >
        {/* Fullscreen close button */}
        {isFullscreen && (
          <button
            type="button"
            onClick={closeFullscreen}
            className="absolute top-4 right-4 z-30 flex items-center gap-2 px-3 py-2 rounded-full bg-foreground text-background text-xs font-medium shadow-lg hover:opacity-90 transition-opacity animate-in fade-in slide-in-from-top-2 duration-300 delay-100"
            title="Exit fullscreen"
          >
            <X className="size-3.5" />
            Close
          </button>
        )}

        <iframe
          ref={iframeRef}
          title={app.toolName ? `${app.toolName} app` : 'MCP App'}
          allow={permissionAllow || undefined}
          onLoad={() => {
            logMcpAppDebug('iframe-load', {
              toolName: app.toolName,
              useSandbox,
              sandboxUrl,
            });
          }}
          className="block w-full border-0"
          style={
            isFullscreen
              ? { height: '100%', flex: '1 1 0%', minHeight: 0 }
              : { height: `${resolvedHeight}px`, transition: 'height 150ms' }
          }
          {...iframeProps}
        />

        {/* Expand button — inline only */}
        {!isFullscreen && (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="absolute top-2 right-2 z-20 p-1.5 rounded-lg bg-background/80 border border-border/60 text-muted-foreground hover:text-foreground hover:bg-background opacity-0 group-hover:opacity-100 transition-all shadow-sm"
            title="Open fullscreen"
          >
            <svg
              className="size-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
          </button>
        )}
      </div>
    );
  }

  if (app.kind === 'iframe-url' && app.url) {
    return (
      <div className="px-3.5 py-2.5 space-y-2">
        <div className="rounded-lg border border-border/60 overflow-hidden bg-background">
          <iframe
            title="MCP App"
            src={app.url}
            sandbox="allow-scripts allow-forms allow-popups allow-same-origin allow-downloads"
            referrerPolicy="no-referrer"
            className="w-full h-[420px] border-0"
          />
        </div>
        <a
          href={app.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
        >
          Open app in new tab
          <ArrowRightIcon className="size-3" />
        </a>
      </div>
    );
  }

  return (
    <div className="px-3.5 py-2.5">
      <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2.5 text-[11px] text-muted-foreground space-y-1.5">
        <p className="text-foreground/90 font-medium">MCP App detected</p>
        {loadError ? (
          <p>Failed to load MCP App resource: {loadError}</p>
        ) : (
          <p>Server returned a UI resource reference. Missing server metadata prevented loading.</p>
        )}
        {app.serverName && <p className="text-[10px] text-muted-foreground/80">Server: {app.serverName}</p>}
        {app.resourceUri && (
          <code className="block text-[10px] text-muted-foreground/80 break-all">{app.resourceUri}</code>
        )}
      </div>
    </div>
  );
}

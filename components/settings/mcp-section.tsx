'use client';

// /components/settings/mcp-section.tsx
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { sileo } from 'sileo';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Trash2, X, Plus, ExternalLink, AlertCircle, ChevronDown, Check, MoreHorizontal, Zap, Pencil, Link2Off, Save } from 'lucide-react';

interface McpServerRecord {
  id: string;
  name: string;
  transportType: 'http' | 'sse';
  url: string;
  authType: 'none' | 'bearer' | 'header' | 'oauth';
  isEnabled: boolean;
  hasCredentials: boolean;
  oauthConfigured?: boolean;
  isOAuthConnected?: boolean;
  oauthIssuerUrl?: string | null;
  oauthAuthorizationUrl?: string | null;
  oauthTokenUrl?: string | null;
  oauthScopes?: string | null;
  oauthClientId?: string | null;
  oauthConnectedAt?: string | null;
  oauthError?: string | null;
  lastTestedAt: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export function McpSection({ user, isProUser }: { user: any; isProUser?: boolean }) {
  const queryClient = useQueryClient();
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    transportType: 'http' as 'http' | 'sse',
    url: '',
    authType: 'none' as 'none' | 'bearer' | 'header' | 'oauth',
    bearerToken: '',
    headerName: '',
    headerValue: '',
    oauthIssuerUrl: '',
    oauthAuthorizationUrl: '',
    oauthTokenUrl: '',
    oauthScopes: '',
    oauthClientId: '',
    oauthClientSecret: '',
    isEnabled: true,
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['mcpServers', user?.id],
    queryFn: async () => {
      const response = await fetch('/api/mcp/servers', { cache: 'no-store' });
      if (!response.ok) throw new Error('Failed to load MCP servers');
      return response.json() as Promise<{ servers: McpServerRecord[] }>;
    },
    enabled: Boolean(user?.id && isProUser),
    staleTime: 10_000,
  });

  const upsertMutation = useMutation({
    mutationFn: async (payload: typeof form) => {
      const isEditing = Boolean(editingId);
      const endpoint = isEditing ? `/api/mcp/servers/${editingId}` : '/api/mcp/servers';
      const method = isEditing ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.cause || body?.message || 'Failed to save MCP server');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcpServers', user?.id] });
      setEditingId(null);
      setForm({
        name: '',
        transportType: 'http',
        url: '',
        authType: 'none',
        bearerToken: '',
        headerName: '',
        headerValue: '',
        oauthIssuerUrl: '',
        oauthAuthorizationUrl: '',
        oauthTokenUrl: '',
        oauthScopes: '',
        oauthClientId: '',
        oauthClientSecret: '',
        isEnabled: true,
      });
      sileo.success({
        title: 'Saved',
        description: 'MCP server settings updated',
      });
    },
    onError: (error: Error) => {
      sileo.error({ title: 'Save failed', description: error.message });
    },
  });

  const [testingServerId, setTestingServerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const testMutation = useMutation({
    mutationFn: async (serverId: string) => {
      setTestingServerId(serverId);
      const response = await fetch('/api/mcp/servers/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.cause || body?.message || 'Connection test failed');
      return body as { toolCount: number };
    },
    onSuccess: (result) => {
      setTestingServerId(null);
      queryClient.invalidateQueries({ queryKey: ['mcpServers', user?.id] });
      sileo.success({
        title: 'Connection successful',
        description: `Loaded ${result.toolCount} tool${result.toolCount === 1 ? '' : 's'}`,
      });
    },
    onError: (error: Error) => {
      setTestingServerId(null);
      sileo.error({ title: 'Connection failed', description: error.message });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isEnabled }: { id: string; isEnabled: boolean }) => {
      const response = await fetch(`/api/mcp/servers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isEnabled }),
      });
      if (!response.ok) throw new Error('Failed to update status');
      return response.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['mcpServers', user?.id] }),
    onError: (error: Error) => sileo.error({ title: 'Update failed', description: error.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/mcp/servers/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Failed to delete MCP server');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcpServers', user?.id] });
      sileo.success({ title: 'Deleted', description: 'MCP server removed' });
    },
    onError: (error: Error) => sileo.error({ title: 'Delete failed', description: error.message }),
  });

  const oauthStartMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/mcp/servers/${id}/oauth/start`, {
        method: 'POST',
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.cause || body?.message || 'Failed to start OAuth');
      return body as { authorizationUrl: string };
    },
    onSuccess: ({ authorizationUrl }) => {
      if (authorizationUrl) window.location.assign(authorizationUrl);
    },
    onError: (error: Error) => sileo.error({ title: 'OAuth failed', description: error.message }),
  });

  const oauthDisconnectMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/mcp/servers/${id}/oauth/disconnect`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to disconnect OAuth');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mcpServers', user?.id] });
      sileo.success({ title: 'Disconnected', description: 'OAuth tokens cleared' });
    },
    onError: (error: Error) => sileo.error({ title: 'Disconnect failed', description: error.message }),
  });

  const servers = data?.servers ?? [];

  if (!isProUser) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="font-pixel-grid text-xs text-muted-foreground/50">08</span>
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">MCP</h4>
        </div>
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Pro required</AlertTitle>
          <AlertDescription>Bring-your-own MCP servers are available on Pro plans only.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const [showForm, setShowForm] = useState(false);
  const [showOAuthAdvanced, setShowOAuthAdvanced] = useState(false);

  const resetForm = () => {
    setEditingId(null);
    setForm({
      name: '',
      transportType: 'http',
      url: '',
      authType: 'none',
      bearerToken: '',
      headerName: '',
      headerValue: '',
      oauthIssuerUrl: '',
      oauthAuthorizationUrl: '',
      oauthTokenUrl: '',
      oauthScopes: '',
      oauthClientId: '',
      oauthClientSecret: '',
      isEnabled: true,
    });
    setShowOAuthAdvanced(false);
    setShowForm(false);
  };

  const startEdit = (server: McpServerRecord) => {
    setEditingId(server.id);
    setForm({
      name: server.name,
      transportType: server.transportType,
      url: server.url,
      authType: server.authType,
      bearerToken: '',
      headerName: '',
      headerValue: '',
      oauthIssuerUrl: server.oauthIssuerUrl ?? '',
      oauthAuthorizationUrl: server.oauthAuthorizationUrl ?? '',
      oauthTokenUrl: server.oauthTokenUrl ?? '',
      oauthScopes: server.oauthScopes ?? '',
      oauthClientId: server.oauthClientId ?? '',
      oauthClientSecret: '',
      isEnabled: server.isEnabled,
    });
    setShowOAuthAdvanced(
      Boolean(
        (server.oauthAuthorizationUrl && server.oauthAuthorizationUrl.trim()) ||
        (server.oauthTokenUrl && server.oauthTokenUrl.trim()) ||
        (server.oauthScopes && server.oauthScopes.trim()),
      ),
    );
    setShowForm(true);
  };

  return (
    <div className={cn('space-y-4', isMobile ? 'pb-2' : 'pb-0')}>
      {/* Server list */}
      <div className="rounded-xl border border-border/60 divide-y divide-border/40">
        {isLoading && (
          <div className="px-4 py-3.5 space-y-2">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-3 w-52" />
          </div>
        )}

        {!isLoading && servers.length === 0 && !showForm && (
          <div className="px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">No MCP servers configured</p>
            <p className="text-xs text-muted-foreground/60 mt-1">Add a remote MCP server to get started</p>
          </div>
        )}

        {!isLoading &&
          servers.map((server) => (
            <div key={server.id} className="px-4 py-3.5">
              <div className="flex items-center justify-between gap-3">
                {/* Left: info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span
                      className={cn(
                        'inline-block h-1.5 w-1.5 rounded-full shrink-0',
                        server.isEnabled ? 'bg-emerald-500' : 'bg-muted-foreground/30',
                      )}
                    />
                    <p className="text-sm font-medium truncate">{server.name}</p>
                    {server.authType === 'oauth' && (
                      <span
                        className={cn(
                          'shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full border',
                          server.isOAuthConnected
                            ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/20 bg-emerald-500/10'
                            : 'text-muted-foreground/60 border-border/60 bg-muted/30',
                        )}
                      >
                        {server.isOAuthConnected ? 'Connected' : 'Not connected'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground/60 truncate pl-3.5">{server.url}</p>
                  {(server.oauthError || server.lastError) && (
                    <p className="text-[11px] text-red-500/80 mt-1 pl-3.5 truncate">
                      {server.oauthError || server.lastError}
                    </p>
                  )}
                </div>

                {/* Right: toggle + overflow menu */}
                <div className="flex items-center gap-2 shrink-0">
                  {server.authType === 'oauth' && !server.isOAuthConnected && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] px-2.5 rounded-lg"
                      onClick={() => oauthStartMutation.mutate(server.id)}
                      disabled={oauthStartMutation.isPending}
                    >
                      {oauthStartMutation.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin mr-1" />
                      ) : (
                        <ExternalLink className="h-3 w-3 mr-1" />
                      )}
                      Connect
                    </Button>
                  )}

                  <Switch
                    checked={server.isEnabled}
                    onCheckedChange={(checked) => toggleMutation.mutate({ id: server.id, isEnabled: checked })}
                    disabled={toggleMutation.isPending}
                  />

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-muted-foreground">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem
                        onClick={() => testMutation.mutate(server.id)}
                        disabled={testMutation.isPending && testingServerId === server.id}
                      >
                        {testMutation.isPending && testingServerId === server.id ? (
                          <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                        ) : (
                          <Zap className="h-3.5 w-3.5 mr-2" />
                        )}
                        Test connection
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => startEdit(server)}>
                        <Pencil className="h-3.5 w-3.5 mr-2" />
                        Edit
                      </DropdownMenuItem>
                      {server.authType === 'oauth' && server.isOAuthConnected && (
                        <>
                          <DropdownMenuItem
                            onClick={() => oauthStartMutation.mutate(server.id)}
                            disabled={oauthStartMutation.isPending}
                          >
                            <ExternalLink className="h-3.5 w-3.5 mr-2" />
                            Reconnect OAuth
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => oauthDisconnectMutation.mutate(server.id)}
                            disabled={oauthDisconnectMutation.isPending}
                            className="text-muted-foreground"
                          >
                            <Link2Off className="h-3.5 w-3.5 mr-2" />
                            Disconnect OAuth
                          </DropdownMenuItem>
                        </>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setConfirmDeleteId(server.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          ))}

        {/* Delete confirmation dialog */}
        <Dialog
          open={Boolean(confirmDeleteId)}
          onOpenChange={(open) => {
            if (!open) setConfirmDeleteId(null);
          }}
        >
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>Delete MCP Server</DialogTitle>
              <DialogDescription>
                {confirmDeleteId && servers.find((s) => s.id === confirmDeleteId) ? (
                  <>
                    Remove{' '}
                    <span className="font-medium text-foreground">
                      {servers.find((s) => s.id === confirmDeleteId)!.name}
                    </span>
                    ? This will disconnect any OAuth sessions and cannot be undone.
                  </>
                ) : (
                  'This will permanently remove the server and disconnect any OAuth sessions.'
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2">
              <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={() => {
                  if (confirmDeleteId) {
                    deleteMutation.mutate(confirmDeleteId);
                    setConfirmDeleteId(null);
                    if (editingId === confirmDeleteId) resetForm();
                  }
                }}
              >
                {deleteMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
                ) : (
                  <Trash2 className="h-3 w-3 mr-1.5" />
                )}
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add / Edit form — inline expand */}
        {showForm && (
          <div className="px-4 py-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">{editingId ? 'Edit Server' : 'New Server'}</p>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={resetForm}>
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <Input
                placeholder="Server name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                className="h-8 text-sm rounded-lg"
              />
              <Input
                placeholder="https://your-mcp-endpoint.com/mcp"
                value={form.url}
                onChange={(event) => setForm((prev) => ({ ...prev, url: event.target.value }))}
                className="h-8 text-sm rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Select
                value={form.transportType}
                onValueChange={(value: 'http' | 'sse') => setForm((prev) => ({ ...prev, transportType: value }))}
              >
                <SelectTrigger className="h-8 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="http">HTTP</SelectItem>
                  <SelectItem value="sse">SSE</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={form.authType}
                onValueChange={(value: 'none' | 'bearer' | 'header' | 'oauth') => {
                  setForm((prev) => ({ ...prev, authType: value }));
                  if (value !== 'oauth') setShowOAuthAdvanced(false);
                }}
              >
                <SelectTrigger className="h-8 text-xs rounded-lg">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No auth</SelectItem>
                  <SelectItem value="bearer">Bearer token</SelectItem>
                  <SelectItem value="header">Custom header</SelectItem>
                  <SelectItem value="oauth">OAuth 2.1</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {form.authType === 'bearer' && (
              <Input
                type="password"
                placeholder="Bearer token"
                value={form.bearerToken}
                onChange={(event) => setForm((prev) => ({ ...prev, bearerToken: event.target.value }))}
                className="h-8 text-sm rounded-lg"
              />
            )}

            {form.authType === 'header' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Input
                  placeholder="Header name (e.g. x-api-key)"
                  value={form.headerName}
                  onChange={(event) => setForm((prev) => ({ ...prev, headerName: event.target.value }))}
                  className="h-8 text-sm rounded-lg"
                />
                <Input
                  type="password"
                  placeholder="Header value"
                  value={form.headerValue}
                  onChange={(event) => setForm((prev) => ({ ...prev, headerValue: event.target.value }))}
                  className="h-8 text-sm rounded-lg"
                />
              </div>
            )}

            {form.authType === 'oauth' && (
              <div className="space-y-2">
                <div className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                  <p className="font-medium text-foreground">Quick setup</p>
                  <p>No OAuth fields needed for most servers. Save, then press Connect.</p>
                </div>
                <button
                  type="button"
                  className="flex h-7 items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
                  onClick={() => setShowOAuthAdvanced((prev) => !prev)}
                >
                  <ChevronDown
                    className={cn('h-3.5 w-3.5 transition-transform', showOAuthAdvanced ? 'rotate-180' : '')}
                  />
                  {showOAuthAdvanced ? 'Hide advanced OAuth fields' : 'Show advanced OAuth fields'}
                </button>
                {showOAuthAdvanced && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Input
                      placeholder="Provider URL / Issuer (optional)"
                      value={form.oauthIssuerUrl}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthIssuerUrl: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                    <Input
                      placeholder="OAuth app/client ID (optional)"
                      value={form.oauthClientId}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthClientId: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                    <Input
                      placeholder="Scopes (optional)"
                      value={form.oauthScopes}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthScopes: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                    <Input
                      type="password"
                      placeholder="App secret (optional)"
                      value={form.oauthClientSecret}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthClientSecret: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                    <Input
                      placeholder="Authorization URL (advanced fallback)"
                      value={form.oauthAuthorizationUrl}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthAuthorizationUrl: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                    <Input
                      placeholder="Token URL (advanced fallback)"
                      value={form.oauthTokenUrl}
                      onChange={(event) => setForm((prev) => ({ ...prev, oauthTokenUrl: event.target.value }))}
                      className="h-8 text-sm rounded-lg"
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                className="h-7 text-xs rounded-lg px-3"
                onClick={() => upsertMutation.mutate(form)}
                disabled={upsertMutation.isPending || !form.name.trim() || !form.url.trim()}
              >
                {upsertMutation.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1.5" />
                ) : (
                  <Save className="h-3 w-3 mr-1.5" />
                )}
                {editingId ? 'Update' : 'Add'}
              </Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs rounded-lg px-3" onClick={resetForm}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Add button row */}
        {!showForm && (
          <div className="px-4 py-2.5">
            <Button
              variant="secondary"
              size="sm"
              className="h-7 text-xs rounded-lg px-3 text-muted-foreground hover:text-foreground"
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
            >
              <Plus className="h-3 w-3 mr-1.5" />
              Add MCP Server
            </Button>
          </div>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Failed to load servers</AlertTitle>
          <AlertDescription>{(error as Error).message}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}


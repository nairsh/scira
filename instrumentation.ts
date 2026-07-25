export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { patchGlobalWebStreams } = await import('experimental-fast-webstreams');
    patchGlobalWebStreams();

    const [{ warmDatabasePool }, { warmResumableStreamClients }] = await Promise.all([
      import('@/lib/db'),
      import('@/lib/redis'),
    ]);
    const startedAt = Date.now();
    // Start filling remote connection pools during boot without delaying the
    // server's readiness on a slow or temporarily unavailable dependency.
    void Promise.allSettled([warmDatabasePool(3), warmResumableStreamClients()]).then((results) => {
      if (process.env.DEBUG_PERF === '1') {
        const labels = ['postgres', 'redis'];
        console.log('[startup] infrastructure warm-up', {
          durationMs: Date.now() - startedAt,
          results: results.map((result, index) => ({
            service: labels[index],
            status: result.status,
          })),
        });
      }
    });
  }
}

import { getRecentChatsByUserId } from '@/lib/db/queries';
import { getLightweightUserAuth } from '@/lib/user-data-server';

export async function GET(request: Request) {
  const auth = await getLightweightUserAuth();
  if (!auth?.userId) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const requestedLimit = Number(new URL(request.url).searchParams.get('limit') ?? 8);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 50) : 8;
  const result = await getRecentChatsByUserId({ userId: auth.userId, limit });

  return Response.json(result, {
    headers: {
      'Cache-Control': 'private, max-age=0, must-revalidate',
    },
  });
}

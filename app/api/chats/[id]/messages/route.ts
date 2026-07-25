import { convertToUIMessages } from '@/lib/chat-messages';
import { getAdditionalMessages } from '@/lib/db/chat-queries';
import { getChatById } from '@/lib/db/queries';
import { getLightweightUserAuth } from '@/lib/user-data-server';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [auth, chat] = await Promise.all([getLightweightUserAuth(), getChatById({ id })]);

  if (!chat) {
    return Response.json({ error: 'Chat not found' }, { status: 404 });
  }
  if (chat.visibility !== 'public' && auth?.userId !== chat.userId) {
    return Response.json({ error: 'Chat not found' }, { status: 404 });
  }

  const searchParams = new URL(request.url).searchParams;
  const requestedLimit = Number(searchParams.get('limit') ?? 20);
  const requestedOffset = Number(searchParams.get('offset') ?? 0);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 50) : 20;
  const offset = Number.isFinite(requestedOffset) ? Math.max(Math.trunc(requestedOffset), 0) : 0;
  const page = await getAdditionalMessages({ chatId: id, limit, offset });

  return Response.json({
    messages: convertToUIMessages(page.messages),
    hasMore: page.hasMore,
  });
}

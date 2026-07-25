import { notFound, redirect } from 'next/navigation';
import { ChatInterface } from '@/components/chat-interface';
import { getUser } from '@/lib/auth-utils';
import { getChatWithUserAndInitialMessages } from '@/lib/db/chat-queries';
import { type User } from '@/lib/db/schema';
import { Metadata } from 'next';
import { convertToUIMessages } from '@/lib/chat-messages';
import { auth } from '@/lib/auth';
import { headers } from 'next/headers';

async function getFreshUserFromSession(): Promise<User | null> {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({
    headers: requestHeaders,
  });
  return (session?.user as User | null) ?? null;
}

// metadata
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const id = (await params).id;
  const { chat } = await getChatWithUserAndInitialMessages({ id });

  if (!chat) {
    return { title: 'Scira Chat' };
  }

  const title = chat.title;
  return {
    title: title,
    description: 'A search in scira.ai',
    openGraph: {
      title: title,
      url: `https://scira.ai/search/${id}`,
      description: 'A search in scira.ai',
      siteName: 'scira.ai',
      images: [
        {
          url: `https://scira.ai/api/og/chat/${id}`,
          width: 1200,
          height: 630,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: title,
      url: `https://scira.ai/search/${id}`,
      description: 'A search in scira.ai',
      siteName: 'scira.ai',
      creator: '@sciraai',
      images: [
        {
          url: `https://scira.ai/api/og/chat/${id}`,
          width: 1200,
          height: 630,
        },
      ],
    },
    alternates: {
      canonical: `https://scira.ai/search/${id}`,
    },
  } as Metadata;
}

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { id } = params;

  const [user, chatBundle] = await Promise.all([getUser(), getChatWithUserAndInitialMessages({ id })]);
  const { chat, messages: messagesFromDb, hasMoreMessages } = chatBundle;

  if (!chat) notFound();

  // Check visibility and ownership
  let effectiveUser = user;
  if (chat.visibility === 'private') {
    // Guard against stale in-process session cache returning null while
    // the request cookie is actually valid (prevents /search -> /sign-in -> / loop).
    if (!effectiveUser) {
      effectiveUser = await getFreshUserFromSession();
    }

    if (!effectiveUser) {
      redirect(`/sign-in?redirectTo=/search/${id}`);
    }

    if (effectiveUser.id !== chat.userId) {
      return notFound();
    }
  }

  const initialMessages = convertToUIMessages(messagesFromDb);

  // Determine if the current user owns this chat
  const isOwner = effectiveUser ? effectiveUser.id === chat.userId : false;

  return (
    <ChatInterface
      key={`chat-interface-${id}`}
      initialChatId={id}
      initialMessages={initialMessages}
      initialVisibility={chat.visibility as 'public' | 'private'}
      isOwner={isOwner}
      chatTitle={chat.title}
      initialProjectId={chat.projectId}
      initialHasMoreMessages={hasMoreMessages}
    />
  );
}

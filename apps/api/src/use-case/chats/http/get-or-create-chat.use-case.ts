import type { ChatResponse } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import { NotFoundError } from '../../../lib/errors.js';

interface GetOrCreateChatServices {
  chatService: ChatService;
}

export function createGetOrCreateChatUseCase(deps: {
  tx: TransactionRunner<GetOrCreateChatServices>;
}) {
  return {
    async execute(currentUserId: string, companionId: string): Promise<ChatResponse> {
      const chat = await deps.tx.run(({ chatService }) =>
        chatService.getOrCreateDirectChat(currentUserId, companionId)
      );

      const participantsIds = chat.participants.map(p => p.userId);

      return {
        id: chat.id.toString(),
        type: chat.type,
        participants: participantsIds,
        unreadCount: 0,
        createdAt: chat.createdAt.toISOString(),
        updatedAt: chat.updatedAt.toISOString(),
        createdBy: chat.createdBy,
        lastMessage: chat.lastMessage,
        lastMessageAt: chat.lastMessageAt?.toISOString() ?? undefined,
      };
    },
  };
}

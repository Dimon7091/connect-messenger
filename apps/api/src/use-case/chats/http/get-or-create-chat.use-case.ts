import type { ChatResponse } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import { NotFoundError } from '../../../lib/errors.js';
import type { UserService } from '../../../modules/users/user.service.js';

interface GetOrCreateChatServices {
  chatService: ChatService;
}

export function createGetOrCreateChatUseCase(deps: {
  tx: TransactionRunner<GetOrCreateChatServices>;
  userService: UserService;
}) {
  return {
    async execute(currentUserId: string, companionId: string): Promise<ChatResponse> {
      const isCompanionExist = await deps.userService.isUserExistById(companionId);

      if (!isCompanionExist) {
        throw new NotFoundError('User', companionId);
      }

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

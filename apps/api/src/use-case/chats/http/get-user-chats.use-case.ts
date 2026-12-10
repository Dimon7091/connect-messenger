import type { ChatResponse } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import { NotFoundError } from '../../../lib/errors.js';

export function createGetUserChatsUseCase(deps: { chatService: ChatService }) {
  return {
    async execute(userId: string): Promise<ChatResponse[]> {
      const chats = await deps.chatService.getUserChats(userId);

      const response = [];

      for (const chat of chats) {
        const participant = chat.participants.find(p => p.userId === userId);
        if (!participant) throw new NotFoundError('Participant', userId);
        const participantsIds = chat.participants.map(p => p.userId);

        let lastMessage = chat.lastMessage;
        let lastMessageAt = chat.lastMessageAt;

        if (participant.isChatEmpty) {
          lastMessage = null;
          lastMessageAt = chat.createdAt;
        }

        response.push({
          id: chat.id.toString(),
          type: chat.type,
          participants: participantsIds,
          unreadCount: participant.unreadCount,
          createdAt: chat.createdAt.toISOString(),
          updatedAt: chat.updatedAt.toISOString(),
          createdBy: chat.createdBy,
          lastMessage: lastMessage,
          lastMessageAt: lastMessageAt?.toISOString() ?? undefined,
        });
      }
      return response;
    },
  };
}

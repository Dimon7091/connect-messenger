import type { MessagesDeletedDto, MessagesDeletedResponse } from '@messenger/shared-schema';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';

export function createDeleteOwnMessagesUseCase(deps: {
  tx: TransactionRunner<{
    chatService: ChatService;
    messageService: MessageService;
  }>;
}) {
  return {
    async execute(
      request: MessagesDeletedDto,
      senderId: string
    ): Promise<MessagesDeletedResponse | undefined> {
      return deps.tx.run(async ({ chatService, messageService }) => {
        const result = await messageService.deleteByIdsInChat(
          request.chatId,
          senderId,
          request.messagesIds
        );

        // Проверяем, что реально удалилось хотя бы одно сообщение
        if (!result || result.length === 0) {
          return;
        }

        const lastMessage = await messageService.findLastChatMessage(request.chatId);
        const updatedChat = await chatService.onDeleteMessages(
          request.chatId,
          senderId,
          lastMessage?.text ?? '',
          lastMessage?.createdAt ?? null,
          result.length
        );

        if (!updatedChat) {
          return;
        }

        const receiver = updatedChat.participants.find(p => p.userId !== senderId);

        if (!receiver) {
          return;
        }

        const response: MessagesDeletedResponse = {
          chatId: request.chatId.toString(),
          deletedMessagesIds: result.map(m => m.toString()),
          lastMessage: lastMessage?.text ?? '',
          lastMessageAt: (lastMessage?.createdAt ?? updatedChat.createdAt).toISOString(),
          unreadCount: receiver.unreadCount,
          receiverId: receiver.userId,
        };

        return response;
      });
    },
  };
}

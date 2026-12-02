import type { MessagesDeletedRequest, MessagesDeletedResponse } from '@messenger/shared-schema';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { ChatService } from '../../../modules/chats/chat.service.js';

export function createDeleteMessagesForSelfUseCase(deps: {
  messageService: MessageService;
  chatService: ChatService;
}) {
  return {
    async execute(
      request: MessagesDeletedRequest,
      senderId: string
    ): Promise<MessagesDeletedResponse | undefined> {
      const result = await deps.messageService.deleteByIdsInChat(
        request.chatId,
        senderId,
        request.messagesIds
      );

      const lastMessage = await deps.messageService.getLastChatMessage(request.chatId);

      const updatedChat = await deps.chatService.onDeleteMessages(
        request.chatId,
        senderId,
        lastMessage?.text ?? '',
        result?.length ?? 0
      );

      if (result && updatedChat) {
        const receiver = updatedChat.participants.find(p => p.userId !== senderId);

        const response: MessagesDeletedResponse = {
          chatId: request.chatId.toString(),
          deletedMessagesIds: result.map(m => m.toString()),
          chatUpdatedAt: updatedChat.updatedAt.toISOString(),
          lastMessage: lastMessage?.text,
          unreadCount: receiver?.unreadCount,
          receiverId: receiver!.userId,
        };

        return response;
      }

      return;
    },
  };
}

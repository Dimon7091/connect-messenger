import type { MessageService } from '../../../modules/messages/message.service.js';
import type { Message } from '@messenger/database';
import type { ChatService } from '../../../modules/chats/chat.service.js';

export function createMessageReadUseCase(deps: {
  messageService: MessageService;
  chatService: ChatService;
}) {
  return {
    async execute(messageId: bigint, receiverId: string): Promise<Message | undefined> {
      const message = await deps.messageService.markAsRead(messageId, receiverId);
      if (message) {
        await deps.chatService.decrementUnreadForParticipant(message?.chatId, receiverId);
      }
      return message;
    },
  };
}

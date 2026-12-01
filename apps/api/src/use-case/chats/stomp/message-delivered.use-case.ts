import type { MessageService } from '../../../modules/messages/message.service.js';
import type { Message } from '@messenger/database';
import type { ChatService } from '../../../modules/chats/chat.service.js';

export function createMessageDeliveredUseCase(deps: {
  messageService: MessageService;
  chatService: ChatService;
}) {
  return {
    async execute(messageId: bigint, receiverId: string): Promise<Message | undefined> {
      return deps.messageService.markAsDelivered(messageId, receiverId);
    },
  };
}

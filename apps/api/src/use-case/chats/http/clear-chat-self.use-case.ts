import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';

export function createClearChatSelfUseCase(deps: {
  chatService: ChatService;
  messageService: MessageService;
}) {
  return {
    async execute(chatId: bigint, userId: string): Promise<void> {
      const lastMessage = await deps.messageService.getLastChatMessage(chatId);
      if (lastMessage) {
        await deps.chatService.onClearChatHistorySelf(chatId, userId, lastMessage.id);
      }
    },
  };
}

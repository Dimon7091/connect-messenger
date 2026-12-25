import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';

export function createClearChatSelfUseCase(deps: {
  tx: TransactionRunner<{
    chatService: ChatService;
    messageService: MessageService;
  }>;
}) {
  return {
    async execute(chatId: bigint, userId: string): Promise<void> {
      deps.tx.run(async ({ chatService, messageService }) => {
        const participants = await chatService.findChatParticipants(chatId);

        const currentParticipant = participants.find(p => p.userId === userId);
        const anotherParticipant = participants.find(p => p.userId !== userId);

        if (!currentParticipant || !anotherParticipant) return;

        const lastMessage = await messageService.findLastChatMessage(chatId);
        if (!lastMessage) return;

        await chatService.onClearChatHistorySelf(chatId, userId, lastMessage.id);

        // Удаления сообщения в БД которые были очищены у обоих пользователей
        const currentClearedId = lastMessage.id;
        const anotherClearedId = anotherParticipant.clearedBeforeMessageId;

        if (anotherClearedId) {
          const earlierMessageId =
            currentClearedId < anotherClearedId ? currentClearedId : anotherClearedId;
          await messageService.deleteUpToId(chatId, earlierMessageId);
        }
      });
    },
  };
}

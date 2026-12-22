import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import { NotFoundError } from '../../../lib/errors.js';
import { match } from 'node:assert';

interface DeleteChatSelfTxServices {
  chatService: ChatService;
  messageService: MessageService;
}

export function createDeleteChatSelfUseCase(deps: {
  tx: TransactionRunner<DeleteChatSelfTxServices>;
}) {
  return {
    async execute(chatId: bigint, userId: string): Promise<void> {
      deps.tx.run(async ({ chatService, messageService }) => {
        const lastMessage = await messageService.getLastChatMessage(chatId);
        if (!lastMessage) return;
        await chatService.onDeleteDirectChatSelf(chatId, userId, lastMessage.id);

        const participants = await chatService.findChatParticipants(chatId);

        const currentParticipant = participants.find(p => p.userId === userId);
        const anotherParticipant = participants.find(p => p.userId !== userId);

        // Если оба участника удалили чат то удаляем все чат и каскадно удаляются сообщения чата
        if (currentParticipant?.isDeleted && anotherParticipant?.isDeleted) {
          chatService.hardDeleteChat(chatId);
        }
      });
    },
  };
}

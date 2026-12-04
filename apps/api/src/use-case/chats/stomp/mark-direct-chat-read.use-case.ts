import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import { ForbiddenError } from '../../../lib/errors.js';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';

export function createMarkDirectChatReadUseCase(deps: {
  tx: TransactionRunner<{
    chatService: ChatService;
    messageService: MessageService;
  }>;
}) {
  return {
    async execute(chatId: bigint, readerId: string): Promise<string | null> {
      return deps.tx.run(async ({ chatService, messageService }) => {
        const chat = await chatService.getChatById(chatId, readerId);
        if (chat.type !== 'DIRECT') {
          throw new ForbiddenError('Not a direct chat');
        }

        await messageService.markAllChatMessagesAsRead(chatId, readerId);
        await chatService.onChatRead(chatId, readerId);

        const peer = chat.participants.find(p => p.userId !== readerId && !p.isDeleted);

        return peer?.userId ?? null;
      });
    },
  };
}

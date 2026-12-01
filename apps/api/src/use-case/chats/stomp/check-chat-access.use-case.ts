import type { ChatService } from '../../../modules/chats/chat.service.js';

export function createCheckChatAccessUseCase(deps: { chatService: ChatService }) {
  return {
    async execute(chatId: bigint, firstUser: string, secondUser: string): Promise<void> {
      return deps.chatService.ensureBothParticipants(chatId, firstUser, secondUser);
    },
  };
}

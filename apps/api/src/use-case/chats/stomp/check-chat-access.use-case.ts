import { ForbiddenError } from '../../../lib/errors.js';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { UserBlockService } from '../../../modules/user-blocks/user-block.service.js';

export function createCheckChatAccessUseCase(deps: {
  chatService: ChatService;
  userBlockService: UserBlockService;
}) {
  return {
    async execute(chatId: bigint, firstUser: string, secondUser: string): Promise<void> {
      const isBlocked = await deps.userBlockService.isEitherBlocked(firstUser, secondUser);
      if (isBlocked) {
        throw new ForbiddenError('User blocked');
      }
      await deps.chatService.ensureBothParticipants(chatId, firstUser, secondUser);
    },
  };
}

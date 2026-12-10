import type {
  ChatHistoryQueryRequest,
  ChatResponse,
  MessageResponse,
  ReplyContext,
} from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { UserService } from '../../../modules/users/user.service.js';
import { NotFoundError } from '../../../lib/errors.js';

export function createGetChatHistoryUseCase(deps: {
  chatService: ChatService;
  messageService: MessageService;
  userService: UserService;
}) {
  return {
    async execute(
      chatId: bigint,
      userId: string,
      limit: number,
      beforeTimestamp?: Date
    ): Promise<MessageResponse[]> {
      const participants = await deps.chatService.findChatParticipants(chatId);
      const currentParticipant = participants.find(p => p.userId === userId);

      if (!currentParticipant) {
        throw new NotFoundError('Participant', userId);
      }

      const params = {
        chatId,
        userId,
        limit,
        beforeTimestamp,
        afterMessageId: currentParticipant.clearedBeforeMessageId ?? undefined,
      };

      const messages = await deps.messageService.getChatHistory(params);
      const response = [];

      for (const message of messages) {
        let replyContext: ReplyContext | undefined = undefined;

        if (message.replyToId) {
          const replyMsg = await deps.messageService.getMessageById(message.replyToId);

          if (replyMsg) {
            const sender = await deps.userService.getById(replyMsg.senderId);

            replyContext = {
              originalMessageId: replyMsg?.id.toString(),
              senderName: sender.firstName,
              textSnippet: replyMsg.text ?? '',
            };
          }
        }

        const messageResponse: MessageResponse = {
          id: message.id.toString(),
          chatId: message.chatId.toString(),
          createdAt: message.createdAt.toISOString(),
          senderId: message.senderId,
          receiverId: message.receiverId,
          text: message.text,
          timestamp: message.timestamp.toISOString(),
          status: message.status,
          deletedBy: message.deletedBy,
          readBy: message.readBy,
          replyToId: message.replyToId?.toString() ?? undefined,
          attachments: message.attachments,
          replyContext: replyContext ?? undefined,
        };
        response.push(messageResponse);
      }
      return response;
    },
  };
}

import type {
  ChatHistoryQueryRequest,
  ChatResponse,
  MessageResponse,
  ReplyContext,
} from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { UserService } from '../../../modules/users/user.service.js';

export function createGetChatHistoryUseCase(deps: {
  messageService: MessageService;
  userService: UserService;
}) {
  return {
    async getChatHistory(
      chatId: bigint,
      userId: string,
      limit: number,
      beforeTimestamp?: Date
    ): Promise<MessageResponse[]> {
      const params = { chatId, userId, limit, beforeTimestamp };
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

import type { MessageNewResponse, ReplyContext, SendMessageDto } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import type { UserService } from '../../../modules/users/user.service.js';
import { ForbiddenError, NotFoundError } from '../../../lib/errors.js';
import type { UserBlockService } from '../../../modules/user-blocks/user-block.service.js';

// Внутри транзакции нужны только сервисы, которые участвуют в записи/блокировках
interface SendMessageTxServices {
  chatService: ChatService;
  messageService: MessageService;
}

export interface SendMessageUseCase {
  execute(input: SendMessageDto): Promise<MessageNewResponse>;
}

export function createSendMessageUseCase(deps: {
  tx: TransactionRunner<SendMessageTxServices>;
  messageService: MessageService;
  userService: UserService;
  userBlockService: UserBlockService;
}): SendMessageUseCase {
  return {
    async execute(input) {
      // Проверка блокировки между пользователями
      const isBlocked = await deps.userBlockService.isEitherBlocked(
        input.senderId,
        input.receiverId
      );

      if (isBlocked) {
        throw new ForbiddenError('User blocked');
      }

      // Атомарная запись: только критичные для консистентности операции
      const { newMessage, updatedChat, receiverId } = await deps.tx.run(
        async ({ chatService, messageService }) => {
          const { chat, receiver } = await chatService.prepareDirectMessage(
            input.chatId,
            input.senderId
          );

          const createdMessage = await messageService.createMessage({
            ...input,
            receiverId: receiver.userId,
          });

          const freshChat = await chatService.applyDirectMessage(
            chat,
            receiver.userId,
            input.senderId,
            createdMessage.text ?? '',
            createdMessage.createdAt
          );

          return {
            newMessage: createdMessage,
            updatedChat: freshChat,
            receiverId: receiver.userId,
          };
        }
      );

      // Транзакция уже закоммичена, блокировки сняты.
      // Обогащаем ответ данными для UI через обычные read-запросы.
      let replyContext: ReplyContext | undefined;

      if (newMessage.replyToId) {
        const replyMsg = await deps.messageService.getMessageById(newMessage.replyToId);

        if (replyMsg) {
          const replySender = await deps.userService.getById(replyMsg.senderId);

          if (replySender) {
            replyContext = {
              originalMessageId: replyMsg.id.toString(),
              senderName: replySender.firstName,
              textSnippet: replyMsg.text ?? '',
            };
          }
        }
      }

      // Сборка финального ответа
      const updatedReceiver = updatedChat.participants.find(p => p.userId === receiverId);
      if (!updatedReceiver) {
        throw new NotFoundError('ChatParticipant', `${input.chatId}:${receiverId}`);
      }

      return {
        chat: {
          id: updatedChat.id.toString(),
          type: updatedChat.type,
          participants: updatedChat.participants.filter(p => !p.isDeleted).map(p => p.userId),
          unreadCount: updatedReceiver.unreadCount,
          createdAt: updatedChat.createdAt.toISOString(),
          updatedAt: updatedChat.updatedAt.toISOString(),
          createdBy: updatedChat.createdBy,
          lastMessage: updatedChat.lastMessage,
          lastMessageAt: updatedChat.lastMessageAt?.toISOString() ?? undefined,
        },
        message: {
          id: newMessage.id.toString(),
          chatId: newMessage.chatId.toString(),
          createdAt: newMessage.createdAt.toISOString(),
          senderId: newMessage.senderId,
          receiverId: newMessage.receiverId,
          timestamp: newMessage.timestamp.toISOString(),
          status: newMessage.status,
          deletedBy: newMessage.deletedBy ?? [],
          text: newMessage.text ?? null,
          replyToId: newMessage.replyToId?.toString() ?? undefined,
          attachments: newMessage.attachments,
          readBy: newMessage.readBy,
          replyContext,
        },
      };
    },
  };
}

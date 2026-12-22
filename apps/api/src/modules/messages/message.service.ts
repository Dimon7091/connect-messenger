import type { Message } from '@messenger/database';
import type { MessageRepository, FindMessagesParams } from './message.repository.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../lib/errors.js';
import type { ReplyContext, SendMessageDto, SendMessageRequest } from '@messenger/shared-schema';

type DbOrTx = Parameters<MessageRepository['withExecutor']>[0];

export interface MessageService {
  withExecutor(executor: DbOrTx): MessageService;
  // Методы
  createMessage(input: SendMessageDto): Promise<Message>;
  getMessageById(messageId: bigint): Promise<Message>;
  getLastChatMessage(chatId: bigint): Promise<Message | undefined>;
  getChatHistory(params: FindMessagesParams): Promise<Message[]>;
  getLastVisibleMessage(chatId: bigint, userId: string): Promise<Message | undefined>;
  markAsDelivered(id: bigint, receiverId: string): Promise<Message | undefined>;
  markAsRead(id: bigint, receiverId: string): Promise<Message | undefined>;
  markAllChatMessagesAsRead(chatId: bigint, userId: string): Promise<void>;
  deleteMessageForSelf(messageId: bigint, userId: string): Promise<void>;
  deleteMessageForAll(messageId: bigint, userId: string): Promise<Message>;
  deleteByIdsInChat(chatId: bigint, senderId: string, ids: bigint[]): Promise<bigint[] | undefined>;
  deleteByChatId(chatId: bigint): Promise<void>;
  deleteUpToId(chatI: bigint, earlierMessageId: bigint): Promise<void>;
}

export const createMessageService = (messageRepo: MessageRepository): MessageService => {
  return {
    withExecutor(executor) {
      return createMessageService(messageRepo.withExecutor(executor));
    },

    // MARK: createMessage
    async createMessage(input): Promise<Message> {
      const trimmedText = input.text?.trim() ?? null;
      const hasAttachments = Boolean(input.attachments && input.attachments.length > 0);

      if (!trimmedText && !hasAttachments) {
        throw new BadRequestError('Message must contain text or at least one attachment');
      }

      // Проверяем существование цитируемого сообщения, если передан replyToId
      if (input.replyToId) {
        const replyTarget = await messageRepo.findById(input.replyToId);
        if (!replyTarget || replyTarget.chatId !== input.chatId) {
          throw new BadRequestError('Invalid replyToId: message not found in this chat');
        }
      }

      const now = new Date();

      return messageRepo.create({
        chatId: input.chatId,
        senderId: input.senderId,
        receiverId: input.receiverId ?? null,
        text: trimmedText,
        timestamp: now,
        createdAt: now,
        status: 'SENT',
        replyToId: input.replyToId ?? null,
        attachments: input.attachments ?? undefined,
        deletedBy: [],
        readBy: [input.senderId], // Отправитель по умолчанию уже прочитал свое сообщение
      });
    },

    // MARK: getLastMessageById
    async getLastChatMessage(chatId): Promise<Message> {
      const lastMessage = await messageRepo.findLastChatMessage(chatId);
      if (!lastMessage) {
        throw new NotFoundError('Message with chatId', chatId.toString());
      }
      return lastMessage;
    },

    // MARK: getMessageById
    async getMessageById(messageId: bigint): Promise<Message> {
      const message = await messageRepo.findById(messageId);
      if (!message) {
        throw new NotFoundError('Message', messageId.toString());
      }
      return message;
    },

    // MARK: getChatHistory
    async getChatHistory(params: FindMessagesParams): Promise<Message[]> {
      return messageRepo.findChatHistory({
        chatId: params.chatId,
        userId: params.userId,
        limit: Math.min(params.limit ?? 50, 100),
        beforeTimestamp: params.beforeTimestamp,
        afterMessageId: params.afterMessageId,
      });
    },

    // MARK: getLastVisibleMessage
    async getLastVisibleMessage(chatId: bigint, userId: string): Promise<Message | undefined> {
      return messageRepo.findLastVisibleMessage(chatId, userId);
    },

    // MARK: editMessage
    // async editMessage(messageId: bigint, userId: string, newText: string): Promise<Message> {
    //   const trimmedText = newText.trim();
    //   if (!trimmedText) {
    //     throw new BadRequestError('Edited message text cannot be empty');
    //   }

    //   const message = await messageRepo.findById(messageId);
    //   if (!message) {
    //     throw new NotFoundError('Message', messageId.toString());
    //   }

    //   // Редактировать сообщение может только его автор
    //   if (message.senderId !== userId) {
    //     throw new ForbiddenError('You can only edit your own messages');
    //   }

    //   const updated = await messageRepo.updateText(messageId, trimmedText);
    //   if (!updated) {
    //     throw new NotFoundError('Message', messageId.toString());
    //   }

    //   return updated;
    // },

    // MARK: markAsDelivered
    async markAsDelivered(id, receiverId) {
      return messageRepo.markAsDelivered(id, receiverId);
    },

    // MARK: markAsRead
    async markAsRead(id, receiverId) {
      return messageRepo.markAsRead(id, receiverId);
    },

    // MARK: markMessagesAsRead
    async markAllChatMessagesAsRead(chatId: bigint, userId: string): Promise<void> {
      return messageRepo.markAllChatMessagesAsRead(chatId, userId);
    },

    // MARK: deleteMessageForSelf
    async deleteMessageForSelf(messageId: bigint, userId: string): Promise<void> {
      const deleted = await messageRepo.softDeleteForUser(messageId, userId);
      if (!deleted) {
        throw new NotFoundError('Message', messageId.toString());
      }
    },

    // MARK: deleteMessageForAll
    async deleteMessageForAll(messageId: bigint, userId: string): Promise<Message> {
      const message = await messageRepo.findById(messageId);
      if (!message) {
        throw new NotFoundError('Message', messageId.toString());
      }

      // Удалить для всех может только отправитель
      if (message.senderId !== userId) {
        throw new ConflictError('You can only delete your own messages for everyone');
      }

      const deleted = await messageRepo.deleteById(messageId);
      if (!deleted) {
        throw new NotFoundError('Message', messageId.toString());
      }

      return message; // Возвращаем удаленное сообщение, чтобы use-case мог проверить, не было ли оно lastMessage в чате
    },

    async deleteByIdsInChat(chatId, senderId, ids): Promise<bigint[] | undefined> {
      return messageRepo.deleteByIdsInChat(chatId, senderId, ids);
    },

    async deleteByChatId(chatId): Promise<void> {
      return messageRepo.deleteByChatId(chatId);
    },

    async deleteUpToId(chatId, earlierMessageId): Promise<void> {
      return messageRepo.deleteUpToId(chatId, earlierMessageId);
    },
  };
};

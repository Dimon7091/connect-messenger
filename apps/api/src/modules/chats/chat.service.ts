import type { Chat, ChatParticipant, ChatWithParticipants } from '@messenger/database';
import type { ChatRepository } from './chat.repository.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js';

type DbOrTx = Parameters<ChatRepository['withExecutor']>[0];

export interface ChatService {
  withExecutor(executor: DbOrTx): ChatService;
  // Методы
  getOrCreateDirectChat(currentUserId: string, targetUserId: string): Promise<ChatWithParticipants>;
  getChatById(chatId: bigint, userId: string): Promise<ChatWithParticipants>;
  getUserChats(userId: string): Promise<ChatWithParticipants[]>;
  ensureParticipant(chatId: bigint, userId: string): Promise<void>;
  ensureBothParticipants(chatId: bigint, firstUserId: string, secondUserId: string): Promise<void>;
  findChatParticipants(chatId: bigint): Promise<ChatParticipant[]>;

  // ---- Direct-чаты: отправка сообщения (две фазы) ----
  prepareDirectMessage(
    chatId: bigint,
    senderId: string
  ): Promise<{
    chat: ChatWithParticipants;
    sender: ChatParticipant;
    receiver: ChatParticipant;
  }>;
  applyDirectMessage(
    chat: ChatWithParticipants,
    receiverId: string,
    senderId: string,
    lastMessage: string,
    lastMessageAt: Date
  ): Promise<ChatWithParticipants>;

  onDeleteMessages(
    chatId: bigint,
    senderId: string,
    lastMessage: string,
    lastMessageAt: Date | null,
    amount: number
  ): Promise<ChatWithParticipants>;
  onDeleteDirectChatSelf(chatId: bigint, userId: string, lastMessageId?: bigint): Promise<void>;
  hardDeleteChat(chatId: bigint): Promise<void>;
  onClearChatHistorySelf(chatId: bigint, userId: string, lastMessageId: bigint): Promise<void>;
  onMessageRead(chatId: bigint, userId: string): Promise<void>;
  onChatRead(chatId: bigint, userId: string): Promise<void>;
  updateChatSettings(
    chatId: bigint,
    userId: string,
    settings: { isMuted?: boolean; isPinned?: boolean }
  ): Promise<ChatParticipant>;
}

/**
 * Детерминированный ключ для личного диалога 1-на-1
 */
function buildDirectKey(userA: string, userB: string): string {
  const [first, second] = [userA.toLowerCase(), userB.toLowerCase()].sort();
  return `${first}:${second}`;
}

export const createChatService = (chatRepo: ChatRepository): ChatService => {
  return {
    // MARK: withExecutor
    withExecutor(executor: DbOrTx): ChatService {
      return createChatService(chatRepo.withExecutor(executor));
    },

    // MARK: getOrCreateDirectChat
    async getOrCreateDirectChat(currentUserId: string, targetUserId: string) {
      if (currentUserId === targetUserId) {
        throw new ConflictError('Cannot create a direct chat with yourself');
      }

      const directKey = buildDirectKey(currentUserId, targetUserId);

      // Сразу получаем чат с участниками за 1 запрос
      const existing = await chatRepo.findByDirectKey(directKey);
      if (existing) {
        return existing;
      }

      // Пытаемся создать новый чат
      const created = await chatRepo.createDirectIfNotExists({
        type: 'DIRECT',
        directKey,
        createdBy: currentUserId,
      });

      // Если параллельный запрос успел создать чат раньше — забираем его (уже с участниками!)
      if (!created) {
        const raceChat = await chatRepo.findByDirectKey(directKey);
        if (!raceChat) {
          throw new Error('Failed to create or fetch direct chat');
        }
        return raceChat;
      }

      // Добавляем участников и возвращаем собранный объект
      const participants = await chatRepo.addParticipants([
        { chatId: created.id, userId: currentUserId, isChatEmpty: false },
        { chatId: created.id, userId: targetUserId, isChatEmpty: false },
      ]);

      return {
        ...created,
        participants,
      };
    },

    // MARK: getChatById
    async getChatById(chatId: bigint, userId: string): Promise<ChatWithParticipants> {
      const chat = await chatRepo.findById(chatId);
      if (!chat) {
        throw new NotFoundError('Chat', chatId.toString());
      }

      const isMember = chat.participants.some(p => p.userId === userId && !p.isDeleted);
      if (!isMember) {
        throw new ForbiddenError('You are not a participant of this chat');
      }

      return chat;
    },

    // MARK: getUserChats
    async getUserChats(userId: string): Promise<ChatWithParticipants[]> {
      return chatRepo.findUserChats(userId);
    },

    // MARK: ensureParticipant
    async ensureParticipant(chatId: bigint, userId: string): Promise<void> {
      const isMember = await chatRepo.exists(chatId, userId);
      if (!isMember) {
        throw new ForbiddenError('Forbidden');
      }
    },

    // Внутри createChatService:
    async ensureBothParticipants(
      chatId: bigint,
      firstUserId: string,
      secondUserId: string
    ): Promise<void> {
      const bothExist = await chatRepo.existsBoth(chatId, firstUserId, secondUserId);
      if (!bothExist) {
        throw new ForbiddenError('Forbidden');
      }
    },

    // MARK: findChatParticipants
    async findChatParticipants(chatId) {
      return chatRepo.findAllByChatId(chatId);
    },

    // MARK: prepareDirectMessage
    async prepareDirectMessage(
      chatId: bigint,
      senderId: string
    ): Promise<{
      chat: ChatWithParticipants;
      sender: ChatParticipant;
      receiver: ChatParticipant;
    }> {
      const chat = await chatRepo.findById(chatId);
      if (!chat) throw new NotFoundError('Chat', chatId.toString());
      if (chat.type !== 'DIRECT') throw new ForbiddenError('Not a direct chat');

      const sender = chat.participants.find(p => p.userId === senderId);
      if (!sender) throw new ForbiddenError('Forbidden');

      const receiver = chat.participants.find(p => p.userId !== senderId);
      if (!receiver) throw new NotFoundError('Receiver', chatId.toString());

      return { chat, sender, receiver };
    },

    // MARK: applyDirectMessage
    async applyDirectMessage(
      chat: ChatWithParticipants,
      receiverId: string,
      senderId: string,
      lastMessage: string,
      lastMessageAt: Date
    ): Promise<ChatWithParticipants> {
      // UPDATE chats.lastMessage → свежий Chat (в т.ч. updatedAt)
      const updatedChat = await chatRepo.updateLastMessage(chat.id, lastMessage, lastMessageAt);
      if (!updatedChat) {
        throw new NotFoundError('Chat', chat.id.toString());
      }

      // UPDATE participants: +1 unread, isChatEmpty=false → свежий ChatParticipant
      const updatedReceiver = await chatRepo.onMessageReceived(chat.id, receiverId, senderId);
      if (!updatedReceiver) {
        throw new NotFoundError('ChatParticipant', `${chat.id}:${receiverId}`);
      }

      // Патчим participants в памяти: только receiver изменился.
      //    Остальные участники не трогали — берём из подготовленного чата.
      const participants = chat.participants.map(p =>
        p.userId === receiverId ? updatedReceiver : p
      );

      return { ...updatedChat, participants };
    },

    // MARK: onDeleteMessages
    async onDeleteMessages(
      chatId: bigint,
      senderId: string,
      lastMessage: string,
      lastMessageAt: Date | null,
      amount: number
    ): Promise<ChatWithParticipants> {
      const chat = await chatRepo.findById(chatId);
      if (!chat) throw new NotFoundError('Chat', chatId.toString());
      if (chat.type !== 'DIRECT') throw new ForbiddenError('Not a direct chat');

      const sender = chat.participants.find(p => p.userId === senderId && !p.isDeleted);
      if (!sender) throw new ForbiddenError('Forbidden');

      const receiver = chat.participants.find(p => p.userId !== senderId && !p.isDeleted);
      if (!receiver) throw new NotFoundError('Receiver', chatId.toString());

      await chatRepo.updateLastMessage(chatId, lastMessage, lastMessageAt);
      await chatRepo.changeUnreadCount(chatId, receiver.userId, -amount);

      const updated = await chatRepo.findById(chatId);
      if (!updated) throw new NotFoundError('Chat', chatId.toString());
      return updated;
    },

    // MARK: onDeleteDirectChatSelf
    async onDeleteDirectChatSelf(chatId, userId, lastMessageId?): Promise<void> {
      await Promise.all([
        chatRepo.softDelete(chatId, userId),
        lastMessageId ? chatRepo.clearHistory(chatId, userId, lastMessageId) : undefined,
        chatRepo.resetUnread(chatId, userId),
      ]);
    },

    async hardDeleteChat(chatId): Promise<void> {
      chatRepo.deleteById(chatId);
    },

    // MARK: onClearChatHistorySelf
    async onClearChatHistorySelf(chatId, userId, lastMessageId): Promise<void> {
      Promise.all([
        chatRepo.clearHistory(chatId, userId, lastMessageId),
        chatRepo.resetUnread(chatId, userId),
      ]);
    },

    // MARK: chat or message read
    async onMessageRead(chatId, userId): Promise<void> {
      return chatRepo.changeUnreadCount(chatId, userId, -1);
    },

    async onChatRead(chatId, userId): Promise<void> {
      return chatRepo.resetUnread(chatId, userId);
    },

    // MARK: updateChatSettings
    async updateChatSettings(
      chatId: bigint,
      userId: string,
      settings: { isMuted?: boolean; isPinned?: boolean }
    ): Promise<ChatParticipant> {
      const updated = await chatRepo.updateSettings(chatId, userId, {
        ...(settings.isMuted !== undefined && { isMuted: settings.isMuted }),
        ...(settings.isPinned !== undefined && {
          pinnedAt: settings.isPinned ? new Date() : null,
        }),
      });

      if (!updated) {
        throw new NotFoundError('ChatParticipant', `${chatId}:${userId}`);
      }

      return updated;
    },
  };
};

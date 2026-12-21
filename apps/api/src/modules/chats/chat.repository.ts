import {
  eq,
  and,
  sql,
  schema,
  type Chat,
  type NewChat,
  type ChatWithParticipants,
  type ChatParticipant,
  type NewChatParticipant,
  inArray,
} from '@messenger/database';
import type { DbExecutor } from '../../infra/transaction-runner.js';

const chatsTable = schema.chatsTable;
const chatParticipantsTable = schema.chatParticipantsTable;

type DbOrTx = DbExecutor;

// MARK: byChatAndUser
// Единый WHERE для всех операций над одним участником одного чата.
const byChatAndUser = (chatId: bigint, userId: string) =>
  and(eq(chatParticipantsTable.chatId, chatId), eq(chatParticipantsTable.userId, userId));

export interface ChatRepository {
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  withExecutor(executor: DbOrTx): ChatRepository;

  // ---- Чаты (всегда возвращают с участниками) ----
  findById(id: bigint): Promise<ChatWithParticipants | undefined>;
  findByDirectKey(directKey: string): Promise<ChatWithParticipants | undefined>;
  findUserChats(userId: string): Promise<ChatWithParticipants[]>;
  createDirectIfNotExists(data: NewChat): Promise<Chat | undefined>;
  updateLastMessage(
    chatId: bigint,
    lastMessage: string,
    lastMessageAt: Date | null
  ): Promise<Chat | undefined>;
  deleteById(id: bigint): Promise<boolean>;

  // ---- Участники: чтение ----
  findByChatAndUser(chatId: bigint, userId: string): Promise<ChatParticipant | undefined>;
  findAllByChatId(chatId: bigint): Promise<ChatParticipant[]>;
  findActiveByUserId(userId: string): Promise<ChatParticipant[]>;
  exists(chatId: bigint, userId: string): Promise<boolean>;
  existsBoth(chatId: bigint, firstUserId: string, secondUserId: string): Promise<boolean>;

  // ---- Участники: мутации ----
  addParticipants(data: NewChatParticipant[]): Promise<ChatParticipant[]>;

  // MARK: unread
  // Новое входящее сообщение: +1 unread и снятие флага isChatEmpty.
  // Отдельный метод, потому что несёт побочный эффект помимо unreadCount.
  onMessageReceived(
    chatId: bigint,
    receiverId: string,
    senderId: string
  ): Promise<ChatParticipant | undefined>;
  clearHistory(chatId: bigint, userId: string, lastMessageId: bigint): Promise<void>;
  // Относительное изменение unreadCount (атомарно, с клэмпом в 0).
  // Для -1, -N, +N. Для абсолютного сброса — resetUnread.
  changeUnreadCount(chatId: bigint, userId: string, delta: number): Promise<void>;
  // Абсолютный сброс счётчика (= 0). Не сворачивается в changeUnreadCount.
  resetUnread(chatId: bigint, userId: string): Promise<void>;

  markAsRead(
    chatId: bigint,
    userId: string,
    lastReadMessageId: bigint
  ): Promise<ChatParticipant | undefined>;
  updateSettings(
    chatId: bigint,
    userId: string,
    settings: { isMuted?: boolean; pinnedAt?: Date | null }
  ): Promise<ChatParticipant | undefined>;
  softDelete(chatId: bigint, userId: string): Promise<ChatParticipant | undefined>;
}

export const createChatRepository = (getDb: () => DbOrTx): ChatRepository => ({
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  // Не мутирует исходный — это важно, чтобы можно было держать "глобальный" репозиторий
  // и параллельно создавать tx-scoped версии.
  withExecutor(executor: DbOrTx): ChatRepository {
    return createChatRepository(() => executor);
  },

  // ========== ЧАТЫ ==========

  // MARK: findById
  async findById(id: bigint): Promise<ChatWithParticipants | undefined> {
    return getDb().query.chatsTable.findFirst({
      where: eq(chatsTable.id, id),
      with: { participants: true },
    });
  },

  // MARK: findByDirectKey
  async findByDirectKey(directKey: string): Promise<ChatWithParticipants | undefined> {
    return getDb().query.chatsTable.findFirst({
      where: eq(chatsTable.directKey, directKey),
      with: { participants: true },
    });
  },

  // MARK: findUserChats
  async findUserChats(userId: string): Promise<ChatWithParticipants[]> {
    const db = getDb();

    const userChatIdsSubquery = db
      .select({ chatId: chatParticipantsTable.chatId })
      .from(chatParticipantsTable)
      .where(
        and(eq(chatParticipantsTable.userId, userId), eq(chatParticipantsTable.isDeleted, false))
      );

    return db.query.chatsTable.findMany({
      where: inArray(chatsTable.id, userChatIdsSubquery),
      with: { participants: true },
    });
  },

  // MARK: createDirectIfNotExists
  async createDirectIfNotExists(data: NewChat): Promise<Chat | undefined> {
    const [created] = await getDb()
      .insert(chatsTable)
      .values(data)
      .onConflictDoNothing({ target: chatsTable.directKey })
      .returning();
    return created;
  },

  // MARK: updateLastMessage
  async updateLastMessage(
    chatId: bigint,
    lastMessage: string | null,
    lastMessageAt: Date | null
  ): Promise<Chat | undefined> {
    const [updated] = await getDb()
      .update(chatsTable)
      .set({ lastMessage, lastMessageAt })
      .where(eq(chatsTable.id, chatId))
      .returning();
    return updated;
  },

  // MARK: deleteById
  async deleteById(id: bigint): Promise<boolean> {
    const [deleted] = await getDb()
      .delete(chatsTable)
      .where(eq(chatsTable.id, id))
      .returning({ id: chatsTable.id });
    return Boolean(deleted);
  },

  // ========== УЧАСТНИКИ: ЧТЕНИЕ ==========

  // MARK: findByChatAndUser
  async findByChatAndUser(chatId: bigint, userId: string): Promise<ChatParticipant | undefined> {
    const [participant] = await getDb()
      .select()
      .from(chatParticipantsTable)
      .where(byChatAndUser(chatId, userId))
      .limit(1);
    return participant;
  },

  // MARK: findAllByChatId
  async findAllByChatId(chatId: bigint): Promise<ChatParticipant[]> {
    return getDb()
      .select()
      .from(chatParticipantsTable)
      .where(eq(chatParticipantsTable.chatId, chatId));
  },

  // MARK: findActiveByUserId
  async findActiveByUserId(userId: string): Promise<ChatParticipant[]> {
    return getDb()
      .select()
      .from(chatParticipantsTable)
      .where(
        and(eq(chatParticipantsTable.userId, userId), eq(chatParticipantsTable.isDeleted, false))
      );
  },

  // MARK: exists
  async exists(chatId: bigint, userId: string): Promise<boolean> {
    const [row] = await getDb()
      .select({ chatId: chatParticipantsTable.chatId })
      .from(chatParticipantsTable)
      .where(byChatAndUser(chatId, userId))
      .limit(1);
    return Boolean(row);
  },

  // MARK: existsBoth
  async existsBoth(chatId: bigint, firstUserId: string, secondUserId: string): Promise<boolean> {
    // Для одного и того же id — достаточно проверить одного участника.
    // Для двух — count должен совпасть с количеством уникальных id.
    const ids = firstUserId === secondUserId ? [firstUserId] : [firstUserId, secondUserId];

    const rows = await getDb()
      .select({ userId: chatParticipantsTable.userId })
      .from(chatParticipantsTable)
      .where(
        and(eq(chatParticipantsTable.chatId, chatId), inArray(chatParticipantsTable.userId, ids))
      );

    return rows.length === ids.length;
  },

  // ========== УЧАСТНИКИ: МУТАЦИИ ==========

  // MARK: addParticipants
  async addParticipants(data: NewChatParticipant[]): Promise<ChatParticipant[]> {
    if (data.length === 0) return [];
    return getDb().insert(chatParticipantsTable).values(data).onConflictDoNothing().returning();
  },

  // MARK: onMessageReceived
  // Новое входящее сообщение в чат для конкретного участника.
  // Побочный эффект: isChatEmpty = false.
  // Возвращает обновлённую строку, чтобы вызывающий код мог собрать
  // ChatWithParticipants без повторного findById.
  async onMessageReceived(
    chatId: bigint,
    receiverId: string,
    senderId: string
  ): Promise<ChatParticipant | undefined> {
    const updatedRows = await getDb()
      .update(chatParticipantsTable)
      .set({
        isChatEmpty: false,
        isDeleted: false,
        unreadCount: sql`CASE 
        WHEN ${chatParticipantsTable.userId} = ${receiverId} 
        THEN ${chatParticipantsTable.unreadCount} + 1 
        ELSE ${chatParticipantsTable.unreadCount} 
      END`,
      })
      .where(
        and(
          eq(chatParticipantsTable.chatId, chatId),
          inArray(chatParticipantsTable.userId, [receiverId, senderId])
        )
      )
      .returning();

    return updatedRows.find(row => row.userId === receiverId);
  },

  // MARK: clearHistory
  async clearHistory(chatId: bigint, userId: string, lastMessageId: bigint): Promise<void> {
    await getDb()
      .update(chatParticipantsTable)
      .set({
        // GREATEST гарантирует, что отметка не сдвинется назад при гонке запросов
        clearedBeforeMessageId: sql`GREATEST(${chatParticipantsTable.clearedBeforeMessageId}, ${lastMessageId})`,
        isChatEmpty: true,
      })
      .where(
        and(eq(chatParticipantsTable.chatId, chatId), eq(chatParticipantsTable.userId, userId))
      );
  },

  // MARK: changeUnreadCount
  // Относительное изменение unreadCount: +N / -N.
  // Атомарно на уровне строки, с клэмпом в 0 для отрицательных значений.
  async changeUnreadCount(chatId: bigint, userId: string, delta: number): Promise<void> {
    if (!Number.isInteger(delta)) {
      throw new Error(`unreadCount delta must be an integer, got ${delta}`);
    }
    if (delta === 0) return;

    await getDb()
      .update(chatParticipantsTable)
      .set({
        unreadCount: sql`GREATEST(${chatParticipantsTable.unreadCount} + ${delta}, 0)`,
      })
      .where(byChatAndUser(chatId, userId));
  },

  // MARK: resetUnread
  // Абсолютный сброс счётчика. Не сворачивается в changeUnreadCount:
  // это присваивание (= 0), а не относительное изменение.
  async resetUnread(chatId: bigint, userId: string): Promise<void> {
    await getDb()
      .update(chatParticipantsTable)
      .set({ unreadCount: 0 })
      .where(byChatAndUser(chatId, userId));
  },

  // MARK: markAsRead
  // Отметка «прочитано до сообщения X». Отдельно от resetUnread:
  // пишет lastReadMessageId/lastReadAt и возвращает обновлённую строку.
  async markAsRead(
    chatId: bigint,
    userId: string,
    lastReadMessageId: bigint
  ): Promise<ChatParticipant | undefined> {
    const [updated] = await getDb()
      .update(chatParticipantsTable)
      .set({
        unreadCount: 0,
        lastReadMessageId,
        lastReadAt: new Date(),
      })
      .where(byChatAndUser(chatId, userId))
      .returning();
    return updated;
  },

  // MARK: updateSettings
  async updateSettings(
    chatId: bigint,
    userId: string,
    settings: { isMuted?: boolean; pinnedAt?: Date | null }
  ): Promise<ChatParticipant | undefined> {
    const [updated] = await getDb()
      .update(chatParticipantsTable)
      .set(settings)
      .where(byChatAndUser(chatId, userId))
      .returning();
    return updated;
  },

  // MARK: softDelete
  async softDelete(chatId: bigint, userId: string): Promise<ChatParticipant | undefined> {
    const [updated] = await getDb()
      .update(chatParticipantsTable)
      .set({
        isDeleted: true,
        deletedAt: new Date(),
        unreadCount: 0,
        pinnedAt: null,
      })
      .where(byChatAndUser(chatId, userId))
      .returning();
    return updated;
  },
});

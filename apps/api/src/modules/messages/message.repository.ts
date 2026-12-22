// repositories/message.repository.ts
import {
  eq,
  and,
  lt,
  desc,
  sql,
  inArray,
  type DbInstance,
  schema,
  type Message,
  type NewMessage,
  type MessageStatus,
  or,
  ne,
  gt,
  asc,
  lte,
} from '@messenger/database';
import type { DbExecutor } from '../../infra/transaction-runner.js';

const messagesTable = schema.messagesTable;

type DbOrTx = DbExecutor;

export interface FindMessagesParams {
  chatId: bigint;
  userId: string;
  limit?: number | undefined;
  beforeTimestamp?: Date | undefined;
  afterMessageId?: bigint | undefined;
}

export interface MessageRepository {
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  withExecutor(executor: DbOrTx): MessageRepository;

  findById(id: bigint): Promise<Message | undefined>;
  findChatHistory(params: FindMessagesParams): Promise<Message[]>;
  findLastChatMessage(chatId: bigint): Promise<Message | undefined>;
  findLastVisibleMessage(chatId: bigint, userId: string): Promise<Message | undefined>;
  create(data: NewMessage): Promise<Message>;
  updateText(id: bigint, text: string): Promise<Message | undefined>;

  // --- Явные переходы статуса (SENT → DELIVERED → READ) ---
  markAsSent(id: bigint, userId: string): Promise<Message | undefined>;
  markAsDelivered(id: bigint, userId: string): Promise<Message | undefined>;
  markAsRead(id: bigint, userId: string): Promise<Message | undefined>;

  markAllChatMessagesAsRead(chatId: bigint, userId: string): Promise<void>;
  softDeleteForUser(id: bigint, userId: string): Promise<boolean>;
  softDeleteAllForUserInChat(chatId: bigint, userId: string): Promise<number>;
  deleteById(id: bigint): Promise<boolean>;
  deleteByIdsInChat(chatId: bigint, userId: string, ids: bigint[]): Promise<bigint[] | undefined>;
  deleteByChatId(chatId: bigint): Promise<void>;
  deleteUpToId(chatId: bigint, earlierMessageId: bigint): Promise<void>;
}

export const createMessageRepository = (getDb: () => DbOrTx): MessageRepository => ({
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  // Не мутирует исходный — это важно, чтобы можно было держать "глобальный" репозиторий
  // и параллельно создавать tx-scoped версии.
  withExecutor(executor: DbOrTx): MessageRepository {
    return createMessageRepository(() => executor);
  },
  // MARK: findById
  async findById(id: bigint): Promise<Message | undefined> {
    const [message] = await getDb()
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.id, id))
      .limit(1);

    return message;
  },

  // MARK: findChatHistory
  async findChatHistory({
    chatId,
    userId,
    limit = 50,
    beforeTimestamp,
    afterMessageId,
  }: FindMessagesParams): Promise<Message[]> {
    const safeLimit = Math.min(Math.max(limit, 1), 100);

    const conditions = [
      eq(messagesTable.chatId, chatId),
      or(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, userId)),
      sql`NOT (COALESCE(${messagesTable.deletedBy}, '[]'::jsonb) @> ${JSON.stringify([userId])}::jsonb)`,
    ];

    if (beforeTimestamp !== undefined) {
      const dateValue =
        beforeTimestamp instanceof Date ? beforeTimestamp : new Date(beforeTimestamp);
      conditions.push(lt(messagesTable.createdAt, dateValue));
    }

    if (afterMessageId !== undefined) {
      conditions.push(gt(messagesTable.id, afterMessageId));
    }

    return await getDb()
      .select()
      .from(messagesTable)
      .where(and(...conditions))
      // 2. Если ищем ПОСЛЕ afterMessageId — идем вверх (asc), если ДО beforeTimestamp — вниз (desc)
      .orderBy(afterMessageId !== undefined ? asc(messagesTable.id) : desc(messagesTable.createdAt))
      .limit(safeLimit);
  },

  // MARK: findLastChatMessage
  async findLastChatMessage(chatId: bigint): Promise<Message | undefined> {
    const [message] = await getDb()
      .select()
      .from(messagesTable)
      .where(eq(messagesTable.chatId, chatId))
      .orderBy(desc(messagesTable.id))
      .limit(1);

    return message;
  },

  // MARK: findLastVisibleMessage
  async findLastVisibleMessage(chatId: bigint, userId: string): Promise<Message | undefined> {
    const [message] = await getDb()
      .select()
      .from(messagesTable)
      .where(
        and(
          eq(messagesTable.chatId, chatId),
          sql`NOT (${messagesTable.deletedBy} @> ${JSON.stringify([userId])}::jsonb)`
        )
      )
      .orderBy(desc(messagesTable.id))
      .limit(1);

    return message;
  },

  // MARK: create
  async create(data: NewMessage): Promise<Message> {
    const [created] = await getDb().insert(messagesTable).values(data).returning();
    if (!created) {
      throw new Error('INSERT did not return a message row');
    }
    return created;
  },

  // MARK: updateText
  async updateText(id: bigint, text: string): Promise<Message | undefined> {
    const [updated] = await getDb()
      .update(messagesTable)
      .set({ text })
      .where(eq(messagesTable.id, id))
      .returning();

    return updated;
  },

  // MARK: markAsSent
  /**
   * Переводит сообщение в статус SENT.
   * Вызывать на сервере после успешной обработки `message_sent` от отправителя.
   * - Проверяет, что сообщение принадлежит этому отправителю.
   * - Не понижает статус: если уже DELIVERED/READ, ничего не делает.
   * - Допустимый переход: PENDING/FAILED → SENT (при retry).
   */
  async markAsSent(id: bigint, userId: string): Promise<Message | undefined> {
    const [updated] = await getDb()
      .update(messagesTable)
      .set({ status: 'SENT' })
      .where(
        and(
          eq(messagesTable.id, id),
          eq(messagesTable.senderId, userId),
          ne(messagesTable.status, 'SENT'),
          ne(messagesTable.status, 'DELIVERED'),
          ne(messagesTable.status, 'READ')
        )
      )
      .returning();

    return updated;
  },

  // MARK: markAsDelivered
  /**
   * Переводит сообщение в статус DELIVERED.
   * Вызывать на сервере после `message_delivered` от получателя.
   * - Проверяет, что действие выполняет именно получатель.
   * - Не понижает статус: если уже READ, ничего не делает.
   * - Допустимый переход: SENT/FAILED → DELIVERED.
   */
  async markAsDelivered(id: bigint, userId: string): Promise<Message | undefined> {
    const [updated] = await getDb()
      .update(messagesTable)
      .set({ status: 'DELIVERED' })
      .where(
        and(
          eq(messagesTable.id, id),
          eq(messagesTable.receiverId, userId),
          ne(messagesTable.status, 'DELIVERED'),
          ne(messagesTable.status, 'READ')
        )
      )
      .returning();

    return updated;
  },

  // MARK: markAsRead
  /**
   * Переводит сообщение в статус READ и добавляет получателя в `read_by`.
   * Вызывать на сервере после `message_read` от получателя.
   * - Проверяет, что действие выполняет именно получатель.
   * - Идемпотентно: если userId уже в `read_by`, UPDATE не выполняется.
   */
  async markAsRead(id: bigint, userId: string): Promise<Message | undefined> {
    const userJsonArray = JSON.stringify([userId]);

    const [updated] = await getDb()
      .update(messagesTable)
      .set({
        status: 'READ',
        readBy: sql`COALESCE(${messagesTable.readBy}, '[]'::jsonb) || ${userJsonArray}::jsonb`,
      })
      .where(
        and(
          eq(messagesTable.id, id),
          eq(messagesTable.receiverId, userId),
          inArray(messagesTable.status, ['SENT', 'DELIVERED']),
          sql`NOT (COALESCE(${messagesTable.readBy}, '[]'::jsonb) @> ${userJsonArray}::jsonb)`
        )
      )
      .returning();

    return updated;
  },

  // MARK: markAllChatMessagesAsRead
  async markAllChatMessagesAsRead(chatId: bigint, userId: string): Promise<void> {
    const userJsonArray = JSON.stringify([userId]);

    const updated = await getDb()
      .update(messagesTable)
      .set({
        status: 'READ',
        readBy: sql`COALESCE(${messagesTable.readBy}, '[]'::jsonb) || ${userJsonArray}::jsonb`,
      })
      .where(
        and(
          eq(messagesTable.chatId, chatId),
          or(eq(messagesTable.receiverId, userId)),
          sql`${messagesTable.senderId} != ${userId}`,
          sql`NOT (COALESCE(${messagesTable.readBy}, '[]'::jsonb) @> ${userJsonArray}::jsonb)`
        )
      );
  },

  // MARK: softDeleteForUser
  async softDeleteForUser(id: bigint, userId: string): Promise<boolean> {
    const userJsonArray = JSON.stringify([userId]);

    const [updated] = await getDb()
      .update(messagesTable)
      .set({
        deletedBy: sql`CASE 
          WHEN ${messagesTable.deletedBy} @> ${userJsonArray}::jsonb THEN ${messagesTable.deletedBy}
          ELSE ${messagesTable.deletedBy} || ${userJsonArray}::jsonb
        END`,
      })
      .where(eq(messagesTable.id, id))
      .returning({ id: messagesTable.id });

    return Boolean(updated);
  },

  // MARK: softDeleteAllForUserInChat
  async softDeleteAllForUserInChat(chatId: bigint, userId: string): Promise<number> {
    const userJsonArray = JSON.stringify([userId]);

    const updated = await getDb()
      .update(messagesTable)
      .set({
        deletedBy: sql`COALESCE(${messagesTable.deletedBy}, '[]'::jsonb) || ${userJsonArray}::jsonb`,
      })
      .where(
        and(
          eq(messagesTable.chatId, chatId),
          or(eq(messagesTable.senderId, userId), eq(messagesTable.receiverId, userId)),
          sql`NOT (COALESCE(${messagesTable.deletedBy}, '[]'::jsonb) @> ${userJsonArray}::jsonb)`
        )
      )
      .returning({ id: messagesTable.id });

    return updated.length;
  },

  // MARK: deleteById
  async deleteById(id: bigint): Promise<boolean> {
    const [deleted] = await getDb()
      .delete(messagesTable)
      .where(eq(messagesTable.id, id))
      .returning({ id: messagesTable.id });

    return Boolean(deleted);
  },

  // MARK: deleteByIdsInChat
  async deleteByIdsInChat(
    chatId: bigint,
    userId: string,
    ids: bigint[]
  ): Promise<bigint[] | undefined> {
    if (ids.length === 0) return undefined;

    const deleted = await getDb()
      .delete(messagesTable)
      .where(
        and(
          eq(messagesTable.chatId, chatId),
          eq(messagesTable.senderId, userId),
          inArray(messagesTable.id, ids)
        )
      )
      .returning({ id: messagesTable.id });

    if (deleted.length === 0) return undefined;

    return deleted.map(row => row.id);
  },

  async deleteByChatId(chatId): Promise<void> {
    await getDb().delete(messagesTable).where(eq(messagesTable.chatId, chatId));
  },

  async deleteUpToId(chatId, earlierMessageId): Promise<void> {
    await getDb()
      .delete(messagesTable)
      .where(and(eq(messagesTable.chatId, chatId), lte(messagesTable.id, earlierMessageId)));
  },
});

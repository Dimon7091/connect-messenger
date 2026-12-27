// modules/user-blocks/user-block.repository.ts
import { and, desc, eq, inArray, or } from '@messenger/database';
import { userBlocksTable, usersTable, type DbInstance } from '@messenger/database';
import type { DbExecutor } from '../../infra/transaction-runner.js';

type DbOrTx = DbExecutor;

export interface BlockedUserItem {
  id: string;
  userName: string;
  firstName: string;
  lastName: string | null;
  avatarUrl: string | null;
  isDeleted: boolean;
  isBanned: boolean;
}

export interface UserBlockRepository {
  withExecutor(executor: DbOrTx): UserBlockRepository;
  block(blockerId: string, blockedId: string): Promise<void>;
  unblock(blockerId: string, blockedId: string): Promise<boolean>;
  isBlocked(blockerId: string, blockedId: string): Promise<boolean>;
  isEitherBlocked(userAId: string, userBId: string): Promise<boolean>;
  getBlockStatus(
    currentUserId: string,
    targetUserId: string
  ): Promise<{ isBlockedByMe: boolean; isBlockedByTarget: boolean }>;
  findBlockedUsers(
    blockerId: string,
    params: { limit: number; offset: number }
  ): Promise<BlockedUserItem[]>;
  findBlockedIds(blockerId: string): Promise<string[]>;
}

export function createUserBlockRepository(getDb: () => DbInstance): UserBlockRepository {
  return {
    withExecutor(executor: DbInstance): UserBlockRepository {
      return createUserBlockRepository(() => executor);
    },

    // Идемпотентная блокировка: повторный вызов не вызовет ошибку уникальности
    async block(blockerId: string, blockedId: string): Promise<void> {
      await getDb()
        .insert(userBlocksTable)
        .values({ blockerId, blockedId })
        .onConflictDoNothing({
          target: [userBlocksTable.blockerId, userBlocksTable.blockedId],
        });
    },

    // Возвращает true, если запись была удалена, и false, если пользователь не был заблокирован
    async unblock(blockerId: string, blockedId: string): Promise<boolean> {
      const deleted = await getDb()
        .delete(userBlocksTable)
        .where(
          and(eq(userBlocksTable.blockerId, blockerId), eq(userBlocksTable.blockedId, blockedId))
        )
        .returning({ blockedId: userBlocksTable.blockedId });

      return deleted.length > 0;
    },

    // Проверка: заблокировал ли blockerId пользователя blockedId
    async isBlocked(blockerId: string, blockedId: string): Promise<boolean> {
      const rows = await getDb()
        .select({ blockerId: userBlocksTable.blockerId })
        .from(userBlocksTable)
        .where(
          and(eq(userBlocksTable.blockerId, blockerId), eq(userBlocksTable.blockedId, blockedId))
        )
        .limit(1);

      return rows.length > 0;
    },

    // Быстрая проверка перед отправкой сообщения: есть ли блокировка хотя бы в одну сторону
    async isEitherBlocked(userAId: string, userBId: string): Promise<boolean> {
      const rows = await getDb()
        .select({ blockerId: userBlocksTable.blockerId })
        .from(userBlocksTable)
        .where(
          or(
            and(eq(userBlocksTable.blockerId, userAId), eq(userBlocksTable.blockedId, userBId)),
            and(eq(userBlocksTable.blockerId, userBId), eq(userBlocksTable.blockedId, userAId))
          )
        )
        .limit(1);

      return rows.length > 0;
    },

    // Детальный статус для UI (например, показать кнопку "Разблокировать" или скрыть поле ввода)
    async getBlockStatus(
      currentUserId: string,
      targetUserId: string
    ): Promise<{ isBlockedByMe: boolean; isBlockedByTarget: boolean }> {
      const rows = await getDb()
        .select({
          blockerId: userBlocksTable.blockerId,
          blockedId: userBlocksTable.blockedId,
        })
        .from(userBlocksTable)
        .where(
          or(
            and(
              eq(userBlocksTable.blockerId, currentUserId),
              eq(userBlocksTable.blockedId, targetUserId)
            ),
            and(
              eq(userBlocksTable.blockerId, targetUserId),
              eq(userBlocksTable.blockedId, currentUserId)
            )
          )
        );

      return {
        isBlockedByMe: rows.some(r => r.blockerId === currentUserId),
        isBlockedByTarget: rows.some(r => r.blockerId === targetUserId),
      };
    },

    // Список заблокированных пользователей для страницы настроек (с пагинацией)
    async findBlockedUsers(
      blockerId: string,
      params: { limit: number; offset: number }
    ): Promise<BlockedUserItem[]> {
      return getDb()
        .select({
          id: usersTable.id,
          userName: usersTable.userName,
          firstName: usersTable.firstName,
          lastName: usersTable.lastName,
          avatarUrl: usersTable.avatarUrl,
          isDeleted: usersTable.isDeleted,
          isBanned: usersTable.isBanned,
        })
        .from(userBlocksTable)
        .innerJoin(usersTable, eq(userBlocksTable.blockedId, usersTable.id))
        .where(eq(userBlocksTable.blockerId, blockerId))
        .orderBy(desc(userBlocksTable.createdAt))
        .limit(params.limit)
        .offset(params.offset);
    },

    async findBlockedIds(blockerId: string): Promise<string[]> {
      const rows = await getDb()
        .select({ blockedId: userBlocksTable.blockedId })
        .from(userBlocksTable)
        .where(eq(userBlocksTable.blockerId, blockerId));

      return rows.map(row => row.blockedId);
    },
  };
}

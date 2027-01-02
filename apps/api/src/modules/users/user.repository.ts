import { eq, and, ilike, inArray, count, sql } from '@messenger/database';
import type { DbInstance, PublicUser } from '@messenger/database';
import { usersTable, type RowUser, type NewUser } from '@messenger/database';
import type {
  PaginatedResponse,
  UpdateUserDto,
  UsersOffsetPaginationQuery,
} from '@messenger/shared-schema';
import {
  buildOrderBy,
  createPaginatedResponse,
  getPaginationParams,
} from '../../utils/pagination.js';
import type { DbExecutor } from '../../infra/transaction-runner.js';

type DbOrTx = DbExecutor;

export interface UsersDbStats {
  totalUsers: number;
  deletedUsers: number;
  activeUsers: number;
}

export interface UserRepository {
  // MARK: withExecutor
  withExecutor(executor: DbOrTx): UserRepository;

  // Базовый CRUD
  create(data: NewUser): Promise<PublicUser>;
  update(id: string, data: UpdateUserDto): Promise<PublicUser | null>;
  findById(id: string): Promise<RowUser | null>;
  findRowByUserName(userName: string): Promise<RowUser | null>;
  findAll(): Promise<PublicUser[]>;
  findByUserNameStartingWith(searchQuery: string): Promise<PublicUser[]>;
  findByIds(ids: string[]): Promise<PublicUser[]>;
  deleteById(id: string): Promise<void>;

  // Доп функции
  existsByUserId(id: string): Promise<boolean>;
  existsByUserName(username: string): Promise<boolean>;
  isAdmin(id: string): Promise<boolean>;
  hasAdmin(): Promise<boolean>;
  isUserDeleted(id: string): Promise<boolean>;
  softDeleteAndAnonymize(id: string, anonymizedData: NewUser): Promise<PublicUser | null>;
  getStats(): Promise<UsersDbStats>;
  updateLastSeenAt(id: string, lastSeenAt: Date): Promise<void>;
  getLastSeenAt(id: string): Promise<Date | null>;

  // Бан функции
  getIsBannedById(id: string): Promise<boolean>;
  updateBanStatus(id: string, value: boolean): Promise<void>;

  // Пагинация
  findPaginated(query: UsersOffsetPaginationQuery): Promise<PaginatedResponse<PublicUser>>;
}

const USER_SORT_COLUMNS = {
  createdAt: usersTable.createdAt,
  userName: usersTable.userName,
  firstName: usersTable.firstName,
} as const;

const MAX_IDS = 1000;

export function createUserRepository(getDb: () => DbOrTx): UserRepository {
  const repository: UserRepository = {
    // MARK: withExecutor
    withExecutor(executor: DbOrTx): UserRepository {
      return createUserRepository(() => executor);
    },

    // MARK: - Базовый CRUD
    async create(data) {
      const [savedUser] = await getDb().insert(usersTable).values(data).returning();
      if (!savedUser) throw new Error('INSERT did not return a user row');
      return savedUser;
    },

    async findById(id): Promise<RowUser | null> {
      const result = await getDb().query.usersTable.findFirst({
        where: (users, { eq }) => eq(users.id, id),
      });
      return (result as RowUser) ?? null;
    },

    async findRowByUserName(userName) {
      const result = await getDb().query.usersTable.findFirst({
        where: (users, { eq }) => eq(users.userName, userName),
      });
      return (result as RowUser) ?? null;
    },

    async findAll() {
      const result = await getDb().query.usersTable.findMany();
      return result as PublicUser[];
    },

    async update(id, data) {
      if (!data || Object.keys(data).length === 0) {
        return await repository.findById(id);
      }

      const [updated] = await getDb()
        .update(usersTable)
        .set(data)
        .where(eq(usersTable.id, id))
        .returning();

      return (updated as PublicUser) ?? null;
    },

    async findByUserNameStartingWith(searchQuery) {
      return await getDb()
        .select()
        .from(usersTable)
        .where(and(ilike(usersTable.userName, `${searchQuery}%`), eq(usersTable.isDeleted, false)))
        .limit(5);
    },

    async findByIds(ids) {
      if (ids.length === 0) return [];
      if (ids.length > MAX_IDS) {
        throw new Error(`findByIds: too many ids (${ids.length} > ${MAX_IDS})`);
      }

      return await getDb()
        .select()
        .from(usersTable)
        .where(and(inArray(usersTable.id, ids), eq(usersTable.isDeleted, false)));
    },

    async deleteById(id) {
      await getDb().delete(usersTable).where(eq(usersTable.id, id)).returning();
    },

    // MARK: - Доп функции
    async existsByUserId(id) {
      const [result] = await getDb()
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .limit(1);
      return !!result;
    },

    async existsByUserName(userName) {
      const [result] = await getDb()
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.userName, userName))
        .limit(1);
      return !!result;
    },

    async isAdmin(userId) {
      const [user] = await getDb()
        .select({ role: usersTable.role })
        .from(usersTable)
        .where(and(eq(usersTable.id, userId), eq(usersTable.isDeleted, false)))
        .limit(1);
      return user?.role === 'admin';
    },

    async hasAdmin(): Promise<boolean> {
      const [admin] = await getDb()
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.role, 'admin'))
        .limit(1);
      return Boolean(admin);
    },

    async isUserDeleted(id) {
      const [result] = await getDb()
        .select({ isDeleted: usersTable.isDeleted })
        .from(usersTable)
        .where(eq(usersTable.id, id))
        .limit(1);
      return result?.isDeleted ?? false;
    },

    async softDeleteAndAnonymize(id, anonymizedData) {
      const [deletedUser] = await getDb()
        .update(usersTable)
        .set(anonymizedData)
        .where(eq(usersTable.id, id))
        .returning();
      return (deletedUser as PublicUser) ?? null;
    },

    async getStats(): Promise<UsersDbStats> {
      const [stats] = await getDb()
        .select({
          totalUsers: count(),
          deletedUsers:
            sql<number>`count(*) filter (where ${eq(usersTable.isDeleted, true)})`.mapWith(Number),
        })
        .from(usersTable);

      const totalUsers = stats?.totalUsers ?? 0;
      const deletedUsers = stats?.deletedUsers ?? 0;

      return {
        totalUsers,
        deletedUsers,
        activeUsers: totalUsers - deletedUsers,
      };
    },

    async updateLastSeenAt(id, lastSeenAt): Promise<void> {
      await getDb().update(usersTable).set({ lastSeenAt: lastSeenAt }).where(eq(usersTable.id, id));
    },

    async getLastSeenAt(id: string): Promise<Date | null> {
      const [row] = await getDb()
        .select({ lastSeenAt: usersTable.lastSeenAt })
        .from(usersTable)
        .where(eq(usersTable.id, id));
      return row?.lastSeenAt ?? null;
    },

    // MARK: - Бан функции
    async getIsBannedById(id): Promise<boolean> {
      const [row] = await getDb()
        .select({ isBanned: usersTable.isBanned })
        .from(usersTable)
        .where(eq(usersTable.id, id));
      return row?.isBanned ?? false;
    },

    async updateBanStatus(id, value) {
      await getDb().update(usersTable).set({ isBanned: value }).where(eq(usersTable.id, id));
    },

    // MARK: - Пагинация
    async findPaginated(query) {
      const { limit, offset } = getPaginationParams(query);
      const orderBy = buildOrderBy(USER_SORT_COLUMNS, query.sortBy, query.sortOrder, usersTable.id);

      const whereClause = query.search
        ? ilike(usersTable.userName, `%${query.search}%`)
        : undefined;

      const db = getDb();

      const [items, total] = await Promise.all([
        db
          .select()
          .from(usersTable)
          .where(whereClause)
          .orderBy(...orderBy)
          .limit(limit)
          .offset(offset),
        db.$count(usersTable, whereClause),
      ]);

      return createPaginatedResponse(items as PublicUser[], total, query);
    },
  };

  return repository;
}

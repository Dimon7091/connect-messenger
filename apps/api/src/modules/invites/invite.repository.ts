import {
  eq,
  count,
  schema,
  type DbInstance,
  type Invitation,
  type NewInvitation,
} from '@messenger/database';
import type { DbExecutor } from '../../infra/transaction-runner.js';

export interface InviteRepository {
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  withExecutor(executor: DbOrTx): InviteRepository;
  create(data: NewInvitation): Promise<Invitation>;
  findByToken(token: string): Promise<Invitation | undefined>;
  activeCount(): Promise<number>;
  deleteByToken(token: string): Promise<Invitation | undefined>;
  deleteAll(): Promise<void>;
}

const invitationsTable = schema.invitationsTable;

type DbOrTx = DbExecutor;

export const createInviteRepository = (getDb: () => DbOrTx): InviteRepository => ({
  // MARK: withExecutor
  // Возвращает новый репозиторий, чьи запросы пойдут через переданный executor (tx).
  // Не мутирует исходный — это важно, чтобы можно было держать "глобальный" репозиторий
  // и параллельно создавать tx-scoped версии.
  withExecutor(executor: DbOrTx): InviteRepository {
    return createInviteRepository(() => executor);
  },

  async create(data) {
    const [invitation] = await getDb().insert(invitationsTable).values(data).returning();
    return invitation!;
  },

  async findByToken(token) {
    const [invitation] = await getDb()
      .select()
      .from(schema.invitationsTable)
      .where(eq(schema.invitationsTable.token, token));
    return invitation ?? undefined;
  },

  async activeCount() {
    return await getDb().$count(invitationsTable);
  },

  async deleteByToken(token) {
    const [deleted] = await getDb()
      .delete(invitationsTable)
      .where(eq(invitationsTable.token, token))
      .returning();
    return deleted ?? undefined;
  },

  async deleteAll() {
    await getDb().delete(invitationsTable);
  },
});

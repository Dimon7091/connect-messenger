import type { DbInstance } from '@messenger/database';

export interface TransactionRunner<TServices> {
  run<T>(fn: (services: TServices) => Promise<T>): Promise<T>;
}

export type DbExecutor = Pick<
  DbInstance,
  'select' | 'insert' | 'update' | 'delete' | 'query' | 'execute' | '$count'
>;

type DbOrTx = DbExecutor;

export function createDrizzleTransactionRunner<TServices>(opts: {
  db: DbInstance;
  /** Как превратить executor (db | tx) в набор сервисов, привязанных к нему */
  scope: (executor: DbOrTx) => TServices;
}): TransactionRunner<TServices> {
  return {
    run(fn) {
      return opts.db.transaction(tx => fn(opts.scope(tx)));
    },
  };
}

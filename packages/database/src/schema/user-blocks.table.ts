// src/db/schema/users.ts
import { pgTable, primaryKey, uuid, timestamp, index } from 'drizzle-orm/pg-core';
import { usersTable } from './index.js';

export const userBlocksTable = pgTable(
  'user_blocks',
  {
    blockerId: uuid('blocker_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    blockedId: uuid('blocked_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  table => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    index('user_blocks_blocked_id_idx').on(table.blockedId),
  ]
);

export type UserBlock = typeof userBlocksTable.$inferSelect;

import type { Invitation } from '@messenger/database';
import type { InviteRepository } from './invite.repository.js';
import { randomBytes } from 'node:crypto';
import { InvitationError } from '../../lib/errors.js';

type DbOrTx = Parameters<InviteRepository['withExecutor']>[0];

export interface InviteService {
  withExecutor(executor: DbOrTx): InviteService;
  create(): Promise<Invitation>;
  validateAndConsumeInvitation(token: string): Promise<void>;
  getActiveCount(): Promise<number>;
  deleteAll(): Promise<void>;
}

export function createInviteService(repo: InviteRepository): InviteService {
  return {
    withExecutor(executor: DbOrTx): InviteService {
      return createInviteService(repo.withExecutor(executor));
    },

    async create() {
      const newInvitation = {
        token: randomBytes(24).toString('base64url'),
      };

      return await repo.create(newInvitation);
    },

    async validateAndConsumeInvitation(token) {
      const deleted = await repo.deleteByToken(token);

      if (!deleted) {
        throw new InvitationError('Invitation is invalid');
      }
    },

    async getActiveCount() {
      return await repo.activeCount();
    },

    async deleteAll() {
      await repo.deleteAll();
    },
  };
}

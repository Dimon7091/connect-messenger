import type { UserAdminResponse } from '@messenger/shared-schema';
import type { UserService } from '../../modules/users/index.js';
import type { PublicUser } from '@messenger/database';
import type { PresenceService } from '../../modules/presence/presence.service.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';

export interface DeleteUserTxServices {
  userService: UserService;
}

export function createDeleteUserByAdminUseCase(deps: {
  tx: TransactionRunner<DeleteUserTxServices>;
  presenceService: PresenceService;
}) {
  return {
    async execute(id: string): Promise<UserAdminResponse> {
      const deletedUser = await deps.tx.run(async ({ userService }) => {
        return userService.softDelete(id);
      });

      const presence = await deps.presenceService.getUserPresence(id);
      return {
        ...deletedUser,
        lastSeenAt: presence.lastSeenAt ?? deletedUser.createdAt.toISOString(),
        isOnline: presence.isOnline,
      };
    },
  };
}

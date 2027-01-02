import type { UserAdminResponse } from '@messenger/shared-schema';
import type { UserService } from '../../modules/users/user.service.js';
import type { PresenceService } from '../../modules/presence/presence.service.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';
import { BadRequestError } from '../../lib/errors.js';

interface BanUseTxServices {
  userService: UserService;
}

export function createSetUserBanStatusUseCase(deps: {
  tx: TransactionRunner<BanUseTxServices>;
  presenceService: PresenceService;
}) {
  return {
    async execute(
      adminId: string,
      targetUserId: string,
      isBanned: boolean
    ): Promise<UserAdminResponse> {
      if (adminId === targetUserId) {
        throw new BadRequestError('Cannot ban yourself');
      }

      const targetUser = await deps.tx.run(async ({ userService }) => {
        if (isBanned) {
          await userService.banUser(targetUserId);
        } else {
          await userService.unbanUser(targetUserId);
        }
        return userService.getById(targetUserId);
      });

      const presence = await deps.presenceService.getUserPresence(targetUserId);
      return {
        ...targetUser,
        lastSeenAt: presence.lastSeenAt ?? targetUser.createdAt.toISOString(),
        isOnline: presence.isOnline,
      };
    },
  };
}

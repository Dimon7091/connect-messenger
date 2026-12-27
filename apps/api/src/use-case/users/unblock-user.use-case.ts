import type { UserUnblockedResponse } from '@messenger/shared-schema';
import type { UserBlockService } from '../../modules/user-blocks/user-block.service.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';

interface GetBlockUserTxServices {
  userBlockService: UserBlockService;
}

export function createUnblockUserUseCase(deps: { tx: TransactionRunner<GetBlockUserTxServices> }) {
  return {
    async execute(currentUserId: string, blockedUserId: string): Promise<UserUnblockedResponse> {
      return deps.tx.run(async ({ userBlockService }) => {
        await userBlockService.unblockUser(currentUserId, blockedUserId);
        return { unblockedUserId: blockedUserId };
      });
    },
  };
}

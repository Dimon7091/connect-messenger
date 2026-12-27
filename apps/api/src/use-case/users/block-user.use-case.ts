import type { UserBlockedResponse } from '@messenger/shared-schema';
import type { UserBlockService } from '../../modules/user-blocks/user-block.service.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';

interface GetBlockUserTxServices {
  userBlockService: UserBlockService;
}

export function createBlockUserUseCase(deps: { tx: TransactionRunner<GetBlockUserTxServices> }) {
  return {
    async execute(currentUserId: string, blockedUserId: string): Promise<UserBlockedResponse> {
      return deps.tx.run(async ({ userBlockService }) => {
        const result = await userBlockService.blockUser(currentUserId, blockedUserId);
        return { blockedUserId: result };
      });
    },
  };
}

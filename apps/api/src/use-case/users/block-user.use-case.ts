import type {
  UserBlockedResponse,
  UserPresence,
  UserPresenceResponse,
} from '@messenger/shared-schema';
import type { UserBlockService } from '../../modules/user-blocks/user-block.service.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';
import type { PresenceService } from '../../modules/presence/presence.service.js';
import type { StompBroker } from '../../plugins/stompPlugin.js';

interface GetBlockUserTxServices {
  userBlockService: UserBlockService;
}

export function createBlockUserUseCase(deps: {
  tx: TransactionRunner<GetBlockUserTxServices>;
  presenceService: PresenceService;
  stomp: StompBroker;
}) {
  return {
    async execute(currentUserId: string, blockedUserId: string): Promise<UserBlockedResponse> {
      // 1. Сначала фиксируем блокировку в БД (и обновляем кэш) внутри транзакции
      await deps.tx.run(async ({ userBlockService }) => {
        await userBlockService.blockUser(currentUserId, blockedUserId);
      });

      // 2. После успешного коммита транзакции — обновляем подписки в памяти и шлём STOMP-событие
      deps.presenceService.unsubscribe(blockedUserId, currentUserId);

      const hiddenPresence: UserPresenceResponse = {
        userId: currentUserId,
        isOnline: false,
        lastSeenAt: null,
      };

      deps.stomp.sendToUser(
        blockedUserId,
        'status',
        { 'content-type': 'application/json' },
        JSON.stringify({
          type: 'user_presence',
          payload: hiddenPresence,
        })
      );

      return { blockedUserId };
    },
  };
}

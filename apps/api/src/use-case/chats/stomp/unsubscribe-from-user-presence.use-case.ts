import type { PresenceService } from '../../../modules/presence/presence.service.js';

export function createUnsubscribeFromUserPresenceUseCase(deps: {
  presenceService: PresenceService;
}) {
  return {
    async execute(currentUserId: string, targetUserId: string): Promise<void> {
      deps.presenceService.unsubscribe(currentUserId, targetUserId);
    },
  };
}

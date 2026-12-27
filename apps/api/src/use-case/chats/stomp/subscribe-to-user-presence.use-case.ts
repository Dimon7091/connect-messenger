import type { UserPresenceResponse } from '@messenger/shared-schema';
import { ForbiddenError } from '../../../lib/errors.js';
import type { PresenceService } from '../../../modules/presence/presence.service.js';
import type { UserBlockService } from '../../../modules/user-blocks/user-block.service.js';

export function createSubscribeToUserPresenceUseCase(deps: {
  userBlockService: UserBlockService;
  presenceService: PresenceService;
}) {
  return {
    async execute(currentUserId: string, targetUserId: string): Promise<UserPresenceResponse> {
      const isBlocked = await deps.userBlockService.isEitherBlocked(currentUserId, targetUserId);

      if (isBlocked) {
        throw new ForbiddenError('User blocked');
      }

      return deps.presenceService.subscribe(currentUserId, targetUserId);
    },
  };
}

import type { UserBaseResponse, UserBlockedResponse } from '@messenger/shared-schema';
import type { UserBlockService } from '../../modules/user-blocks/user-block.service.js';

export function createGetBlackListUseCase(deps: { userBlockService: UserBlockService }) {
  return {
    async execute(currentUserId: string): Promise<UserBaseResponse[]> {
      const params = { limit: 100, offset: 0 };
      const response = await deps.userBlockService.getBlockedUsers(currentUserId, params);
      return response;
    },
  };
}

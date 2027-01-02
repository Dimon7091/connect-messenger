import type { PresenceService } from '../../modules/presence/presence.service.js';
import type { UserService } from '../../modules/users/index.js';
import type { UsersStatisticResponse } from '@messenger/shared-schema';

export function createGetUsersStatisticUseCase(deps: {
  userService: UserService;
  presenceService: PresenceService;
}) {
  return {
    async execute(): Promise<UsersStatisticResponse> {
      const dbStats = await deps.userService.getStats();
      const online = await deps.presenceService.getOnlineUsersCount();

      const result: UsersStatisticResponse = {
        totalUsers: dbStats.totalUsers,
        activeUsers: dbStats.activeUsers,
        deletedUsers: dbStats.deletedUsers,
        onlineUsers: online,
      };
      return result;
    },
  };
}

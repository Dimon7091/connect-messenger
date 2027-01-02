import type { PresenceService } from '../../modules/presence/presence.service.js';
import type { UserService } from '../../modules/users/index.js';
import type { UsersStatisticResponse } from '@messenger/shared-schema';

export function createGetUsersStatisticUseCase(deps: {
  userService: UserService;
  presenceService: PresenceService;
}) {
  return {
    async execute(): Promise<UsersStatisticResponse> {
      const total = await deps.userService.countAllUsers();
      const online = await deps.presenceService.getOnlineUsersCount();
      const deleted = await deps.userService.countDeletedUsers();
      const active = total - deleted;
      const result: UsersStatisticResponse = {
        totalUsers: total,
        activeUsers: active,
        onlineUsers: online,
        deletedUsers: deleted,
      };
      return result;
    },
  };
}

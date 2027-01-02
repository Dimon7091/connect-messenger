import type { PublicUser } from '@messenger/database';
import type { UserService } from '../../modules/users/index.js';
import type {
  PaginatedResponse,
  UserAdminResponse,
  UsersOffsetPaginationQuery,
} from '@messenger/shared-schema';
import type { PresenceService } from '../../modules/presence/presence.service.js';

export function createGetPaginatedUsersUseCase(deps: {
  userService: UserService;
  presenceService: PresenceService;
}) {
  async function setPresence(user: PublicUser): Promise<UserAdminResponse> {
    const presence = await deps.presenceService.getUserPresence(user.id);

    return {
      ...user,
      lastSeenAt: presence.lastSeenAt ?? user.createdAt.toISOString(),
      isOnline: presence.isOnline,
    };
  }

  return {
    async execute(
      query: UsersOffsetPaginationQuery
    ): Promise<PaginatedResponse<UserAdminResponse>> {
      const result = await deps.userService.findPaginated(query);

      const users: UserAdminResponse[] = [];
      for (const user of result.items) {
        const withPresence = await setPresence(user);
        users.push(withPresence);
      }

      return { items: users, meta: result.meta };
    },
  };
}

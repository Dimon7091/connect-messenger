import type { PublicUser } from '@messenger/database';
import type { UserService } from '../../modules/users/index.js';
import type {
  PaginatedResponse,
  UserAdminResponse,
  UsersOffsetPaginationQuery,
} from '@messenger/shared-schema';

export interface GetUserUseCase {
  userService: UserService;
}

export function createGetPaginatedUsersUseCase(deps: { userService: UserService }) {
  // ==============================================
  // TODO: временная заглушка для недостающих полей UserAdminResponse
  // ==============================================
  function toAdminResponse(user: PublicUser): UserAdminResponse {
    return {
      ...user,
      lastSeenAt: user.createdAt.toISOString(),
      isOnline: false,
    };
  }

  return {
    async execute(
      query: UsersOffsetPaginationQuery
    ): Promise<PaginatedResponse<UserAdminResponse>> {
      const result = await deps.userService.findPaginated(query);

      const adminUsers = result.items.map(toAdminResponse);
      return { items: adminUsers, meta: result.meta };
    },
  };
}

import type { PublicUser } from '@messenger/database';
import type { UserService } from '../../modules/users/index.js';
import type {
  PaginatedResponse,
  UserAdminResponse,
  UserPrivateResponse,
  UsersOffsetPaginationQuery,
} from '@messenger/shared-schema';
import type { UserBlockService } from '../../modules/user-blocks/user-block.service.js';

export interface GetUserUseCase {
  userService: UserService;
}

export function createGetCurrentUserUseCase(deps: {
  userService: UserService;
  userBlockService: UserBlockService;
}) {
  return {
    async execute(userId: string): Promise<UserPrivateResponse> {
      const user = await deps.userService.getById(userId);
      const ids = await deps.userBlockService.getBlockedIds(userId);
      return { blackListIds: ids, ...user };
    },
  };
}

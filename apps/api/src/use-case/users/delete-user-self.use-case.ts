import type { UserService } from '../../modules/users/index.js';

export function createDeleteUserSelfUseCase(deps: { userService: UserService }) {
  return {
    async execute(id: string): Promise<void> {
      await deps.userService.softDelete(id);
    },
  };
}

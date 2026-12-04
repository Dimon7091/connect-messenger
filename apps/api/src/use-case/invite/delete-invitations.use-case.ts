import type { InviteService } from '../../modules/invites/index.js';

export function createDeleteInvitationsUseCase(deps: { inviteService: InviteService }) {
  return {
    async execute(): Promise<void> {
      await deps.inviteService.deleteAll();
    },
  };
}

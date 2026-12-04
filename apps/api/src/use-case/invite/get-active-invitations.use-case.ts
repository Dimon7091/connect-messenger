import type { InvitationCountResponse } from '@messenger/shared-schema';
import type { InviteService } from '../../modules/invites/index.js';

export function createGetActiveCountInvitationUseCase(deps: { inviteService: InviteService }) {
  return {
    async execute(): Promise<InvitationCountResponse> {
      const activeInvitationsCount = await deps.inviteService.getActiveCount();
      return { activeInvitationsCount };
    },
  };
}

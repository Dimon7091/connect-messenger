// modules/users/users.plugin.ts
import fp from 'fastify-plugin';
import { createUserBlockService, type UserBlockService } from './user-block.service.js';
import { createUserBlockRepository } from './user-block.repository.js';
import { createUserService } from '../users/user.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    userBlockService: UserBlockService;
  }
}

export const userBlockPlugin = fp(
  async app => {
    const userBlockRepository = createUserBlockRepository(() => app.db);
    const userBlockService = createUserBlockService(userBlockRepository);
    app.decorate('userBlockService', userBlockService);
  },
  {
    name: 'userBlockService',
  }
);

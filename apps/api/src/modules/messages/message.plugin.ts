import fp from 'fastify-plugin';
import { createMessageService, type MessageService } from './message.service.js';
import { createMessageRepository } from './message.repository.js';

declare module 'fastify' {
  interface FastifyInstance {
    messageService: MessageService;
  }
}

export const messagePlugin = fp(async app => {
  const messageRepository = createMessageRepository(() => app.db);
  const messageService = createMessageService(messageRepository);

  app.decorate('messageService', messageService);
});

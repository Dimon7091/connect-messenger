import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { createPresenceService, type PresenceService } from './presence.service.js';

declare module 'fastify' {
  interface FastifyInstance {
    presenceService: PresenceService;
  }
}

export const presencePlugin = fp(
  async (app: FastifyInstance) => {
    const presenceService = createPresenceService({
      updateLastSeenInDb: (userId, lastSeenAt) =>
        app.userService.updateLastSeenAt(userId, lastSeenAt),
      getUserLastSeenFromDb: userId => app.userService.getLastSeenAt(userId),
      getStomp: () => app.stomp,
      onError: (err, context) => app.log.error({ err, context }, 'PresenceService error'),
    });

    // Подключаем слушатели подключения/отключения к STOMP-плагину
    app.stomp.setListeners({
      onConnect: presenceService.onSessionConnected,
      onDisconnect: presenceService.onSessionDisconnected,
    });

    // Регистрируем сервис на инстансе Fastify (имя в кавычках должно совпадать с declare module)
    app.decorate('presenceService', presenceService);

    // Очищаем активные таймеры при остановке сервера или между тестами
    app.addHook('onClose', async () => {
      presenceService.destroy();
    });
  },
  {
    name: 'presenceService',
    // Fastify проверит, что эти плагины уже зарегистрированы до запуска presencePlugin
    dependencies: ['stomp', 'userService'], // замените 'user' на имя вашего плагина с userService
  }
);

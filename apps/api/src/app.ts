import Fastify from 'fastify';
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from 'fastify-type-provider-zod';
import { dbPlugin } from './plugins/dbPlugin.js';
import { envPlugin } from './plugins/envPlugin.js';
import jwtPlugin from './plugins/jwt.js';
import { errorHandlerPlugin } from './plugins/errorHandler.js';
import { runMigrations, type DbInstance, type DbOptions } from '@messenger/database';
import fastifyRateLimit from '@fastify/rate-limit';
import { userRoutes } from './use-case/users/user.route.js';
import { authRoutes } from './use-case/auth/auth.routes.js';
import { hashPlugin } from './plugins/hash.plugin.js';
import { userPlugin } from './modules/users/user.plugin.js';
import { invitePlugin } from './modules/invites/invite.plugin.js';
import { invitationRoutes } from './use-case/invite/invitation.route.js';
import { seedAdminPlugin } from './modules/users/seedAdmin.plugin.js';
import { seedTestUsersPlugin } from './modules/users/seedTestUsers.plugin.js';
import { chatPlugin } from './modules/chats/chat.plugin.js';
import { chatRoutes } from './use-case/chats/http/chat.route.js';
import { messagePlugin } from './modules/messages/message.plugin.js';
import stompPlugin from './plugins/stompPlugin.js';
import { stompChatRoutes } from './use-case/chats/stomp/stomp-chat.route.js';
import { presencePlugin } from './modules/presence/presence.plugin.js';
import { userBlockPlugin } from './modules/user-blocks/user-block.plugin.js';

export interface AppOptions {
  logger?: boolean | object;
}

function getLoggerOptions(): object | boolean {
  if (process.stdout.isTTY) {
    return {
      level: 'info',
      transport: {
        target: 'pino-pretty',
        options: { translateTime: 'HH:MM:ss Z', ignore: 'pid,hostname' },
      },
    };
  }
  return { level: process.env.LOG_LEVEL ?? 'silent' };
}

export async function buildApp(options: AppOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? getLoggerOptions(),
    connectionTimeout: 120_000,
    requestTimeout: 60_000,
    keepAliveTimeout: 10_000,
    http: { headersTimeout: 15_000 },
    ajv: {
      customOptions: {
        coerceTypes: 'array',
        removeAdditional: 'all',
      },
    },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  await app.register(envPlugin);

  // Инициализация базы данных в зависимости от режима
  const isProd = app.config.NODE_ENV === 'production';
  const dbOptions: DbOptions =
    app.config.NODE_ENV === 'production'
      ? {
          driver: 'postgres',
          connectionString: app.config.DB_URL!,
          maxPool: app.config.DB_MAX_POOLS,
        }
      : app.config.NODE_ENV === 'test'
        ? {
            driver: 'pglite',
            dataDir: 'memory://', // Для тестов инициализируем в памяти
          }
        : {
            driver: 'pglite',
            dataDir: './.pgdata', // Для dev — на диске
          };

  await app.register(dbPlugin, dbOptions);

  // Миграции для dev и test
  if (!isProd) {
    await app.after();
    await runMigrations(app.db);
  }

  // rate-limit ДО errorHandlerPlugin
  await app.register(fastifyRateLimit, { global: true });
  await app.register(errorHandlerPlugin);

  await app.register(jwtPlugin);
  await app.register(hashPlugin);

  // Модули
  await app.register(userPlugin);
  await app.register(invitePlugin);
  await app.register(chatPlugin);
  await app.register(messagePlugin);
  await app.register(userBlockPlugin);

  // Сиды — только в режиме разработки
  if (app.config.NODE_ENV === 'development') {
    await app.register(seedAdminPlugin);
    await app.register(seedTestUsersPlugin);
  }

  // Регистрируем STOMP роутер для обработки входящих событий
  await app.register(stompPlugin);
  await app.register(presencePlugin);
  await app.register(stompChatRoutes);

  await app.get('/health', async () => {
    return { status: 'ok', timeStamp: new Date().toISOString() };
  });

  // Роуты
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(userRoutes, { prefix: '/api/v1/users' });
  await app.register(invitationRoutes, { prefix: '/api/v1/invitations' });
  await app.register(chatRoutes, { prefix: '/api/v1/chats' });

  return app;
}

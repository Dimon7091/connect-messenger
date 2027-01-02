import type { FastifyPluginAsync } from 'fastify';
import {
  UpdateUserSchema,
  UserBanRequestSchema,
  UserBaseResponseSchema,
  UserBlockedResponseSchema,
  UserIdParamsSchema,
  UserNameQuerySchema,
  UserPrivateResponseSchema,
  UsersIdsSchema,
  UsersOffsetPaginationAdminResponse,
  UsersOffsetPaginationQuerySchema,
  UsersStatisticResponseSchema,
  UserUnblockResponseSchema,
} from '@messenger/shared-schema';

import { createGetCurrentUserUseCase } from './get-current-user.use-case.js';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { createDeleteUserSelfUseCase } from './delete-user-self.use-case.js';
import { createGetUsersStatisticUseCase } from './get-users-statistic.use-case.js';
import { createDeleteUserByAdminUseCase } from './delete-user-by-admin.use-case.js';
import z from 'zod';
import { createSearchUsersUseCase } from './search-users.use-case.js';
import { createGetUsersByIdsUseCase } from './get-users-by-ids.use-case.js';
import { createGetPaginatedUsersUseCase } from './get-paginated-users.use-case.js';
import { createBlockUserUseCase } from './block-user.use-case.js';
import { createGetBlackListUseCase } from './get-black-list.use-case.js';
import { createDrizzleTransactionRunner } from '../../infra/transaction-runner.js';
import { createUnblockUserUseCase } from './unblock-user.use-case.js';
import { createUpdateUserUseCase } from './update-user.use-case.js';
import { createSetUserBanStatusUseCase } from './set-user-ban-status.use-case.js';

export const userRoutes: FastifyPluginAsync = async app => {
  // Инициализируем нужные Use Cases, передавая зависимости из Fastify
  const updateUserUseCase = createUpdateUserUseCase({ userService: app.userService });
  const getCurrentUserUseCase = createGetCurrentUserUseCase({
    userService: app.userService,
    userBlockService: app.userBlockService,
  });
  const getUsersByIdsUseCase = createGetUsersByIdsUseCase({ userService: app.userService });
  const getPaginatedUsersUseCase = createGetPaginatedUsersUseCase({
    userService: app.userService,
    presenceService: app.presenceService,
  });
  const getUsersStatisticUseCase = createGetUsersStatisticUseCase({
    userService: app.userService,
    presenceService: app.presenceService,
  });
  const deleteUserSelfUseCase = createDeleteUserSelfUseCase({ userService: app.userService });
  const deleteUserByAdminUseCase = createDeleteUserByAdminUseCase({
    tx: createDrizzleTransactionRunner({
      db: app.db,
      scope: tx => ({
        userService: app.userService.withExecutor(tx),
      }),
    }),
    presenceService: app.presenceService,
  });
  const searchUsersUseCase = createSearchUsersUseCase({
    userService: app.userService,
  });
  const blockUserUseCase = createBlockUserUseCase({
    tx: createDrizzleTransactionRunner({
      db: app.db,
      scope: tx => ({
        userBlockService: app.userBlockService.withExecutor(tx),
      }),
    }),
    presenceService: app.presenceService,
    stomp: app.stomp,
  });
  const getBlackListUseCase = createGetBlackListUseCase({ userBlockService: app.userBlockService });
  const unblockedUserUseCase = createUnblockUserUseCase({
    tx: createDrizzleTransactionRunner({
      db: app.db,
      scope: tx => ({
        userBlockService: app.userBlockService.withExecutor(tx),
      }),
    }),
  });
  const setUserBanStatusUseCase = createSetUserBanStatusUseCase({
    tx: createDrizzleTransactionRunner({
      db: app.db,
      scope: tx => ({
        userService: app.userService.withExecutor(tx),
      }),
    }),
    presenceService: app.presenceService,
  });

  // Защищенные маршруты
  await app.register(async protectedRoute => {
    protectedRoute.addHook('onRequest', app.authenticate);

    // Приводим app к типу, который понимает Zod-провайдер
    const typedRoute = protectedRoute.withTypeProvider<ZodTypeProvider>();

    // MARK: - POST
    // Мягкое удаление admin эндпоинт
    typedRoute.post(
      '/:id/anonymize',
      {
        preHandler: app.requireAdmin,
        schema: {
          params: UserIdParamsSchema,
        },
      },
      async (request, reply) => {
        const { id: userId } = request.params;
        const response = await deleteUserByAdminUseCase.execute(userId);
        return reply.code(200).send(response);
      }
    );

    // Забанить пользователя admin эндпоинт
    typedRoute.patch(
      '/:id/ban',
      {
        preHandler: app.requireAdmin,
        schema: {
          params: UserIdParamsSchema,
          body: UserBanRequestSchema,
        },
      },
      async (request, reply) => {
        const userId = request.user.sub;
        const targetUserId = request.params.id;
        const isBanned = request.body.isBanned;
        const response = await setUserBanStatusUseCase.execute(userId, targetUserId, isBanned);

        return reply.code(200).send(response);
      }
    );

    // Получить пользователей по списку id
    typedRoute.post(
      '/batch',
      {
        schema: {
          body: UsersIdsSchema,
          response: { 200: z.array(UserBaseResponseSchema) },
        },
      },
      async (request, reply) => {
        const response = await getUsersByIdsUseCase.execute(request.body.ids);
        return reply.code(200).send(response);
      }
    );

    // Блокировка пользователя
    typedRoute.post(
      '/me/blacklist/:id',
      {
        schema: {
          params: UserIdParamsSchema,
          response: { 200: UserBlockedResponseSchema },
        },
      },
      async (request, reply) => {
        const currentUserId = request.user.sub;
        const { id } = request.params;
        const response = await blockUserUseCase.execute(currentUserId, id);
        return reply.code(200).send(response);
      }
    );

    // MARK: - GET
    // получение текущего пользователя
    typedRoute.get(
      '/me',
      {
        schema: {
          response: { 200: UserPrivateResponseSchema },
        },
      },
      async (request, reply) => {
        const userId = request.user.sub;
        const response = await getCurrentUserUseCase.execute(userId);
        return reply.code(200).send(response);
      }
    );

    // Получить заблокированных пользователей
    typedRoute.get(
      '/me/blacklist',
      {
        schema: { response: { 200: z.array(UserBaseResponseSchema) } },
      },
      async (request, reply) => {
        const userId = request.user.sub;
        const response = await getBlackListUseCase.execute(userId);
        return reply.code(200).send(response);
      }
    );

    // Поиск пользователей (собеседника)
    typedRoute.get(
      '/search',
      {
        schema: {
          querystring: UserNameQuerySchema,
          response: { 200: z.array(UserBaseResponseSchema) },
        },
      },
      async (request, reply) => {
        const { username } = request.query;
        const response = await searchUsersUseCase.execute(username);
        return reply.code(200).send(response);
      }
    );

    // Список пользователей с пагинацией admin эндпоинт
    typedRoute.get(
      '/',
      {
        preHandler: app.requireAdmin,
        schema: {
          querystring: UsersOffsetPaginationQuerySchema,
          response: { 200: UsersOffsetPaginationAdminResponse },
        },
      },
      async (request, reply) => {
        const response = await getPaginatedUsersUseCase.execute(request.query);
        return reply.code(200).send(response);
      }
    );

    // Статистика пользователей admin эндпоинт
    typedRoute.get(
      '/statistic',
      {
        preHandler: app.requireAdmin,
        schema: {
          response: { 200: UsersStatisticResponseSchema },
        },
      },
      async (request, reply) => {
        const response = await getUsersStatisticUseCase.execute();
        return reply.code(200).send(response);
      }
    );

    // MARK: - PATCH обновление текущего пользователя
    typedRoute.patch(
      '/me',
      {
        schema: {
          body: UpdateUserSchema,
          response: { 200: UserPrivateResponseSchema },
        },
      },
      async (request, reply) => {
        const userId = request.user.sub;
        const response = await updateUserUseCase.execute(userId, request.body);
        return reply.code(200).send(response);
      }
    );

    // MARK: - DELETE

    // Мягкое удаление своего аккаунта
    typedRoute.delete('/me', async (request, reply) => {
      const userId = request.user.sub;
      await deleteUserSelfUseCase.execute(userId);
      return reply.code(204).send();
    });

    // Блокировка пользователя
    typedRoute.delete(
      '/me/blacklist/:id',
      {
        schema: {
          params: UserIdParamsSchema,
          response: { 200: UserUnblockResponseSchema },
        },
      },
      async (request, reply) => {
        const currentUserId = request.user.sub;
        const { id } = request.params;
        const response = await unblockedUserUseCase.execute(currentUserId, id);
        return reply.code(200).send(response);
      }
    );
  });
};

import type { FastifyPluginAsync } from 'fastify';
import { AuthRequestSchema, AuthResponseSchema, CreateUserSchema } from '@messenger/shared-schema';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { createDrizzleTransactionRunner } from '../../infra/transaction-runner.js';
import { createRegisterUseCase } from './register.use-case.js';
import { createLoginUseCase } from './login.use-case.js';

export const authRoutes: FastifyPluginAsync = async app => {
  const authTx = createDrizzleTransactionRunner({
    db: app.db,
    scope: tx => ({
      userService: app.userService.withExecutor(tx),
      inviteService: app.inviteService.withExecutor(tx),
    }),
  });

  const registerUseCase = createRegisterUseCase({
    tx: authTx,
    userService: app.userService,
    jwtTokenService: {
      generate: payload => app.jwt.sign(payload),
    },
    hashService: app.hashService,
  });

  const loginUseCase = createLoginUseCase({
    tx: authTx,
    userService: app.userService,
    jwtTokenService: {
      generate: payload => app.jwt.sign(payload),
    },
    hashService: app.hashService,
  });

  const typedApp = app.withTypeProvider<ZodTypeProvider>();

  // POST регистрация нового пользователя
  typedApp.post(
    '/register',
    {
      schema: {
        body: CreateUserSchema,
        response: { 201: AuthResponseSchema },
      },
    },
    async (request, reply) => {
      const response = await registerUseCase.execute(request.body);
      return reply.code(201).send(response);
    }
  );

  typedApp.post(
    '/login',
    {
      schema: {
        body: AuthRequestSchema,
        response: { 200: AuthResponseSchema },
      },
    },
    async (request, reply) => {
      const response = await loginUseCase.execute(request.body);
      return reply.code(200).send(response);
    }
  );
};

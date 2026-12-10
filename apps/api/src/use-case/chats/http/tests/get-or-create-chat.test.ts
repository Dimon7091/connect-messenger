import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestApp, createTestApp } from '../../../../test/setup.js';
import { resetDb } from '../../../../test/helpers.js';
import { createUserInDb } from '../../../../test/factories.js';

const URL = '/api/v1/chats';

describe('CreateInvitationUseCase', () => {
  let testApp: FastifyInstance;

  beforeAll(async () => {
    testApp = await createTestApp({ logger: false });
    await testApp.ready();
  });

  afterAll(async () => {
    await closeTestApp(testApp);
  });

  beforeEach(async () => {
    // Быстрая очистка таблиц перед каждым тестом (занимает ~3 мс)
    await resetDb(testApp.db);
  });
  describe('Positive group', () => {
    it('returns 201 and created chat when user is valid', async () => {
      const alice = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'alice',
        'Alice',
        '12345678',
        'user'
      );

      const bob = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'bob',
        'Bob',
        '12345678',
        'user'
      );

      const jwtTokenAlice = testApp.jwt.sign({
        sub: alice.id,
        preferred_username: alice.userName,
        role: alice.role,
      });

      const jwtTokenBob = testApp.jwt.sign({
        sub: bob.id,
        preferred_username: bob.userName,
        role: bob.role,
      });

      const createChatByAliceResponse = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: {
          Authorization: `Bearer ${jwtTokenAlice}`,
        },
        body: {
          companionId: bob.id,
        },
      });

      expect(createChatByAliceResponse.statusCode).toBe(201);
      const AliceBody = createChatByAliceResponse.json();
      const chatId = AliceBody.id;
      expect(AliceBody).toMatchObject({
        id: expect.any(String),
        participants: expect.arrayContaining([alice.id, bob.id]),
      });

      // Проверяем что при запросе bob возвращается тот же чат а не создается новый
      const createChatByBobResponse = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: {
          Authorization: `Bearer ${jwtTokenBob}`,
        },
        body: {
          companionId: alice.id,
        },
      });

      expect(createChatByBobResponse.statusCode).toBe(201);
      const BobBody = createChatByAliceResponse.json();
      expect(BobBody).toMatchObject({
        id: chatId,
        participants: expect.arrayContaining([alice.id, bob.id]),
      });
    });
  });

  describe('Negative group', () => {
    it('returns 401 when user without jwt', async () => {
      const alice = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'alice',
        'Alice',
        '12345678',
        'user'
      );

      const bob = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'bob',
        'Bob',
        '12345678',
        'user'
      );

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        body: {
          companionId: bob.id,
        },
      });

      expect(response.statusCode).toBe(401);
    });

    it('returns 404 when response with non-existent companion id', async () => {
      const alice = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'alice',
        'Alice',
        '12345678',
        'user'
      );

      const bob = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'bob',
        'Bob',
        '12345678',
        'user'
      );

      const jwtTokenAlice = testApp.jwt.sign({
        sub: alice.id,
        preferred_username: alice.userName,
        role: alice.role,
      });

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: {
          Authorization: `Bearer ${jwtTokenAlice}`,
        },
        body: {
          companionId: '13a6d10d-35b1-4ee8-9f53-31119210f3e2',
        },
      });

      expect(response.statusCode).toBe(404);
    });

    it('returns 409 when companion id is current user', async () => {
      const alice = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'alice',
        'Alice',
        '12345678',
        'user'
      );

      const jwtTokenAlice = testApp.jwt.sign({
        sub: alice.id,
        preferred_username: alice.userName,
        role: alice.role,
      });

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: {
          Authorization: `Bearer ${jwtTokenAlice}`,
        },
        body: {
          companionId: alice.id,
        },
      });

      expect(response.statusCode).toBe(409);
    });
  });
});

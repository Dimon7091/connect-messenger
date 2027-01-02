import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestApp, createTestApp } from '../../../../test/setup.js';
import { resetDb } from '../../../../test/helpers.js';
import { createDirectChatInDb, createUserInDb } from '../../../../test/factories.js';

const URL = '/api/v1/chats';

describe('GET /api/v1/chats (GetUserChatsUseCase)', () => {
  let testApp: FastifyInstance;

  beforeAll(async () => {
    testApp = await createTestApp({ logger: false });
    await testApp.ready();
  });

  afterAll(async () => {
    await closeTestApp(testApp);
  });

  beforeEach(async () => {
    await resetDb(testApp.db);
  });

  async function seedChatsScenario() {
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
    const alex = await createUserInDb(
      testApp.db,
      testApp.hashService,
      'alex',
      'Alex',
      '12345678',
      'user'
    );

    const aliceToken = testApp.jwt.sign({
      sub: alice.id,
      preferred_username: alice.userName,
      role: alice.role,
    });
    const bobToken = testApp.jwt.sign({
      sub: bob.id,
      preferred_username: bob.userName,
      role: bob.role,
    });

    const chatAliceBob = await createDirectChatInDb(testApp.db, alice.id, bob.id);
    const chatAliceAlex = await createDirectChatInDb(testApp.db, alice.id, alex.id);
    const chatBobAlex = await createDirectChatInDb(testApp.db, bob.id, alex.id);

    return {
      alice,
      bob,
      alex,
      aliceToken,
      bobToken,
      chatAliceBob,
      chatAliceAlex,
      chatBobAlex,
    };
  }

  // MARK: - Позитивные сценарии
  describe('Positive group', () => {
    it('returns 200 and only chats where Alice is a participant', async () => {
      const { alice, bob, alex, aliceToken, chatAliceBob, chatAliceAlex } =
        await seedChatsScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();

      expect(body).toHaveLength(2);
      expect(body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: String(chatAliceBob.id),
            participants: expect.arrayContaining([alice.id, bob.id]),
          }),
          expect.objectContaining({
            id: String(chatAliceAlex.id),
            participants: expect.arrayContaining([alice.id, alex.id]),
          }),
        ])
      );

      for (const chat of body) {
        expect(chat.participants).toHaveLength(2);
      }
    });

    it('returns 200 and only chats where Bob is a participant', async () => {
      const { alice, bob, alex, bobToken, chatAliceBob, chatBobAlex } = await seedChatsScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: URL,
        headers: { Authorization: `Bearer ${bobToken}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();

      expect(body).toHaveLength(2);
      expect(body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: String(chatBobAlex.id),
            participants: expect.arrayContaining([bob.id, alex.id]),
          }),
          expect.objectContaining({
            id: String(chatAliceBob.id),
            participants: expect.arrayContaining([alice.id, bob.id]),
          }),
        ])
      );

      for (const chat of body) {
        expect(chat.participants).toHaveLength(2);
      }
    });

    it('returns 200 and empty array when user has no chats', async () => {
      const lonelyUser = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'lonely',
        'Lonely',
        '12345678',
        'user'
      );
      const token = testApp.jwt.sign({
        sub: lonelyUser.id,
        preferred_username: lonelyUser.userName,
        role: lonelyUser.role,
      });

      const response = await testApp.inject({
        method: 'GET',
        url: URL,
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 401 when jwt is fake', async () => {
      const response = await testApp.inject({
        method: 'GET',
        url: URL,
        headers: { Authorization: 'Bearer fake-token' },
      });

      expect(response.statusCode).toBe(401);
    });

    it('returns 401 when authorization header is missing', async () => {
      const response = await testApp.inject({
        method: 'GET',
        url: URL,
      });

      expect(response.statusCode).toBe(401);
    });
  });
});

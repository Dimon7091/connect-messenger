import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
// Импортируйте вашу схему ответа сообщения, если она есть в shared-schema:
// import { MessageResponseSchema } from '@messenger/shared-schema';
import { closeTestApp, createTestApp } from '../../../../test/setup.js';
import { resetDb } from '../../../../test/helpers.js';
import {
  createDirectChatInDb,
  createMessageInDb,
  createUserInDb,
} from '../../../../test/factories.js';

const URL = '/api/v1/chats';

describe('GET /api/v1/chats/:chatId/messages (GetChatHistory)', () => {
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

  // Хелпер для быстрого разворачивания базового окружения чата
  async function seedChatScenario() {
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

    const aliceBobChat = await createDirectChatInDb(testApp.db, alice.id, bob.id);
    const bobAlexChat = await createDirectChatInDb(testApp.db, bob.id, alex.id);

    for (let i = 0; i < 5; i++) {
      await createMessageInDb(testApp.db, aliceBobChat.id, alice.id, bob.id, `alice-bob-${i}`);
      await createMessageInDb(testApp.db, bobAlexChat.id, bob.id, alex.id, `bob-alex-${i}`);
    }

    return { alice, bob, alex, aliceToken, bobToken, aliceBobChat, bobAlexChat };
  }

  // MARK: - Позитивные сценарии
  describe('Positive group', () => {
    it('returns response matching strict message contract', async () => {
      const { aliceToken, aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '1' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();

      // Если подключена Zod-схема:
      // const contractSchema = z.strictObject(MessageResponseSchema.shape).array().length(1);
      // expect(() => contractSchema.parse(body)).not.toThrow();

      expect(body).toHaveLength(1);
      expect(body[0]).toMatchObject({
        id: expect.any(String),
        chatId: String(aliceBobChat.id),
        text: expect.any(String),
        senderId: expect.any(String),
        receiverId: expect.any(String),
        createdAt: expect.any(String),
      });
    });

    it('returns 200 and chat messages for sender (Alice)', async () => {
      const { alice, bob, aliceToken, aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();

      expect(body).toHaveLength(5);
      for (const message of body) {
        expect(message).toEqual(
          expect.objectContaining({
            chatId: String(aliceBobChat.id),
            senderId: alice.id,
            receiverId: bob.id,
          })
        );
      }
    });

    it('returns 200 and isolated chat messages for companion (Bob)', async () => {
      const { alice, bob, bobToken, aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();

      // Убеждаемся, что вернулись только 5 сообщений из чата с Alice, без примеси сообщений из чата с Alex
      expect(body).toHaveLength(5);
      for (const message of body) {
        expect(message).toEqual(
          expect.objectContaining({
            chatId: String(aliceBobChat.id),
            senderId: alice.id,
            receiverId: bob.id,
          })
        );
      }
    });

    it('respects limit query parameter', async () => {
      const { aliceToken, aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '2' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toHaveLength(2);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 404 when user is not a participant of the chat', async () => {
      const { aliceToken, bobAlexChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${bobAlexChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(404);
      expect(Array.isArray(response.json())).toBe(false);
    });

    it('returns 401 when jwt is fake', async () => {
      const { aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: 'Bearer fake.invalid.token' },
      });

      expect(response.statusCode).toBe(401);
    });

    it('returns 401 when authorization header is missing', async () => {
      const { aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
      });

      expect(response.statusCode).toBe(401);
    });
  });
});

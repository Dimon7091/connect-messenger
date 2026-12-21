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

describe('GET /api/v1/chats/:chatId/delete (DeleteChatSelfUseCase)', () => {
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

    for (let i = 0; i < 5; i++) {
      await createMessageInDb(testApp.db, aliceBobChat.id, alice.id, bob.id, `alice-bob-${i}`);
    }

    return { alice, bob, aliceToken, bobToken, aliceBobChat };
  }

  // MARK: - Позитивные сценарии
  describe('Positive group', () => {
    it('returns 204 and delete chat for initiator (Alice)', async () => {
      const { alice, bob, aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // 1. Запрос на удаления чата от Alice
      const deletionResponseByAlice = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/delete`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(deletionResponseByAlice.statusCode).toBe(204);
      expect(deletionResponseByAlice.body).toBe('');

      // 2. У Alice теперь это чата нет
      const getChatResponseByAlice = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(getChatResponseByAlice.statusCode).toBe(200);
      expect(getChatResponseByAlice.json()).toEqual([]);

      // 3. У Bob чат и сообщения остались на месте
      const getChatResponseByBob = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });

      expect(getChatResponseByBob.statusCode).toBe(200);
      expect(getChatResponseByBob.json()).toHaveLength(5);

      // 4. Новое сообщение, отправленное после удаления, отображается у Alice
      await createMessageInDb(testApp.db, aliceBobChat.id, bob.id, alice.id, 'new-after-deletion');

      const afterNewMsgResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      const afterNewMsgBody = afterNewMsgResponse.json();
      expect(afterNewMsgBody).toHaveLength(1);
      expect(afterNewMsgBody[0]).toMatchObject({
        text: 'new-after-deletion',
      });
    });

    it('returns 204 idempotently without affecting chat deletion when user is not a participant', async () => {
      const { aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      const outsider = await createUserInDb(
        testApp.db,
        testApp.hashService,
        'outsider',
        'Outsider',
        '12345678',
        'user'
      );
      const outsiderToken = testApp.jwt.sign({
        sub: outsider.id,
        preferred_username: outsider.userName,
        role: outsider.role,
      });

      // 1. Посторонний пользователь пытается удалить чужой чат
      const clearResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/delete`,
        headers: { Authorization: `Bearer ${outsiderToken}` },
      });

      expect(clearResponse.statusCode).toBe(204);
      expect(clearResponse.body).toBe('');

      // 2. Проверяем, что у Alice все 5 сообщений остались на месте
      const aliceMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(aliceMessagesResponse.statusCode).toBe(200);
      expect(aliceMessagesResponse.json()).toHaveLength(5);

      // 3. Проверяем, что у Bob все 5 сообщений также остались на месте
      const bobMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(bobMessagesResponse.statusCode).toBe(200);
      expect(bobMessagesResponse.json()).toHaveLength(5);
    });

    it('returns 204 and hard-deletes chat and messages when both participants delete the chat', async () => {
      const { aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // 1. Alice удаляет чат (soft-delete для неё)
      const deletionByAlice = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/delete`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(deletionByAlice.statusCode).toBe(204);
      expect(deletionByAlice.body).toBe('');

      // 2. Bob также удаляет чат (теперь оба участника удалили чат -> полное удаление из БД)
      const deletionByBob = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/delete`,
        headers: { Authorization: `Bearer ${bobToken}` },
      });

      expect(deletionByBob.statusCode).toBe(204);
      expect(deletionByBob.body).toBe('');

      // 3. Проверяем через API, что чат больше не существует (ожидаем 404 Not Found)
      const getMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(getMessagesResponse.statusCode).toBe(404);

      // 4. Проверяем напрямую в БД, что чат и его сообщения физически удалены
      // (Замените имена таблиц chats / messages на ваши реальные из схемы Drizzle)
      const remainingChats = await testApp.db.query.chatsTable.findMany({
        where: (chats, { eq }) => eq(chats.id, aliceBobChat.id),
      });
      const remainingMessages = await testApp.db.query.messagesTable.findMany({
        where: (messages, { eq }) => eq(messages.chatId, aliceBobChat.id),
      });

      expect(remainingChats).toHaveLength(0);
      expect(remainingMessages).toHaveLength(0);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 401 when authorization header is missing', async () => {
      const { aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/delete`,
      });

      expect(response.statusCode).toBe(401);
    });
  });
});

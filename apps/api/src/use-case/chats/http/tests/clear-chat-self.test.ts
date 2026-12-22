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

describe('GET /api/v1/chats/:chatId/clear (ClearChatSelfUseCase)', () => {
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
    it('returns 204 and clears chat history only for initiator (Alice)', async () => {
      const { alice, bob, aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // 1. Запрос на очистку истории чата от Alice
      const deletionResponseByAlice = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(deletionResponseByAlice.statusCode).toBe(204);
      expect(deletionResponseByAlice.body).toBe('');

      // 2. У Alice история сообщений теперь пустая
      const getChatResponseByAlice = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(getChatResponseByAlice.statusCode).toBe(200);
      expect(getChatResponseByAlice.json()).toEqual([]);

      // 3. У Bob все 5 сообщений остались на месте (односторонняя очистка)
      const getChatResponseByBob = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });

      expect(getChatResponseByBob.statusCode).toBe(200);
      expect(getChatResponseByBob.json()).toHaveLength(5);

      // 4. Новое сообщение, отправленное после очистки, отображается у Alice
      await createMessageInDb(testApp.db, aliceBobChat.id, bob.id, alice.id, 'new-after-clear');

      const afterNewMsgResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      const afterNewMsgBody = afterNewMsgResponse.json();
      expect(afterNewMsgBody).toHaveLength(1);
      expect(afterNewMsgBody[0]).toMatchObject({
        text: 'new-after-clear',
      });
    });

    it('returns 204 idempotently without affecting chat history when user is not a participant', async () => {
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

      // 1. Посторонний пользователь пытается очистить чужой чат
      const clearResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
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

    it('deletes messages from DB only up to the earliest cleared TSID when both participants clear the chat', async () => {
      const { alice, bob, aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // 1. Alice очищает чат (в БД сейчас 5 сообщений: alice-bob-0 .. alice-bob-4)
      const clearByAliceResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(clearByAliceResponse.statusCode).toBe(204);

      // 2. Alice отправляет 3 новых сообщения после своей очистки
      for (let i = 0; i < 3; i++) {
        await createMessageInDb(
          testApp.db,
          aliceBobChat.id,
          alice.id,
          bob.id,
          `after-alice-clear-${i}`
        );
      }

      // 3. Bob очищает чат (для него очищаются все 8 сообщений, но у Alice граница осталась на 5-м)
      const clearByBobResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(clearByBobResponse.statusCode).toBe(204);

      // 4. Проверяем напрямую в БД: 5 старых сообщений удалены, 3 новых остались
      const remainingMessagesInDb = await testApp.db.query.messagesTable.findMany({
        where: (messages, { eq }) => eq(messages.chatId, aliceBobChat.id),
      });

      expect(remainingMessagesInDb).toHaveLength(3);
      expect(remainingMessagesInDb.map(m => m.text)).toEqual(
        expect.arrayContaining([
          'after-alice-clear-0',
          'after-alice-clear-1',
          'after-alice-clear-2',
        ])
      );

      // 5. Проверяем через API: Alice видит свои 3 сообщения, а у Bob история пуста
      const aliceMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(aliceMessagesResponse.statusCode).toBe(200);
      expect(aliceMessagesResponse.json()).toHaveLength(3);

      const bobMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(bobMessagesResponse.statusCode).toBe(200);
      expect(bobMessagesResponse.json()).toEqual([]);
    });

    it('deletes all messages from DB when both participants clear the chat sequentially', async () => {
      const { aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // 1. Alice очищает чат
      const clearByAliceResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(clearByAliceResponse.statusCode).toBe(204);

      // 2. Bob также очищает чат
      const clearByBobResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(clearByBobResponse.statusCode).toBe(204);

      // 3. Проверяем напрямую в БД, что все сообщения чата полностью удалены а чат нет
      const remainingMessagesInDb = await testApp.db.query.messagesTable.findMany({
        where: (messages, { eq }) => eq(messages.chatId, aliceBobChat.id),
      });
      const remainingChats = await testApp.db.query.chatsTable.findMany({
        where: (chats, { eq }) => eq(chats.id, aliceBobChat.id),
      });
      expect(remainingChats).toHaveLength(1);
      expect(remainingMessagesInDb).toHaveLength(0);

      // 4. Проверяем через API, что у обоих участников история пуста
      const aliceMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(aliceMessagesResponse.statusCode).toBe(200);
      expect(aliceMessagesResponse.json()).toEqual([]);

      const bobMessagesResponse = await testApp.inject({
        method: 'GET',
        url: `${URL}/${aliceBobChat.id}/messages`,
        query: { limit: '30' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(bobMessagesResponse.statusCode).toBe(200);
      expect(bobMessagesResponse.json()).toEqual([]);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 401 when authorization header is missing', async () => {
      const { aliceBobChat } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${aliceBobChat.id}/clear`,
      });

      expect(response.statusCode).toBe(401);
    });
  });
});

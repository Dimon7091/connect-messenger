import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTestApp, createTestApp } from '../../../test/setup.js';
import { resetDb } from '../../../test/helpers.js';
import {
  createDirectChatInDb,
  createMessageInDb,
  createUserInDb,
} from '../../../test/factories.js';
import { createDrizzleTransactionRunner } from '../../../infra/transaction-runner.js';
import { createSendMessageUseCase } from '../../chats/stomp/send-message.use-case.js';
import { ForbiddenError } from '../../../lib/errors.js';

const URL = '/api/v1/users/me/blacklist';

describe('BlockUserUseCase', () => {
  let testApp: FastifyInstance;

  beforeAll(async () => {
    testApp = await createTestApp({ logger: false });
    await testApp.ready();
    testApp.userBlockService.clearCache();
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
    it('block User integration (HTTP API + SendMessageUseCase)', async () => {
      const { alice, bob, aliceToken, bobToken, aliceBobChat } = await seedChatScenario();

      // Запрос на блокировку Bob от Alice
      const blockResponseByAlice = await testApp.inject({
        method: 'POST',
        url: `${URL}/${bob.id}`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(blockResponseByAlice.statusCode).toBe(200);
      expect(blockResponseByAlice.json()).toMatchObject({ blockedUserId: bob.id });

      const sendMessageUseCase = createSendMessageUseCase({
        tx: createDrizzleTransactionRunner({
          db: testApp.db,
          scope: tx => ({
            chatService: testApp.chatService.withExecutor(tx),
            messageService: testApp.messageService.withExecutor(tx),
          }),
        }),
        messageService: testApp.messageService,
        userService: testApp.userService,
        userBlockService: testApp.userBlockService,
      });

      // Проверяем, что Bob не может отправить сообщение Alice
      await expect(
        sendMessageUseCase.execute({
          chatId: aliceBobChat.id,
          messageId: 'temp-msg-1',
          senderId: bob.id,
          receiverId: alice.id,
          text: 'Hello Alice!',
          timestamp: new Date().toISOString(),
        })
      ).rejects.toThrow(ForbiddenError);

      // Проверяем в БД, что к 5 исходным сообщениям не добавилось 6-е
      const messagesInDb = await testApp.db.query.messagesTable.findMany({
        where: (m, { eq }) => eq(m.chatId, aliceBobChat.id),
      });
      expect(messagesInDb).toHaveLength(5);
    });

    it('unblocks user via HTTP API and restores message sending in SendMessageUseCase', async () => {
      const { alice, bob, aliceToken, aliceBobChat } = await seedChatScenario();

      const sendMessageUseCase = createSendMessageUseCase({
        tx: createDrizzleTransactionRunner({
          db: testApp.db,
          scope: tx => ({
            chatService: testApp.chatService.withExecutor(tx),
            messageService: testApp.messageService.withExecutor(tx),
          }),
        }),
        messageService: testApp.messageService,
        userService: testApp.userService,
        userBlockService: testApp.userBlockService,
      });

      // Alice блокирует Bob
      const blockResponse = await testApp.inject({
        method: 'POST',
        url: `${URL}/${bob.id}`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(blockResponse.statusCode).toBe(200);

      // Убеждаемся, что отправка заблокирована
      await expect(
        sendMessageUseCase.execute({
          chatId: aliceBobChat.id,
          messageId: 'temp-msg-blocked',
          senderId: bob.id,
          receiverId: alice.id,
          text: 'Blocked message',
          timestamp: new Date().toISOString(),
        })
      ).rejects.toThrow(ForbiddenError);

      // Alice разблокирует Bob
      const unblockResponse = await testApp.inject({
        method: 'DELETE',
        url: `${URL}/${bob.id}`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect([200, 204]).toContain(unblockResponse.statusCode);

      // Теперь Bob снова может отправить сообщение Alice
      const sentResult = await sendMessageUseCase.execute({
        chatId: aliceBobChat.id,
        messageId: 'temp-msg-unblocked',
        senderId: bob.id,
        receiverId: alice.id,
        text: 'Hello again, Alice!',
        timestamp: new Date().toISOString(),
      });

      expect(sentResult.message).toMatchObject({
        text: 'Hello again, Alice!',
        senderId: bob.id,
        receiverId: alice.id,
      });

      // Проверяем в БД, что к 5 исходным сообщениям добавилось 6-е
      const messagesInDb = await testApp.db.query.messagesTable.findMany({
        where: (m, { eq }) => eq(m.chatId, aliceBobChat.id),
      });
      expect(messagesInDb).toHaveLength(6);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 400 when user tries to block themselves', async () => {
      const { alice, aliceToken } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'POST',
        url: `${URL}/${alice.id}`,
        headers: { Authorization: `Bearer ${aliceToken}` },
      });

      expect(response.statusCode).toBe(400);
    });

    it('returns 401 when authorization header is missing', async () => {
      const { bob } = await seedChatScenario();

      const response = await testApp.inject({
        method: 'POST',
        url: `${URL}/${bob.id}`,
      });

      expect(response.statusCode).toBe(401);
    });
  });
});

import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { closeTestApp, createTestApp } from '../../../test/setup.js';
import { resetDb } from '../../../test/helpers.js';
import {
  createDirectChatInDb,
  createMessageInDb,
  createUserInDb,
} from '../../../test/factories.js';

const URL = '/api/v1/users';

// Компактный помощник для работы с вашим SockJS/STOMP сервером в тестах
async function openRawStompSocket(port: number) {
  const ws = new WebSocket(
    `ws://127.0.0.1:${port}/ws/001/ban-test-${Math.random().toString(36).slice(2)}/websocket`
  );

  await new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', err => reject(err), { once: true });
  });

  const frames: string[] = [];
  const waiters: Array<(frame: string) => boolean> = [];

  ws.addEventListener('message', event => {
    const text = String(event.data);
    if (!text.startsWith('a[')) return;
    for (const frame of JSON.parse(text.slice(1)) as string[]) {
      const idx = waiters.findIndex(fn => fn(frame));
      if (idx !== -1) waiters.splice(idx, 1);
      else frames.push(frame);
    }
  });

  return {
    sendFrame: (rawStomp: string) => ws.send(JSON.stringify([rawStomp])),
    waitForFrame: (predicate: (frame: string) => boolean, ms = 2000) => {
      const foundIdx = frames.findIndex(predicate);
      if (foundIdx !== -1) return Promise.resolve(frames.splice(foundIdx, 1)[0]!);
      return new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout waiting for STOMP frame')), ms);
        waiters.push(f => {
          if (!predicate(f)) return false;
          clearTimeout(timer);
          resolve(f);
          return true;
        });
      });
    },
    close: () => ws.close(),
  };
}

describe('BanUserUseCase', () => {
  let testApp: FastifyInstance;
  let port: number;

  beforeAll(async () => {
    testApp = await createTestApp({ logger: false });
    await testApp.ready();
    await testApp.listen({ port: 0, host: '127.0.0.1' });

    const addr = testApp.server.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Failed to get server port');
    }
    port = addr.port;
  });

  afterAll(async () => {
    await closeTestApp(testApp);
  });

  beforeEach(async () => {
    await resetDb(testApp.db);
    testApp.userService.clearBanCache();
  });

  // Хелпер для быстрого разворачивания базового окружения чата
  async function seedChatScenario() {
    const admin = await createUserInDb(
      testApp.db,
      testApp.hashService,
      'admin',
      'Admin',
      '12345678',
      'admin'
    );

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

    const adminToken = testApp.jwt.sign({
      sub: admin.id,
      preferred_username: admin.userName,
      role: admin.role,
    });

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

    return { admin, alice, bob, adminToken, aliceToken, bobToken, aliceBobChat };
  }

  // MARK: - Позитивные сценарии
  describe('Positive group', () => {
    it('returns 403 on HTTP requests when user is banned and allows access for others', async () => {
      const { alice, bob, adminToken, aliceToken, bobToken, aliceBobChat } =
        await seedChatScenario();

      // Блокируем alice от лица admin
      const banResponse = await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { isBanned: true },
      });
      expect(banResponse.statusCode).toBe(200);

      // 1. Логин без токена -> 403 по флагу user.isBanned
      const aliceLoginResponse = await testApp.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        body: {
          password: '12345678',
          userName: alice.userName,
        },
      });
      expect(aliceLoginResponse.statusCode).toBe(403);

      // 2. Список чатов с токеном -> 403
      const aliceGetChatsResponse = await testApp.inject({
        method: 'GET',
        url: '/api/v1/chats',
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(aliceGetChatsResponse.statusCode).toBe(403);

      // 3. История сообщений чата -> 403
      const aliceGetChatsHistoryResponse = await testApp.inject({
        method: 'GET',
        url: `/api/v1/chats/${aliceBobChat.id}/messages`,
        query: { limit: '1' },
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(aliceGetChatsHistoryResponse.statusCode).toBe(403);

      // 4. Убеждаемся, что второй участник чата (bob) не забанен
      const bobGetChatsResponse = await testApp.inject({
        method: 'GET',
        url: '/api/v1/chats',
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(bobGetChatsResponse.statusCode).toBe(200);

      const bobGetChatsHistoryResponse = await testApp.inject({
        method: 'GET',
        url: `/api/v1/chats/${aliceBobChat.id}/messages`,
        query: { limit: '1' },
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(bobGetChatsHistoryResponse.statusCode).toBe(200);
    });

    it('rejects STOMP CONNECT and SEND when user is banned', async () => {
      const { alice, bob, adminToken, aliceToken, aliceBobChat } = await seedChatScenario();

      // Сценарий А: Alice подключается уже после бана -> получает ERROR при CONNECT
      await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { isBanned: true },
      });

      const clientAfterBan = await openRawStompSocket(port);
      try {
        clientAfterBan.sendFrame(
          `CONNECT\naccept-version:1.2\nAuth-Token:Bearer ${aliceToken}\n\n\0`
        );
        const errorFrame = await clientAfterBan.waitForFrame(f => f.startsWith('ERROR\n'));
        expect(errorFrame).toContain('message:Account is banned');
      } finally {
        clientAfterBan.close();
      }

      // Сценарий Б: Разбаниваем Alice, она подключается, затем её банят прямо во время сессии -> ERROR при SEND
      await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { isBanned: false },
      });

      const activeClient = await openRawStompSocket(port);
      try {
        activeClient.sendFrame(
          `CONNECT\naccept-version:1.2\nAuth-Token:Bearer ${aliceToken}\n\n\0`
        );
        const connectedFrame = await activeClient.waitForFrame(f => f.startsWith('CONNECTED\n'));
        expect(connectedFrame).toContain('CONNECTED');

        // Админ банит Alice во время активного соединения
        await testApp.inject({
          method: 'PATCH',
          url: `${URL}/${alice.id}/ban`,
          headers: { Authorization: `Bearer ${adminToken}` },
          body: { isBanned: true },
        });

        // Alice пытается отправить сообщение через SEND
        const body = JSON.stringify({
          type: 'message_sent',
          payload: {
            chatId: aliceBobChat.id.toString(),
            messageId: 'temp-banned-msg',
            senderId: alice.id,
            receiverId: bob.id,
            text: 'Should be rejected',
            timestamp: new Date().toISOString(),
          },
        });
        activeClient.sendFrame(
          `SEND\ndestination:/app/message\ncontent-type:application/json\n\n${body}\0`
        );

        const sendErrorFrame = await activeClient.waitForFrame(f => f.startsWith('ERROR\n'));
        expect(sendErrorFrame).toContain('message:Account is banned');
      } finally {
        activeClient.close();
      }
    });

    it('unbans user and restores HTTP access', async () => {
      const { alice, adminToken, aliceToken } = await seedChatScenario();

      // Блокируем alice
      const banResponse = await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { isBanned: true },
      });
      expect(banResponse.statusCode).toBe(200);

      // Разблокируем alice
      const unbanResponse = await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { isBanned: false },
      });
      expect(unbanResponse.statusCode).toBe(200);

      // Проверяем логин и защищённый роут после разбана
      const loginResponse = await testApp.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        body: {
          password: '12345678',
          userName: alice.userName,
        },
      });
      expect(loginResponse.statusCode).toBe(200);

      const getChatsResponse = await testApp.inject({
        method: 'GET',
        url: '/api/v1/chats',
        headers: { Authorization: `Bearer ${aliceToken}` },
      });
      expect(getChatsResponse.statusCode).toBe(200);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('return 403 when user is not admin', async () => {
      const { admin, alice, bob, adminToken, aliceToken, bobToken, aliceBobChat } =
        await seedChatScenario();

      // Запрос на блокировку alice от admin
      const banResponse = await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${alice.id}/ban`,
        headers: { Authorization: `Bearer ${bobToken}` },
        body: {
          isBanned: true,
        },
      });
      expect(banResponse.statusCode).toBe(403);
    });

    it('return 400 when admin try to ban self', async () => {
      const { admin, alice, bob, adminToken, aliceToken, bobToken, aliceBobChat } =
        await seedChatScenario();

      // Запрос на блокировку alice от admin
      const banResponse = await testApp.inject({
        method: 'PATCH',
        url: `${URL}/${admin.id}/ban`,
        headers: { Authorization: `Bearer ${adminToken}` },
        body: {
          isBanned: true,
        },
      });
      expect(banResponse.statusCode).toBe(400);
    });
  });
});

import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { closeTestApp, createTestApp } from '../../../../test/setup.js';
import { resetDb } from '../../../../test/helpers.js';
import { createUserInDb } from '../../../../test/factories.js';
import { chatsTable } from '../../../../../../../packages/database/src/schema/chats.table.js';

const URL = '/api/v1/chats';

describe('POST /api/v1/chats (GetOrCreateChatUseCase)', () => {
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

  async function seedUsers() {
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

    return { alice, bob, aliceToken, bobToken };
  }

  // MARK: - Позитивные сценарии
  describe('Positive group', () => {
    it('returns 201 and creates a new direct chat', async () => {
      const { alice, bob, aliceToken } = await seedUsers();

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
        payload: { companionId: bob.id },
      });

      expect(response.statusCode).toBe(201);

      const body = response.json();
      expect(body).toMatchObject({
        id: expect.any(String),
        type: 'DIRECT',
        participants: expect.arrayContaining([alice.id, bob.id]),
      });
      expect(body.participants).toHaveLength(2);
    });

    it('returns existing chat without creating duplicate when requested by companion', async () => {
      const { alice, bob, aliceToken, bobToken } = await seedUsers();

      // 1. Alice создает чат
      const firstResponse = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
        payload: { companionId: bob.id },
      });
      const firstBody = firstResponse.json();

      // 2. Bob запрашивает чат с Alice
      const secondResponse = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${bobToken}` },
        payload: { companionId: alice.id },
      });

      expect(secondResponse.statusCode).toBe(201);
      const secondBody = secondResponse.json();

      expect(secondBody).toMatchObject({
        id: firstBody.id,
        participants: expect.arrayContaining([alice.id, bob.id]),
      });

      // Убеждаемся, что в БД действительно только 1 запись чата
      const allChats = await testApp.db.select().from(chatsTable);
      expect(allChats).toHaveLength(1);
    });
  });

  // MARK: - Негативные сценарии
  describe('Negative group', () => {
    it('returns 401 when user is without jwt', async () => {
      const { bob } = await seedUsers();

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        payload: { companionId: bob.id },
      });

      expect(response.statusCode).toBe(401);
    });

    it('returns 404 when companion id does not exist', async () => {
      const { aliceToken } = await seedUsers();

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
        payload: { companionId: '13a6d10d-35b1-4ee8-9f53-31119210f3e2' },
      });

      expect(response.statusCode).toBe(404);
    });

    it('returns 409 when companion id is current user', async () => {
      const { alice, aliceToken } = await seedUsers();

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
        payload: { companionId: alice.id },
      });

      expect(response.statusCode).toBe(409);
    });

    it('returns 400 when companion id is not a valid uuid', async () => {
      const { aliceToken } = await seedUsers();

      const response = await testApp.inject({
        method: 'POST',
        url: URL,
        headers: { Authorization: `Bearer ${aliceToken}` },
        payload: { companionId: 'invalid-uuid' },
      });

      expect(response.statusCode).toBe(400);
    });
  });
});

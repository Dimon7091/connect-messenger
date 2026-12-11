import {
  eq,
  usersTable,
  type DbInstance,
  type NewChat,
  type NewUser,
  type RowUser,
} from '@messenger/database';
import type { HashService } from '../plugins/hash.plugin.js';
import { createHmac, randomBytes } from 'node:crypto';
import { invitationsTable } from '@messenger/database';
import { chatsTable } from '../../../../packages/database/src/schema/chats.table.js';
import { chatParticipantsTable } from '../../../../packages/database/src/schema/chat-participants.table.js';
import { messagesTable } from '../../../../packages/database/src/schema/messages.table.js';

export function signFakeJwt(payload: object, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');

  const signature = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');

  return `${header}.${body}.${signature}`;
}

// MARK: - Create user in db
export async function createUserInDb(
  db: DbInstance,
  hashService: HashService,
  userName: string,
  firstName: string,
  password: string,
  role?: 'admin' | 'user'
) {
  const passwordHash = hashService.hash(password);
  const testUser: NewUser = {
    userName: userName,
    firstName: firstName,
    role: role ?? 'user',
    passwordHash: passwordHash,
  };

  const [savedUser] = await db.insert(usersTable).values(testUser).returning();
  if (!savedUser) throw new Error('INSERT did not return a user row');
  return savedUser;
}

// MARK: - Get user with db
export async function getUserWithDb(db: DbInstance, id: string) {
  const result = await db.query.usersTable.findFirst({
    where: (users, { eq }) => eq(users.id, id),
  });
  return (result as RowUser) ?? null;
}

export async function createInvitationInDb(db: DbInstance) {
  const data = {
    token: randomBytes(24).toString('base64url'),
  };

  const [invitation] = await db.insert(invitationsTable).values(data).returning();
  return invitation!;
}

export async function countInvitationsInDb(db: DbInstance) {
  const data = {
    token: randomBytes(24).toString('base64url'),
  };

  const invitations = await db.$count(invitationsTable);
  return invitations;
}

type ParticipantOverrides = Partial<
  Omit<typeof chatParticipantsTable.$inferInsert, 'chatId' | 'userId'>
>;

// MARK: Create chat in db
export async function createDirectChatInDb(
  db: DbInstance,
  currentUserId: string,
  companionId: string,
  options?: {
    currentUser?: ParticipantOverrides;
    companion?: ParticipantOverrides;
  }
) {
  const directKey = [currentUserId, companionId]
    .map(id => id.toLowerCase())
    .sort()
    .join(':');

  const [createdChat] = await db
    .insert(chatsTable)
    .values({
      type: 'DIRECT',
      directKey,
      createdBy: currentUserId,
    })
    .returning();

  if (!createdChat) {
    throw new Error('Chat not created');
  }

  const participants = await db
    .insert(chatParticipantsTable)
    .values([
      {
        chatId: createdChat.id,
        userId: currentUserId,
        isChatEmpty: false,
        ...options?.currentUser,
      },
      {
        chatId: createdChat.id,
        userId: companionId,
        isChatEmpty: false,
        ...options?.companion,
      },
    ])
    .returning();

  return {
    ...createdChat,
    participants,
  };
}

export async function createMessageInDb(
  db: DbInstance,
  chatId: bigint,
  senderId: string,
  receiverId: string,
  text: string
) {
  const data = { chatId, senderId, receiverId, text };
  const [created] = await db.insert(messagesTable).values(data).returning();
  if (!created) {
    throw new Error('INSERT did not return a message row');
  }
  return created;
}

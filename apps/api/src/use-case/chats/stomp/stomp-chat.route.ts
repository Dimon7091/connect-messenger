// transport/stomp/stomp.router.ts
import { z } from 'zod';
import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import {
  IncomingWsEventSchema,
  OutgoingWsSchemas,
  type AllMessagesReadResponse,
  type ErrorResponse,
  type MessageDeliveredResponse,
  type MessageReadResponse,
  type TypingResponse,
} from '@messenger/shared-schema';
import type { StompBroker, StompHandler } from '../../../plugins/stompPlugin.js';
import { createSendMessageUseCase } from './send-message.use-case.js';
import { createMarkDirectChatReadUseCase } from './mark-direct-chat-read.use-case.js';
import { createCheckChatAccessUseCase } from './check-chat-access.use-case.js';
import { createMessageReadUseCase } from './message-read.use-case.js';
import { createMessageDeliveredUseCase } from './message-delivered.use-case.js';
import { createDrizzleTransactionRunner } from '../../../infra/transaction-runner.js';
import { AppError, ForbiddenError } from '../../../lib/errors.js';
import { createDeleteOwnMessagesUseCase } from './delete-own-messages.use-case.js';

function sendToUserEvent<TSchema extends z.ZodType>(
  stomp: StompBroker,
  userId: string,
  queue: string,
  schema: TSchema,
  data: z.input<TSchema>
): void {
  const validated = schema.parse(data);
  stomp.sendToUser(
    userId,
    queue,
    { 'content-type': 'application/json' },
    JSON.stringify(validated)
  );
}

export const stompChatRoutes = fp(async (app: FastifyInstance) => {
  const sendMessageTx = createDrizzleTransactionRunner({
    db: app.db,
    scope: tx => ({
      chatService: app.chatService.withExecutor(tx),
      messageService: app.messageService.withExecutor(tx),
    }),
  });
  const sendMessageUseCase = createSendMessageUseCase({
    tx: sendMessageTx,
    messageService: app.messageService,
    userService: app.userService,
    userBlockService: app.userBlockService,
  });

  const markDirectChatReadTx = createDrizzleTransactionRunner({
    db: app.db,
    scope: tx => ({
      chatService: app.chatService.withExecutor(tx),
      messageService: app.messageService.withExecutor(tx),
      userService: app.userService.withExecutor(tx),
    }),
  });
  const markDirectChatReadUseCase = createMarkDirectChatReadUseCase({
    tx: markDirectChatReadTx,
  });

  const checkChatAccessUseCase = createCheckChatAccessUseCase({
    chatService: app.chatService,
    userBlockService: app.userBlockService,
  });
  const messageReadUseCase = createMessageReadUseCase({
    messageService: app.messageService,
    chatService: app.chatService,
  });
  const messageDeliveredUseCase = createMessageDeliveredUseCase({
    messageService: app.messageService,
    chatService: app.chatService,
  });

  const deleteOwnMessagesTx = createDrizzleTransactionRunner({
    db: app.db,
    scope: tx => ({
      chatService: app.chatService.withExecutor(tx),
      messageService: app.messageService.withExecutor(tx),
    }),
  });
  const deleteOwnMessagesUseCase = createDeleteOwnMessagesUseCase({
    tx: deleteOwnMessagesTx,
  });

  const chatHandler: StompHandler = async (rawEvent, headers, stomp) => {
    const userId = String(headers['x-user-id'] ?? '');
    if (!userId) {
      app.log.warn({ eventType: rawEvent.type }, 'STOMP: unauthenticated frame');
      return;
    }

    try {
      const event = IncomingWsEventSchema.parse(rawEvent);

      switch (event.type) {
        // MARK: - Sent message
        case 'message_sent': {
          app.log.debug('STOMP: new message received');
          const request = { ...event.payload, senderId: userId };
          const response = await sendMessageUseCase.execute(request);

          if (request.messageId && response) {
            sendToUserEvent(stomp, userId, 'private', OutgoingWsSchemas.message_sent, {
              type: 'message_sent',
              payload: {
                messageId: request.messageId,
                serverMessageId: response.message.id.toString(),
                status: response.message.status,
                timestamp: response.message.createdAt,
              },
            });
          }

          sendToUserEvent(
            stomp,
            response.message.receiverId,
            'private',
            OutgoingWsSchemas.message_new,
            {
              type: 'message_new',
              payload: response,
            }
          );
          break;
        }

        // MARK: - Message delivered
        case 'message_delivered': {
          const request = event.payload;
          const result = await messageDeliveredUseCase.execute(request.messageId, userId);

          if (result) {
            const response: MessageDeliveredResponse = {
              messageId: result.id.toString(),
              chatId: result.chatId.toString(),
            };

            sendToUserEvent(
              stomp,
              result.senderId,
              'private',
              OutgoingWsSchemas.message_delivered,
              { type: 'message_delivered', payload: response }
            );
          } else {
            app.log.debug('STOMP: message_delivered skipped (already updated or forbidden)');
          }
          break;
        }

        // MARK: - Message read
        case 'message_read': {
          const request = event.payload;
          const result = await messageReadUseCase.execute(request.messageId, userId);

          if (result) {
            const response: MessageReadResponse = {
              messageId: result.id.toString(),
              chatId: result.chatId.toString(),
            };

            sendToUserEvent(stomp, result.senderId, 'private', OutgoingWsSchemas.message_read, {
              type: 'message_read',
              payload: response,
            });

            sendToUserEvent(stomp, result.receiverId, 'private', OutgoingWsSchemas.message_read, {
              type: 'message_read',
              payload: response,
            });
          } else {
            app.log.debug('STOMP: message_read skipped (already updated or forbidden)');
          }
          break;
        }

        // MARK: - All messages read
        case 'chat_messages_read': {
          const request = event.payload;
          const senderId = await markDirectChatReadUseCase.execute(request.chatId, userId);

          if (senderId) {
            const response: AllMessagesReadResponse = {
              chatId: request.chatId.toString(),
            };

            sendToUserEvent(stomp, senderId, 'private', OutgoingWsSchemas.all_messages_read, {
              type: 'chat_messages_read',
              payload: response,
            });

            sendToUserEvent(stomp, userId, 'private', OutgoingWsSchemas.all_messages_read, {
              type: 'chat_messages_read',
              payload: response,
            });
          } else {
            app.log.debug('STOMP: all_message_read skipped');
          }
          break;
        }

        // MARK: - Messages delete
        case 'messages_delete': {
          const request = event.payload;
          const response = await deleteOwnMessagesUseCase.execute(request, userId);

          if (response) {
            sendToUserEvent(
              stomp,
              response.receiverId,
              'private',
              OutgoingWsSchemas.messages_deleted,
              {
                type: 'messages_deleted',
                payload: response,
              }
            );
          } else {
            app.log.debug('STOMP: all_message_read skipped');
          }
          break;
        }

        // MARK: - Typing
        case 'typing_start': {
          const request = event.payload;
          await checkChatAccessUseCase.execute(request.chatId, userId, request.receiverId);

          const response: TypingResponse = {
            chatId: request.chatId.toString(),
            targetUserId: userId,
          };

          sendToUserEvent(stomp, request.receiverId, 'private', OutgoingWsSchemas.typing_start, {
            type: 'typing_start',
            payload: response,
          });
          break;
        }

        case 'typing_stop': {
          const request = event.payload;
          await checkChatAccessUseCase.execute(request.chatId, userId, request.receiverId);

          const response: TypingResponse = {
            chatId: request.chatId.toString(),
            targetUserId: userId,
          };

          sendToUserEvent(stomp, request.receiverId, 'private', OutgoingWsSchemas.typing_stop, {
            type: 'typing_stop',
            payload: response,
          });
          break;
        }

        // MARK: - User status subscription
        case 'user_presence_subscribe': {
          const request = event.payload;
          const isBlocked = await app.userBlockService.isEitherBlocked(
            userId,
            request.targetUserId
          );

          if (isBlocked) {
            throw new ForbiddenError('User blocked');
          }

          const currentPresence = await app.presenceService.subscribe(userId, request.targetUserId);

          sendToUserEvent(stomp, userId, 'status', OutgoingWsSchemas.user_presence, {
            type: 'user_presence',
            payload: currentPresence,
          });
          break;
        }

        case 'user_presence_unsubscribe': {
          const request = event.payload;
          app.presenceService.unsubscribe(userId, request.targetUserId);
          break;
        }

        default: {
          app.log.warn({ event }, 'STOMP: unhandled event type');
          break;
        }
      }
    } catch (err) {
      app.log.error({ err, userId, rawEvent }, 'STOMP: handler error');

      let errorPayload: ErrorResponse;

      if (err instanceof z.ZodError) {
        errorPayload = {
          message: 'Validation error',
          body: JSON.stringify(err.issues),
        };
      } else if (err instanceof AppError) {
        errorPayload = {
          message: err.message,
          body: null,
        };
      } else {
        errorPayload = {
          message: 'Internal server error',
          body: null,
        };
      }

      try {
        sendToUserEvent(stomp, userId, 'private', OutgoingWsSchemas.error, {
          type: 'error',
          payload: errorPayload,
        });
      } catch (sendErr) {
        app.log.error({ sendErr, userId }, 'STOMP: failed to send error frame');
      }
    }
  };

  app.stompHandlers.set(chatHandler);

  // Опционально: сбросить хэндлер при закрытии (полезно при тестах/рестартах)
  app.addHook('onClose', async () => {
    app.stompHandlers.set(null);
  });
});

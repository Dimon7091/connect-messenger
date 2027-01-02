// types/websocket.ts
import type { Message } from '@stomp/stompjs';
import type { Attachment } from './attachment.types';
import type { Chat } from './chat.types';

export type WSEventType =
  | 'connection'
  | 'message_new'
  | 'message_sent'
  | 'message_delivered'
  | 'message_read'
  | 'chat_messages_read'
  | 'messages_delete'
  | 'messages_deleted'
  | 'chat_history_cleared'
  | 'user_presence'
  | 'user_presence_subscribe'
  | 'user_presence_unsubscribe'
  | 'typing_start'
  | 'typing_stop'
  | 'chat_store'
  | 'error'
  | 'pong';

export interface MessageNewPayload {
  chat: {
    id: string;
    type: string;
    participants: string[];
    unreadCount: number | null;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    lastMessage: string | null;
  };
  message: {
    id: string;
    chatId: string;
    createdAt: string;
    senderId: string;
    receiverId: string;
    text: string | null;
    timestamp: string;
    status: 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';
    replyToId?: string | null;
    attachments?: Attachment[];
    deletedBy: string[];
    readBy?: string[] | null;
    replyContext?: {
      originalMessageId: string;
      senderName: string;
      textSnippet: string;
    } | null;
  };
}

export interface SentMessagePayloand {
  chatId: string;
  messageId: string; // временный ID от клиента
  senderId: string;
  receiverId: string;
  serverMessageId: string; // UUID из БД
  text: string;
  status: 'SENT' | 'FAILED';
  timestamp: string;
  attachments?: Attachment[];
  replyToId?: string | null | undefined;
}

// Ответ от сервера на message_sent (MessageSentResponseSchema)
export interface MessageSentResponse {
  messageId: string; // временный ID от клиента
  serverMessageId: string; // UUID из БД
  status: 'SENT' | 'FAILED' | 'DELIVERED' | 'READ';
  timestamp: string;
  chatId?: string;
  senderId?: string;
  receiverId?: string;
  text?: string;
  attachments?: Attachment[];
  replyToId?: string | null;
}

export interface MessageDeliveredPayload {
  messageId: string;
  chatId: string;
  userId: string;
}

export interface MessageReadPayload {
  messageId: string;
  chatId: string;
  userId: string;
}

export interface AllMessagesReadPayload {
  chatId: string;
}

export interface MessageDeletedPayload {
  chatId: string;
  messagesIds: string[];
}

export interface MessageDeletedResponse {
  chatId: string;
  deletedMessagesIds: string[];
  chatUpdatedAt: string;
  unreadCount: number;
  lastMessage: string | null;
}

export interface ChatHistoryClearedResponse {
  chatId: string;
  unreadCount: number;
  lastMessage: string | null;
  updatedAt: string;
}

export interface UserStatusRequest {
  targetUserId: string;
}

export interface TypingPayload {
  chatId: string;
  userId: string;
}

export interface ErrorPayload {
  message: string;
  body?: string;
}

export interface ConnectionPayload {
  status: 'connected' | 'disconnected' | 'banned' | 'failed';
}

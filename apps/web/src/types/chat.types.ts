import type { User } from '@messenger/shared-schema';
import type { Message } from './message.types';

export interface Chat {
  id: string;
  type: 'DIRECT' | 'GROUP';
  name?: string;
  avatar?: string;
  participants: string[];
  lastMessage: string;
  lastMessageAt: string | null | undefined;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

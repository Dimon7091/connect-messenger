import type { MessageNewResponse, SendMessageDto } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';

// Что доступно внутри транзакции
interface SendMessageServices {
  chatService: ChatService;
  messageService: MessageService;
}

export interface SendMessageUseCase {
  execute(input: SendMessageDto): Promise<MessageNewResponse>;
}

export function createSendMessageUseCase(deps: {
  tx: TransactionRunner<SendMessageServices>;
}): SendMessageUseCase {
  return {
    async execute(input) {
      return deps.tx.run(async ({ chatService, messageService }) => {
        const chat = await chatService.onNewDirectMessage(
          input.chatId,
          input.senderId,
          input.text ?? ''
        );

        const receiver = chat.participants.find(p => p.userId !== input.senderId);

        const newMessage = await messageService.createMessage({
          ...input,
          receiverId: receiver!.userId,
        });

        let replyContext: MessageNewResponse['message']['replyContext'];
        if (input.replyToId) {
          const replied = await messageService.getMessageById(input.replyToId);
          if (replied && replied.chatId === newMessage.chatId) {
            replyContext = {
              originalMessageId: replied.id.toString(),
              senderName: replied.senderId,
              textSnippet: (replied.text ?? '').substring(0, 100),
            };
          }
        }

        return {
          chat: {
            id: chat.id.toString(),
            type: chat.type,
            participants: chat.participants.map(p => p.userId),
            unreadCount: receiver!.unreadCount,
            createdAt: chat.createdAt.toISOString(),
            updatedAt: chat.updatedAt.toISOString(),
            createdBy: chat.createdBy,
            lastMessage: newMessage.text ?? '',
          },
          message: {
            id: newMessage.id.toString(),
            chatId: newMessage.chatId.toString(),
            createdAt: newMessage.createdAt.toISOString(),
            senderId: newMessage.senderId,
            receiverId: newMessage.receiverId,
            timestamp: newMessage.timestamp.toISOString(),
            status: newMessage.status,
            deletedBy: newMessage.deletedBy ?? [],
            text: newMessage.text ?? null,
            replyToId: input.replyToId?.toString() ?? undefined,
            attachments: newMessage.attachments,
            readBy: newMessage.readBy ?? [input.senderId],
            replyContext: replyContext ?? null,
          },
        };
      });
    },
  };
}

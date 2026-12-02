import type { MessageNewResponse, ReplyContext, SendMessageDto } from '@messenger/shared-schema';
import type { ChatService } from '../../../modules/chats/chat.service.js';
import type { MessageService } from '../../../modules/messages/message.service.js';
import type { TransactionRunner } from '../../../infra/transaction-runner.js';
import type { UserService } from '../../../modules/users/user.service.js';

// Что доступно внутри транзакции
interface SendMessageServices {
  chatService: ChatService;
  messageService: MessageService;
  userService: UserService;
}

export interface SendMessageUseCase {
  execute(input: SendMessageDto): Promise<MessageNewResponse>;
}

export function createSendMessageUseCase(deps: {
  tx: TransactionRunner<SendMessageServices>;
}): SendMessageUseCase {
  return {
    async execute(input) {
      return deps.tx.run(async ({ chatService, messageService, userService }) => {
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

        // Загрузка ReplyContext если есть
        let replyContext: ReplyContext | undefined = undefined;

        if (newMessage.replyToId) {
          const replyMsg = await messageService.getMessageById(newMessage.replyToId);

          if (replyMsg) {
            const sender = await userService.getById(replyMsg.senderId);

            replyContext = {
              originalMessageId: replyMsg?.id.toString(),
              senderName: sender.firstName,
              textSnippet: replyMsg.text ?? '',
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
            replyContext: replyContext ?? undefined,
          },
        };
      });
    },
  };
}

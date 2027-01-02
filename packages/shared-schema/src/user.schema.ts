import { z } from 'zod';
import {
  createOffsetPaginationQuerySchema,
  createPaginatedResponseSchema,
} from './pagination.schema.js';
import { UuidSchema } from './uuid.schema.js';

// MARK: - Регулярные выражения
const USERNAME_CHARS = /^[a-zA-Z0-9._-]+$/;
const USERNAME_NOT_ONLY_DIGITS_OR_DOTS = /^(?=.*[a-zA-Z])[a-zA-Z0-9]+([._-][a-zA-Z0-9]+)*$/;
const FIRST_NAME = /^[a-zA-Zа-яА-ЯёЁ]+$/;
const LAST_NAME = /^[a-zA-Zа-яА-ЯёЁ]*$/;

// MARK: - Api

export const UserIdParamsSchema = z.object({
  id: UuidSchema,
});

export const UsersIdsSchema = z.object({
  ids: z
    .array(UuidSchema)
    .min(1, 'Список ID не может быть пустым')
    .max(100, 'Максимум 100 ID за один запрос'),
});

export const CreateUserSchema = z.object({
  userName: z
    .string()
    .min(3, 'Имя пользователя должно быть не менее 3 символа')
    .max(15, 'Имя пользователя не может превышать 15 символов')
    .regex(
      USERNAME_CHARS,
      'Имя пользователя может содержать только английские буквы, цифры, дефис, подчеркивание, точку'
    )
    .regex(
      USERNAME_NOT_ONLY_DIGITS_OR_DOTS,
      'Имя пользователя не может состоять только из цифр или только из точек'
    ),
  firstName: z
    .string()
    .min(2, 'Имя должно быть не менее 2 символа')
    .max(20, 'Имя не может превышать 20 символов')
    .regex(
      FIRST_NAME,
      'Имя может содержать только буквы русского или английского языка без пробелов и знаков препинания'
    ),
  lastName: z
    .string()
    .min(2, 'Фамилия должна быть не менее 2 символа')
    .max(25, 'Фамилия не может превышать 25 символов')
    .regex(LAST_NAME, 'Фамилия может содержать только буквы русского или английского языка')
    .optional(),
  password: z
    .string()
    .min(8, 'Пароль должен быть не менее 8 символов')
    .max(20, 'Пароль не может превышать 20 символов')
    .refine(v => v.trim().length > 0, { message: 'Пароль не может быть пустым' }),
  invitationToken: z.string({ error: 'Отсутствует действующее приглашение' }),
});

export const UpdateUserSchema = z.object({
  userName: z.string().optional(),
  firstName: z.string().optional(),
  lastName: z.string().nullish(),
});

export const UserBaseResponseSchema = z.object({
  id: z.string(),
  userName: z.string(),
  firstName: z.string(),
  lastName: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  avatarThumbUrl: z.string().nullable().optional(),
  isDeleted: z.boolean(),
});

export const UserPrivateResponseSchema = UserBaseResponseSchema.extend({
  role: z.string(),
  createdAt: z.coerce.date(),
  isBanned: z.boolean(),
  blackListIds: z.array(z.string()),
});

export const UserAdminResponseSchema = UserBaseResponseSchema.extend({
  role: z.string(),
  lastSeenAt: z.iso.datetime(),
  isOnline: z.boolean(),
  isBanned: z.boolean(),
  createdAt: z.coerce.date(),
});

export const UserBlockedResponseSchema = z.object({
  blockedUserId: z.string(),
});

export const UserBanRequestSchema = z.object({
  isBanned: z.boolean(),
});

export const UserUnblockResponseSchema = z.object({
  unblockedUserId: z.string(),
});

export const UsersStatisticResponseSchema = z.object({
  totalUsers: z.number(),
  activeUsers: z.number(),
  onlineUsers: z.number(),
  deletedUsers: z.number(),
});

export const UserNameQuerySchema = z.object({
  username: z.string().max(15, 'Имя пользователя не может превышать 15 символов'),
});

// MARK: Пагинация
export const USER_SORT_FIELDS = ['createdAt', 'userName', 'firstName'] as const;
export const UsersOffsetPaginationQuerySchema = createOffsetPaginationQuerySchema(
  USER_SORT_FIELDS,
  'createdAt'
).extend({
  // trim() уберет случайные пробелы по краям
  search: z.string().trim().min(1).optional(),
});

export const UsersOffsetPaginationPrivateResponse =
  createPaginatedResponseSchema(UserPrivateResponseSchema);

export const UsersOffsetPaginationAdminResponse =
  createPaginatedResponseSchema(UserAdminResponseSchema);

// MARK: Auth
export const AuthRequestSchema = z.object({
  userName: z.string(),
  password: z.string(),
});

export const AuthResponseSchema = z.object({
  user: UserPrivateResponseSchema,
  token: z.string(),
});

// MARK: - Websocket
export const UserPresencePayloadSchema = z.object({
  userId: z.string(),
  isOnline: z.boolean(),
  lastSeenAt: z.string().nullish(),
});

export type MakeOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

// MARK: - DTO
export type CreateUserDto = z.infer<typeof CreateUserSchema>;
export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;
export type UserBlockedResponse = z.infer<typeof UserBlockedResponseSchema>;
export type UserUnblockedResponse = z.infer<typeof UserUnblockResponseSchema>;
export type UserBaseResponse = z.infer<typeof UserBaseResponseSchema>;
export type UserPrivateResponse = z.infer<typeof UserPrivateResponseSchema>;
export type UserAdminResponse = z.infer<typeof UserAdminResponseSchema>;
export type UsersStatisticResponse = z.infer<typeof UsersStatisticResponseSchema>;
export type UsersOffsetPaginationQuery = z.infer<typeof UsersOffsetPaginationQuerySchema>;
export type UserPresenceResponse = z.infer<typeof UserPresencePayloadSchema>;

// для клиента
export type User = UserBaseResponse & Partial<Omit<UserPrivateResponse, keyof UserBaseResponse>>;
export type UserPresence = z.infer<typeof UserPresencePayloadSchema>;
export type AuthRequestDto = z.infer<typeof AuthRequestSchema>;
export type AuthResponse = z.infer<typeof AuthResponseSchema>;
export type UsersGettingByIdsRequest = {
  ids: string[];
};

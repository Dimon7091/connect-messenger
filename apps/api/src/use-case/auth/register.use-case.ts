import type { AuthRequestDto, AuthResponse, CreateUserDto } from '@messenger/shared-schema';
import type { UserService } from '../../modules/users/index.js';
import type { NewUser, PublicUser } from '@messenger/database';
import { ConflictError, InvalidCredentialsError, NotFoundError } from '../../lib/errors.js';
import type { InviteService } from '../../modules/invites/index.js';
import type { TransactionRunner } from '../../infra/transaction-runner.js';

export interface JwtTokenService {
  generate(payload: { sub: string; preferred_username: string; role: 'admin' | 'user' }): string;
}

export interface HashService {
  hash(password: string): string;
  compare(password: string, passwordHash: string): boolean;
}

interface RegisterTxServices {
  userService: UserService;
  inviteService: InviteService;
}

export function createRegisterUseCase(deps: {
  tx: TransactionRunner<RegisterTxServices>;
  userService: UserService;
  jwtTokenService: JwtTokenService;
  hashService: HashService;
}) {
  return {
    async execute(dto: CreateUserDto): Promise<AuthResponse> {
      // Быстрая проверка до транзакции (отсекаем очевидные дубликаты сразу)
      const isUserExist = await deps.userService.isUserExistByUserName(dto.userName);
      if (isUserExist) {
        throw new ConflictError(`Username: ${dto.userName} is already taken`);
      }

      // Тяжелое хеширование делаем ДО открытия транзакции
      const passwordHash = deps.hashService.hash(dto.password);
      const dbUser: NewUser = {
        userName: dto.userName,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
      };

      // Атомарно тратим инвайт и создаем пользователя
      const newUser = await deps.tx.run(async ({ userService, inviteService }) => {
        await inviteService.validateAndConsumeInvitation(dto.invitationToken);
        return userService.create(dbUser);
      });

      // Генерация JWT
      const jwtToken = deps.jwtTokenService.generate({
        sub: newUser.id,
        preferred_username: newUser.userName,
        role: newUser.role,
      });

      // TODO: Временная заглушка черного списка
      return { user: { blackListIds: [], ...newUser }, token: jwtToken };
    },
  };
}

import type { AuthRequestDto, AuthResponse, CreateUserDto } from '@messenger/shared-schema';
import type { UserService } from '../../modules/users/index.js';
import type { NewUser, PublicUser } from '@messenger/database';
import {
  AccountBanned,
  ConflictError,
  ForbiddenError,
  InvalidCredentialsError,
  NotFoundError,
} from '../../lib/errors.js';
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

export function createLoginUseCase(deps: {
  tx: TransactionRunner<RegisterTxServices>;
  userService: UserService;
  jwtTokenService: JwtTokenService;
  hashService: HashService;
}) {
  return {
    async execute(dto: AuthRequestDto): Promise<AuthResponse> {
      let rowUser;
      try {
        rowUser = await deps.userService.findAuthUserByUserName(dto.userName);
      } catch (error) {
        if (error instanceof NotFoundError) {
          throw new InvalidCredentialsError('Invalid username or password');
        }
        throw error;
      }

      const isPasswordValid = deps.hashService.compare(dto.password, rowUser.passwordHash);
      if (!isPasswordValid) {
        throw new InvalidCredentialsError('Invalid username or password');
      }

      // Проверяем бан
      if (rowUser.isBanned) {
        throw new AccountBanned();
      }

      const jwtToken = deps.jwtTokenService.generate({
        sub: rowUser.id,
        preferred_username: rowUser.userName,
        role: rowUser.role,
      });

      const { passwordHash, ...publicUser } = rowUser;

      return { user: { blackListIds: [], ...publicUser }, token: jwtToken };
    },
  };
}

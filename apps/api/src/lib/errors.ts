export enum ErrorCode {
  NOT_FOUND = 'NOT_FOUND',
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  FORBIDDEN = 'FORBIDDEN',
  CONFLICT = 'CONFLICT',
  INVALID_INVITATION = 'INVALID_INVITATION',
  BAD_REQUEST = 'BAD_REQUEST',
  ACCOUNT_BANNED = 'ACCOUNT_BANNED',
}

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: ErrorCode | string
  ) {
    super(message);
    this.name = this.constructor.name;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} ${id} not found`, 404, `${resource.toUpperCase()}_NOT_FOUND`);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409, ErrorCode.CONFLICT);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message: string) {
    super(message, 401, ErrorCode.UNAUTHORIZED);
  }
}

export class InvalidCredentialsError extends AppError {
  constructor(message: string) {
    super(message, 401, ErrorCode.INVALID_CREDENTIALS);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, ErrorCode.FORBIDDEN);
  }
}

export class InvitationError extends AppError {
  constructor(message = 'Forbidden') {
    super(message, 403, ErrorCode.INVALID_INVITATION);
  }
}

export class AccountBanned extends AppError {
  constructor(message = 'Account is banned') {
    super(message, 403, ErrorCode.ACCOUNT_BANNED);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string) {
    super(message, 400, ErrorCode.BAD_REQUEST);
  }
}

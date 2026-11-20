/** Stable, client-facing error codes. Keep in sync with FE handling. */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'UPGRADE_REQUIRED'
  | 'INVALID_JSON'
  | 'INVALID_ENVELOPE'
  | 'INTERNAL'
  | 'MISCONFIGURED';

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message: string, details?: unknown) {
    return new AppError('BAD_REQUEST', 400, message, details);
  }
  static unauthorized(message: string) {
    return new AppError('UNAUTHORIZED', 401, message);
  }
  static forbidden(message: string) {
    return new AppError('FORBIDDEN', 403, message);
  }
  static notFound(message = 'Not found') {
    return new AppError('NOT_FOUND', 404, message);
  }
  static upgradeRequired(message: string) {
    return new AppError('UPGRADE_REQUIRED', 426, message);
  }
  static misconfigured(message: string) {
    return new AppError('MISCONFIGURED', 500, message);
  }
}

export interface ErrorBody {
  ok: false;
  errorCode: ErrorCode;
  errorMessage: string;
  details?: unknown;
}

export function toErrorBody(err: unknown): { status: number; body: ErrorBody } {
  if (err instanceof AppError) {
    return {
      status: err.status,
      body: {
        ok: false,
        errorCode: err.code,
        errorMessage: err.message,
        ...(err.details === undefined ? {} : { details: err.details }),
      },
    };
  }
  return {
    status: 500,
    body: { ok: false, errorCode: 'INTERNAL', errorMessage: 'Internal error' },
  };
}

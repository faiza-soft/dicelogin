export default class AppError extends Error {
  public statusCode: number;
  public success: boolean;
  public code: string;
  public details?: unknown;

  constructor(
    message: string,
    statusCode: number,
    code = "APP_ERROR",
    details?: unknown
  ) {
    super(message);

    this.message = message;
    this.statusCode = statusCode;
    this.success = false;
    this.code = code;
    this.details = details;

    Error.captureStackTrace(this, this.constructor);
  }
}

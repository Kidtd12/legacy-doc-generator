import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, string[]>;

  constructor(
    message: string,
    statusCode = 500,
    code = "INTERNAL_ERROR",
    details?: Record<string, string[]>
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function zodFieldErrors(error: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join(".") : "_form";
    if (!fields[key]) fields[key] = [];
    fields[key].push(issue.message);
  }
  return fields;
}

export function isMysqlErrorCode(error: unknown, code: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  return "code" in error && (error as { code?: unknown }).code === code;
}

export function toApiErrorResponse(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { fields: error.details } : {}),
        },
      },
      { status: error.statusCode }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Please check the highlighted fields and try again.",
          fields: zodFieldErrors(error),
        },
      },
      { status: 400 }
    );
  }

  if (isMysqlErrorCode(error, "ER_DUP_ENTRY")) {
    return NextResponse.json(
      {
        error: {
          code: "CONFLICT",
          message: "A record with this unique value already exists.",
        },
      },
      { status: 409 }
    );
  }

  if (
    isMysqlErrorCode(error, "ECONNREFUSED") ||
    isMysqlErrorCode(error, "ECONNRESET") ||
    isMysqlErrorCode(error, "ETIMEDOUT") ||
    isMysqlErrorCode(error, "EPIPE") ||
    isMysqlErrorCode(error, "PROTOCOL_CONNECTION_LOST") ||
    isMysqlErrorCode(error, "ER_ACCESS_DENIED_ERROR") ||
    isMysqlErrorCode(error, "ER_BAD_DB_ERROR")
  ) {
    console.error("[Database Connection Error]", error);
    return NextResponse.json(
      {
        error: {
          code: "DATABASE_UNAVAILABLE",
          message:
            "Unable to connect to MySQL. Please verify database configuration and ensure the MySQL server is running.",
        },
      },
      { status: 503 }
    );
  }

  console.error("[Unhandled API Error]", error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred.",
      },
    },
    { status: 500 }
  );
}

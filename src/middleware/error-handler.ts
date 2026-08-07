import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFoundHandler: RequestHandler = (_request, _response, next) => {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
};

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next,
) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: error.flatten(),
      },
    });
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
    return;
  }

  const databaseError = error as { code?: string; constraint?: string };
  if (databaseError.code === "23505") {
    response.status(409).json({
      error: {
        code: "CONFLICT",
        message: "A resource with these values already exists",
      },
    });
    return;
  }

  console.error(
    "Unhandled request error",
    error instanceof Error ? error.message : error,
  );
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error" },
  });
};

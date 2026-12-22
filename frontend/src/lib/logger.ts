import "server-only";
import pino from "pino";

/**
 * Server-side logger: one JSON line per event, which the cluster's log collector can
 * search. Pino, like CityCatalyst. Pipe through pino-pretty to read it locally.
 */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: ["headers.authorization", "*.headers.authorization", "token", "*.token"],
});

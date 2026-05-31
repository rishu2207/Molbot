import winston from "winston";

const { combine, timestamp, printf, colorize } = winston.format;

const logFormat = printf(({ level, message, timestamp: ts, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : "";
  return `${ts} [${level}] ${message}${metaStr}`;
});

let currentLevel = "info";

const logger = winston.createLogger({
  level: currentLevel,
  format: combine(timestamp({ format: "YYYY-MM-DD HH:mm:ss" }), logFormat),
  transports: [
    new winston.transports.Console({
      format: combine(colorize(), logFormat),
    }),
  ],
});

export function createLogger(module: string) {
  return logger.child({ module });
}

export function setLogLevel(level: string): void {
  currentLevel = level;
  logger.level = level;
}

export default logger;

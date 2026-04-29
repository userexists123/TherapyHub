type LogLevel = 'info' | 'warn' | 'error';

type LogPayload = Record<string, unknown>;

function writeStructuredLog(level: LogLevel, event: string, payload: LogPayload = {}) {
  const record = {
    level,
    event,
    at: new Date().toISOString(),
    ...payload,
  };

  const line = JSON.stringify(record);

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.log(line);
}

export function logInfo(event: string, payload?: LogPayload) {
  writeStructuredLog('info', event, payload);
}

export function logWarn(event: string, payload?: LogPayload) {
  writeStructuredLog('warn', event, payload);
}

export function logError(event: string, payload?: LogPayload) {
  writeStructuredLog('error', event, payload);
}

export function serializeError(err: unknown): LogPayload {
  if (!err || typeof err !== 'object') {
    return { error: err };
  }

  const error = err as {
    message?: string;
    code?: string;
    detail?: string;
    constraint?: string;
    table?: string;
    column?: string;
    routine?: string;
    stack?: string;
  };

  return {
    message: error.message,
    code: error.code,
    detail: error.detail,
    constraint: error.constraint,
    table: error.table,
    column: error.column,
    routine: error.routine,
    stack: process.env.NODE_ENV === 'production' ? undefined : error.stack,
  };
}
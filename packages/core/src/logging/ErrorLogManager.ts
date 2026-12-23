export type LogLevel = 'ERROR' | 'WARNING' | 'INFO';

export interface LogEntry {
  timestamp: string; // ISO 8601
  level: LogLevel;
  module: string;
  message: string;
  traceback?: string;
}

const SENSITIVE_KEYS = ['apiKey', 'api_key', 'password', 'token', 'secret', 'authorization'];

export class ErrorLogManager {
  private logs: LogEntry[] = [];
  private maxLogTime: number = 3600; // seconds, default 1 hour
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;
  private logDir: string = 'data/logs';
  private initialized = false;

  initialize(maxLogTime?: number, logDir?: string): void {
    if (maxLogTime !== undefined) {
      this.maxLogTime = Math.max(60, Math.min(86400, maxLogTime));
    }
    if (logDir !== undefined) {
      this.logDir = logDir;
    }

    // Start cleanup interval (every 60 seconds)
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000);

    this.initialized = true;
  }

  log(level: LogLevel, module: string, message: string, traceback?: string): void {
    // Sanitize sensitive information
    const sanitizedMessage = this.sanitize(message);
    const sanitizedTraceback = traceback ? this.sanitize(traceback) : undefined;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      module,
      message: sanitizedMessage,
      traceback: sanitizedTraceback,
    };

    this.logs.push(entry);

    // Also output to console
    if (level === 'ERROR') {
      console.error(`[${module}] ${sanitizedMessage}`);
    } else if (level === 'WARNING') {
      console.warn(`[${module}] ${sanitizedMessage}`);
    } else {
      console.log(`[${module}] ${sanitizedMessage}`);
    }

    // Keep logs in memory bounded
    if (this.logs.length > 1000) {
      this.logs.shift();
    }
  }

  error(module: string, message: string, traceback?: string): void {
    this.log('ERROR', module, message, traceback);
  }

  warning(module: string, message: string): void {
    this.log('WARNING', module, message);
  }

  info(module: string, message: string): void {
    this.log('INFO', module, message);
  }

  query(options?: {
    level?: LogLevel;
    module?: string;
    since?: number; // timestamp
    limit?: number;
  }): LogEntry[] {
    let result = [...this.logs];

    if (options?.level) {
      result = result.filter(e => e.level === options.level);
    }
    if (options?.module) {
      result = result.filter(e => e.module === options.module);
    }
    if (options?.since) {
      result = result.filter(e => new Date(e.timestamp).getTime() >= options.since!);
    }
    if (options?.limit) {
      result = result.slice(-options.limit);
    }

    return result;
  }

  getRecentErrors(limit: number = 20): LogEntry[] {
    return this.query({ level: 'ERROR', limit });
  }

  getRecentWarnings(limit: number = 20): LogEntry[] {
    return this.query({ level: 'WARNING', limit });
  }

  cleanup(): void {
    const now = Date.now();
    const maxAgeMs = this.maxLogTime * 1000;

    this.logs = this.logs.filter(entry => {
      const entryTime = new Date(entry.timestamp).getTime();
      return (now - entryTime) < maxAgeMs;
    });
  }

  dispose(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.logs = [];
    this.initialized = false;
  }

  private sanitize(text: string): string {
    let result = text;
    for (const key of SENSITIVE_KEYS) {
      // Replace patterns like apiKey=value or "apiKey": "value"
      const regex1 = new RegExp(`${key}=[^\\s,;]+`, 'gi');
      result = result.replace(regex1, `${key}=***REDACTED***`);
      const regex2 = new RegExp(`"${key}"\\s*:\\s*"[^"]*"`, 'gi');
      result = result.replace(regex2, `"${key}":"***REDACTED***"`);
    }
    return result;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  getLogCount(): number {
    return this.logs.length;
  }
}

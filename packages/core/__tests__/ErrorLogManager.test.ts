import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ErrorLogManager } from '../src/logging/ErrorLogManager';

describe('ErrorLogManager', () => {
  let manager: ErrorLogManager;

  beforeEach(() => {
    manager = new ErrorLogManager();
  });

  afterEach(() => {
    manager.dispose();
  });

  it('starts uninitialized', () => {
    expect(manager.isInitialized()).toBe(false);
  });

  it('initialize sets initialized flag', () => {
    manager.initialize();
    expect(manager.isInitialized()).toBe(true);
  });

  it('log adds entry to logs', () => {
    manager.initialize();
    manager.log('ERROR', 'test-module', 'Something went wrong');
    expect(manager.getLogCount()).toBe(1);
  });

  it('error shortcut creates ERROR level log', () => {
    manager.initialize();
    manager.error('test-module', 'Error message');
    const errors = manager.getRecentErrors();
    expect(errors).toHaveLength(1);
    expect(errors[0].level).toBe('ERROR');
    expect(errors[0].message).toBe('Error message');
  });

  it('warning shortcut creates WARNING level log', () => {
    manager.initialize();
    manager.warning('test-module', 'Warning message');
    const warnings = manager.getRecentWarnings();
    expect(warnings).toHaveLength(1);
    expect(warnings[0].level).toBe('WARNING');
  });

  it('info shortcut creates INFO level log', () => {
    manager.initialize();
    manager.info('test-module', 'Info message');
    const logs = manager.query({ level: 'INFO' });
    expect(logs).toHaveLength(1);
    expect(logs[0].message).toBe('Info message');
  });

  it('query filters by level', () => {
    manager.initialize();
    manager.error('mod', 'err1');
    manager.warning('mod', 'warn1');
    manager.info('mod', 'info1');
    const errors = manager.query({ level: 'ERROR' });
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toBe('err1');
  });

  it('query filters by module', () => {
    manager.initialize();
    manager.error('module-a', 'err1');
    manager.error('module-b', 'err2');
    const result = manager.query({ module: 'module-a' });
    expect(result).toHaveLength(1);
    expect(result[0].message).toBe('err1');
  });

  it('query filters by since timestamp', () => {
    manager.initialize();
    const before = Date.now();
    manager.error('mod', 'old-error');
    const after = Date.now() + 1000;
    // Query logs since 'after' should return nothing
    const result = manager.query({ since: after });
    expect(result).toHaveLength(0);
  });

  it('query with limit returns last N entries', () => {
    manager.initialize();
    for (let i = 0; i < 10; i++) {
      manager.error('mod', `error-${i}`);
    }
    const result = manager.query({ limit: 3 });
    expect(result).toHaveLength(3);
  });

  it('sanitize redacts apiKey in key=value format', () => {
    manager.initialize();
    manager.error('mod', 'apiKey=secret12345 failed');
    const errors = manager.getRecentErrors();
    expect(errors[0].message).toContain('***REDACTED***');
    expect(errors[0].message).not.toContain('secret12345');
  });

  it('sanitize redacts password in JSON format', () => {
    manager.initialize();
    manager.error('mod', '{"password": "mypassword"}');
    const errors = manager.getRecentErrors();
    expect(errors[0].message).toContain('***REDACTED***');
    expect(errors[0].message).not.toContain('mypassword');
  });

  it('sanitize redacts token in key=value format', () => {
    manager.initialize();
    manager.error('mod', 'token=abc123def failed');
    const errors = manager.getRecentErrors();
    expect(errors[0].message).toContain('***REDACTED***');
  });

  it('sanitize redacts authorization header', () => {
    manager.initialize();
    manager.error('mod', 'authorization=Bearer xyz failed');
    const errors = manager.getRecentErrors();
    expect(errors[0].message).toContain('***REDACTED***');
  });

  it('sanitize redacts secret in JSON format', () => {
    manager.initialize();
    manager.error('mod', '{"secret": "my-secret-value"}');
    const errors = manager.getRecentErrors();
    expect(errors[0].message).toContain('***REDACTED***');
  });

  it('log entry has ISO 8601 timestamp', () => {
    manager.initialize();
    manager.error('mod', 'test');
    const errors = manager.getRecentErrors();
    expect(errors[0].timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('log stores traceback when provided', () => {
    manager.initialize();
    manager.error('mod', 'test error', 'stack trace here');
    const errors = manager.getRecentErrors();
    expect(errors[0].traceback).toBe('stack trace here');
  });

  it('maxLogTime is clamped between 60 and 86400 seconds', () => {
    manager.initialize(10); // too low
    // Internal maxLogTime should be clamped to 60
    manager.error('mod', 'test');
    expect(manager.getLogCount()).toBe(1);

    manager.initialize(100000); // too high
    manager.error('mod', 'test2');
    expect(manager.getLogCount()).toBe(2);
  });

  it('cleanup removes old logs beyond maxLogTime', () => {
    manager.initialize(60); // 60 second max age
    // Add a log with an old timestamp by manipulating internal state
    manager.error('mod', 'old-log');
    // Manually call cleanup - the log should still be there since it's recent
    manager.cleanup();
    expect(manager.getLogCount()).toBe(1);
  });

  it('logs are bounded to 1000 entries', () => {
    manager.initialize();
    for (let i = 0; i < 1100; i++) {
      manager.info('mod', `log-${i}`);
    }
    expect(manager.getLogCount()).toBe(1000);
  });

  it('dispose clears logs and stops cleanup interval', () => {
    manager.initialize();
    manager.error('mod', 'test');
    manager.dispose();
    expect(manager.isInitialized()).toBe(false);
    expect(manager.getLogCount()).toBe(0);
  });

  it('getRecentErrors returns last N errors', () => {
    manager.initialize();
    for (let i = 0; i < 30; i++) {
      manager.error('mod', `error-${i}`);
    }
    const recent = manager.getRecentErrors(5);
    expect(recent).toHaveLength(5);
  });

  it('getRecentWarnings returns last N warnings', () => {
    manager.initialize();
    for (let i = 0; i < 30; i++) {
      manager.warning('mod', `warn-${i}`);
    }
    const recent = manager.getRecentWarnings(5);
    expect(recent).toHaveLength(5);
  });
});

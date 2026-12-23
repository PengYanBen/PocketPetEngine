import { describe, it, expect } from 'vitest';
import { EventBus } from '../src/events/EventBus.js';

describe('EventBus', () => {
  it('on/emit receives events', () => {
    const bus = new EventBus();
    let received = 0;
    bus.on('test', () => { received++; });
    bus.emit('test', null);
    expect(received).toBe(1);
  });

  it('supports multiple subscribers', () => {
    const bus = new EventBus();
    let a = 0, b = 0;
    bus.on('test', () => { a++; });
    bus.on('test', () => { b++; });
    bus.emit('test', null);
    expect(a).toBe(1);
    expect(b).toBe(1);
  });

  it('off removes subscriber', () => {
    const bus = new EventBus();
    let received = 0;
    const cb = () => { received++; };
    bus.on('test', cb);
    bus.off('test', cb);
    bus.emit('test', null);
    expect(received).toBe(0);
  });

  it('on returns unsubscribe function', () => {
    const bus = new EventBus();
    let received = 0;
    const unsub = bus.on('test', () => { received++; });
    unsub();
    bus.emit('test', null);
    expect(received).toBe(0);
  });

  it('clear removes all subscriptions', () => {
    const bus = new EventBus();
    let received = 0;
    bus.on('test', () => { received++; });
    bus.on('other', () => { received++; });
    bus.clear();
    bus.emit('test', null);
    bus.emit('other', null);
    expect(received).toBe(0);
  });

  it('emit passes data to callback', () => {
    const bus = new EventBus();
    let data: number | null = null;
    bus.on<number>('test', (d) => { data = d; });
    bus.emit('test', 42);
    expect(data).toBe(42);
  });
});

import { describe, it, expect, vi, afterEach } from 'vitest';
import { createDedupedSafeJSONStorage, createSafeJSONStorage } from '@/lib/util/safeStorage';

describe('createSafeJSONStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('swallows a QuotaExceededError from setItem instead of throwing', () => {
    const storage = createSafeJSONStorage<{ a: number }>()!;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('exceeded', 'QuotaExceededError');
    });
    // Must NOT throw — zustand calls this from inside set(); a throw here would
    // abort the calling action (this is what killed playback on huge queues).
    expect(() => storage.setItem('k', { state: { a: 1 }, version: 0 })).not.toThrow();
  });

  it('round-trips a value through localStorage when there is room', () => {
    const storage = createSafeJSONStorage<{ a: number }>()!;
    storage.setItem('k2', { state: { a: 5 }, version: 0 });
    expect(storage.getItem('k2')).toEqual({ state: { a: 5 }, version: 0 });
  });

  it('does not throw across repeated quota failures (write stays a no-op)', () => {
    const storage = createSafeJSONStorage<{ a: number }>()!;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('exceeded', 'QuotaExceededError');
    });
    expect(() => {
      for (let i = 0; i < 5; i++) {
        storage.setItem('quota-throttle-key', { state: { a: i }, version: 0 });
      }
    }).not.toThrow();
  });

  it('returns null from getItem if the underlying read throws', () => {
    const storage = createSafeJSONStorage<{ a: number }>()!;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(storage.getItem('missing')).toBeNull();
  });
});

describe('createDedupedSafeJSONStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('skips serialization and storage writes for unchanged immutable slices', () => {
    const storage = createDedupedSafeJSONStorage<{ queue: string[]; index: number }>(() => true);
    const queue = Array.from({ length: 5500 }, (_, i) => `t${i}`);
    const writes = vi.spyOn(localStorage, 'setItem');
    const stringify = vi.spyOn(JSON, 'stringify');
    try {
      for (let i = 0; i < 100; i++) storage.setItem('player', { state: { queue, index: 0 }, version: 0 });
      expect(writes).toHaveBeenCalledTimes(1);
      expect(stringify).toHaveBeenCalledTimes(1);
      storage.setItem('player', { state: { queue, index: 1 }, version: 0 });
      expect(writes).toHaveBeenCalledTimes(2);
      expect(stringify).toHaveBeenCalledTimes(2);
    } finally {
      stringify.mockRestore();
      writes.mockRestore();
    }
    expect(storage.getItem('player')).toEqual({ state: { queue, index: 1 }, version: 0 });
  });

  it('retries after a quota failure instead of caching an unsuccessful write', () => {
    const storage = createDedupedSafeJSONStorage<{ a: number }>(() => true);
    const writes = vi.spyOn(localStorage, 'setItem');
    writes.mockImplementationOnce(() => { throw new DOMException('quota', 'QuotaExceededError'); });
    storage.setItem('retry', { state: { a: 1 }, version: 0 });
    storage.setItem('retry', { state: { a: 1 }, version: 0 });
    expect(writes).toHaveBeenCalledTimes(2);
    expect(storage.getItem('retry')).toEqual({ state: { a: 1 }, version: 0 });
  });

  it('honors the write fence and invalidates the dedupe baseline', () => {
    let allowed = true;
    const storage = createDedupedSafeJSONStorage<{ a: number }>(() => allowed);
    storage.setItem('fenced', { state: { a: 1 }, version: 0 });
    allowed = false;
    storage.setItem('fenced', { state: { a: 2 }, version: 0 });
    storage.removeItem('fenced');
    expect(JSON.parse(localStorage.getItem('fenced') ?? '{}').state.a).toBe(1);
    allowed = true;
    storage.setItem('fenced', { state: { a: 2 }, version: 0 });
    expect(storage.getItem('fenced')).toEqual({ state: { a: 2 }, version: 0 });
  });
});

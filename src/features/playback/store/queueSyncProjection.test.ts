import { describe, expect, it } from 'vitest';
import { buildQueueSyncProjection, isPotentiallyTruncatedRemoteQueue } from './queueSyncProjection';

describe('queue sync transport projection', () => {
  const ids = Array.from({ length: 5500 }, (_, i) => `t${i}`);
  it('preserves the first 1000 when current is within it', () => {
    expect(buildQueueSyncProjection(ids, 't999')).toEqual(ids.slice(0, 1000));
  });
  it.each([1000, 2750, 5499])('includes the current track at %i without mutating the local list', index => {
    const projection = buildQueueSyncProjection(ids, ids[index]);
    expect(projection).toHaveLength(1000);
    expect(projection).toContain(ids[index]);
    expect(ids).toHaveLength(5500);
    expect(projection).toEqual(ids.slice(ids.indexOf(projection[0]), ids.indexOf(projection[0]) + 1000));
  });
  it('leaves small queues unchanged', () => {
    expect(buildQueueSyncProjection(['a', 'b'], 'b')).toEqual(['a', 'b']);
  });
  it('protects local surplus against a possibly capped server response', () => {
    expect(isPotentiallyTruncatedRemoteQueue(5500, 1000)).toBe(true);
    expect(isPotentiallyTruncatedRemoteQueue(5500, 10)).toBe(true);
    expect(isPotentiallyTruncatedRemoteQueue(1000, 10)).toBe(false);
    expect(isPotentiallyTruncatedRemoteQueue(5500, 1100)).toBe(false);
  });
});

/** Existing client transport limit; not a limit on the local queue. */
export const QUEUE_ID_LIMIT = 1000;

/** Keep the active ID inside the published window, even far into a long queue. */
export function buildQueueSyncProjection(trackIds: string[], currentId: string | null): string[] {
  const currentIndex = currentId === null ? -1 : trackIds.indexOf(currentId);
  const start = currentIndex < QUEUE_ID_LIMIT
    ? 0
    : Math.min(currentIndex, Math.max(0, trackIds.length - QUEUE_ID_LIMIT));
  return trackIds.slice(start, start + QUEUE_ID_LIMIT);
}

/** A capped remote snapshot cannot unambiguously describe a larger local queue.
 * Never replace it automatically with such a snapshot; a manual pull remains
 * an explicit choice to accept a remote queue. */
export function isPotentiallyTruncatedRemoteQueue(localCount: number, remoteCount: number): boolean {
  return localCount > QUEUE_ID_LIMIT && remoteCount <= QUEUE_ID_LIMIT;
}

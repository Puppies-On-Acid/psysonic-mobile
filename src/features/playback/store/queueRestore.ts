import { useAuthStore } from '@/store/authStore';
import { usePlayerStore } from '@/features/playback/store/playerStore';
import type { QueueItemRef } from '@/lib/media/trackTypes';
import { canonicalQueueServerKey } from '@/lib/server/serverIndexKey';
import { resolveBatch } from './queueTrackResolver';

/**
 * Restore the complete thin queue, but hydrate at most one metadata window.
 * Resolving thousands of tracks into a 500-entry cache at boot discards most
 * of that work. The current track and its neighbors take priority; the
 * resolver bridge and visible-row consumers load other refs on demand.
 *
 * Clears the restore-pending sentinel (`queueItemsIndex`) once the window resolve
 * is dispatched so it runs at most once; `queueItems` stays canonical. Legacy
 * pre-thin-state blobs that only carried `queueRefs` were normalised into
 * `queueItems` by the store's persist `merge`, so this reads `queueItems` only.
 */
export async function hydrateQueueFromIndex(): Promise<void> {
  const player = usePlayerStore.getState();

  // Restore-pending sentinel: `partialize` writes `queueItemsIndex` alongside
  // the full `queueItems` on every persist, so a fresh rehydrate carries it
  // back. Normal in-memory mutations keep `queueItems` canonical but never set
  // the index, so its presence — not a non-empty `queueItems` — marks "this
  // restored queue still needs an eager resolve". Without it (steady state /
  // later server switch) there is nothing to do.
  const restorePending =
    player.queueItemsIndex !== undefined || (player.queueRefs?.length ?? 0) > 0;
  if (!restorePending) return;

  let refs: QueueItemRef[] = player.queueItems ?? [];
  if (refs.length === 0 && player.queueRefs?.length) {
    const rawSid = player.queueServerId ?? useAuthStore.getState().activeServerId ?? '';
    const sid = canonicalQueueServerKey(rawSid);
    refs = player.queueRefs.map(trackId => ({ serverId: sid, trackId }));
  }

  // Clear the restore-pending sentinel + any legacy refs; `queueItems` stays the
  // canonical mirror. Done up front so a later resolve never re-triggers.
  usePlayerStore.setState({
    queueItemsIndex: undefined,
    queueRefs: undefined,
    queueRefsIndex: undefined,
  });

  if (refs.length === 0) return;

  // Keep the full ordered ref list; only the metadata working set is bounded.
  // For small queues retain the existing eager behavior. A large restored
  // queue is resolved around its actual playing index, not the first page.
  const index = Math.max(0, Math.min(player.queueIndex, refs.length - 1));
  const windowSize = 251;
  const start = refs.length <= windowSize ? 0 : Math.max(0, index - 50);
  const end = Math.min(refs.length, start + windowSize);
  try {
    await resolveBatch(refs.slice(start, end));
  } catch {
    /* best-effort */
  }
}

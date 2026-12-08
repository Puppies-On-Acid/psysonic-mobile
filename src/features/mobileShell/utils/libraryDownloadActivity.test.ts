import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOfflineJobStore, useOfflineLibraryPinStore } from '@/features/offline';
import type { OfflinePinQueueEntry } from '@/features/offline';
import { useMeteredNetworkStore } from '@/lib/network/meteredNetwork';

const calls: [boolean, string][] = [];

import { watchLibraryDownloadActivity } from '@/features/mobileShell/utils/libraryDownloadActivity';

const keepAwakeForLibraryDownloads = () => watchLibraryDownloadActivity((active, names) => {
  calls.push([active, names]);
});

function queued(albumId: string, pinKind: OfflinePinQueueEntry['pinKind']): OfflinePinQueueEntry {
  return { albumId, albumName: albumId, pinKind, status: 'queued', queuedAt: 0, serverId: 'srv' };
}

describe('whole-library download activity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    useOfflineJobStore.setState({ jobs: [], pinQueue: [], bulkProgress: {} });
    useMeteredNetworkStore.setState({ metered: false });
    useOfflineLibraryPinStore.setState({
      libraries: {
        'srv:lib': { serverId: 'srv', libraryId: 'lib', name: 'Sampler', pinnedAt: 0, trackCount: 1, totalBytes: 1 },
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with library albums in the queue and stops only after a quiet gap', () => {
    const stop = keepAwakeForLibraryDownloads();
    expect(calls).toEqual([]);

    useOfflineJobStore.setState({ pinQueue: [queued('a1', 'library')] });
    expect(calls).toEqual([[true, 'Sampler']]);

    // Between two albums the queue is empty for a moment.
    useOfflineJobStore.setState({ pinQueue: [] });
    vi.advanceTimersByTime(5_000);
    useOfflineJobStore.setState({ pinQueue: [queued('a2', 'library')] });
    vi.advanceTimersByTime(20_000);
    expect(calls).toEqual([[true, 'Sampler']]);

    useOfflineJobStore.setState({ pinQueue: [] });
    vi.advanceTimersByTime(15_000);
    expect(calls).toEqual([[true, 'Sampler'], [false, 'Sampler']]);
    stop();
  });

  it('lets go while the download waits for Wi-Fi and picks up again on Wi-Fi', () => {
    const stop = keepAwakeForLibraryDownloads();
    useOfflineJobStore.setState({ pinQueue: [queued('a1', 'library')] });
    expect(calls).toEqual([[true, 'Sampler']]);

    useMeteredNetworkStore.setState({ metered: true });
    vi.advanceTimersByTime(15_000);
    expect(calls).toEqual([[true, 'Sampler'], [false, 'Sampler']]);

    useMeteredNetworkStore.setState({ metered: false });
    expect(calls).toEqual([[true, 'Sampler'], [false, 'Sampler'], [true, 'Sampler']]);
    stop();
  });

  it('preserves the default whole-library-only policy for iOS', () => {
    const stop = keepAwakeForLibraryDownloads();
    useOfflineJobStore.setState({ pinQueue: [queued('a1', 'album'), queued('p1', 'playlist')] });
    expect(calls).toEqual([]);
    stop();
  });
});

describe('Android all-offline-download activity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    calls.length = 0;
    useOfflineJobStore.setState({ jobs: [], pinQueue: [], bulkProgress: {} });
    useMeteredNetworkStore.setState({ metered: false });
    useOfflineLibraryPinStore.setState({ libraries: {
      'srv:lib': { serverId: 'srv', libraryId: 'lib', name: 'Sampler', pinnedAt: 0, trackCount: 1, totalBytes: 1 },
    } });
  });

  afterEach(() => { vi.useRealTimers(); });

  const watchAll = () => watchLibraryDownloadActivity((active, names) => {
    calls.push([active, names]);
  }, 'all');

  it.each(['playlist', 'album', 'artist', 'track'] as const)(
    'protects a %s pin until the idle grace period expires',
    kind => {
      const stop = watchAll();
      try {
        useOfflineJobStore.setState({ pinQueue: [queued('music', kind)] });
        expect(calls).toEqual([[true, 'music']]);
        useOfflineJobStore.getState().setPinQueueStatus('music', 'downloading', 'srv');
        expect(calls).toEqual([[true, 'music']]);
        useOfflineJobStore.getState().removePinFromQueue('music', 'srv');
        vi.advanceTimersByTime(14_999);
        expect(calls).toEqual([[true, 'music']]);
        vi.advanceTimersByTime(1);
        expect(calls).toEqual([[true, 'music'], [false, 'music']]);
      } finally { stop(); }
    },
  );

  it('stops when a playlist waits for Wi-Fi and resumes activity when Wi-Fi returns', () => {
    const stop = watchAll();
    try {
      useMeteredNetworkStore.setState({ metered: true });
      useOfflineJobStore.setState({ pinQueue: [queued('p1', 'playlist')] });
      expect(calls).toEqual([]);
      useMeteredNetworkStore.setState({ metered: false });
      expect(calls).toEqual([[true, 'p1']]);
      useMeteredNetworkStore.setState({ metered: true });
      vi.advanceTimersByTime(15_000);
      expect(calls).toEqual([[true, 'p1'], [false, 'p1']]);
      useMeteredNetworkStore.setState({ metered: false });
      expect(calls).toEqual([[true, 'p1'], [false, 'p1'], [true, 'p1']]);
    } finally { stop(); }
  });

  it('keeps mixed downloads protected when one finishes and releases on cleanup', () => {
    const stop = watchAll();
    useOfflineJobStore.setState({ pinQueue: [queued('a1', 'library'), queued('p1', 'playlist')] });
    expect(calls).toEqual([[true, 'Sampler, p1']]);
    useOfflineJobStore.getState().removePinFromQueue('a1', 'srv');
    vi.advanceTimersByTime(20_000);
    expect(calls).toEqual([[true, 'Sampler, p1'], [true, 'p1']]);
    useOfflineJobStore.setState({ bulkProgress: { group: { done: 1, total: 2 } } });
    expect(calls).toHaveLength(2);
    stop();
    expect(calls[calls.length - 1]).toEqual([false, 'p1']);
    vi.advanceTimersByTime(20_000);
    expect(calls).toHaveLength(3);
  });

  it('detects an already active playlist at subscription and bridges short queue gaps', () => {
    useOfflineJobStore.setState({ pinQueue: [queued('p1', 'playlist')] });
    const stop = watchAll();
    try {
      expect(calls).toEqual([[true, 'p1']]);
      useOfflineJobStore.setState({ pinQueue: [] });
      vi.advanceTimersByTime(5_000);
      useOfflineJobStore.setState({ pinQueue: [queued('a1', 'album')] });
      vi.advanceTimersByTime(20_000);
      expect(calls).toEqual([[true, 'p1'], [true, 'a1']]);
    } finally { stop(); }
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/store/authStore';
import { useLocalPlaybackStore, type LocalPlaybackEntry } from '@/store/localPlaybackStore';
import { localPlaybackEntryKey } from '@/store/localPlaybackKeys';
import { makeServer } from '@/test/helpers/factories';
import { reconcileLibraryTierForAlbum, reconcileLibraryTierForServer } from './libraryTierReconcile';

const mocks = vi.hoisted(() => ({
  discover: vi.fn(async (): Promise<unknown[]> => []),
  probe: vi.fn(async (): Promise<boolean[]> => []),
  prune: vi.fn(async (): Promise<string[]> => []),
}));
vi.mock('@/lib/api/syncfs', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/syncfs')>(),
  discoverLibraryTierOnDisk: mocks.discover,
  probeMediaFiles: mocks.probe,
  pruneOrphanLibraryTierFiles: mocks.prune,
}));
vi.mock('@/lib/api/library', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/library')>(),
  libraryUpsertSongsFromApi: vi.fn(async () => undefined),
}));

const entry: LocalPlaybackEntry = {
  serverIndexKey: 'a.test', trackId: 't1', tier: 'library',
  localPath: '/media/library/a.test/t1.flac', sizeBytes: 100,
  layoutFingerprint: 'fp', cachedAt: 1, suffix: 'flac',
  originalBytesVerified: true,
  pinSource: { kind: 'playlist', sourceId: 'p1' },
};
const key = localPlaybackEntryKey(entry.serverIndexKey, entry.trackId);

beforeEach(() => {
  useAuthStore.setState({ servers: [makeServer({ id: 'a', url: 'https://a.test' })], activeServerId: 'a' });
  useLocalPlaybackStore.setState({ entries: { [key]: entry } });
  mocks.discover.mockReset().mockResolvedValue([]);
  mocks.probe.mockReset().mockResolvedValue([]);
  mocks.prune.mockReset().mockResolvedValue([]);
});

describe('offline reconciliation preserves downloads on ambiguous disk evidence', () => {
  it.each(['server', 'album'])('does not remove index entries or prune after a failed %s discovery', async scope => {
    mocks.discover.mockRejectedValue(new Error('VOLUME_NOT_FOUND'));
    const result = scope === 'server'
      ? await reconcileLibraryTierForServer('a')
      : await reconcileLibraryTierForAlbum('a', []);
    expect(result).toEqual({ syncedFromDisk: 0, removedStaleIndex: 0, orphansRemoved: 0 });
    expect(useLocalPlaybackStore.getState().entries[key]).toBe(entry);
    expect(mocks.probe).not.toHaveBeenCalled();
    expect(mocks.prune).not.toHaveBeenCalled();
  });

  it('keeps verified local bytes when the catalog cannot resolve the track', async () => {
    mocks.probe.mockResolvedValue([true]);
    const result = await reconcileLibraryTierForServer('a');
    expect(mocks.probe).toHaveBeenCalledWith({ localPaths: [entry.localPath] });
    expect(result.removedStaleIndex).toBe(0);
    expect(useLocalPlaybackStore.getState().entries[key]).toBe(entry);
    expect(mocks.prune).not.toHaveBeenCalled();
  });

  it.each(['failed', 'incomplete'])('aborts cleanup for a %s path probe', async mode => {
    if (mode === 'failed') mocks.probe.mockRejectedValue(new Error('disk unavailable'));
    else mocks.probe.mockResolvedValue([]);
    await reconcileLibraryTierForServer('a');
    expect(useLocalPlaybackStore.getState().entries[key]).toBe(entry);
    expect(mocks.prune).not.toHaveBeenCalled();
  });

  it('removes an index row only after a successful missing-file probe', async () => {
    mocks.probe.mockResolvedValue([false]);
    const result = await reconcileLibraryTierForServer('a');
    expect(result.removedStaleIndex).toBe(1);
    expect(useLocalPlaybackStore.getState().entries[key]).toBeUndefined();
    expect(mocks.prune).toHaveBeenCalledWith(expect.objectContaining({ keepPaths: [] }));
  });
});

describe('re-indexing a track found on disk', () => {
  const hit = (over: Partial<{ path: string; size: number; layoutFingerprint: string }> = {}) => ({
    trackId: 't1', path: entry.localPath, size: entry.sizeBytes, layoutFingerprint: 'fp2', suffix: 'flac', ...over,
  });

  it('keeps the verified mark when the row is rewritten for the same file', async () => {
    mocks.discover.mockResolvedValue([hit()]);
    const result = await reconcileLibraryTierForServer('a');
    expect(result.syncedFromDisk).toBe(1);
    const rewritten = useLocalPlaybackStore.getState().entries[key];
    expect(rewritten?.layoutFingerprint).toBe('fp2');
    expect(rewritten?.originalBytesVerified).toBe(true);
  });

  it.each([
    ['another path', { path: '/media/library/a.test/elsewhere/t1.flac' }],
    ['another size', { size: 999 }],
  ])('does not carry the mark over to %s', async (_label, over) => {
    mocks.discover.mockResolvedValue([hit(over)]);
    await reconcileLibraryTierForServer('a');
    expect(useLocalPlaybackStore.getState().entries[key]?.originalBytesVerified).not.toBe(true);
  });

  it('does not mark a file it found without an index row as verified', async () => {
    useLocalPlaybackStore.setState({ entries: {} });
    mocks.discover.mockResolvedValue([hit()]);
    await reconcileLibraryTierForServer('a');
    expect(useLocalPlaybackStore.getState().entries[key]?.originalBytesVerified).not.toBe(true);
  });
});

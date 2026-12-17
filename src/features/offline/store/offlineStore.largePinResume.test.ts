import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SubsonicSong } from '@/lib/api/subsonicTypes';
import { useAuthStore } from '@/store/authStore';
import { localPlaybackEntryKey } from '@/store/localPlaybackKeys';
import {
  localPlaybackPinSources,
  useLocalPlaybackStore,
  type LocalPlaybackEntry,
  type PinSource,
} from '@/store/localPlaybackStore';
import { resetAuthStore } from '@/test/helpers/storeReset';
import { invokeMock, onInvoke } from '@/test/mocks/tauri';
import { cancelledDownloads, useOfflineJobStore } from '@/features/offline/store/offlineJobStore';
import { clearOfflinePinTasks } from '@/features/offline/utils/offlinePinQueue';
import { isOfflinePinComplete } from '@/features/offline/utils/offlineLibraryHelpers';

vi.mock('@/lib/api/subsonicStreamUrl', () => ({
  buildOriginalStreamUrlForServer: (serverId: string, trackId: string) => `https://original.test/${serverId}/${trackId}`,
}));
vi.mock('@/lib/api/library', () => ({ libraryUpsertSongsFromApi: vi.fn(async () => undefined) }));
vi.mock('@/lib/api/subsonicLibrary', () => ({ getAlbumForServer: vi.fn() }));
vi.mock('@/lib/api/subsonicArtists', () => ({ getArtistForServer: vi.fn() }));

import { useOfflineStore } from '@/features/offline/store/offlineStore';

const KEY = 'a.test';
const PLAYLIST: PinSource = { kind: 'playlist', sourceId: 'pl-big', displayName: 'Big Mix' };

const song = (id: string): SubsonicSong => ({
  id, title: id, artist: 'Artist', album: 'Album', albumId: `album-${id}`, duration: 180, suffix: 'flac',
});

function onDisk(trackId: string, pinSource: PinSource): LocalPlaybackEntry {
  return {
    serverIndexKey: KEY,
    trackId,
    localPath: `/media/library/${KEY}/${trackId}.flac`,
    sizeBytes: 123,
    layoutFingerprint: 'layout',
    tier: 'library',
    cachedAt: 1,
    pinSource,
    suffix: 'flac',
    originalBytesVerified: true,
  };
}

function seed(count: number, pinSource: (i: number) => PinSource): SubsonicSong[] {
  const entries: Record<string, LocalPlaybackEntry> = {};
  const songs: SubsonicSong[] = [];
  for (let i = 0; i < count; i++) {
    const id = `t${i}`;
    entries[localPlaybackEntryKey(KEY, id)] = onDisk(id, pinSource(i));
    songs.push(song(id));
  }
  useLocalPlaybackStore.setState({ entries });
  return songs;
}

async function runPlaylistPin(songs: SubsonicSong[]) {
  await useOfflineStore.getState().downloadPlaylist(PLAYLIST.sourceId, PLAYLIST.displayName!, undefined, songs, 'srv-a');
  await waitFor(() => expect(useOfflineJobStore.getState().pinQueue).toEqual([]), { timeout: 60_000 });
}

beforeEach(() => {
  resetAuthStore();
  clearOfflinePinTasks();
  cancelledDownloads.clear();
  useOfflineStore.setState({ albums: {} });
  useOfflineJobStore.setState({ jobs: [], pinQueue: [], bulkProgress: {} });
  useLocalPlaybackStore.setState({ entries: {} });
  useAuthStore.setState({
    activeServerId: 'srv-a',
    servers: [{ id: 'srv-a', name: 'A', url: 'https://a.test', username: 'u', password: 'p' }],
  });
  invokeMock.mockClear();
  onInvoke('download_track_local', args => ({
    path: `/media/library/${KEY}/${(args as { trackId: string }).trackId}.flac`,
    size: 456,
    layoutFingerprint: 'layout',
    originalBytesVerified: true,
  }));
  onInvoke('clear_offline_cancel', () => undefined);
  onInvoke('cancel_offline_downloads', () => undefined);
});

describe('re-running a large playlist pin (#1)', () => {
  it('downloads only the added songs and leaves the 5,500 tracks it already has untouched', { timeout: 120_000 }, async () => {
    const existing = seed(5500, () => PLAYLIST);
    const before = useLocalPlaybackStore.getState().entries;
    const added = Array.from({ length: 20 }, (_, i) => song(`new${i}`));

    await runPlaylistPin([...existing, ...added]);

    const downloads = invokeMock.mock.calls.filter(([command]) => command === 'download_track_local');
    expect(downloads).toHaveLength(20);
    const after = useLocalPlaybackStore.getState().entries;
    for (const { id } of existing) {
      const key = localPlaybackEntryKey(KEY, id);
      expect(after[key]).toBe(before[key]);
    }
    expect(isOfflinePinComplete(
      PLAYLIST.sourceId, 'srv-a', [...existing, ...added].map(s => s.id), PLAYLIST,
    )).toBe(true);
  });

  it('lets queued input run while it adds the pin to tracks another pin downloaded', { timeout: 120_000 }, async () => {
    const count = 1000;
    const songs = seed(count, i => ({ kind: 'album', sourceId: `album-${i}` }));
    let writes = 0;
    let writesWhenTapRan = -1;
    const off = useLocalPlaybackStore.subscribe((state, previous) => {
      if (state.entries === previous.entries) return;
      writes += 1;
      // The user's tap, queued as a task at the first write of the walk.
      if (writes === 1) setTimeout(() => { writesWhenTapRan = writes; }, 0);
    });

    await runPlaylistPin(songs);
    off();

    expect(invokeMock.mock.calls.some(([command]) => command === 'download_track_local')).toBe(false);
    expect(writes).toBe(count);
    expect(writesWhenTapRan).toBeGreaterThan(0);
    expect(writesWhenTapRan).toBeLessThan(count / 2);
    const sample = useLocalPlaybackStore.getState().getEntry('t7', KEY)!;
    expect(localPlaybackPinSources(sample)).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'album', sourceId: 'album-7' }),
      expect.objectContaining({ kind: 'playlist', sourceId: PLAYLIST.sourceId }),
    ]));
  });
});

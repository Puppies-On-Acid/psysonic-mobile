import { initAudioListeners } from '@/features/playback/store/initAudioListeners';
import '@/features/playback/store/playbackEngineBridgeRegister'; // installs the playback-engine bridge at boot
import { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { preloadMiniPlayer as preloadMiniPlayerWindow } from '@/lib/api/miniPlayer';
import { WindowVisibilityProvider } from '@/lib/hooks/useWindowVisibility';
import { DragDropProvider } from '@/lib/dnd/DragDropContext';
import PasteClipboardHandler from '@/features/share/components/PasteClipboardHandler';
import NewAlbumsExportModal from '@/features/album/components/NewAlbumsExportModal';
import { useNewAlbumsExportDialogStore } from '@/features/album/store/newAlbumsExportStore';
import { ZipDownloadOverlay } from '@/features/offline/ui';
import FpsOverlay from '@/app/FpsOverlay';
import { useAuthStore } from '../store/authStore';
import { useLibraryIndexStore } from '../store/libraryIndexStore';
import { useGlobalShortcutsStore } from '../store/globalShortcutsStore';
import { initHotCachePrefetch } from '../hotCachePrefetch';
import { initLocalPlaybackInvalidation } from '../localPlaybackInvalidation';
import { initFavoritesOfflineSync } from '@/features/offline/utils/favoritesOfflineSync';
import { initPinnedOfflineSync } from '@/features/offline/utils/pinnedOfflineSync';
import { initLibraryOfflinePins } from '@/features/offline/utils/libraryOfflinePin';
import {
  initResumeIncompleteOfflinePins,
  scheduleResumeIncompleteOfflinePins,
} from '@/features/offline/utils/resumeIncompleteOfflinePins';
import { runLegacyOfflineFileMigration } from '@/features/offline/utils/legacyOfflineFileMigration';
import { reconcileLibraryTierForServer } from '@/features/offline/utils/libraryTierReconcile';
import { initMiniPlayerBridgeOnMain } from '@/features/miniPlayer';
import { initResumePoints } from '@/features/resume/initResumePoints';
import { fetchAlbumTracks } from '@/features/playback/utils/playback/playAlbum';
import { resolvePlaylistTracks } from '@/features/playlist/utils/resolvePlaylistTracks';
import { usePlaylistStore } from '@/features/playlist/store/playlistStore';
import { canonicalQueueServerKey } from '@/lib/server/serverIndexKey';
import { runAdvancedModeMigration } from '@/app/migrations/advancedModeMigration';
import { bootstrapAllIndexedServers } from '@/lib/library/librarySession';
import { hydrateQueueFromIndex } from '@/features/playback/store/queueRestore';
import { reconcileStartupPlayQueues } from '@/features/playback/store/startupPlayQueueReconcile';
import { markStartupQueueSettled } from '@/features/playback/store/startupQueueSettled';
import { retryPendingQueueClears } from '@/features/playback/store/queueSync';
import { useLibraryAnalysisBackfill } from '@/lib/library/hooks/useLibraryAnalysisBackfill';
import { useCoverArtPrefetch } from '../cover/useCoverArtPrefetch';
import { useLibraryCoverBackfill } from '@/cover/useLibraryCoverBackfill';
import { useCoverRevalidateScheduler } from '../cover/useCoverRevalidateScheduler';
import { runCoverIdbUpgradeMigration } from '@/app/migrations/coverIdbUpgradeMigration';
import { useMigrationOrchestrator } from '@/app/hooks/useMigrationOrchestrator';
import { useHiddenSequence } from '@/app/hooks/useHiddenSequence';
import { IS_MOBILE_SHELL, IS_WINDOWS } from '@/lib/util/platform';
import { frontendDebugLog } from '@/lib/api/debugLog';
import { isDebugLoggingModeActive } from '@/lib/perf/debugLoggingMode';
import TauriEventBridge from './TauriEventBridge';
import AppShell from './AppShell';
import ErrorBoundary from '@/app/ErrorBoundary';
import BlockingMigrationGate from './BlockingMigrationGate';
import RequireAuth from './RequireAuth';
import { useMigrationStore } from '../store/migrationStore';
import BenchmarkRunner from './BenchmarkRunner';

const Login = lazy(() => import('@/features/auth/pages/Login'));

/** Wall-clock phase timing, not a claim that an async phase blocked the UI. */
async function timedStartupPhase<T>(phase: string, work: () => Promise<T>): Promise<T> {
  if (!IS_MOBILE_SHELL || !isDebugLoggingModeActive()) return work();
  const start = performance.now();
  frontendDebugLog('mobile-startup', JSON.stringify({ phase, event: 'begin', atMs: Math.round(start) }));
  try {
    return await work();
  } finally {
    frontendDebugLog('mobile-startup', JSON.stringify({
      phase, event: 'end', atMs: Math.round(performance.now()),
      elapsedMs: Math.round(performance.now() - start),
    }));
  }
}

/**
 * Main webview tree. Hosts the router, the application shell (sidebar /
 * player bar / queue panel / main scroll viewport), the Tauri event bridge,
 * and all background lifecycle hooks (audio listeners, hot-cache prefetch,
 * global shortcuts, mini-player bridge, easter egg, scrollbar auto-hide).
 */
export default function MainApp() {
  const exportPickerOpen = useNewAlbumsExportDialogStore(s => s.open);

  // Diagnostic-only, bounded to the first three minutes of this webview.
  // Count dispatched input without recording targets, coordinates or content.
  useEffect(() => {
    if (!IS_MOBILE_SHELL || !isDebugLoggingModeActive()) return;
    const started = performance.now();
    let last = started;
    let maxGapMs = 0;
    let pointerDown = 0;
    let pointerUp = 0;
    let clicks = 0;
    let maxDispatchDelayMs = 0;
    const recordInput = (event: Event) => {
      if (event.type === 'pointerdown') pointerDown++;
      else if (event.type === 'pointerup') pointerUp++;
      else clicks++;
      const delay = performance.now() - event.timeStamp;
      if (delay >= 0) maxDispatchDelayMs = Math.max(maxDispatchDelayMs, delay);
    };
    const events = ['pointerdown', 'pointerup', 'click'] as const;
    events.forEach(event => document.addEventListener(event, recordInput, true));
    const report = () => {
      frontendDebugLog('mobile-startup', JSON.stringify({
        event: 'input-sample', atMs: Math.round(performance.now()),
        visible: document.visibilityState === 'visible',
        maxTimerGapMs: Math.round(maxGapMs),
        pointerDown, pointerUp, clicks,
        maxDispatchDelayMs: Math.round(maxDispatchDelayMs),
      }));
      maxGapMs = pointerDown = pointerUp = clicks = maxDispatchDelayMs = 0;
    };
    const heartbeat = window.setInterval(() => {
      const now = performance.now();
      maxGapMs = Math.max(maxGapMs, now - last);
      last = now;
    }, 100);
    const reports = window.setInterval(report, 5000);
    const stop = () => {
      window.clearInterval(heartbeat);
      window.clearInterval(reports);
      events.forEach(event => document.removeEventListener(event, recordInput, true));
    };
    const deadline = window.setTimeout(stop, 180000);
    return () => {
      window.clearTimeout(deadline);
      stop();
    };
  }, []);

  // One-time bridge from the per-tab Advanced group (v1.46) to the global
  // Advanced Mode toggle. Idempotent — flagged in localStorage.
  useEffect(() => { runAdvancedModeMigration(); }, []);

  // Re-bind the library sync session whenever the active server changes
  // (covers app startup + server switch). The session is Rust
  // process-memory only while the per-server index toggle persists, so
  // without this the background scheduler + Sync now report
  // "no bound session" after a restart.
  const activeServerId = useAuthStore(s => s.activeServerId);
  const serverIdsKey = useAuthStore(s => s.servers.map(srv => srv.id).join(','));
  const masterEnabled = useLibraryIndexStore(s => s.masterEnabled);
  const migrationPhase = useMigrationStore(s => s.phase);
  const migrationReady = migrationPhase === 'completed';
  const startupQueueReconcileStartedRef = useRef(false);
  useMigrationOrchestrator();
  useHiddenSequence();
  useEffect(() => {
    if (!migrationReady) return;
    const shouldReconcileStartupQueue = !startupQueueReconcileStartedRef.current;
    if (shouldReconcileStartupQueue) startupQueueReconcileStartedRef.current = true;
    void (async () => {
      try {
        await timedStartupPhase('indexed-server-bootstrap', bootstrapAllIndexedServers);
        await timedStartupPhase('queue-hydrate', hydrateQueueFromIndex);
        if (shouldReconcileStartupQueue) {
          // Pending clear intents fence remote reads until acknowledged.
          void retryPendingQueueClears();
          await timedStartupPhase('queue-reconcile', reconcileStartupPlayQueues);
        }
      } finally {
        if (shouldReconcileStartupQueue) markStartupQueueSettled();
      }
    })();
  }, [activeServerId, serverIdsKey, masterEnabled, migrationReady]);

  useLibraryAnalysisBackfill(migrationReady);
  useCoverArtPrefetch(migrationReady);
  useLibraryCoverBackfill(migrationReady);
  useCoverRevalidateScheduler(migrationReady);

  useEffect(() => {
    if (!migrationReady) return;
    void runCoverIdbUpgradeMigration();
  }, [migrationReady]);

  // Push playback state to mini window + handle control events.
  useEffect(() => {
    return initMiniPlayerBridgeOnMain();
  }, []);

  // Optionally pre-create the mini player webview hidden so the first open
  // is instant. Windows already does this unconditionally in Rust .setup() as
  // a hang workaround — skip here to avoid double-building. The touch shell has
  // no second window (the Rust builder has no mobile path); the value can still
  // arrive there from a desktop backup.
  const preloadMiniPlayer = useAuthStore(s => s.preloadMiniPlayer);
  useEffect(() => {
    if (!migrationReady || IS_WINDOWS || IS_MOBILE_SHELL || !preloadMiniPlayer) return;
    preloadMiniPlayerWindow().catch(() => {});
  }, [preloadMiniPlayer, migrationReady]);

  useEffect(() => {
    if (!migrationReady) return undefined;
    return initAudioListeners();
  }, [migrationReady]);

  useEffect(() => {
    if (!migrationReady) return undefined;
    return initHotCachePrefetch();
  }, [migrationReady]);

  useEffect(() => {
    if (!migrationReady) return undefined;
    return initResumePoints({
      loadAlbumTracks: fetchAlbumTracks,
      loadPlaylistTracks: resolvePlaylistTracks,
      playlistName: (id, serverId) => {
        const serverKey = serverId ? canonicalQueueServerKey(serverId) : null;
        return usePlaylistStore.getState().playlists.find(playlist => (
          playlist.id === id
          && (!serverKey || !playlist.serverId || canonicalQueueServerKey(playlist.serverId) === serverKey)
        ))?.name;
      },
    });
  }, [migrationReady]);

  useEffect(() => {
    if (!migrationReady) return undefined;
    let disposed = false;
    const shouldContinue = () => !disposed;
    void (async () => {
      await timedStartupPhase('offline-legacy-migration', () => runLegacyOfflineFileMigration(undefined, shouldContinue));
      if (disposed) return;
      const servers = useAuthStore.getState().servers;
      for (const server of servers) {
        if (disposed) return;
        await timedStartupPhase('offline-library-reconcile', () => reconcileLibraryTierForServer(server.id, shouldContinue));
      }
      if (disposed) return;
      scheduleResumeIncompleteOfflinePins();
    })();
    const stopInvalidation = initLocalPlaybackInvalidation();
    const stopFavoritesSync = initFavoritesOfflineSync();
    const stopPinnedOfflineSync = initPinnedOfflineSync();
    // Whole-library downloads exist only in the touch shell.
    const stopLibraryPins = IS_MOBILE_SHELL ? initLibraryOfflinePins() : null;
    const stopOfflineResume = initResumeIncompleteOfflinePins();
    return () => {
      disposed = true;
      stopInvalidation();
      stopFavoritesSync();
      stopPinnedOfflineSync();
      stopLibraryPins?.();
      stopOfflineResume();
    };
  }, [migrationReady, serverIdsKey]);

  useEffect(() => {
    if (!migrationReady) return;
    useGlobalShortcutsStore.getState().registerAll();
  }, [migrationReady]);

  // ── Easter egg: Ctrl+Shift+Alt+N → export new albums image ──
  // Mobile: see MOBILE.md "Deliberate differences" — no image export on phones.
  useEffect(() => {
    if (IS_MOBILE_SHELL) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey || !e.shiftKey || !e.altKey || e.code !== 'KeyN') return;
      e.preventDefault();
      useNewAlbumsExportDialogStore.getState().openDialog();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const timers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();
    const onScroll = (e: Event) => {
      const el = e.target as HTMLElement;
      el.classList.add('is-scrolling');
      const existing = timers.get(el);
      if (existing !== undefined) clearTimeout(existing);
      timers.set(el, setTimeout(() => {
        el.classList.remove('is-scrolling');
        timers.delete(el);
      }, 800));
    };
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('scroll', onScroll, true);
      timers.forEach(t => clearTimeout(t));
    };
  }, []);

  return (
    <WindowVisibilityProvider>
      <BrowserRouter>
        <BlockingMigrationGate>
          <PasteClipboardHandler />
           <TauriEventBridge />
          <BenchmarkRunner />
          <Suspense fallback={null}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route
                path="/*"
                element={
                  <RequireAuth>
                    <ErrorBoundary>
                      <DragDropProvider>
                        <AppShell />
                      </DragDropProvider>
                    </ErrorBoundary>
                  </RequireAuth>
                }
              />
            </Routes>
          </Suspense>
          {exportPickerOpen && !IS_MOBILE_SHELL && <NewAlbumsExportModal onClose={useNewAlbumsExportDialogStore.getState().closeDialog} />}
          <ZipDownloadOverlay />
          <FpsOverlay />
        </BlockingMigrationGate>
      </BrowserRouter>
    </WindowVisibilityProvider>
  );
}

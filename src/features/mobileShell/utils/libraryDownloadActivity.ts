import {
  isPinHeldForWifi,
  useMeteredAllowanceStore,
  useOfflineJobStore,
  useOfflineLibraryPinStore,
} from '@/features/offline';
import { useMeteredNetworkStore } from '@/lib/network/meteredNetwork';

/** The queue empties for a moment between two albums; only a longer gap ends the work. */
const STOP_AFTER_IDLE_MS = 15_000;

type DownloadActivityScope = 'library' | 'all';

/** Only intentional offline pins that can transfer now keep the app awake. */
function transferablePins(scope: DownloadActivityScope) {
  return useOfflineJobStore.getState().pinQueue.filter(entry =>
    (scope === 'all' || entry.pinKind === 'library')
    && !isPinHeldForWifi({ albumId: entry.albumId, serverId: entry.serverId ?? '' }));
}

function downloadingLibraryNames(): string {
  return Object.values(useOfflineLibraryPinStore.getState().libraries)
    .filter(pin => !pin.pausedForSpace)
    .map(pin => pin.name)
    .join(', ');
}

/**
 * Reports transferable offline pins. The default preserves iOS's whole-library-only
 * screen-on policy; Android opts into all intentional offline downloads. Reports true
 * when work starts or the notification text changes, and false after an idle gap.
 * Returns cleanup, which reports false if the work was still running.
 */
export function watchLibraryDownloadActivity(
  onChange: (active: boolean, names: string) => void,
  scope: DownloadActivityScope = 'library',
): () => void {
  let active = false;
  let names = '';
  let stopTimer: ReturnType<typeof setTimeout> | null = null;

  const update = () => {
    const pins = transferablePins(scope);
    if (pins.length > 0) {
      // Keep notification text bounded even for a very large discography queue.
      const nextNames = scope === 'library' ? downloadingLibraryNames() : [...new Set([
        ...(pins.some(pin => pin.pinKind === 'library') ? [downloadingLibraryNames()] : []),
        ...pins.filter(pin => pin.pinKind !== 'library').slice(0, 3).map(pin => pin.albumName),
      ].filter(Boolean))].join(', ');
      if (stopTimer) {
        clearTimeout(stopTimer);
        stopTimer = null;
      }
      if (!active || nextNames !== names) {
        active = true;
        names = nextNames;
        onChange(true, names);
      }
      return;
    }
    if (!active || stopTimer) return;
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (transferablePins(scope).length > 0) return;
      active = false;
      onChange(false, names);
    }, STOP_AFTER_IDLE_MS);
  };

  // Per-track progress updates do not change the pin queue. Avoid re-scanning it
  // for every completed track of a multi-thousand-song download.
  const offQueue = useOfflineJobStore.subscribe((state, previous) => {
    if (state.pinQueue !== previous.pinQueue) update();
  });
  const offPins = useOfflineLibraryPinStore.subscribe(update);
  const offNetwork = useMeteredNetworkStore.subscribe(update);
  const offAllowance = useMeteredAllowanceStore.subscribe(update);
  update();
  return () => {
    offQueue();
    offPins();
    offNetwork();
    offAllowance();
    if (stopTimer) clearTimeout(stopTimer);
    if (active) {
      active = false;
      onChange(false, names);
    }
  };
}

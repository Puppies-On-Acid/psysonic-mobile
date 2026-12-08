import { createJSONStorage, type PersistStorage, type StateStorage } from 'zustand/middleware';
import { navidromeCanonicalBootstrapIsActive } from '@/lib/server/navidromeCanonicalCheckpointStatus';
import { largeAwareStorage } from '@/lib/util/largeStorage';
import { createDeferredPersistStorage } from '@/lib/util/deferredPersistStorage';
import { IS_MOBILE_SHELL } from '@/lib/util/platform';

/**
 * `localStorage` wrapped so a failed write never throws.
 *
 * zustand's persist middleware calls the storage from *inside* `set()`. When a
 * persisted slice grows past the origin quota (~5 MB) — e.g. a multi-thousand
 * track queue — `localStorage.setItem` throws `QuotaExceededError`, and because
 * that throw happens inside `set()` it aborts the calling action. That is how a
 * full quota previously killed `playTrack` before it ever reached `audio_play`
 * (no audio output at all on huge queues).
 *
 * Persistence is best-effort: a dropped write just means the in-memory store
 * keeps working and the slice isn't saved this time. This is the same try/catch
 * shape already used ad-hoc for direct `localStorage.setItem` calls elsewhere
 * (e.g. mini-player geometry); this is its shared home for persist stores.
 */
// Warn once per key per quota-exceeded streak — a 50k+ queue persists on every
// mutation, so an unthrottled warning floods the console. Re-armed when a write
// to that key next succeeds (queue shrank back under the quota).
const quotaWarned = new Set<string>();

function writeSafeStorageValue(name: string, value: string): boolean {
  try {
    largeAwareStorage.setItem(name, value);
    quotaWarned.delete(name);
    return true;
  } catch (e) {
    if (import.meta.env.DEV && !quotaWarned.has(name)) {
      quotaWarned.add(name);
      console.warn(
        `[psysonic] persist write skipped for "${name}" (storage quota?) — further skips silenced until it fits`,
        e,
      );
    }
    return false;
  }
}

// `largeAwareStorage` is plain localStorage except for the download index,
// which lives in IndexedDB once `preloadLargeStorage()` has run (see there).
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return largeAwareStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => { writeSafeStorageValue(name, value); },
  removeItem: (name) => {
    try {
      largeAwareStorage.removeItem(name);
    } catch {
      /* best-effort */
    }
  },
};

/**
 * Drop-in replacement for `createJSONStorage(() => localStorage)` whose writes
 * never throw. Use for any persist store whose slice can grow unbounded.
 */
export const createSafeJSONStorage = <S>() => createJSONStorage<S>(() => safeLocalStorage);

/**
 * Wraps a persist storage so `setItem` is a no-op until the store finishes its
 * first hydration. Zustand v5 persists on every `setState`; without this gate,
 * startup side effects (e.g. `runInitialAudioSync`) can overwrite the saved
 * blob with in-memory defaults before async rehydration merges localStorage.
 */
export function createHydrationGatedStorage<S>(
  base: PersistStorage<S> | undefined,
  isWriteAllowed: () => boolean,
): PersistStorage<S> | undefined {
  if (!base) return undefined;
  return {
    getItem: base.getItem.bind(base),
    removeItem: (name) => {
      if (!isWriteAllowed()) return;
      return base.removeItem(name);
    },
    setItem: (name, value) => {
      if (!isWriteAllowed()) return;
      return base.setItem(name, value);
    },
  };
}

/** Persist storage that cannot rewrite identity-bearing state during canonical-ID migration. */
export const createNavidromeCanonicalMigrationAwareJSONStorage = <S>() => (
  createHydrationGatedStorage(
    createJSONStorage<S>(() => safeLocalStorage),
    () => !navidromeCanonicalBootstrapIsActive(),
  )
);

/**
 * {@link createNavidromeCanonicalMigrationAwareJSONStorage} for the offline
 * stores that grow with every download. The touch shell writes them at most
 * every two seconds (see `createDeferredPersistStorage`); the desktop keeps
 * writing on every change.
 */
export const createOfflineIndexPersistStorage = <S>() => (
  IS_MOBILE_SHELL
    ? createDeferredPersistStorage(createNavidromeCanonicalMigrationAwareJSONStorage<S>())
    : createNavidromeCanonicalMigrationAwareJSONStorage<S>()
);

/** For a shallow, immutable persisted slice: skip JSON serialization entirely
 * when only nonpersisted fields changed. Actual queue mutations are still
 * written synchronously; failures are never cached as successful writes.
 * Read/clear/blocked-write paths invalidate the comparison baseline. */
export function createDedupedSafeJSONStorage<S extends object>(
  isWriteAllowed: () => boolean,
): PersistStorage<S> {
  type Value = Parameters<PersistStorage<S>['setItem']>[1];
  const lastWritten = new Map<string, Value>();
  const base = createSafeJSONStorage<S>()!;
  const shallowEqual = (a: S, b: S): boolean => {
    const left = a as Record<string, unknown>;
    const right = b as Record<string, unknown>;
    const keys = Object.keys(left);
    return keys.length === Object.keys(right).length
      && keys.every(key => Object.prototype.hasOwnProperty.call(right, key)
        && Object.is(left[key], right[key]));
  };
  return {
    getItem(name) {
      lastWritten.delete(name);
      return base.getItem(name);
    },
    setItem(name, value) {
      if (!isWriteAllowed()) {
        lastWritten.delete(name);
        return;
      }
      const previous = lastWritten.get(name);
      if (previous && previous.version === value.version && shallowEqual(previous.state, value.state)) return;
      if (writeSafeStorageValue(name, JSON.stringify(value))) lastWritten.set(name, value);
      else lastWritten.delete(name);
    },
    removeItem(name) {
      lastWritten.delete(name);
      if (isWriteAllowed()) return base.removeItem(name);
    },
  };
}

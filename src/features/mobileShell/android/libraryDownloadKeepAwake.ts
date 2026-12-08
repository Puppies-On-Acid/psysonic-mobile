/**
 * ⚠️ Android territory. While an intentional offline download runs, the native side keeps the web
 * view running and the app in the foreground (`PsysonicMedia.setBackgroundWork`,
 * `PsysonicDownloadService.kt`), as it does while music plays. Without that the download
 * ran at half speed with the screen off (S22, 25.10.).
 */
import i18n from '@/lib/i18n';
import { androidSetBackgroundWork } from '@/lib/api/androidMediaHost';
import { watchLibraryDownloadActivity } from '@/features/mobileShell/utils/libraryDownloadActivity';

/** Returns the cleanup. */
export function keepAwakeForLibraryDownloads(): () => void {
  return watchLibraryDownloadActivity((active, names) => {
    androidSetBackgroundWork(active, i18n.t('connection.download'), names);
  }, 'all');
}

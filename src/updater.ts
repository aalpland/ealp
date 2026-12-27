import { Platform } from 'react-native';

export const APK_DOWNLOAD_URL =
  'https://raw.githubusercontent.com/aalpland/ealp/main/public/EAlp.apk';

export type UpdateStage = 'idle' | 'downloading' | 'installing' | 'error';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;

export async function downloadAndInstallAndroidApk(
  onStage?: (stage: UpdateStage, detail?: string) => void
): Promise<boolean> {
  if (Platform.OS !== 'android') return false;

  try {
    onStage?.('downloading');
    const { File, Paths } = await import('expo-file-system');
    const IntentLauncher = await import('expo-intent-launcher');

    const targetFile = new File(Paths.cache, 'EAlp-update.apk');
    const downloaded = await File.downloadFileAsync(APK_DOWNLOAD_URL, targetFile, {
      idempotent: true,
    });

    onStage?.('installing');
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: downloaded.contentUri,
      type: 'application/vnd.android.package-archive',
      flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
    });
    return true;
  } catch (err: any) {
    onStage?.('error', err?.message || 'Güncelleme indirilemedi veya kurulum başlatılamadı.');
    return false;
  }
}

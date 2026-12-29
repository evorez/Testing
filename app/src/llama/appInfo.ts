import { NativeModules, Platform } from 'react-native';

/** Source metadata kept in sync with android/app/build.gradle. */
export const APP_VERSION = '0.6.0';
export const APP_VERSION_CODE = 600;
export const APP_PACKAGE = 'in.evorez.ai';

export type AppInfo = {
  versionName: string;
  versionCode: number;
  packageName: string;
  source: 'device' | 'source';
};

/** Read the installed package's actual identity when the native module is available. */
export async function getAppInfo(): Promise<AppInfo> {
  const fallback: AppInfo = {
    versionName: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    packageName: APP_PACKAGE,
    source: 'source',
  };
  if (Platform.OS !== 'android') return fallback;
  const native = NativeModules.DeviceMemory as
    | { getAppInfo?: () => Promise<{ versionName?: string; versionCode?: number }> }
    | undefined;
  if (typeof native?.getAppInfo !== 'function') return fallback;
  try {
    const info = await native.getAppInfo();
    if (!info?.versionName || !Number.isFinite(info.versionCode)) return fallback;
    return {
      versionName: info.versionName,
      versionCode: Number(info.versionCode),
      packageName: APP_PACKAGE,
      source: 'device',
    };
  } catch {
    return fallback;
  }
}

import { isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules } from 'react-native';

/**
 * Returns true when running inside the stock Expo Go host binary, which does not
 * include app-specific config-plugin Android manifest entries such as expo-audio's
 * AudioControlsService for background/lock-screen playback.
 */
export function isExpoGoClient(): boolean {
  try {
    if (isRunningInExpoGo()) {
      return true;
    }
  } catch {
    // Ignore when native ExpoGo bridge is unavailable (e.g. unit tests)
  }

  const ownership = String(Constants.appOwnership ?? '');
  if (ownership === 'expo' || ownership === 'guest') {
    return true;
  }

  return (
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient &&
    !NativeModules.EXDevLauncher
  );
}

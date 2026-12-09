import { isRunningInExpoGo } from 'expo';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { NativeModules } from 'react-native';
export function isExpoGoClient(): boolean {
  try {
    if (isRunningInExpoGo()) {
      return true;
    }
  } catch {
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

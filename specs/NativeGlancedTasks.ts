import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  getTasksJson(): Promise<string>;
  setTasksJson(json: string): Promise<boolean>;
}

/** Returns null when the native module is not registered (e.g. iOS stub). */
export function getNativeGlancedTasks(): Spec | null {
  return TurboModuleRegistry.get<Spec>('NativeGlancedTasks');
}

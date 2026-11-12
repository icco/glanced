import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  execute(sql: string, paramsJson: string): Promise<string>;
  begin(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  refreshWidgets(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('NativeGlanced');

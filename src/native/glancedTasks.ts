import {NativeModules, Platform} from 'react-native';

export type Task = {
  id: string;
  title: string;
};

type GlancedTasksNative = {
  getTasksJson(): Promise<string>;
  setTasksJson(json: string): Promise<boolean>;
};

const native =
  Platform.OS === 'android'
    ? (NativeModules.GlancedTasks as GlancedTasksNative | undefined)
    : undefined;

/** In-memory fallback so iOS previews do not crash (Android uses native storage). */
const iosFallback: Task[] = [];

export async function loadTasks(): Promise<Task[]> {
  if (!native) {
    return [...iosFallback];
  }
  const json = await native.getTasksJson();
  const arr = JSON.parse(json) as Task[];
  if (!Array.isArray(arr)) {
    return [];
  }
  return arr.filter(
    t => t && typeof t.id === 'string' && typeof t.title === 'string',
  );
}

export async function saveTasks(tasks: Task[]): Promise<void> {
  if (!native) {
    iosFallback.length = 0;
    iosFallback.push(...tasks);
    return;
  }
  await native.setTasksJson(JSON.stringify(tasks));
}

export function newTaskId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

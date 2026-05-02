import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {loadTasks, newTaskId, saveTasks, type Task} from '../native/glancedTasks';

export function TasksScreen() {
  const insets = useSafeAreaInsets();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const next = await loadTasks();
      setTasks(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const persist = useCallback(async (next: Task[]) => {
    setTasks(next);
    await saveTasks(next);
  }, []);

  const addTask = useCallback(async () => {
    const title = draft.trim();
    if (!title) {
      return;
    }
    const next: Task[] = [...tasks, {id: newTaskId(), title}];
    setDraft('');
    await persist(next);
  }, [draft, persist, tasks]);

  const removeTask = useCallback(
    async (id: string) => {
      await persist(tasks.filter(t => t.id !== id));
    },
    [persist, tasks],
  );

  const move = useCallback(
    async (index: number, dir: -1 | 1) => {
      const j = index + dir;
      if (j < 0 || j >= tasks.length) {
        return;
      }
      const next = [...tasks];
      const tmp = next[index];
      next[index] = next[j];
      next[j] = tmp;
      await persist(next);
    },
    [persist, tasks],
  );

  if (loading) {
    return (
      <View style={[styles.center, {paddingTop: insets.top}]}>
        <ActivityIndicator size="large" color="#94a3b8" />
      </View>
    );
  }

  return (
    <View style={[styles.root, {paddingTop: insets.top + 8}]}>
      <Text style={styles.heading}>Glanced</Text>
      <Text style={styles.sub}>
        Top task appears on your home screen widget. Tap the widget to complete
        it.
      </Text>
      {error ? <Text style={styles.err}>{error}</Text> : null}

      <FlatList
        data={tasks}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>No tasks yet. Add one below.</Text>
        }
        renderItem={({item, index}) => (
          <View style={[styles.row, index === 0 && styles.rowTop]}>
            <View style={styles.rowMain}>
              {index === 0 ? (
                <Text style={styles.badge}>Widget</Text>
              ) : null}
              <Text style={styles.title}>{item.title}</Text>
            </View>
            <View style={styles.rowActions}>
              <Pressable
                onPress={() => move(index, -1)}
                disabled={index === 0}
                style={({pressed}) => [
                  styles.iconBtn,
                  index === 0 && styles.iconBtnDisabled,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.iconBtnText}>↑</Text>
              </Pressable>
              <Pressable
                onPress={() => move(index, 1)}
                disabled={index === tasks.length - 1}
                style={({pressed}) => [
                  styles.iconBtn,
                  index === tasks.length - 1 && styles.iconBtnDisabled,
                  pressed && styles.pressed,
                ]}>
                <Text style={styles.iconBtnText}>↓</Text>
              </Pressable>
              <Pressable
                onPress={() => removeTask(item.id).catch(() => {})}
                style={({pressed}) => [styles.delBtn, pressed && styles.pressed]}>
                <Text style={styles.delBtnText}>Remove</Text>
              </Pressable>
            </View>
          </View>
        )}
      />

      <View style={[styles.addRow, {paddingBottom: Math.max(insets.bottom, 12) + 8}]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder="New task…"
          placeholderTextColor="#64748b"
          style={styles.input}
          onSubmitEditing={() => addTask().catch(() => {})}
        />
        <Pressable
          onPress={() => addTask().catch(() => {})}
          style={({pressed}) => [styles.addBtn, pressed && styles.pressed]}>
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#0f172a', paddingHorizontal: 16},
  center: {flex: 1, justifyContent: 'center', alignItems: 'center'},
  heading: {
    fontSize: 28,
    fontWeight: '700',
    color: '#f1f5f9',
    letterSpacing: -0.5,
  },
  sub: {
    marginTop: 6,
    fontSize: 14,
    color: '#94a3b8',
    lineHeight: 20,
    marginBottom: 16,
  },
  err: {color: '#f87171', marginBottom: 8},
  list: {paddingBottom: 16},
  empty: {color: '#64748b', fontSize: 15, marginTop: 24},
  row: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  rowTop: {borderWidth: 1, borderColor: '#38bdf8'},
  rowMain: {flex: 1},
  badge: {
    alignSelf: 'flex-start',
    fontSize: 11,
    fontWeight: '600',
    color: '#38bdf8',
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  title: {fontSize: 16, color: '#e2e8f0', lineHeight: 22},
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  iconBtn: {
    marginRight: 8,
    minWidth: 40,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnDisabled: {opacity: 0.35},
  iconBtnText: {color: '#e2e8f0', fontSize: 16},
  delBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#450a0a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  delBtnText: {color: '#fecaca', fontSize: 14, fontWeight: '600'},
  pressed: {opacity: 0.85},
  addRow: {flexDirection: 'row', alignItems: 'center', marginTop: 8},
  input: {
    flex: 1,
    marginRight: 10,
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    backgroundColor: '#1e293b',
    color: '#f1f5f9',
    fontSize: 16,
  },
  addBtn: {
    height: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#0ea5e9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {color: '#fff', fontWeight: '700', fontSize: 16},
});

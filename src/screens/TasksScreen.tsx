import React, {useCallback, useEffect, useState} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {newTaskId} from '../native/glancedTasks';
import {useTasks} from '../hooks/useTasks';

export function TasksScreen() {
  const insets = useSafeAreaInsets();
  const {tasks, loading, saving, ready, error, refresh, updateTasks} = useTasks();
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const busy = loading || saving || !ready;
  const actionsDisabled = busy || editingId !== null;

  useEffect(() => {
    if (ready && editingId && !tasks.some(task => task.id === editingId)) {
      setEditingId(null);
      setEditTitle('');
    }
  }, [editingId, ready, tasks]);

  const addTask = useCallback(async () => {
    const title = draft.trim();
    if (!title || actionsDisabled) {
      return;
    }
    const saved = await updateTasks(previous => [
      ...previous,
      {id: newTaskId(), title},
    ]);
    if (saved) {
      setDraft('');
    }
  }, [actionsDisabled, draft, updateTasks]);

  const saveEdit = useCallback(async () => {
    const title = editTitle.trim();
    if (!title || !editingId || busy) {
      return;
    }
    const saved = await updateTasks(previous =>
      previous.map(task => (task.id === editingId ? {...task, title} : task)),
    );
    if (saved) {
      setEditingId(null);
      setEditTitle('');
    }
  }, [busy, editingId, editTitle, updateTasks]);

  const removeTask = useCallback(
    async (id: string) => {
      await updateTasks(previous => previous.filter(t => t.id !== id));
    },
    [updateTasks],
  );

  const move = useCallback(
    async (id: string, dir: -1 | 1) => {
      await updateTasks(previous => {
        const index = previous.findIndex(task => task.id === id);
        const j = index + dir;
        if (index < 0 || j < 0 || j >= previous.length) {
          return previous;
        }
        const next = [...previous];
        [next[index], next[j]] = [next[j], next[index]];
        return next;
      });
    },
    [updateTasks],
  );

  if (loading && tasks.length === 0) {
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
      {error ? (
        <Text accessibilityRole="alert" style={styles.err}>
          {error}
        </Text>
      ) : null}
      {!ready && !loading ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading tasks"
          onPress={refresh}
          style={styles.retryBtn}>
          <Text style={styles.iconBtnText}>Retry loading tasks</Text>
        </Pressable>
      ) : null}
      {saving ? <Text style={styles.sub}>Saving…</Text> : null}

      <FlatList
        data={tasks}
        keyboardShouldPersistTaps="handled"
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          ready ? (
            <Text style={styles.empty}>No tasks yet. Add one below.</Text>
          ) : null
        }
        renderItem={({item, index}) => (
          <View style={[styles.row, index === 0 && styles.rowTop]}>
            <View style={styles.rowMain}>
              {index === 0 ? <Text style={styles.badge}>Widget</Text> : null}
              {editingId === item.id ? (
                <TextInput
                  accessibilityLabel="Task title"
                  autoFocus
                  editable={!busy}
                  value={editTitle}
                  onChangeText={setEditTitle}
                  onSubmitEditing={saveEdit}
                  returnKeyType="done"
                  style={styles.editInput}
                />
              ) : (
                <Text style={styles.title}>{item.title}</Text>
              )}
            </View>
            {editingId === item.id ? (
              <View style={styles.rowActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Save task"
                  disabled={busy || !editTitle.trim()}
                  onPress={saveEdit}
                  style={[
                    styles.editBtn,
                    (busy || !editTitle.trim()) && styles.iconBtnDisabled,
                  ]}>
                  <Text style={styles.iconBtnText}>Save</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel editing"
                  disabled={busy}
                  onPress={() => {
                    setEditingId(null);
                    setEditTitle('');
                  }}
                  style={[styles.editBtn, busy && styles.iconBtnDisabled]}>
                  <Text style={styles.iconBtnText}>Cancel</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.rowActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} up`}
                  onPress={() => move(item.id, -1)}
                  disabled={actionsDisabled || index === 0}
                  style={({pressed}) => [
                    styles.iconBtn,
                    (actionsDisabled || index === 0) && styles.iconBtnDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.iconBtnText}>↑</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Move ${item.title} down`}
                  onPress={() => move(item.id, 1)}
                  disabled={actionsDisabled || index === tasks.length - 1}
                  style={({pressed}) => [
                    styles.iconBtn,
                    (actionsDisabled || index === tasks.length - 1) &&
                      styles.iconBtnDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.iconBtnText}>↓</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.title}`}
                  disabled={actionsDisabled}
                  onPress={() => {
                    setEditingId(item.id);
                    setEditTitle(item.title);
                  }}
                  style={({pressed}) => [
                    styles.editBtn,
                    actionsDisabled && styles.iconBtnDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.iconBtnText}>Edit</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${item.title}`}
                  disabled={actionsDisabled}
                  onPress={() => removeTask(item.id)}
                  style={({pressed}) => [
                    styles.delBtn,
                    actionsDisabled && styles.iconBtnDisabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.delBtnText}>Remove</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}
      />

      <View
        style={[styles.addRow, {paddingBottom: Math.max(insets.bottom, 12) + 8}]}>
        <TextInput
          accessibilityLabel="New task"
          editable={!actionsDisabled}
          value={draft}
          onChangeText={setDraft}
          placeholder="New task…"
          placeholderTextColor="#64748b"
          style={styles.input}
          onSubmitEditing={addTask}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add task"
          disabled={actionsDisabled || !draft.trim()}
          onPress={addTask}
          style={({pressed}) => [
            styles.addBtn,
            (actionsDisabled || !draft.trim()) && styles.iconBtnDisabled,
            pressed && styles.pressed,
          ]}>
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
  retryBtn: {
    padding: 12,
    marginBottom: 8,
    backgroundColor: '#334155',
    borderRadius: 8,
  },
  editInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#38bdf8',
    borderRadius: 8,
    paddingHorizontal: 10,
    color: '#e2e8f0',
    fontSize: 16,
  },
  editBtn: {
    paddingHorizontal: 12,
    minHeight: 40,
    marginRight: 8,
    borderRadius: 8,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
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

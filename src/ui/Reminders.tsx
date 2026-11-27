import React, { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useDb } from '../app/DbContext';
import { uuidv7 } from '../cards/uuid';
import { formatTime, timeOfDay } from '../reminders/model';
import type { Reminder } from '../reminders/model';
import { changeReminders, hasPermission } from '../reminders/notify';
import { loadReminders, saveReminders } from '../reminders/store';
import type { Palette } from './theme';
import { useStyles, useTheme } from './theme';

function pickTime(
  hour: number,
  minute: number,
  onPick: (hour: number, minute: number) => void,
) {
  DateTimePickerAndroid.open({
    mode: 'time',
    value: timeOfDay(hour, minute),
    onValueChange: (_event, date) => onPick(date.getHours(), date.getMinutes()),
  });
}

export function Reminders() {
  const styles = useStyles(makeStyles);
  const c = useTheme();
  const db = useDb();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [label, setLabel] = useState('');
  const [time, setTime] = useState({ hour: 9, minute: 0 });
  const [granted, setGranted] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fail = (e: unknown) =>
    setError(e instanceof Error ? e.message : String(e));

  useEffect(() => {
    loadReminders(db)
      .then(async loaded => {
        setReminders(loaded);
        setGranted(await hasPermission());
      })
      .catch(fail);
  }, [db]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        hasPermission().then(setGranted).catch(fail);
      }
    });
    return () => sub.remove();
  }, []);

  const store = useMemo(
    () => ({
      load: () => loadReminders(db),
      save: (next: Reminder[]) => saveReminders(db, next),
    }),
    [db],
  );

  const apply = async (
    change: (list: Reminder[]) => Reminder[],
    needsPermission: boolean,
  ) => {
    setError(null);
    try {
      const done = await changeReminders(store, change, needsPermission);
      setReminders(done.reminders);
      if (done.granted !== undefined) {
        setGranted(done.granted);
      }
    } catch (e) {
      fail(e);
      loadReminders(db).then(setReminders).catch(fail);
    }
  };

  const update = (id: string, patch: Partial<Reminder>) =>
    apply(
      list => list.map(r => (r.id === id ? { ...r, ...patch } : r)),
      patch.enabled === true,
    );

  const add = async () => {
    const text = label.trim();
    if (!text) {
      return;
    }
    setLabel('');
    const added = { id: uuidv7(), label: text, ...time, enabled: true };
    await apply(list => [...list, added], true);
  };

  return (
    <View style={styles.body}>
      {reminders.map(r => (
        <View key={r.id} testID={`reminder-${r.id}`} style={styles.row}>
          <Pressable
            testID={`reminder-time-${r.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Change time, ${formatTime(r.hour, r.minute)}`}
            style={styles.time}
            onPress={() =>
              pickTime(
                r.hour,
                r.minute,
                (hour, minute) => void update(r.id, { hour, minute }),
              )
            }
          >
            <Text style={styles.timeText}>{formatTime(r.hour, r.minute)}</Text>
          </Pressable>
          <Text style={styles.name}>{r.label}</Text>
          <Switch
            testID={`reminder-enabled-${r.id}`}
            accessibilityLabel={`${r.label} on`}
            value={r.enabled}
            onValueChange={enabled => void update(r.id, { enabled })}
            trackColor={{ false: c.divider, true: c.muted }}
            thumbColor={c.ink}
          />
          <Pressable
            testID={`reminder-delete-${r.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${r.label}`}
            hitSlop={8}
            onPress={() =>
              void apply(list => list.filter(x => x.id !== r.id), false)
            }
          >
            <Text style={styles.remove}>✕</Text>
          </Pressable>
        </View>
      ))}
      <View style={styles.row}>
        <Pressable
          testID="reminder-new-time"
          accessibilityRole="button"
          accessibilityLabel={`Reminder time, ${formatTime(time.hour, time.minute)}`}
          style={styles.time}
          onPress={() =>
            pickTime(time.hour, time.minute, (hour, minute) =>
              setTime({ hour, minute }),
            )
          }
        >
          <Text style={styles.timeText}>
            {formatTime(time.hour, time.minute)}
          </Text>
        </Pressable>
        <TextInput
          testID="reminder-new-label"
          style={styles.input}
          value={label}
          onChangeText={setLabel}
          placeholder="Remind me to..."
          placeholderTextColor={c.muted}
          onSubmitEditing={() => void add()}
          returnKeyType="done"
        />
        <Pressable
          testID="reminder-add"
          accessibilityRole="button"
          style={styles.add}
          onPress={() => void add()}
        >
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>
      {!granted && reminders.some(r => r.enabled) ? (
        <Pressable
          testID="reminder-open-settings"
          accessibilityRole="link"
          onPress={() => {
            Linking.openSettings().catch(fail);
          }}
        >
          <Text style={styles.notice}>
            Notifications are off for Glanced. Tap to open system settings.
          </Text>
        </Pressable>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    body: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    time: {
      backgroundColor: c.today,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      minWidth: 92,
      alignItems: 'center',
    },
    timeText: { fontSize: 16, color: c.ink, fontVariant: ['tabular-nums'] },
    name: { flex: 1, fontSize: 16, color: c.ink },
    remove: { fontSize: 16, color: c.muted, paddingHorizontal: 4 },
    input: {
      flex: 1,
      backgroundColor: c.today,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 16,
      color: c.ink,
    },
    add: {
      backgroundColor: c.ink,
      borderRadius: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    addText: { color: c.today, fontSize: 16, fontWeight: '600' },
    notice: { color: c.ink, fontSize: 15, textDecorationLine: 'underline' },
    error: { color: c.error },
  });

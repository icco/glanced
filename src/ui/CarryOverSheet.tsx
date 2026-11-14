import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Line } from '../cards/model';
import type { Palette } from './theme';
import { useStyles } from './theme';

export function CarryOverSheet({
  lines,
  onConfirm,
  onDismiss,
}: {
  lines: Line[];
  onConfirm: (ids: string[]) => void;
  onDismiss: () => void;
}) {
  const styles = useStyles(makeStyles);
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(lines.map(l => l.id)),
  );
  const toggle = (id: string) =>
    setPicked(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  return (
    <Modal transparent animationType="slide" visible onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="carryover-sheet">
          <Text style={styles.title}>Carry over from yesterday?</Text>
          {lines.map(l => (
            <Pressable
              key={l.id}
              testID={`carryover-${l.id}`}
              style={styles.item}
              onPress={() => toggle(l.id)}
            >
              <Text style={styles.check}>{picked.has(l.id) ? '☑' : '☐'}</Text>
              <Text style={styles.label} numberOfLines={1}>
                {l.text}
              </Text>
            </Pressable>
          ))}
          <View style={styles.actions}>
            <Pressable
              testID="carryover-dismiss"
              onPress={onDismiss}
              style={styles.button}
            >
              <Text style={styles.secondary}>Not now</Text>
            </Pressable>
            <Pressable
              testID="carryover-confirm"
              onPress={() =>
                onConfirm(lines.filter(l => picked.has(l.id)).map(l => l.id))
              }
              style={styles.button}
            >
              <Text style={styles.primary}>Carry over</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.35)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: c.today,
      padding: 16,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
    },
    title: { fontSize: 18, color: c.ink, marginBottom: 12 },
    item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    check: { fontSize: 18, width: 32, color: c.ink },
    label: { flex: 1, fontSize: 16, color: c.ink },
    actions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: 16,
      marginTop: 12,
    },
    button: { paddingVertical: 8, paddingHorizontal: 4 },
    primary: { fontSize: 16, fontWeight: '600', color: c.ink },
    secondary: { fontSize: 16, color: c.muted },
  });

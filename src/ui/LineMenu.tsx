import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { cardId } from '../cards/model';
import type { Kind, Line } from '../cards/model';
import type { Palette } from './theme';
import { useStyles } from './theme';

export type MenuAction =
  { type: 'delegated' } | { type: 'delete' } | { type: 'move'; kind: Kind };

export const kindLabels: Record<Kind, string> = {
  today: 'Today',
  next: 'Next',
  someday: 'Someday',
};

export function LineMenu({
  line,
  currentCardId,
  today,
  onAction,
  onClose,
}: {
  line: Line | null;
  currentCardId: string;
  today: string;
  onAction: (line: Line, action: MenuAction) => void;
  onClose: () => void;
}) {
  const styles = useStyles(makeStyles);
  if (!line) {
    return null;
  }
  const item = (testID: string, label: string, action: MenuAction) => (
    <Pressable
      key={testID}
      testID={testID}
      style={styles.item}
      onPress={() => {
        onClose();
        onAction(line, action);
      }}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
  const targets = (['today', 'next', 'someday'] as Kind[]).filter(
    k => cardId(k, today) !== currentCardId,
  );
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={styles.sheet} testID="line-menu">
          <Text style={styles.title} numberOfLines={1}>
            {line.text}
          </Text>
          {item('menu-delegated', 'Mark delegated', { type: 'delegated' })}
          {targets.map(k =>
            item(`menu-move-${k}`, `Move to ${kindLabels[k]}`, {
              type: 'move',
              kind: k,
            }),
          )}
          {item('menu-delete', 'Delete', { type: 'delete' })}
          <Pressable testID="menu-cancel" style={styles.item} onPress={onClose}>
            <Text style={[styles.label, styles.cancel]}>Cancel</Text>
          </Pressable>
        </View>
      </Pressable>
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
    title: { fontSize: 14, color: c.muted, marginBottom: 8 },
    item: { paddingVertical: 12 },
    label: { fontSize: 16, color: c.ink },
    cancel: { color: c.muted },
  });

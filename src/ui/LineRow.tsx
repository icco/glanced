import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { Kind, Line, Neighbors } from '../cards/model';
import { SignalDot } from './SignalDot';
import { SwipeToMove } from './SwipeToMove';
import type { Palette } from './theme';
import { useStyles } from './theme';

interface Props {
  number: number;
  line?: Line;
  highlighted?: boolean;
  color: string;
  targets: Neighbors;
  onMove: (line: Line, kind: Kind) => Promise<void>;
  onCycle?: (line: Line) => void;
  onMenu?: (line: Line) => void;
  onSave: (text: string, line?: Line) => Promise<void>;
}

export function LineRow({
  number,
  line,
  highlighted,
  color,
  targets,
  onMove,
  onCycle,
  onMenu,
  onSave,
}: Props) {
  const styles = useStyles(makeStyles);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const saved = useRef(false);
  const [saving, setSaving] = useState(false);

  const start = () => {
    saved.current = false;
    setDraft(line?.text ?? '');
    setEditing(true);
  };
  const finish = async () => {
    if (saved.current) {
      return;
    }
    saved.current = true;
    if (draft === (line?.text ?? '')) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onSave(draft.trim(), line);
      setEditing(false);
    } catch {
      saved.current = false;
    } finally {
      setSaving(false);
    }
  };
  const muted = line?.signal === 'done' || line?.signal === 'migrated';

  const row = (
    <View style={[styles.row, highlighted && styles.highlight]}>
      {line ? (
        <SignalDot
          signal={line.signal}
          testID={`dot-${line.id}`}
          onPress={() => onCycle?.(line)}
        />
      ) : (
        <Text style={styles.number}>{number}</Text>
      )}
      {editing ? (
        <TextInput
          autoFocus
          testID={line ? `input-${line.id}` : `input-new-${number}`}
          style={styles.input}
          value={draft}
          editable={!saving}
          onChangeText={setDraft}
          onBlur={() => void finish()}
          onSubmitEditing={() => void finish()}
          returnKeyType="done"
        />
      ) : (
        <Pressable
          style={styles.textBox}
          testID={line ? `text-${line.id}` : `slot-${number}`}
          accessibilityRole="button"
          accessibilityLabel={
            line
              ? `Edit line ${number}: ${line.text}`
              : `Add task on line ${number}`
          }
          onPress={start}
          onLongPress={line ? () => onMenu?.(line) : undefined}
        >
          <Text
            style={[
              styles.text,
              muted && styles.muted,
              line?.signal === 'migrated' && styles.struck,
            ]}
            numberOfLines={1}
          >
            {line?.text ?? ''}
          </Text>
        </Pressable>
      )}
    </View>
  );
  return line ? (
    <SwipeToMove
      lineId={line.id}
      targets={editing ? {} : targets}
      color={color}
      onMove={kind => onMove(line, kind)}
    >
      {row}
    </SwipeToMove>
  ) : (
    row
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 40,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.divider,
    },
    highlight: { backgroundColor: c.highlight },
    number: { width: 32, textAlign: 'center', color: c.muted, fontSize: 12 },
    textBox: { flex: 1, minHeight: 40, justifyContent: 'center' },
    text: { fontSize: 16, color: c.ink },
    muted: { color: c.muted },
    struck: { textDecorationLine: 'line-through' },
    input: { flex: 1, fontSize: 16, color: c.ink, paddingVertical: 6 },
  });

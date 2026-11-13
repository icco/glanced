import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { Signal } from '../cards/model';
import type { Palette } from './theme';
import { useStyles } from './theme';

const glyphs: Record<Signal, string> = {
  empty: '○',
  half: '◐',
  done: '●',
  delegated: '→',
  migrated: '»',
};

export function SignalDot({
  signal,
  onPress,
  testID,
}: {
  signal: Signal;
  onPress?: () => void;
  testID?: string;
}) {
  const styles = useStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={signal}
      hitSlop={8}
      style={styles.dot}
    >
      <Text style={styles.glyph}>{glyphs[signal]}</Text>
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    dot: { width: 32, alignItems: 'center', justifyContent: 'center' },
    glyph: { fontSize: 18, color: c.ink },
  });

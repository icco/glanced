import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

export function CardSignalDots({
  value,
  onChange,
}: {
  value: number;
  onChange?: (n: 0 | 1 | 2 | 3) => void;
}) {
  return (
    <View style={styles.row}>
      {[1, 2, 3].map(n => (
        <Pressable
          key={n}
          testID={`card-signal-${n}`}
          disabled={!onChange}
          hitSlop={6}
          onPress={() => onChange?.((value === n ? n - 1 : n) as 0 | 1 | 2 | 3)}
        >
          <Text style={styles.dot}>{n <= value ? '●' : '○'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  dot: { fontSize: 14, color: colors.ink },
});

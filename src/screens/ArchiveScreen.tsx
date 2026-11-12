import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDb } from '../app/DbContext';
import { formatDate } from '../app/useToday';
import { subscribeDataChanged } from '../cards/events';
import type { Card } from '../cards/model';
import { listLines, listTodayCards } from '../cards/repo';
import { CardSignalDots } from '../ui/CardSignalDots';
import { colors } from '../ui/theme';

interface Row {
  card: Card;
  done: number;
  total: number;
}

export function ArchiveScreen({
  today,
  onOpen,
}: {
  today: string;
  onOpen: (cardId: string) => void;
}) {
  const db = useDb();
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    const cards = await listTodayCards(db, today);
    const out: Row[] = [];
    for (const card of cards) {
      const lines = await listLines(db, card.id);
      out.push({
        card,
        done: lines.filter(l => l.signal === 'done').length,
        total: lines.length,
      });
    }
    setRows(out);
  }, [db, today]);

  useEffect(() => {
    load();
    return subscribeDataChanged(() => {
      load();
    });
  }, [load]);

  if (!rows.length) {
    return <Text style={styles.empty}>Past Today cards show up here.</Text>;
  }
  return (
    <FlatList
      data={rows}
      keyExtractor={r => r.card.id}
      renderItem={({ item }) => (
        <Pressable
          testID={`archive-${item.card.id}`}
          style={styles.row}
          onPress={() => onOpen(item.card.id)}
        >
          <View>
            <Text style={styles.date}>
              {formatDate(item.card.date as string)}
            </Text>
            <Text style={styles.count}>
              {item.done}/{item.total} done
            </Text>
          </View>
          <CardSignalDots value={item.card.card_signal} />
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  empty: {
    padding: 24,
    color: colors.muted,
    fontSize: 16,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.today,
    marginHorizontal: 12,
    marginTop: 8,
    padding: 16,
    borderRadius: 12,
  },
  date: { fontSize: 16, color: colors.ink },
  count: { fontSize: 13, color: colors.muted, marginTop: 2 },
});

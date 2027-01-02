import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useDb } from '../app/DbContext';
import { formatDate } from '../app/useToday';
import { subscribeDataChanged } from '../cards/events';
import { listArchive } from '../cards/repo';
import type { ArchiveRow } from '../cards/repo';
import { CardSignalDots } from '../ui/CardSignalDots';
import { SwipeArea } from '../ui/SwipeTabs';
import type { Palette } from '../ui/theme';
import { useStyles } from '../ui/theme';

export function ArchiveScreen({
  today,
  onOpen,
}: {
  today: string;
  onOpen: (cardId: string) => void;
}) {
  const styles = useStyles(makeStyles);
  const db = useDb();
  const [rows, setRows] = useState<ArchiveRow[]>([]);

  const load = useCallback(
    () => listArchive(db, today).then(setRows),
    [db, today],
  );

  useEffect(() => {
    void load();
    return subscribeDataChanged(() => {
      void load();
    });
  }, [load]);

  if (!rows.length) {
    return (
      <SwipeArea>
        <Text testID="archive" style={styles.empty}>
          Past Today cards show up here.
        </Text>
      </SwipeArea>
    );
  }
  return (
    <SwipeArea>
      <FlatList
        testID="archive"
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
                {`${item.done}/${item.total} done`}
              </Text>
            </View>
            <CardSignalDots value={item.card.card_signal} />
          </Pressable>
        )}
      />
    </SwipeArea>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    empty: {
      padding: 24,
      color: c.muted,
      fontSize: 16,
      textAlign: 'center',
    },
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: c.today,
      marginHorizontal: 12,
      marginTop: 8,
      padding: 16,
      borderRadius: 12,
    },
    date: { fontSize: 16, color: c.ink },
    count: { fontSize: 13, color: c.muted, marginTop: 2 },
  });

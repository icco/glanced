import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { version } from '../../package.json';
import { allNotices } from '../about/notices';
import type { Notice } from '../about/notices';
import type { Palette } from '../ui/theme';
import { useStyles } from '../ui/theme';

const key = (n: Notice) => `${n.name}@${n.version}`;

export function AboutScreen() {
  const styles = useStyles(makeStyles);
  const notices = useMemo(() => allNotices(), []);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <FlatList
      testID="about"
      data={notices}
      keyExtractor={key}
      contentContainerStyle={styles.body}
      ListHeaderComponent={
        <View>
          <Text style={styles.title}>Glanced</Text>
          <Text style={styles.version}>{`Version ${version}`}</Text>
          <Text style={styles.heading}>Open source licenses</Text>
          <Text style={styles.note}>
            Glanced is built with these open source libraries. Tap one to read
            its license.
          </Text>
        </View>
      }
      renderItem={({ item }) => {
        const id = key(item);
        const expanded = open === id;
        return (
          <View style={styles.row}>
            <Pressable
              testID={`notice-${item.name}`}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setOpen(expanded ? null : id)}
            >
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.meta}>
                {[item.version, item.license].filter(s => s).join(', ')}
              </Text>
            </Pressable>
            {expanded ? (
              <Text style={styles.text} selectable>
                {item.text ?? 'License text not available.'}
              </Text>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    body: { padding: 16, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '600', color: c.ink },
    version: { fontSize: 15, color: c.muted, marginTop: 4 },
    heading: { fontSize: 13, color: c.muted, marginTop: 24 },
    note: { fontSize: 14, color: c.muted, marginTop: 4, marginBottom: 8 },
    row: {
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.divider,
    },
    name: { fontSize: 16, color: c.ink },
    meta: { fontSize: 13, color: c.muted, marginTop: 2 },
    text: { fontSize: 12, color: c.ink, marginTop: 8, fontFamily: 'monospace' },
  });

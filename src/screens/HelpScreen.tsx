import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Signal } from '../cards/model';
import { LINES_PER_CARD } from '../cards/model';
import { glyphs, signalLabels } from '../ui/SignalDot';
import type { Palette } from '../ui/theme';
import { useStyles } from '../ui/theme';

const tappable: Signal[] = ['empty', 'half', 'done'];

type Item = [symbol: string, meaning: string];

const otherMarks: Item[] = [
  [
    glyphs.delegated,
    `${signalLabels.delegated}. Long-press a line and pick Mark delegated.`,
  ],
  [
    glyphs.migrated,
    `${signalLabels.migrated}. The app sets this when you carry a line over.`,
  ],
];

const sections: { title: string; items: Item[] }[] = [
  {
    title: 'Cards',
    items: [
      ['Today', 'A fresh card every day. Past days go to Archive.'],
      ['Next', 'Things to do soon. One card that stays from day to day.'],
      ['Someday', 'Things to do eventually. Also stays from day to day.'],
      ['Archive', 'Past Today cards. Tap one to open it.'],
      [
        'Swipe',
        'Swipe left or right anywhere but a filled line to switch tabs.',
      ],
    ],
  },
  {
    title: 'Lines',
    items: [
      [
        '1-' + LINES_PER_CARD,
        `Each card has ${LINES_PER_CARD} lines. A number marks an empty line. Tap it to add a task.`,
      ],
      ['Tap', 'Tap a line to edit it. Clear the text to delete it.'],
      [
        'Tap a dot',
        `Cycles ${glyphs.empty} to ${glyphs.half} to ${glyphs.done} and back. Delegated and carried-over dots stay as they are.`,
      ],
      [
        'Swipe',
        'Swipe a line right or left to move it to the card on that side, in tab order. From an archived card, left is Today and right is Next.',
      ],
      [
        'Long-press',
        'Opens the line menu: Mark delegated, Move to another card, or Delete.',
      ],
    ],
  },
  {
    title: 'Today',
    items: [
      [
        '●●○',
        'Tap the dots at the top of a Today card to rate the day from 0 to 3. Tap the highest filled dot again to lower it.',
      ],
      [
        'Carry over',
        `On a new day, the app offers to copy unfinished lines from your last Today card. Untick (☐) any to leave behind. Copied lines get ${glyphs.migrated} on the old card.`,
      ],
    ],
  },
  {
    title: 'Buttons',
    items: [
      ['⚙', 'Settings: appearance, daily reminders, sync, Help, and About.'],
      ['✕', 'Closes Settings and returns to the card you were on.'],
      ['‹', 'Goes back to the previous screen.'],
    ],
  },
  {
    title: 'Reminders',
    items: [
      [
        'Add',
        'In Settings, pick a time, type what to be reminded of, and tap Add. You get a notification at that time every day.',
      ],
      ['Time', 'Tap the time on a reminder to change it.'],
      ['Switch', 'Pauses a reminder without deleting it.'],
      ['✕', 'Deletes the reminder.'],
    ],
  },
  {
    title: 'Widget',
    items: [
      ['Tabs', 'Switch between Today, Next, and Someday.'],
      ['Dot', 'Tap to cycle a line, same as in the app.'],
      ['Line', 'Tap to open that line in the app.'],
      ['Scroll', 'Swipe up or down when a card has more lines than fit.'],
      ['Carry over N', 'Opens the app to carry over unfinished lines.'],
    ],
  },
];

export function HelpScreen() {
  const styles = useStyles(makeStyles);
  const row = ([symbol, meaning]: Item) => (
    <View key={symbol} style={styles.row}>
      <Text style={styles.symbol}>{symbol}</Text>
      <Text style={styles.meaning}>{meaning}</Text>
    </View>
  );
  return (
    <ScrollView contentContainerStyle={styles.body} testID="help">
      <Text style={styles.heading}>Line dots</Text>
      <Text style={styles.note}>Tap a dot to switch between these.</Text>
      {tappable.map(s => row([glyphs[s], signalLabels[s]]))}
      <Text style={styles.heading}>Other marks</Text>
      <Text style={styles.note}>
        Tapping a dot does not set or change these.
      </Text>
      {otherMarks.map(row)}
      <Text style={styles.note}>
        Done and carried-over lines are dimmed and struck through.
      </Text>
      {sections.map(s => (
        <View key={s.title}>
          <Text style={styles.heading}>{s.title}</Text>
          {s.items.map(row)}
        </View>
      ))}
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    body: { padding: 16, paddingBottom: 32 },
    heading: {
      fontSize: 13,
      color: c.muted,
      marginTop: 16,
      marginBottom: 4,
    },
    row: {
      flexDirection: 'row',
      paddingVertical: 8,
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.divider,
    },
    symbol: { width: 96, fontSize: 16, color: c.ink, fontWeight: '600' },
    meaning: { flex: 1, fontSize: 15, color: c.ink },
    note: { fontSize: 14, color: c.muted, marginTop: 8 },
  });

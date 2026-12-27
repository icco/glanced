import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LINES_PER_CARD } from '../cards/model';
import type { Kind, Line, Neighbors } from '../cards/model';
import { CardSignalDots } from './CardSignalDots';
import { LineRow } from './LineRow';
import type { Palette } from './theme';
import { useStyles, useTheme } from './theme';

interface Props {
  kind: Kind;
  title: string;
  subtitle?: string;
  lines: Line[];
  cardSignal: number;
  focusLineId?: string;
  targets: Neighbors;
  onMove: (line: Line, kind: Kind) => Promise<void>;
  onCardSignal?: (n: 0 | 1 | 2 | 3) => void;
  onCycle: (line: Line) => void;
  onMenu: (line: Line) => void;
  onSave: (text: string, position: number, line?: Line) => Promise<void>;
}

export function CardView(p: Props) {
  const styles = useStyles(makeStyles);
  const c = useTheme();
  const byPosition = new Map<number, Line>();
  const overflow: Line[] = [];
  for (const l of p.lines) {
    if (l.position < LINES_PER_CARD && !byPosition.has(l.position)) {
      byPosition.set(l.position, l);
    } else {
      overflow.push(l);
    }
  }
  const row = (position: number, line?: Line) => (
    <LineRow
      key={line?.id ?? `slot-${position}`}
      number={position + 1}
      line={line}
      highlighted={!!line && line.id === p.focusLineId}
      color={c[p.kind]}
      targets={p.targets}
      onMove={p.onMove}
      onCycle={p.onCycle}
      onMenu={p.onMenu}
      onSave={(text, l) => p.onSave(text, position, l)}
    />
  );
  return (
    <View
      style={[styles.card, { backgroundColor: c[p.kind] }]}
      testID={`card-${p.kind}`}
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>{p.title}</Text>
          {p.subtitle ? (
            <Text style={styles.subtitle}>{p.subtitle}</Text>
          ) : null}
        </View>
        {p.kind === 'today' ? (
          <CardSignalDots value={p.cardSignal} onChange={p.onCardSignal} />
        ) : null}
      </View>
      {Array.from({ length: LINES_PER_CARD }, (_, i) =>
        row(i, byPosition.get(i)),
      )}
      {overflow.length ? (
        <View style={styles.overflow} testID="overflow">
          {overflow.map(l => row(l.position, l))}
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    card: { borderRadius: 16, padding: 16, margin: 12, aspectRatio: undefined },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 8,
    },
    title: { fontSize: 22, fontWeight: '600', color: c.ink },
    subtitle: { fontSize: 14, color: c.muted, marginTop: 2 },
    overflow: { marginTop: 8, borderTopWidth: 1, borderTopColor: c.muted },
  });

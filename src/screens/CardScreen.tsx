import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDb } from '../app/DbContext';
import { formatDate } from '../app/useToday';
import { useCardData } from '../app/useCardData';
import { carryOver, previousTodayCard, unfinishedLines } from '../cards/day';
import {
  CardFullError,
  cardId,
  neighborsOf,
  parseCardId,
} from '../cards/model';
import type { Kind, Line } from '../cards/model';
import {
  addLine,
  cycleSignal,
  deleteLine,
  moveLine,
  setCardSignal,
  setSignal,
  updateText,
} from '../cards/repo';
import { getMeta, setMeta } from '../db/meta';
import { CardView } from '../ui/CardView';
import { CarryOverSheet } from '../ui/CarryOverSheet';
import { LineMenu } from '../ui/LineMenu';
import type { MenuAction } from '../ui/LineMenu';
import { SwipeArea } from '../ui/SwipeTabs';
import type { Palette } from '../ui/theme';
import { useStyles } from '../ui/theme';

interface Props {
  id: string;
  today: string;
  focusLineId?: string;
  carryoverRequested?: boolean;
}

const titles = { today: 'Today', next: 'Next', someday: 'Someday' };

export function CardScreen({
  id,
  today,
  focusLineId,
  carryoverRequested,
}: Props) {
  const styles = useStyles(makeStyles);
  const db = useDb();
  const { kind, date } = parseCardId(id);
  const { card, lines, loaded } = useCardData(db, id);
  const [menuLine, setMenuLine] = useState<Line | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [carry, setCarry] = useState<{ from: string; lines: Line[] } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isCurrentToday = kind === 'today' && date === today;

  const show = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 3000);
  }, []);

  const fail = useCallback(
    (e: unknown) => {
      show(
        e instanceof CardFullError
          ? 'That card is full'
          : e instanceof Error
            ? e.message
            : String(e),
      );
    },
    [show],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  const canCarry = loaded && isCurrentToday && lines.length === 0;
  const [couldCarry, setCouldCarry] = useState(canCarry);
  if (canCarry !== couldCarry) {
    setCouldCarry(canCarry);
    if (!canCarry) {
      setCarry(null);
    }
  }

  useEffect(() => {
    if (!canCarry) {
      return;
    }
    let cancelled = false;
    (async () => {
      if (
        !carryoverRequested &&
        (await getMeta(db, 'carryover_dismissed')) === today
      ) {
        return;
      }
      const prev = await previousTodayCard(db, today);
      const open = prev ? await unfinishedLines(db, prev.id) : [];
      if (!cancelled && prev && open.length) {
        setCarry({ from: prev.id, lines: open });
      }
    })().catch(fail);
    return () => {
      cancelled = true;
    };
  }, [db, canCarry, today, carryoverRequested, fail]);

  const run = (p: Promise<unknown>) => {
    p.catch(fail);
  };

  const onMenuAction = (line: Line, action: MenuAction) => {
    if (action.type === 'delegated') {
      run(setSignal(db, line.id, 'delegated'));
    } else if (action.type === 'delete') {
      run(deleteLine(db, line.id));
    } else {
      run(moveLine(db, line.id, cardId(action.kind, today)));
    }
  };

  const onMove = async (line: Line, target: Kind) => {
    try {
      await moveLine(db, line.id, cardId(target, today));
      show(`Moved to ${titles[target]}`);
    } catch (e) {
      fail(e);
      throw e;
    }
  };

  const onSave = async (text: string, position: number, line?: Line) => {
    try {
      if (line) {
        await (text ? updateText(db, line.id, text) : deleteLine(db, line.id));
      } else if (text) {
        await addLine(db, id, text, position);
      }
    } catch (e) {
      fail(e);
      throw e;
    }
  };

  return (
    <View style={styles.fill}>
      <SwipeArea>
        <ScrollView keyboardShouldPersistTaps="handled">
          <CardView
            kind={kind}
            title={
              kind === 'today' && !isCurrentToday
                ? formatDate(date as string)
                : titles[kind]
            }
            subtitle={
              kind === 'today' && isCurrentToday ? formatDate(today) : undefined
            }
            lines={lines}
            cardSignal={card?.card_signal ?? 0}
            focusLineId={focusLineId}
            onCardSignal={n => run(setCardSignal(db, id, n))}
            onCycle={l => run(cycleSignal(db, l.id))}
            onMenu={setMenuLine}
            targets={neighborsOf(id, today)}
            onMove={onMove}
            onSave={onSave}
          />
        </ScrollView>
      </SwipeArea>
      {message ? (
        <View style={styles.message} testID="message">
          <Text style={styles.messageText}>{message}</Text>
        </View>
      ) : null}
      <LineMenu
        line={menuLine}
        currentCardId={id}
        today={today}
        onAction={onMenuAction}
        onClose={() => setMenuLine(null)}
      />
      {carry ? (
        <CarryOverSheet
          lines={carry.lines}
          onConfirm={ids => {
            setCarry(null);
            run(carryOver(db, carry.from, today, ids));
          }}
          onDismiss={() => {
            setCarry(null);
            run(setMeta(db, 'carryover_dismissed', today));
          }}
        />
      ) : null}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    fill: { flex: 1 },
    message: {
      position: 'absolute',
      left: 16,
      right: 16,
      bottom: 16,
      backgroundColor: c.ink,
      borderRadius: 8,
      padding: 12,
    },
    messageText: { color: c.today, fontSize: 14 },
  });

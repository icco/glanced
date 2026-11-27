import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { subscribeDataChanged } from '../cards/events';
import type { Card, Line } from '../cards/model';
import { listLines } from '../cards/repo';
import { getCard } from '../cards/rows';
import type { Db } from '../db/types';

export function useCardData(db: Db, cardId: string) {
  const [card, setCard] = useState<Card | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    const [c, l] = await Promise.all([
      getCard(db, cardId),
      listLines(db, cardId),
    ]);
    setCard(c);
    setLines(l);
    setLoaded(true);
  }, [db, cardId]);

  useEffect(() => {
    setLoaded(false);
    void reload();
    const off = subscribeDataChanged(() => {
      void reload();
    });
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') {
        void reload();
      }
    });
    return () => {
      off();
      sub.remove();
    };
  }, [reload]);

  return { card, lines, loaded, reload };
}

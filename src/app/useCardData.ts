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
  const [loadedFor, setLoadedFor] = useState<{ db: Db; cardId: string } | null>(
    null,
  );
  const loaded = loadedFor?.db === db && loadedFor.cardId === cardId;

  const reload = useCallback(
    () =>
      Promise.all([getCard(db, cardId), listLines(db, cardId)]).then(
        ([c, l]) => {
          setCard(c);
          setLines(l);
          setLoadedFor({ db, cardId });
        },
      ),
    [db, cardId],
  );

  useEffect(() => {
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

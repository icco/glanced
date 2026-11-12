import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { DbProvider } from './src/app/DbContext';
import { parseDeepLink } from './src/app/deepLink';
import type { DeepLink } from './src/app/deepLink';
import { useToday } from './src/app/useToday';
import { cardId, parseCardId } from './src/cards/model';
import { openDb } from './src/db/native';
import type { Db } from './src/db/types';
import { ArchiveScreen } from './src/screens/ArchiveScreen';
import { CardScreen } from './src/screens/CardScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { startSync } from './src/sync/scheduler';
import { colors } from './src/ui/theme';

type Tab = 'today' | 'next' | 'someday' | 'archive' | 'settings';
const tabs: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'next', label: 'Next' },
  { key: 'someday', label: 'Someday' },
  { key: 'archive', label: 'Archive' },
];

export function Root({ db }: { db: Db }) {
  const dark = useColorScheme() === 'dark';
  const today = useToday();
  const todayRef = useRef(today);
  todayRef.current = today;
  const [tab, setTab] = useState<Tab>('today');
  const [archived, setArchived] = useState<string | null>(null);
  const [link, setLink] = useState<DeepLink | null>(null);

  useEffect(() => {
    const open = (url: string | null) => {
      const parsed = url ? parseDeepLink(url) : null;
      if (!parsed) {
        return;
      }
      const { kind, date } = parseCardId(parsed.cardId);
      setLink(parsed);
      if (kind === 'today' && date !== todayRef.current) {
        setTab('archive');
        setArchived(parsed.cardId);
      } else {
        setTab(kind);
        setArchived(null);
      }
    };
    Linking.getInitialURL()
      .then(open)
      .catch(() => undefined);
    const sub = Linking.addEventListener('url', e => open(e.url));
    return () => sub.remove();
  }, []);

  const select = (t: Tab) => {
    setTab(t);
    setArchived(null);
    setLink(null);
  };

  let body: React.ReactNode;
  if (tab === 'settings') {
    body = <SettingsScreen />;
  } else if (tab === 'archive') {
    body = archived ? (
      <CardScreen
        key={archived}
        id={archived}
        today={today}
        focusLineId={link?.lineId}
      />
    ) : (
      <ArchiveScreen today={today} onOpen={setArchived} />
    );
  } else {
    const id = cardId(tab, today);
    const mine = link?.cardId === id ? link : null;
    body = (
      <CardScreen
        key={id}
        id={id}
        today={today}
        focusLineId={mine?.lineId}
        carryoverRequested={mine?.carryover}
      />
    );
  }

  return (
    <DbProvider db={db}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView
        style={[
          styles.fill,
          {
            backgroundColor: dark
              ? colors.darkBackground
              : colors.lightBackground,
          },
        ]}
      >
        <View style={styles.header}>
          {archived ? (
            <Pressable
              testID="archive-back"
              onPress={() => setArchived(null)}
              hitSlop={8}
            >
              <Text style={[styles.headerText, dark && styles.light]}>
                ‹ Archive
              </Text>
            </Pressable>
          ) : (
            <Text style={[styles.headerText, dark && styles.light]}>
              Glanced
            </Text>
          )}
          <Pressable
            testID="tab-settings"
            onPress={() => select('settings')}
            hitSlop={8}
          >
            <Text style={[styles.gear, dark && styles.light]}>⚙</Text>
          </Pressable>
        </View>
        <View style={styles.fill}>{body}</View>
        <View style={styles.tabs}>
          {tabs.map(t => (
            <Pressable
              key={t.key}
              testID={`tab-${t.key}`}
              style={styles.tab}
              onPress={() => select(t.key)}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === t.key &&
                    (dark ? styles.tabActiveDark : styles.tabActive),
                ]}
              >
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </DbProvider>
  );
}

function App() {
  const db = useMemo(() => openDb(), []);
  useEffect(() => startSync(db), [db]);
  return (
    <SafeAreaProvider>
      <Root db={db} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  headerText: { fontSize: 18, fontWeight: '600', color: colors.ink },
  gear: { fontSize: 22, color: colors.ink },
  light: { color: colors.today },
  tabs: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.muted,
  },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 12 },
  tabText: { fontSize: 14, color: colors.muted },
  tabActive: { color: colors.ink, fontWeight: '700' },
  tabActiveDark: { color: colors.today, fontWeight: '700' },
});

export default App;

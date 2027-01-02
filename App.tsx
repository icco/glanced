import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Appearance,
  BackHandler,
  Linking,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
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
import { AboutScreen } from './src/screens/AboutScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import type { SettingsPage } from './src/screens/SettingsScreen';
import {
  isReminderNotification,
  showRemindersInForeground,
  syncReminders,
} from './src/reminders/notify';
import { loadReminders } from './src/reminders/store';
import { startSync } from './src/sync/scheduler';
import { getMeta, setMeta } from './src/db/meta';
import { refreshWidgets } from './src/db/native';
import { SwipeTabs } from './src/ui/SwipeTabs';
import {
  ThemeModeProvider,
  ThemeProvider,
  isThemeMode,
  useStyles,
  useTheme,
} from './src/ui/theme';
import type { Palette, ThemeMode } from './src/ui/theme';

type Tab = 'today' | 'next' | 'someday' | 'archive';
const tabs: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'next', label: 'Next' },
  { key: 'someday', label: 'Someday' },
  { key: 'archive', label: 'Archive' },
];

export function Root({ db }: { db: Db }) {
  const [mode, setMode] = useState<ThemeMode>('system');
  useEffect(() => {
    getMeta(db, 'theme')
      .then(v => {
        if (isThemeMode(v)) {
          setMode(v);
        }
      })
      .catch(e => console.warn('load theme', e));
  }, [db]);
  useEffect(() => {
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
  }, [mode]);
  const control = useMemo(
    () => ({
      mode,
      setMode: (next: ThemeMode) => {
        setMode(next);
        setMeta(db, 'theme', next)
          .then(refreshWidgets)
          .catch(e => console.warn('save theme', e));
      },
    }),
    [db, mode],
  );
  return (
    <ThemeModeProvider value={control}>
      <ThemeProvider mode={mode}>
        <Shell db={db} />
      </ThemeProvider>
    </ThemeModeProvider>
  );
}

function Shell({ db }: { db: Db }) {
  const c = useTheme();
  const styles = useStyles(makeStyles);
  const today = useToday();
  const todayRef = useRef(today);
  useEffect(() => {
    todayRef.current = today;
  }, [today]);
  const [tab, setTab] = useState<Tab>('today');
  const [archived, setArchived] = useState<string | null>(null);
  const [link, setLink] = useState<DeepLink | null>(null);
  const [settings, setSettings] = useState(false);
  const [page, setPage] = useState<SettingsPage | null>(null);

  useEffect(() => {
    const open = (url: string | null | undefined) => {
      const parsed = url ? parseDeepLink(url) : null;
      if (!parsed) {
        return;
      }
      const { kind, date } = parseCardId(parsed.cardId);
      setLink(parsed);
      setSettings(false);
      if (kind === 'today' && date !== todayRef.current) {
        setTab('archive');
        setArchived(parsed.cardId);
        setPage(null);
      } else {
        setTab(kind);
        setArchived(null);
        setPage(null);
      }
    };
    Linking.getInitialURL()
      .then(open)
      .catch(() => undefined);
    const sub = Linking.addEventListener('url', e => open(e.url));
    return () => sub.remove();
  }, []);

  const tapped = Notifications.useLastNotificationResponse();
  const reminderTapped =
    !!tapped && isReminderNotification(tapped.notification.request.identifier);
  const [seenTap, setSeenTap] = useState<typeof tapped>(null);
  if (tapped !== seenTap) {
    setSeenTap(tapped);
    if (reminderTapped) {
      setTab('today');
      setArchived(null);
      setLink(null);
      setSettings(false);
      setPage(null);
    }
  }
  useEffect(() => {
    if (reminderTapped) {
      Notifications.clearLastNotificationResponse();
    }
  }, [reminderTapped, tapped]);

  useEffect(() => {
    if (!page) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPage(null);
      return true;
    });
    return () => sub.remove();
  }, [page]);

  const select = (t: Tab) => {
    setTab(t);
    setArchived(null);
    setLink(null);
    setSettings(false);
    setPage(null);
  };

  const index = tabs.findIndex(t => t.key === tab);
  const swipeTo = (i: number) =>
    tabs[i] ? () => select(tabs[i].key) : undefined;

  const openSettings = () => {
    setLink(null);
    setSettings(true);
  };

  const closeSettings = () => {
    setSettings(false);
    setPage(null);
  };

  let body: React.ReactNode;
  if (settings) {
    body =
      page === 'help' ? (
        <HelpScreen />
      ) : page === 'about' ? (
        <AboutScreen />
      ) : (
        <SettingsScreen onOpen={setPage} />
      );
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
      <StatusBar barStyle={c.dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView style={[styles.fill, { backgroundColor: c.background }]}>
        <View style={styles.header}>
          {settings && page ? (
            <Pressable
              testID="page-back"
              onPress={() => setPage(null)}
              hitSlop={8}
            >
              <Text style={styles.headerText}>‹ Settings</Text>
            </Pressable>
          ) : archived && !settings ? (
            <Pressable
              testID="archive-back"
              onPress={() => setArchived(null)}
              hitSlop={8}
            >
              <Text style={styles.headerText}>‹ Archive</Text>
            </Pressable>
          ) : (
            <Text style={styles.headerText}>Glanced</Text>
          )}
          {settings ? (
            <Pressable
              testID="settings-close"
              accessibilityRole="button"
              accessibilityLabel="Close settings"
              onPress={closeSettings}
              hitSlop={8}
            >
              <Text style={styles.gear}>✕</Text>
            </Pressable>
          ) : (
            <Pressable testID="tab-settings" onPress={openSettings} hitSlop={8}>
              <Text style={styles.gear}>⚙</Text>
            </Pressable>
          )}
        </View>
        <SwipeTabs onPrevious={swipeTo(index - 1)} onNext={swipeTo(index + 1)}>
          {body}
        </SwipeTabs>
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
                  !settings && tab === t.key && styles.tabActive,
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
  useEffect(() => {
    showRemindersInForeground();
    const sync = () =>
      syncReminders(() => loadReminders(db)).catch(e =>
        console.warn('schedule reminders', e),
      );
    void sync();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        void sync();
      }
    });
    return () => sub.remove();
  }, [db]);
  return (
    <SafeAreaProvider>
      <Root db={db} />
    </SafeAreaProvider>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    fill: { flex: 1 },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    headerText: { fontSize: 18, fontWeight: '600', color: c.ink },
    gear: { fontSize: 22, color: c.ink },
    tabs: {
      flexDirection: 'row',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.muted,
    },
    tab: { flex: 1, alignItems: 'center', paddingVertical: 12 },
    tabText: { fontSize: 14, color: c.muted },
    tabActive: { color: c.ink, fontWeight: '700' },
  });

export default App;

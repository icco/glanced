import React, { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useDb } from '../app/DbContext';
import { subscribeDataChanged } from '../cards/events';
import { getMeta, setMeta } from '../db/meta';
import { createApi } from '../sync/api';
import { clearToken, getToken, setToken } from '../sync/auth';
import { apiBaseUrl, syncNow } from '../sync/scheduler';
import { setSyncIdentity } from '../sync/sync';
import { Reminders } from '../ui/Reminders';
import type { Palette } from '../ui/theme';
import { useStyles, useThemeMode } from '../ui/theme';
import type { ThemeMode } from '../ui/theme';

const modes: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

function ago(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) {
    return 'just now';
  }
  if (s < 3600) {
    return `${Math.round(s / 60)} min ago`;
  }
  if (s < 86400) {
    return `${Math.round(s / 3600)} h ago`;
  }
  return `${Math.round(s / 86400)} d ago`;
}

export type SettingsPage = 'help' | 'about';

export function SettingsScreen({
  onOpen,
}: {
  onOpen: (page: SettingsPage) => void;
}) {
  const styles = useStyles(makeStyles);
  const theme = useThemeMode();
  const db = useDb();
  const [url, setUrl] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      Promise.all([
        apiBaseUrl(db),
        getToken(),
        getMeta(db, 'last_sync_at'),
        getMeta(db, 'last_sync_error'),
      ]).then(([u, token, synced, err]) => {
        setUrl(u);
        setSignedIn(!!token);
        setLastSync(synced);
        setError(err);
      }),
    [db],
  );

  useEffect(() => {
    void load();
    return subscribeDataChanged(() => {
      void load();
    });
  }, [load]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    let failure: string | null = null;
    try {
      await fn();
    } catch (e) {
      failure = e instanceof Error ? e.message : String(e);
    }
    try {
      await load();
    } catch (e) {
      failure = failure ?? (e instanceof Error ? e.message : String(e));
    }
    if (failure) {
      setError(failure);
    }
    setBusy(false);
  };

  const signIn = () =>
    void act(async () => {
      await setMeta(db, 'api_base_url', url.trim());
      await setSyncIdentity(db, url, email);
      const token = await createApi(url.trim()).login(email.trim(), password);
      await setToken(token);
      setPassword('');
      await syncNow(db);
    });

  const signOut = () =>
    void act(async () => {
      const token = await getToken();
      await clearToken();
      if (token) {
        await createApi(await apiBaseUrl(db)).logout(token);
      }
    });

  return (
    <ScrollView
      contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.label}>Appearance</Text>
      <View style={styles.segments} accessibilityRole="radiogroup">
        {modes.map(m => (
          <Pressable
            key={m.key}
            testID={`settings-theme-${m.key}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: theme.mode === m.key }}
            style={[styles.segment, theme.mode === m.key && styles.segmentOn]}
            onPress={() => theme.setMode(m.key)}
          >
            <Text
              style={[
                styles.segmentText,
                theme.mode === m.key && styles.segmentTextOn,
              ]}
            >
              {m.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Daily reminders</Text>
      <Reminders />
      <Text style={styles.label}>Server</Text>
      <TextInput
        testID="settings-url"
        style={styles.input}
        value={url}
        onChangeText={setUrl}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {signedIn ? (
        <>
          <Text style={styles.status}>
            Signed in. Last synced {lastSync ? ago(Number(lastSync)) : 'never'}.
          </Text>
          <Pressable
            testID="settings-sync"
            style={styles.button}
            disabled={busy}
            onPress={() =>
              void act(async () => {
                await syncNow(db);
              })
            }
          >
            <Text style={styles.buttonText}>Sync now</Text>
          </Pressable>
          <Pressable
            testID="settings-signout"
            style={styles.button}
            disabled={busy}
            onPress={signOut}
          >
            <Text style={styles.buttonText}>Sign out</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.status}>
            Signed out. Cards stay on this device until you sign in.
          </Text>
          <Text style={styles.label}>Email</Text>
          <TextInput
            testID="settings-email"
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Text style={styles.label}>Password</Text>
          <TextInput
            testID="settings-password"
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <Pressable
            testID="settings-signin"
            style={styles.button}
            disabled={busy}
            onPress={signIn}
          >
            <Text style={styles.buttonText}>Sign in</Text>
          </Pressable>
          <Pressable
            testID="settings-signup"
            accessibilityRole="link"
            style={styles.secondaryButton}
            onPress={() => {
              Linking.openURL(`${url.trim().replace(/\/+$/, '')}/signup`).catch(
                e => setError(e instanceof Error ? e.message : String(e)),
              );
            }}
          >
            <Text style={styles.secondaryText}>No account? Create one</Text>
          </Pressable>
        </>
      )}
      {error ? (
        <Text style={styles.error}>{`Last error: ${error}`}</Text>
      ) : null}
      <Text style={styles.label}>Glanced</Text>
      {(
        [
          ['help', 'Help'],
          ['about', 'About'],
        ] as const
      ).map(([page, label]) => (
        <Pressable
          key={page}
          testID={`settings-${page}`}
          accessibilityRole="button"
          style={styles.link}
          onPress={() => onOpen(page)}
        >
          <Text style={styles.linkText}>{label}</Text>
          <Text style={styles.linkText}>›</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    segments: {
      flexDirection: 'row',
      borderRadius: 8,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: c.divider,
    },
    segment: { flex: 1, paddingVertical: 8, alignItems: 'center' },
    segmentOn: { backgroundColor: c.ink },
    segmentText: { fontSize: 15, color: c.ink },
    segmentTextOn: { color: c.today, fontWeight: '600' },
    body: { padding: 16, gap: 8 },
    label: { fontSize: 13, color: c.muted, marginTop: 8 },
    input: {
      backgroundColor: c.today,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      fontSize: 16,
      color: c.ink,
    },
    status: { fontSize: 15, color: c.muted, marginVertical: 8 },
    button: {
      backgroundColor: c.ink,
      borderRadius: 8,
      padding: 12,
      alignItems: 'center',
      marginTop: 8,
    },
    secondaryButton: { padding: 12, alignItems: 'center' },
    secondaryText: {
      color: c.ink,
      fontSize: 15,
      textDecorationLine: 'underline',
    },
    buttonText: { color: c.today, fontSize: 16, fontWeight: '600' },
    error: { color: c.error, marginTop: 12 },
    link: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.divider,
    },
    linkText: { fontSize: 16, color: c.ink },
  });

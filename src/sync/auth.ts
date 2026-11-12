import * as Keychain from 'react-native-keychain';

const service = 'glanced.session';

export async function getToken(): Promise<string | null> {
  const creds = await Keychain.getGenericPassword({ service });
  return creds ? creds.password : null;
}

export async function setToken(token: string): Promise<void> {
  const ok = await Keychain.setGenericPassword('session', token, { service });
  if (!ok) {
    throw new Error('could not store session token');
  }
}

export async function clearToken(): Promise<void> {
  await Keychain.resetGenericPassword({ service });
}

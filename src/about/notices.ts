import androidJson from './licenses-android.json';
import jsJson from './licenses-js.json';

export interface Notice {
  name: string;
  version: string;
  license: string;
  text: string | null;
}

export interface JsNotice {
  name: string;
  version: string;
  license: string;
  text: string;
}

export interface AboutLibraries {
  libraries: {
    uniqueId: string;
    artifactVersion?: string;
    name?: string;
    licenses?: string[];
  }[];
  licenses: Record<
    string,
    { name?: string; spdxId?: string; content?: string; url?: string }
  >;
}

export function notices(js: JsNotice[], android: AboutLibraries): Notice[] {
  const fromAndroid = android.libraries.map(lib => {
    const ids = lib.licenses ?? [];
    const known = ids.map(id => android.licenses[id]).filter(l => l);
    return {
      name: lib.uniqueId,
      version: lib.artifactVersion ?? '',
      license:
        known.map(l => l.spdxId || l.name).join(' OR ') ||
        ids.join(' OR ') ||
        'Unknown',
      text:
        known
          .map(l => l.content || (l.url ? `See ${l.url}` : ''))
          .filter(c => c)
          .join('\n\n') || null,
    };
  });
  return [...js, ...fromAndroid].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
      a.version.localeCompare(b.version),
  );
}

export function allNotices(): Notice[] {
  return notices(jsJson as JsNotice[], androidJson as AboutLibraries);
}

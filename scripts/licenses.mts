import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { init } from 'license-checker-rseidelsohn';

const require = createRequire(import.meta.url);
const spdx: Record<
  string,
  { licenseText: string }
> = require('spdx-license-list/full');

const meta = 'Copyright (c) Meta Platforms, Inc. and affiliates.';
const copyrights: Record<string, string> = {
  '@react-native/assets-registry': meta,
  '@react-native/js-polyfills': meta,
  '@react-native/normalize-colors': meta,
  '@react-native/virtualized-lists': meta,
  'fast-base64-decode': 'Copyright (c) 2018, 2020, 2022 Linus Unnebäck',
  'metro-runtime': meta,
};
const placeholder = 'Copyright (c) <year> <copyright holders>';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'src/about/licenses-js.json');

function bundledPackageDirs(): Set<string> {
  const dir = mkdtempSync(join(tmpdir(), 'glanced-licenses-'));
  try {
    const map = join(dir, 'index.map');
    execFileSync(
      'npx',
      [
        'react-native',
        'bundle',
        '--platform',
        'android',
        '--dev',
        'false',
        '--entry-file',
        'index.js',
        '--bundle-output',
        join(dir, 'index.js'),
        '--sourcemap-output',
        map,
        '--assets-dest',
        join(dir, 'assets'),
      ],
      { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] },
    );
    const { sources } = JSON.parse(readFileSync(map, 'utf8')) as {
      sources: string[];
    };
    const dirs = new Set<string>();
    for (const source of sources) {
      const abs = resolve(root, source);
      const m = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(abs);
      if (m) {
        dirs.add(m[1]);
      }
    }
    return dirs;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

interface Checked {
  name: string;
  version: string;
  licenses: string | string[];
  licenseText?: string;
  licenseFile?: string;
  path: string;
}

function check(): Promise<Checked[]> {
  return new Promise((done, fail) => {
    init(
      {
        start: root,
        production: true,
        excludePrivatePackages: true,
        customFormat: {
          name: '',
          version: '',
          licenses: '',
          licenseText: '',
          licenseFile: '',
          path: '',
        },
      },
      (err: Error | null, packages: Record<string, Checked>) =>
        err ? fail(err) : done(Object.values(packages)),
    );
  });
}

const dirs = bundledPackageDirs();
const found = (await check()).filter(p => dirs.has(p.path));
const missing = [...dirs].filter(d => !found.some(p => p.path === d));
if (missing.length) {
  throw new Error(
    `no license data for bundled packages: ${missing.join(', ')}`,
  );
}
const notices = found
  .map(p => {
    const license = Array.isArray(p.licenses)
      ? p.licenses.join(' OR ')
      : p.licenses;
    const own =
      p.licenseFile && /^(licen[cs]e|copying)/i.test(basename(p.licenseFile))
        ? p.licenseText?.trim()
        : undefined;
    const text =
      own ||
      spdx[license]?.licenseText
        ?.trim()
        .replace(placeholder, copyrights[p.name] ?? placeholder);
    if (!text) {
      throw new Error(
        `no license text for ${p.name}@${p.version} (${license})`,
      );
    }
    if (text.includes(placeholder)) {
      throw new Error(
        `add a copyright line for ${p.name}, it ships no license file`,
      );
    }
    return { name: p.name, version: p.version, license, text };
  })
  .sort(
    (a, b) =>
      a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  );

writeFileSync(out, `${JSON.stringify(notices, null, 2)}\n`);
console.log(`wrote ${notices.length} notices to ${out}`);

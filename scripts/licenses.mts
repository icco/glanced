import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const spdx: Record<
  string,
  { licenseText: string }
> = require('spdx-license-list/full');

const meta = 'Copyright (c) Meta Platforms, Inc. and affiliates.';
const copyrights: Record<string, string> = {
  '@react-native/asset-utils': meta,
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
    type SourceMap = {
      sources?: string[];
      sections?: { map: SourceMap }[];
    };
    const flatten = (m: SourceMap): string[] =>
      m.sources ?? (m.sections ?? []).flatMap(s => flatten(s.map));
    const sources = flatten(JSON.parse(readFileSync(map, 'utf8')));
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

interface Package {
  name: string;
  version: string;
  license?: string;
}

function ownLicense(dir: string): string | undefined {
  const file = readdirSync(dir)
    .sort()
    .find(f => /^(licen[cs]e|copying)/i.test(f));
  return file && readFileSync(join(dir, file), 'utf8').trim();
}

const bundled = new Map(
  [...bundledPackageDirs()].map(dir => {
    const pkg: Package = JSON.parse(
      readFileSync(join(dir, 'package.json'), 'utf8'),
    );
    return [`${pkg.name}@${pkg.version}`, { ...pkg, dir }] as const;
  }),
);
const notices = [...bundled]
  .map(([id, { name, version, license, dir }]) => {
    if (typeof license !== 'string') {
      throw new Error(`no license field for ${id}`);
    }
    const text =
      ownLicense(dir) ||
      spdx[license]?.licenseText
        ?.trim()
        .replace(placeholder, copyrights[name] ?? placeholder);
    if (!text) {
      throw new Error(`no license text for ${id} (${license})`);
    }
    if (text.includes(placeholder)) {
      throw new Error(
        `add a copyright line for ${name}, it ships no license file`,
      );
    }
    return { name, version, license, text };
  })
  .sort(
    (a, b) =>
      a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  );

writeFileSync(out, `${JSON.stringify(notices, null, 2)}\n`);
console.log(`wrote ${notices.length} notices to ${out}`);

import { allNotices, notices } from '../../src/about/notices';

const react = {
  name: 'react',
  version: '19.2.5',
  license: 'MIT',
  text: 'MIT License',
};

test('noticesMergesAndSorts', () => {
  const result = notices(
    [react, { ...react, name: 'Abort-controller', version: '3.0.0' }],
    {
      libraries: [
        {
          uniqueId: 'androidx.core:core',
          artifactVersion: '1.16.0',
          licenses: ['Apache-2.0'],
        },
        { uniqueId: 'react', artifactVersion: '19.0.0', licenses: [] },
      ],
      licenses: {
        'Apache-2.0': {
          name: 'Apache License 2.0',
          spdxId: 'Apache-2.0',
          content: 'Apache text',
        },
      },
    },
  );
  expect(result.map(n => `${n.name}@${n.version}`)).toEqual([
    'Abort-controller@3.0.0',
    'androidx.core:core@1.16.0',
    'react@19.0.0',
    'react@19.2.5',
  ]);
  expect(result[1]).toEqual({
    name: 'androidx.core:core',
    version: '1.16.0',
    license: 'Apache-2.0',
    text: 'Apache text',
  });
});

test('noticesMissingAndroidLicense', () => {
  const [n] = notices([], {
    libraries: [{ uniqueId: 'com.example:lib', licenses: ['abc123'] }],
    licenses: {},
  });
  expect(n).toEqual({
    name: 'com.example:lib',
    version: '',
    license: 'abc123',
    text: null,
  });
});

test('noticesLinksLicenseWithoutText', () => {
  const [n] = notices([], {
    libraries: [{ uniqueId: 'com.parse.bolts:bolts-tasks', licenses: ['h'] }],
    licenses: {
      h: { name: 'BSD License', url: 'https://example.com/LICENSE' },
    },
  });
  expect(n.license).toBe('BSD License');
  expect(n.text).toBe('See https://example.com/LICENSE');
});

test('allNoticesHaveText', () => {
  const all = allNotices();
  expect(all.some(n => n.name === 'react-native')).toBe(true);
  expect(all.some(n => n.name === 'androidx.core:core')).toBe(true);
  for (const n of all) {
    expect(n.text).toBeTruthy();
  }
});

test('bsdOverrideOnlyCoversProtobuf', () => {
  const bsd = allNotices().filter(n => n.license === 'BSD-3-Clause');
  expect(bsd.map(n => n.name)).toEqual([
    'androidx.datastore:datastore-preferences-external-protobuf',
  ]);
  expect(bsd[0].text).toContain('Copyright 2008 Google Inc.');
  expect(bsd[0].text).not.toContain('<<var');
});

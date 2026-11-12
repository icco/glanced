import { parseDeepLink } from '../../src/app/deepLink';

test('parseDeepLinkVariants', () => {
  expect(parseDeepLink('glanced://card/next')).toEqual({
    cardId: 'next',
    carryover: false,
  });
  expect(parseDeepLink('glanced://card/today%3A2026-11-12?line=abc')).toEqual({
    cardId: 'today:2026-11-12',
    lineId: 'abc',
    carryover: false,
  });
  expect(
    parseDeepLink('glanced://card/today%3A2026-11-12?carryover=1'),
  ).toEqual({
    cardId: 'today:2026-11-12',
    carryover: true,
  });
  expect(parseDeepLink('glanced://card/later')).toBeNull();
  expect(parseDeepLink('https://example.com/card/next')).toBeNull();
});

test('parseDeepLinkMalformedEscapes', () => {
  expect(parseDeepLink('glanced://card/next?line=%')).toBeNull();
  expect(parseDeepLink('glanced://card/%E0%A4%A')).toBeNull();
});

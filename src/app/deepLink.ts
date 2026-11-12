import { parseCardId } from '../cards/model';

export interface DeepLink {
  cardId: string;
  lineId?: string;
  carryover: boolean;
}

export function parseDeepLink(url: string): DeepLink | null {
  try {
    return parse(url);
  } catch {
    return null;
  }
}

function parse(url: string): DeepLink | null {
  const m = /^glanced:\/\/card\/([^?#]+)(?:\?([^#]*))?/.exec(url);
  if (!m) {
    return null;
  }
  const cardId = decodeURIComponent(m[1]);
  try {
    parseCardId(cardId);
  } catch {
    return null;
  }
  const params = new Map<string, string>();
  for (const pair of (m[2] ?? '').split('&').filter(Boolean)) {
    const [k, v = ''] = pair.split('=');
    params.set(decodeURIComponent(k), decodeURIComponent(v));
  }
  const out: DeepLink = { cardId, carryover: params.get('carryover') === '1' };
  const line = params.get('line');
  if (line) {
    out.lineId = line;
  }
  return out;
}

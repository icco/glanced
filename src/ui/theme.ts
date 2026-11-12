import type { Kind } from '../cards/model';

export const colors = {
  today: '#FAF8F3',
  next: '#F3E9C9',
  someday: '#D9C4A0',
  ink: '#2B2B2B',
  muted: '#8A8A8A',
  darkBackground: '#1C1C1C',
  lightBackground: '#ECEAE4',
};

export function cardColor(kind: Kind): string {
  return colors[kind];
}

import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import type {
  ReactTestInstance,
  ReactTestRenderer as Renderer,
} from 'react-test-renderer';

export async function flush(times = 5) {
  for (let i = 0; i < times; i++) {
    await act(async () => {
      await new Promise<void>(r => setImmediate(() => r()));
    });
  }
}

const mounted: Renderer[] = [];

export async function render(el: React.ReactElement): Promise<Renderer> {
  let r!: Renderer;
  await act(async () => {
    r = ReactTestRenderer.create(el);
  });
  mounted.push(r);
  await flush();
  return r;
}

export async function cleanup() {
  while (mounted.length) {
    const r = mounted.pop() as Renderer;
    await act(async () => {
      r.unmount();
    });
  }
}

export function byTestId(r: Renderer, id: string): ReactTestInstance {
  const matches = r.root.findAll(
    n => n.props.testID === id && typeof n.type !== 'string',
  );
  if (!matches.length) {
    throw new Error(`no element with testID ${id}`);
  }
  return matches.find(n => typeof n.props.onPress === 'function') ?? matches[0];
}

export function hasTestId(r: Renderer, id: string): boolean {
  return r.root.findAll(n => n.props.testID === id).length > 0;
}

export function textOf(node: ReactTestInstance): string {
  return node
    .findAll(
      n =>
        typeof n.type === 'string' &&
        (typeof n.props.children === 'string' ||
          typeof n.props.children === 'number'),
    )
    .map(n => String(n.props.children))
    .join('');
}

export function allText(r: Renderer): string {
  return textOf(r.root);
}

export async function press(r: Renderer, id: string) {
  await act(async () => {
    byTestId(r, id).props.onPress();
  });
  await flush();
}

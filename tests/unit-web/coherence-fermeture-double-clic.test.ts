/**
 * Un double clic sur un bouton qui ouvre une fenêtre ne la referme pas aussitôt (registres-16) : le second appui tombe sur le fond
 * de la fenêtre qui vient de paraître. Un clic simple à côté ferme toujours.
 */
import { describe, expect, it, vi } from 'vitest';
import { flush, renderWith, type FakeHooks } from '../fixtures/tableau-blanc/crochets';

const { fake } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks }));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K, fallback: K | 'useLayoutEffect' = name) =>
    ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[fallback] as (...a: unknown[]) => unknown)(...args))) as never;
  // Seul l'effet qui range la fenêtre au-dessus des autres compte ici ; celui du focus demande un vrai document.
  return { ...real, useId: () => 'titre', useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: (f: unknown) => f, useEffect: () => undefined, useLayoutEffect: either('useEffect', 'useLayoutEffect') };
});
Object.assign(globalThis, { HTMLElement: class {} });
(globalThis as unknown as { document: object }).document = { addEventListener: () => undefined, removeEventListener: () => undefined, querySelectorAll: () => [] };
const { Modal } = await import('../../src/renderer/components/ui');

/** Appui sur le fond de la fenêtre ; `detail` : rang du clic donné par le navigateur (2 pour un double clic). */
function closedBy(detail: number): boolean {
  fake.reset();
  let closed = false;
  const backdrop = renderWith(fake, Modal as never, { title: 'Choisir un modèle', onClose: () => (closed = true), children: null });
  // Le cadre de la fenêtre est à l'écran, sans champ.
  (backdrop.props as { children: { props: { ref: { current: object } } } }).children.props.ref.current = { querySelector: () => null, querySelectorAll: () => [], contains: () => false };
  flush(fake);
  (backdrop.props as { onMouseDown(e: object): void }).onMouseDown({ target: 'fond', currentTarget: 'fond', detail, clientX: 1, clientY: 1 });
  return closed;
}

describe('fenêtre : appui sur le fond', () => {
  it('clic simple : la fenêtre se ferme ; second appui d’un double clic : elle reste', () => {
    expect(closedBy(1)).toBe(true);
    expect(closedBy(2)).toBe(false);
  });
});

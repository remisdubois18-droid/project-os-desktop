/**
 * BAO-16, étape 4 (UC-15, UC-21) — `printZone` : la zone est marquée et `<html>` reçoit la classe **pendant**
 * `window.print()`, puis la marque est retirée — au retour normal, après une erreur de l'impression, et à
 * l'événement `afterprint`. Zone absente : rien n'est imprimé. Fausse fenêtre, sans jsdom.
 */
import { describe, expect, it } from 'vitest';
import { PRINT_ACTIVE_ATTR, PRINTING_CLASS, printZone } from '../../src/renderer/components/print/PrintButton';

function fakeWindow(roots: string[], print: (w: ReturnType<typeof fakeWindow>) => void = () => undefined) {
  const classes = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  const zones = roots.map((root) => {
    const attrs = new Map<string, string>();
    return { dataset: { printRoot: root }, attrs, setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) };
  });
  const w = {
    zones,
    classes,
    listeners,
    prints: 0,
    seen: [] as { html: boolean; marked: string[] }[],
    document: {
      documentElement: { classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c) } },
      querySelectorAll: (sel: string) => (sel === '[data-print-root]' ? zones : []),
    },
    addEventListener: (type: string, fn: () => void) => listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
    removeEventListener: (type: string, fn: () => void) => listeners.get(type)?.delete(fn),
    print: () => {
      w.prints++;
      w.seen.push({ html: classes.has(PRINTING_CLASS), marked: zones.filter((z) => z.attrs.has(PRINT_ACTIVE_ATTR)).map((z) => z.dataset.printRoot) });
      print(w);
    },
  };
  return w;
}
const asWindow = (w: ReturnType<typeof fakeWindow>) => w as unknown as Window;

describe('BAO-16 — imprimer une zone de l’écran', () => {
  it('pendant l’impression : classe sur <html> et seule la zone demandée marquée ; après : tout retiré, écouteur compris', () => {
    const w = fakeWindow(['dashboard', 'portfolio']);
    expect(printZone('portfolio', asWindow(w))).toBe(true);
    expect(w.prints).toBe(1);
    expect(w.seen).toEqual([{ html: true, marked: ['portfolio'] }]);
    expect(w.classes.has(PRINTING_CLASS)).toBe(false);
    expect(w.zones.every((z) => !z.attrs.has(PRINT_ACTIVE_ATTR))).toBe(true);
    expect(w.listeners.get('afterprint')?.size ?? 0).toBe(0);
  });

  it('erreur pendant l’impression : la marque est retirée quand même, l’erreur remonte', () => {
    const w = fakeWindow(['dashboard'], () => {
      throw new Error('impression refusée');
    });
    expect(() => printZone('dashboard', asWindow(w))).toThrow('impression refusée');
    expect(w.seen).toEqual([{ html: true, marked: ['dashboard'] }]);
    expect(w.classes.has(PRINTING_CLASS)).toBe(false);
    expect(w.zones[0]!.attrs.has(PRINT_ACTIVE_ATTR)).toBe(false);
  });

  it('`afterprint` reçu pendant l’appel retire la marque aussitôt', () => {
    let afterAfterprint: boolean | null = null;
    const w = fakeWindow(['dashboard'], (self) => {
      for (const fn of [...(self.listeners.get('afterprint') ?? [])]) fn();
      afterAfterprint = self.classes.has(PRINTING_CLASS);
    });
    printZone('dashboard', asWindow(w));
    expect(afterAfterprint).toBe(false);
    expect(w.classes.has(PRINTING_CLASS)).toBe(false);
  });

  it('zone absente : rien n’est imprimé, rien n’est marqué', () => {
    const w = fakeWindow(['dashboard']);
    expect(printZone('portfolio', asWindow(w))).toBe(false);
    expect(w.prints).toBe(0);
    expect(w.classes.size).toBe(0);
  });
});

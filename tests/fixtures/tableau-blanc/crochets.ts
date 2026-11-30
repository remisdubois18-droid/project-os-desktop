/**
 * Petit moteur de crochets React pour jouer un composant réel sans navigateur (TABLEAU-BLANC ; même montage que
 * `tests/unit-web/tableau-blanc-3-lecture-seule.test.ts`, précédent `cal-l-integration-ecrans`). La suite n'a ni jsdom ni
 * happy-dom (TB-D13) : `useState`, `useRef`, `useMemo`, `useEffect` et `useLayoutEffect` sont remplacés pendant l'appel du
 * composant ; un setter change la valeur, le rendu suivant la lit. Les gestionnaires d'événements d'un rendu se jouent
 * directement (`find`), puis on rend de nouveau. Les effets sont gardés et joués à la demande (`flush`).
 */

/**
 * Formes minimales d'un élément rendu : la fixture est compilée avec le projet « node » (`tsconfig.node.json`), où importer
 * les types de React tirerait ceux du DOM dans tous les essais.
 */
export type ReactNode = unknown;
export interface ReactElement<P = Record<string, unknown>> {
  type: unknown;
  props: P;
}

interface Slot {
  has: boolean;
  value: unknown;
  deps?: readonly unknown[] | undefined;
}

export interface FakeHooks {
  on: boolean;
  slots: Slot[];
  i: number;
  effects: (() => unknown)[];
  reset(): void;
  useState(init: unknown): [unknown, (v: unknown) => void];
  useRef(init: unknown): { current: unknown };
  useMemo(make: () => unknown, deps?: readonly unknown[]): unknown;
  useEffect(fn: () => unknown, deps?: readonly unknown[]): void;
}

export function makeFakeHooks(): FakeHooks {
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f: FakeHooks = {
    on: false,
    slots: [],
    i: 0,
    effects: [],
    reset() {
      f.slots = [];
      f.i = 0;
      f.effects = [];
    },
    useState(init) {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      if (!s.has) {
        s.has = true;
        const cell: [unknown] = [typeof init === 'function' ? (init as () => unknown)() : init];
        s.value = [cell, (v: unknown) => void (cell[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)(cell[0]) : v)];
      }
      const [cell, setter] = s.value as [[unknown], (v: unknown) => void];
      return [cell[0], setter];
    },
    useRef(init) {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      if (!s.has) {
        s.has = true;
        s.value = { current: init };
      }
      return s.value as { current: unknown };
    },
    useMemo(make, deps) {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    },
    useEffect(fn, deps) {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.deps = deps;
        f.effects.push(fn);
      }
    },
  };
  return f;
}

/** Joue le composant une fois sous les crochets simulés. */
export function renderWith<P>(fake: FakeHooks, component: (p: P) => ReactNode, props: P): ReactElement {
  fake.on = true;
  fake.i = 0;
  try {
    return component(props) as ReactElement;
  } finally {
    fake.on = false;
  }
}

/** Joue les effets en attente (et ceux qu'ils ajoutent). */
export function flush(fake: FakeHooks): void {
  for (let k = 0; k < 10 && fake.effects.length > 0; k++) for (const effect of fake.effects.splice(0)) effect();
}

type Props = Record<string, unknown> & { children?: unknown };

/** Tous les éléments de l'arbre rendu (sans déplier les composants), dans l'ordre du document. */
export function elements(node: ReactNode, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) for (const n of node) elements(n as ReactNode, out);
  else if (node && typeof node === 'object' && 'props' in node) {
    const el = node as ReactElement<Props>;
    out.push(el);
    elements(el.props.children, out);
  }
  return out;
}

/** Premier élément dont une propriété vaut la valeur donnée (par exemple `data-testid`). */
export function find(node: ReactNode, key: string, value: unknown): ReactElement<Props> {
  const found = elements(node).find((e) => e.props[key] === value);
  if (!found) throw new Error(`Élément introuvable : ${key}=${String(value)}`);
  return found;
}

export const has = (node: ReactNode, key: string, value: unknown): boolean => elements(node).some((e) => e.props[key] === value);

/** Évènement clavier simulé : ce que lisent les gestionnaires de l'écran. */
export function keyEvent(key: string, mods: { alt?: boolean; ctrl?: boolean; shift?: boolean; code?: string; tag?: string } = {}) {
  const ev = { key, code: mods.code ?? '', altKey: mods.alt ?? false, ctrlKey: mods.ctrl ?? false, metaKey: false, shiftKey: mods.shift ?? false, target: { tagName: mods.tag ?? 'UL', isContentEditable: false }, prevented: false, preventDefault() {
    ev.prevented = true;
  }, stopPropagation() {} };
  return ev;
}

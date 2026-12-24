/**
 * Écran « vivant » pour les essais (la suite n'a ni jsdom ni happy-dom, TB-D13) : de vrais composants React, imbriqués, montés, joués et
 * démontés sans navigateur. Les crochets sont servis par un répartiteur posé sur React le temps du rendu ; chaque composant garde ses
 * états, ses effets et leur nettoyage, comme à l'écran. Quitter un écran puis y revenir est donc un démontage suivi d'un nouveau montage.
 *
 * - `ecran(element)` monte ; `await e.calme()` attend les réponses et refait les rendus ; `e.quitter()` démonte.
 * - Les effets de mise en page (`useLayoutEffect`), qui mesurent le document, ne sont pas joués.
 * - `ref` d'une balise : un faux nœud dont `focus()` est noté dans `e.focus`.
 */
import * as React from 'react';
import type { ReactNode } from 'react';

type Deps = readonly unknown[] | undefined;
interface Slot {
  value?: unknown;
  deps?: Deps;
  cleanup?: (() => void) | undefined;
}
interface Instance {
  type: unknown;
  slots: Slot[];
}
export interface Balise {
  type: string;
  props: Record<string, unknown>;
  enfants: (Balise | string)[];
}

const internals = (React as unknown as Record<string, { H: unknown }>).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE!;
const changed = (a: Deps, b: Deps) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
const symbolOf = (type: unknown): string => String((type as { $$typeof?: symbol } | null)?.$$typeof?.description ?? '');

export class Ecran {
  arbre: Balise = { type: 'racine', props: {}, enfants: [] };
  /** Balises qui ont reçu le focus, dans l'ordre. */
  readonly focus: Record<string, unknown>[] = [];
  #instances = new Map<string, Instance>();
  #nodes = new Map<string, { props: Record<string, unknown>; focus: () => void }>();
  #seen = new Set<string>();
  #effects: (() => void)[] = [];
  #dirty = false;
  #parti = false;

  constructor(private readonly element: ReactNode) {
    this.#rendre();
  }

  #rendre(): void {
    for (let tour = 0; ; tour++) {
      if (tour > 60) throw new Error('Rendu sans fin.');
      this.#dirty = false;
      this.#seen = new Set();
      this.arbre = { type: 'racine', props: {}, enfants: this.#deplier(this.element, '', new Map()) };
      for (const [path, instance] of [...this.#instances]) if (!this.#seen.has(path)) this.#demonter(path, instance);
      for (const effet of this.#effects.splice(0)) effet();
      if (!this.#dirty) return;
    }
  }

  #demonter(path: string, instance: Instance): void {
    this.#instances.delete(path);
    for (const s of instance.slots) s.cleanup?.();
  }

  #deplier(node: unknown, path: string, contexts: ReadonlyMap<unknown, unknown>): (Balise | string)[] {
    if (node === null || node === undefined || typeof node === 'boolean') return [];
    if (typeof node === 'string' || typeof node === 'number') return [String(node)];
    if (Array.isArray(node)) return node.flatMap((n, i) => this.#deplier(n, `${path}/${(n as { key?: unknown } | null)?.key ?? i}`, contexts));
    const el = node as { type: unknown; props: Record<string, unknown> };
    const { type, props } = el;
    if (typeof type === 'string') {
      const ref = props.ref as { current: unknown } | undefined;
      if (ref && typeof ref === 'object') {
        const known = this.#nodes.get(path) ?? { props, focus: () => void this.focus.push(this.#nodes.get(path)!.props) };
        known.props = props;
        this.#nodes.set(path, known);
        ref.current = known;
      }
      return [{ type, props, enfants: this.#deplier(props.children, `${path}/${type}`, contexts) }];
    }
    if (typeof type === 'function') return this.#composant(type as (p: unknown) => unknown, type, props, path, contexts);
    const kind = symbolOf(type);
    if (kind === 'react.forward_ref') return this.#composant((p) => (type as { render: (p: unknown, r: unknown) => unknown }).render(p, props.ref ?? null), type, props, path, contexts);
    if (kind === 'react.memo') return this.#deplier({ type: (type as { type: unknown }).type, props }, path, contexts);
    if (kind === 'react.context') return this.#deplier(props.children, `${path}/ctx`, new Map([...contexts, [type, props.value]]));
    // Fragment, StrictMode, Suspense : leurs enfants.
    return this.#deplier(props.children, `${path}/f`, contexts);
  }

  #composant(joue: (p: unknown) => unknown, type: unknown, props: unknown, path: string, contexts: ReadonlyMap<unknown, unknown>): (Balise | string)[] {
    const at = `${path}<${(type as { name?: string }).name ?? '?'}>`;
    this.#seen.add(at);
    let instance = this.#instances.get(at);
    if (instance && instance.type !== type) {
      this.#demonter(at, instance);
      instance = undefined;
    }
    if (!instance) this.#instances.set(at, (instance = { type, slots: [] }));
    const before = internals.H;
    internals.H = this.#crochets(instance, at, contexts);
    let rendu: unknown;
    try {
      rendu = joue(props);
    } finally {
      internals.H = before;
    }
    return this.#deplier(rendu, at, contexts);
  }

  #crochets(instance: Instance, at: string, contexts: ReadonlyMap<unknown, unknown>) {
    let i = 0;
    const slot = (): Slot => (instance.slots[i++] ??= {});
    const alive = () => this.#instances.get(at) === instance && !this.#parti;
    const useState = (init: unknown) => {
      const s = slot();
      if (!s.value) {
        const cell: { now: unknown; set: (v: unknown) => void } = {
          now: typeof init === 'function' ? (init as () => unknown)() : init,
          set: (v) => {
            const next = typeof v === 'function' ? (v as (p: unknown) => unknown)(cell.now) : v;
            if (Object.is(next, cell.now) || !alive()) return;
            cell.now = next;
            this.#dirty = true;
          },
        };
        s.value = cell;
      }
      const cell = s.value as { now: unknown; set: (v: unknown) => void };
      return [cell.now, cell.set];
    };
    const useMemo = (make: () => unknown, deps?: Deps) => {
      const s = slot();
      if (!('value' in s) || changed(s.deps, deps)) {
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    };
    const useEffect = (fn: () => void | (() => void), deps?: Deps) => {
      const s = slot();
      if (s.value && !changed(s.deps, deps)) return;
      s.value = true;
      s.deps = deps;
      this.#effects.push(() => {
        s.cleanup?.();
        s.cleanup = fn() ?? undefined;
      });
    };
    return {
      useState,
      useReducer: (reduce: (s: unknown, a: unknown) => unknown, init: unknown, make?: (x: unknown) => unknown) => {
        const [now, set] = useState(make ? () => make(init) : init) as [unknown, (v: unknown) => void];
        return [now, (action: unknown) => set((s: unknown) => reduce(s, action))];
      },
      useRef: (init: unknown) => (slot().value ??= { current: init }, instance.slots[i - 1]!.value),
      useMemo,
      useCallback: (fn: unknown, deps?: Deps) => useMemo(() => fn, deps),
      useEffect,
      useLayoutEffect: () => void slot(),
      useInsertionEffect: () => void slot(),
      useImperativeHandle: () => void slot(),
      useDebugValue: () => undefined,
      useId: () => (slot(), `id-${at.replace(/[^A-Za-z0-9]+/g, '-')}-${i}`),
      useContext: (ctx: { _currentValue: unknown }) => (contexts.has(ctx) ? contexts.get(ctx) : ctx._currentValue),
      useSyncExternalStore: (subscribe: (l: () => void) => () => void, read: () => unknown) => {
        const s = slot();
        s.value = read();
        useEffect(() => {
          const look = () => {
            if (!Object.is(read(), s.value) && alive()) this.#dirty = true;
          };
          look();
          return subscribe(look);
        }, [subscribe]);
        return s.value;
      },
      useTransition: () => [false, (fn: () => void) => fn()],
      useDeferredValue: (v: unknown) => v,
    };
  }

  /** Attend les réponses en route et refait les rendus, jusqu'à ce que plus rien ne bouge. */
  async calme(): Promise<this> {
    for (let calmes = 0, tour = 0; calmes < 3; tour++) {
      if (tour > 200) throw new Error('L’écran ne se calme pas.');
      await new Promise((r) => setTimeout(r, 0));
      if (this.#dirty) {
        this.#rendre();
        calmes = 0;
      } else calmes++;
    }
    return this;
  }

  /** Quitte l'écran : démonte tout (les réponses en route n'ont plus d'écran où arriver). */
  quitter(): void {
    this.#parti = true;
    for (const [path, instance] of [...this.#instances]) this.#demonter(path, instance);
  }

  /* ------------------------------------------------------------------------------------------ lire et agir */

  balises(cond: (b: Balise) => boolean = () => true, from: Balise = this.arbre): Balise[] {
    const out: Balise[] = [];
    const walk = (b: Balise | string) => {
      if (typeof b === 'string') return;
      if (cond(b)) out.push(b);
      b.enfants.forEach(walk);
    };
    from.enfants.forEach(walk);
    return out;
  }
  /** Balises qui portent un attribut (`data-turn`…), avec cette valeur si elle est donnée. */
  avec(attribut: string, valeur?: unknown, from?: Balise): Balise[] {
    return this.balises((b) => attribut in b.props && b.props[attribut] !== undefined && (valeur === undefined || b.props[attribut] === valeur), from);
  }
  texte(from: Balise | string = this.arbre): string {
    return typeof from === 'string' ? from : from.enfants.map((e) => this.texte(e)).join('');
  }
  boutons(nom: string, from?: Balise): Balise[] {
    return this.balises((b) => b.type === 'button' && this.texte(b).trim() === nom, from);
  }
  bouton(nom: string, from?: Balise): Balise {
    const b = this.boutons(nom, from)[0];
    if (!b) throw new Error(`Bouton introuvable : « ${nom} ». Boutons : ${this.balises((x) => x.type === 'button').map((x) => this.texte(x)).join(' | ')}`);
    return b;
  }
  /** Champ (`textarea`, `select`, `input`) dont le libellé commence par ce texte. */
  champ(libelle: string): Balise {
    const label = this.balises((b) => b.type === 'label' && this.texte(b).trim().startsWith(libelle))[0];
    const inside = label && this.balises((b) => b.type === 'input', label)[0];
    const champ = inside ?? (label && this.balises((b) => b.props.id === label.props.htmlFor && b.type !== 'label')[0]);
    if (!champ) throw new Error(`Champ introuvable : « ${libelle} ».`);
    return champ;
  }
  async clic(nom: string | Balise, from?: Balise): Promise<void> {
    const b = typeof nom === 'string' ? this.bouton(nom, from) : nom;
    if (b.props.disabled) throw new Error(`Bouton inactif : « ${this.texte(b)} ».`);
    (b.props.onClick as (e: unknown) => void)({ preventDefault: () => undefined, stopPropagation: () => undefined });
    await this.calme();
  }
  async ecrire(libelle: string, value: string): Promise<void> {
    (this.champ(libelle).props.onChange as (e: unknown) => void)({ target: { value }, currentTarget: { value } });
    await this.calme();
  }
  async cocher(libelle: string, checked = true): Promise<void> {
    (this.champ(libelle).props.onChange as (e: unknown) => void)({ target: { checked }, currentTarget: { checked } });
    await this.calme();
  }
  async touche(libelle: string, key: string, mods: { ctrlKey?: boolean } = {}): Promise<void> {
    (this.champ(libelle).props.onKeyDown as (e: unknown) => void)({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods, preventDefault: () => undefined, stopPropagation: () => undefined });
    await this.calme();
  }
}

/** Monte un écran et attend ses premières lectures. */
export const ecran = (element: ReactNode): Promise<Ecran> => new Ecran(element).calme();

/** Pont `window.projectOs` d'essai : chaque méthode est servie par `repond` ; une erreur levée devient un refus du service. */
export class PontEssai {
  readonly appels: { method: string; params: unknown }[] = [];
  readonly #listeners = new Map<string, Set<(p: unknown) => void>>();
  constructor(public repond: (method: string, params: never) => unknown) {
    (globalThis as unknown as { window: object }).window = Object.assign((globalThis as { window?: object }).window ?? {}, { projectOs: this });
  }
  readonly platform = 'linux';
  readonly invoke = async (method: string, params: unknown) => {
    this.appels.push({ method, params });
    try {
      return { ok: true, data: await this.repond(method, params as never) };
    } catch (e) {
      const err = e as { code?: string; message: string };
      return { ok: false, error: { code: err.code ?? 'INTERNAL', message: err.message } };
    }
  };
  readonly on = (event: string, listener: (p: unknown) => void) => {
    const set = this.#listeners.get(event) ?? new Set();
    this.#listeners.set(event, set.add(listener));
    return () => void set.delete(listener);
  };
  emettre(event: string, payload: unknown): void {
    for (const l of [...(this.#listeners.get(event) ?? [])]) l(payload);
  }
  de(method: string): unknown[] {
    return this.appels.filter((a) => a.method === method).map((a) => a.params);
  }
}

/** Réponse à rendre plus tard (service lent). */
export function plusTard<T>(): { promesse: Promise<T>; rendre: (v: T) => void; refuser: (e: unknown) => void } {
  let rendre!: (v: T) => void;
  let refuser!: (e: unknown) => void;
  const promesse = new Promise<T>((ok, ko) => {
    rendre = ok;
    refuser = ko;
  });
  return { promesse, rendre, refuser };
}

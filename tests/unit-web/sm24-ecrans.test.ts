/**
 * SM-24 — écrans : `StepPoints` (D7 de SM-22 : retrait refusé ou dit) et `ProblemSummary` (chaque problème mène à l'élément).
 * Composants appelés comme fonctions, crochets React tenus par l'essai (harnais de `sm14-ecrans-points`). Aucun appel au noyau.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined, confirm: () => false };

const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => void)[],
    slot(): Slot {
      const s = (f.slots[f.i] ??= { has: false, value: undefined });
      f.i += 1;
      return s;
    },
    useState(init: unknown): [unknown, (v: unknown) => void] {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        const setter = (v: unknown) => {
          (s.value as [unknown, unknown])[0] = typeof v === 'function' ? (v as (p: unknown) => unknown)((s.value as [unknown])[0]) : v;
        };
        s.value = [typeof init === 'function' ? (init as () => unknown)() : init, setter];
      }
      const [value, setter] = s.value as [unknown, (v: unknown) => void];
      return [value, setter];
    },
    useRef(init: unknown) {
      const s = f.slot();
      if (!s.has) {
        s.has = true;
        s.value = { current: init };
      }
      return s.value;
    },
    useMemo(make: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (!s.has || changed(s.deps, deps)) {
        s.has = true;
        s.value = make();
        s.deps = deps;
      }
      return s.value;
    },
    useCallback(fn: unknown, deps?: readonly unknown[]) {
      return f.useMemo(() => fn, deps);
    },
    useEffect(run: () => unknown, deps?: readonly unknown[]) {
      const s = f.slot();
      if (s.has && !changed(s.deps, deps)) return;
      s.has = true;
      s.deps = deps;
      f.effects.push(() => void run());
    },
    useContext: () => null,
    unmount() {
      f.slots = [];
      f.effects = [];
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useCallback' | 'useEffect' | 'useContext') => {
    const theirs = real[name] as unknown as (...a: unknown[]) => unknown;
    const mine = fake[name] as unknown as (...a: unknown[]) => unknown;
    return (...a: unknown[]) => (fake.on ? mine(...a) : theirs(...a));
  };
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: either('useCallback'), useEffect: either('useEffect'), useContext: either('useContext') };
});

import { base } from '../helpers/sm24-methodes';

const { StepPoints } = await import('../../src/renderer/features/studio/StepPoints');
const { ProblemSummary } = await import('../../src/renderer/features/studio/ProblemSummary');
const { Button } = await import('../../src/renderer/components/ui');

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type El = { type: unknown; props: Record<string, any> };
const findAll = (node: unknown, keep: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, keep, out);
  else if (isValidElement(node)) {
    const el = node as unknown as El;
    if (keep(el)) out.push(el);
    for (const v of Object.values(el.props)) findAll(v, keep, out);
  }
  return out;
};
const texte = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(texte).join('');
  if (isValidElement(node)) return texte((node as unknown as El).props.children);
  return '';
};
const rendre = <P>(composant: (p: P) => unknown, props: P): El => {
  fake.i = 0;
  fake.on = true;
  try {
    return composant(props) as El;
  } finally {
    fake.on = false;
  }
};
const monte = (def: MethodDefinition, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(StepPoints, { def, stepKey: 'etude', canEdit: true, onChange });
const boutons = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label);

beforeEach(() => fake.unmount());

describe('SM-24 D7 — StepPoints : retirer un point', () => {
  it('un point cité par une règle de la méthode : refus dit à l’écran, la méthode ne change pas', () => {
    const recu: MethodDefinition[] = [];
    let tree = monte(base() as MethodDefinition, (d) => recu.push(d));
    // le deuxième point (« Revue des risques ») est ajouté par la règle « Données personnelles »
    (boutons(tree, 'Retirer')[1]!.props.onClick as () => void)();
    expect(recu).toHaveLength(0);
    tree = monte(base() as MethodDefinition, (d) => recu.push(d));
    const alerte = findAll(tree, (e) => e.props.role === 'alert')[0];
    expect(alerte, 'phrase de refus affichée').toBeDefined();
    expect(texte(alerte)).toBe('Ce point est cité par la règle de la méthode « Données personnelles » : modifiez-la d’abord.');
  });

  it('un point non cité : retiré, et l’écran dit les documents et les réunions qui s’en détachent', () => {
    const d: Souple = base();
    d.expectedMeetings.push({ id: 'reu_revue', label: 'Réunion de revue', phase: 'etude', point: 'pt_revue', obligation: 'optional' });
    const recu: MethodDefinition[] = [];
    let tree = monte(d as MethodDefinition, (x) => recu.push(x));
    (boutons(tree, 'Retirer')[0]!.props.onClick as () => void)();
    expect((recu.at(-1)!.phases[0] as Souple).points.map((p: Souple) => p.id)).toEqual(['pt_option']);
    tree = monte(d as MethodDefinition, (x) => recu.push(x));
    const info = findAll(tree, (e) => e.props.role === 'status')[0];
    expect(texte(info)).toBe('Point « Revue intermédiaire » retiré. Il ne demande plus le document « Dossier d’étude » et la réunion « Réunion de revue ». Ce qui reste obligatoire sera contrôlé à la sortie de l’étape.');
  });
});

describe('SM-24 — ProblemSummary : les problèmes neufs mènent à l’élément', () => {
  it('chaque problème est un bouton dont le nom accessible contient le message ; le clic donne le problème (donc son chemin)', () => {
    const problems = [
      { severity: 'check' as const, message: 'L’étape « Demande » n’a aucun point de validation.', path: 'phases[0]', target: 'step' as const },
      { severity: 'check' as const, message: 'La règle de la méthode « Sans effet » n’a aucun effet.', path: 'conditionalRules[1]', target: 'rule' as const },
    ];
    const clics: unknown[] = [];
    const tree = rendre(ProblemSummary, { problems, onGo: (p: unknown) => clics.push(p) });
    const boutonsGo = findAll(tree, (e) => e.type === 'button');
    expect(boutonsGo.map((b) => b.props['aria-label'])).toEqual([
      'Aller à l’étape — L’étape « Demande » n’a aucun point de validation.',
      'Aller à la règle de la méthode — La règle de la méthode « Sans effet » n’a aucun effet.',
    ]);
    (boutonsGo[1]!.props.onClick as () => void)();
    expect(clics).toEqual([problems[1]]);
  });
});

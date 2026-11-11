/**
 * SM-20 — écrans des réunions attendues (critères (1) et (2) du plan ; ARB-I-09, ARB-R-30, §3.6). Seul essai du lot qui monte un écran :
 * `StepMeetings` est appelé comme une fonction, crochets React tenus par l'essai (harnais de `sm17-ecrans-documents`), aucun appel au
 * noyau. Accessibilité (clavier, 1024×640, 1366×768) : e2e `sm20-reunions-attendues`.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import source from '../../src/renderer/features/studio/StepMeetings.tsx?raw';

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
const { StepMeetings } = await import('../../src/renderer/features/studio/StepMeetings');
const { StepDeliverables } = await import('../../src/renderer/features/studio/StepDeliverables');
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
/** v2 : « cadrage » porte un point obligatoire ; trois réunions (obligatoire sur un point, facultative avec rôle, fin de projet) ; contrôle des présences en option. */
const v2 = (presences?: boolean): MethodDefinition => {
  const d: Souple = { ...structuredClone(phasesMethod), key: 'user.sm20_ecran', formatVersion: 2 };
  d.phases[0].points = [{ id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [] }];
  d.projectRoles = [{ key: 'sponsor', label: 'Sponsor' }];
  d.modules = {
    meetings: {
      meetingTypes: [{ key: 'copil', label: 'Comité de pilotage', sections: [{ key: 'faits', kind: 'facts', title: 'Faits' }] }],
      ...(presences === undefined ? {} : { attendanceCheck: presences }),
    },
  };
  d.expectedMeetings = [
    { id: 'reu_lancement', label: 'Réunion de lancement', objective: 'Lancer le projet', meetingType: 'copil', phase: 'cadrage', point: 'pt_revue', roles: ['sponsor'], obligation: 'required' },
    { id: 'reu_point', label: 'Point d’équipe', phase: 'cadrage', obligation: 'optional' },
    { id: 'reu_bilan', label: 'Bilan du projet', phase: null, obligation: 'required' },
  ];
  return d as MethodDefinition;
};
const monte = (def: MethodDefinition, stepKey: string | null = 'cadrage', canEdit = true, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(StepMeetings, { def, stepKey, canEdit, onChange });
const champ = (tree: El, type: string, label: string) => findAll(tree, (e) => e.type === type && String(e.props['aria-label']) === label)[0];
const boutons = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label);
const change = (el: El | undefined, value: unknown) => (el!.props.onChange as (e: unknown) => void)({ target: { value } });

beforeEach(() => fake.unmount());

describe('SM-20 (1) — la liste des réunions d’une étape, écrite en toutes lettres', () => {
  it('chaque réunion : son nom, son objectif, son type, ses rôles, son obligation, le point qui la demande ; aucune clé', () => {
    const t = texte(monte(v2()));
    for (const mot of ['Réunion de lancement', 'Lancer le projet', 'Comité de pilotage', 'Sponsor', 'Obligatoire', 'Facultative', 'Revue de cadrage', 'Point d’équipe']) expect(t, mot).toContain(mot);
    expect(t).not.toContain('Bilan du projet'); // fin de projet : une autre section
    for (const interdit of ['reu_lancement', 'copil', 'pt_revue', 'sponsor', 'meetingType', 'expectedMeetings', 'terminée', '(s)']) expect(t, interdit).not.toContain(interdit);
  });
  it('la fin du projet a sa propre liste', () => {
    const t = texte(monte(v2(), null));
    expect(t).toContain('Bilan du projet');
    expect(t).not.toContain('Réunion de lancement');
    expect(t).toMatch(/fin du projet/i);
  });
  it('une étape sans réunion : une phrase, et le bouton pour en ajouter', () => {
    const tree = monte(v2(), 'realisation');
    expect(texte(tree)).toMatch(/Aucune réunion/);
    expect(boutons(tree, 'Ajouter une réunion')).toHaveLength(1);
  });
});

describe('SM-20 (1) — saisir : ajouter, nommer, objectif, type, rôles, obligation, point, retirer', () => {
  it('ajouter une réunion à l’étape ; elle est facultative', () => {
    const recu: MethodDefinition[] = [];
    (boutons(monte(v2(), 'realisation', true, (d) => recu.push(d)), 'Ajouter une réunion')[0]!.props.onClick as () => void)();
    expect(recu.at(-1)!.expectedMeetings!.at(-1)).toMatchObject({ phase: 'realisation', obligation: 'optional' });
  });
  it('nom, obligation, type, point : un champ nommé par la réunion, une liste en toutes lettres', () => {
    const recu: MethodDefinition[] = [];
    const tree = monte(v2(), 'cadrage', true, (d) => recu.push(d));
    change(champ(tree, 'input', 'Nom de la réunion « Point d’équipe »'), 'Point hebdomadaire');
    expect(recu.at(-1)!.expectedMeetings!.find((m) => m.id === 'reu_point')!.label).toBe('Point hebdomadaire');
    const obligation = champ(tree, 'select', 'Obligation de la réunion « Point d’équipe »');
    expect(findAll(obligation, (e) => e.type === 'option').map((o) => texte(o.props.children))).toEqual(['Facultative', 'Obligatoire']);
    change(obligation, 'required');
    expect(recu.at(-1)!.expectedMeetings!.find((m) => m.id === 'reu_point')!.obligation).toBe('required');
    change(champ(tree, 'select', 'Type de la réunion « Point d’équipe »'), 'copil');
    expect(recu.at(-1)!.expectedMeetings!.find((m) => m.id === 'reu_point')!.meetingType).toBe('copil');
    const point = champ(tree, 'select', 'Point de validation qui demande la réunion « Point d’équipe »');
    expect(findAll(point, (e) => e.type === 'option').map((o) => texte(o.props.children))).toEqual(['La sortie de l’étape', 'Revue de cadrage']);
    change(point, 'pt_revue');
    expect(recu.at(-1)!.expectedMeetings!.find((m) => m.id === 'reu_point')!.point).toBe('pt_revue');
  });
  it('retirer une réunion : un bouton nommé', () => {
    const recu: MethodDefinition[] = [];
    (boutons(monte(v2(), 'cadrage', true, (d) => recu.push(d)), 'Retirer')[0]!.props.onClick as () => void)();
    expect(recu.at(-1)!.expectedMeetings!.map((m) => m.id)).toEqual(['reu_point', 'reu_bilan']);
  });
});

describe('SM-20 (3) — contrôle des présences : une case, cochée par défaut', () => {
  const case_ = (tree: El) => findAll(tree, (e) => e.type === 'input' && e.props.type === 'checkbox' && /présences/.test(String(e.props['aria-label'])))[0];
  it('cochée quand l’option est absente ; décochée quand elle vaut faux ; mot simple', () => {
    expect(case_(monte(v2()))!.props.checked).toBe(true);
    expect(case_(monte(v2(false)))!.props.checked).toBe(false);
    expect(texte(monte(v2()))).toMatch(/présences/);
  });
  it('décocher écrit « faux » dans le bloc des réunions ; recocher retire l’option (absent = actif)', () => {
    const recu: MethodDefinition[] = [];
    (case_(monte(v2(), 'cadrage', true, (d) => recu.push(d)))!.props.onChange as (e: unknown) => void)({ target: { checked: false } });
    expect((recu.at(-1)!.modules as Souple).meetings.attendanceCheck).toBe(false);
    (case_(monte(v2(false), 'cadrage', true, (d) => recu.push(d)))!.props.onChange as (e: unknown) => void)({ target: { checked: true } });
    expect((recu.at(-1)!.modules as Souple).meetings).not.toHaveProperty('attendanceCheck');
  });
});

describe('SM-20 — sans droit d’écrire : rien ne s’édite, tout reste écrit', () => {
  it('aucun champ ni bouton ; le texte garde nom, obligation, type, point', () => {
    const tree = monte(v2(), 'cadrage', false);
    expect(findAll(tree, (e) => e.type === 'select' || e.type === 'input' || e.type === Button)).toHaveLength(0);
    const t = texte(tree);
    for (const mot of ['Réunion de lancement', 'Obligatoire', 'Facultative', 'Comité de pilotage', 'Revue de cadrage']) expect(t).toContain(mot);
  });
});

describe('SM-20 — mots (§3.6)', () => {
  it('le source n’emploie ni « terminé », ni « (s) », ni « règle » seul dans un texte à l’écran', () => {
    const visibles = source.split('\n').filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/*')).join('\n');
    expect(visibles).not.toMatch(/\(s\)/);
    expect(visibles).not.toMatch(/[Tt]erminée?/);
    expect(visibles).not.toMatch(/[Ll]ivrables?/);
  });
});

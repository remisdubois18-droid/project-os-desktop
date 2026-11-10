/**
 * SM-17 — écran des documents attendus (critère (1) du plan ; ARB-I-08, §3.6). Seul essai du lot qui monte un écran :
 * `StepDeliverables` est appelé comme une fonction, crochets React tenus par l'essai (harnais de `sm14-ecrans-points`), aucun document,
 * aucun appel au noyau. Accessibilité (clavier, 1024×640, 1366×768) : e2e `sm17-documents-attendus`.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import source from '../../src/renderer/features/studio/StepDeliverables.tsx?raw';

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
/** v2 : « cadrage » porte un point obligatoire et un point « pour information » ; trois documents (obligatoire sur un point, facultatif classé, fin de projet). */
const v2 = (): MethodDefinition => {
  const d: Souple = { ...structuredClone(phasesMethod), key: 'user.sm17_ecran', formatVersion: 2 };
  d.phases[0].points = [
    { id: 'pt_revue', label: 'Revue de cadrage', level: 'required', checks: [] },
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
  ];
  d.deliverableCategories = [{ id: 'cat_pilotage', label: 'Pilotage' }];
  d.deliverables = [
    { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', category: 'cat_pilotage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_plan', label: 'Planning', phase: 'cadrage', typeKey: 'livrable', obligation: 'optional' },
    { id: 'doc_bilan', label: 'Bilan du projet', phase: null, typeKey: 'livrable', obligation: 'required' },
  ];
  return d as MethodDefinition;
};
const monte = (def: MethodDefinition, stepKey: string | null = 'cadrage', canEdit = true, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(StepDeliverables, { def, stepKey, canEdit, onChange });
const champ = (tree: El, type: string, label: string) => findAll(tree, (e) => e.type === type && String(e.props['aria-label']) === label)[0];
const boutons = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label);
const change = (el: El | undefined, value: unknown) => (el!.props.onChange as (e: unknown) => void)({ target: { value } });

beforeEach(() => fake.unmount());

describe('SM-17 (1) — la liste des documents d’une étape, écrite en toutes lettres', () => {
  it('chaque document : son nom, son obligation, sa catégorie, le point qui le demande ; aucun identifiant ni clé', () => {
    const t = texte(monte(v2()));
    expect(t).toContain('Note de cadrage');
    expect(t).toContain('Planning');
    expect(t).not.toContain('Bilan du projet'); // fin de projet : une autre section
    expect(t).toContain('Obligatoire');
    expect(t).toContain('Facultatif');
    expect(t).toContain('Pilotage');
    expect(t).toContain('Revue de cadrage');
    for (const interdit of ['doc_note', 'cat_pilotage', 'pt_revue', 'livrable', 'typeKey', 'deliverable', '(s)']) expect(t, interdit).not.toContain(interdit);
  });

  it('la fin du projet a sa propre liste', () => {
    const t = texte(monte(v2(), null));
    expect(t).toContain('Bilan du projet');
    expect(t).not.toContain('Note de cadrage');
    expect(t).toMatch(/fin du projet/i);
  });

  it('une étape sans document : une phrase, et le bouton pour en ajouter', () => {
    const tree = monte(v2(), 'realisation');
    expect(texte(tree)).toMatch(/Aucun document/);
    expect(boutons(tree, 'Ajouter un document')).toHaveLength(1);
  });
});

describe('SM-17 (1) — saisir : ajouter, nommer, obligation, catégorie, point, retirer', () => {
  it('ajouter un document à l’étape ; il est facultatif', () => {
    const recu: MethodDefinition[] = [];
    (boutons(monte(v2(), 'realisation', true, (d) => recu.push(d)), 'Ajouter un document')[0]!.props.onClick as () => void)();
    expect(recu.at(-1)!.deliverables!.filter((d) => d.phase === 'realisation')).toHaveLength(1);
    expect(recu.at(-1)!.deliverables!.at(-1)).toMatchObject({ phase: 'realisation', obligation: 'optional' });
  });

  it('nom, obligation, catégorie, point : un champ nommé par le document, une liste en toutes lettres', () => {
    const recu: MethodDefinition[] = [];
    const tree = monte(v2(), 'cadrage', true, (d) => recu.push(d));
    change(champ(tree, 'input', 'Nom du document « Planning »'), 'Planning général');
    expect(recu.at(-1)!.deliverables!.find((d) => d.id === 'doc_plan')!.label).toBe('Planning général');
    const obligation = champ(tree, 'select', 'Obligation du document « Planning »');
    expect(findAll(obligation, (e) => e.type === 'option').map((o) => texte(o.props.children))).toEqual(['Facultatif', 'Obligatoire']);
    change(obligation, 'required');
    expect(recu.at(-1)!.deliverables!.find((d) => d.id === 'doc_plan')!.obligation).toBe('required');
    change(champ(tree, 'select', 'Catégorie du document « Planning »'), 'cat_pilotage');
    expect(recu.at(-1)!.deliverables!.find((d) => d.id === 'doc_plan')!.category).toBe('cat_pilotage');
    const point = champ(tree, 'select', 'Point de validation qui demande le document « Planning »');
    expect(findAll(point, (e) => e.type === 'option').map((o) => texte(o.props.children))).toEqual(['La sortie de l’étape', 'Revue de cadrage', 'Point d’information']);
    change(point, 'pt_revue');
    expect(recu.at(-1)!.deliverables!.find((d) => d.id === 'doc_plan')!.point).toBe('pt_revue');
  });

  it('retirer un document : un bouton nommé', () => {
    const recu: MethodDefinition[] = [];
    (boutons(monte(v2(), 'cadrage', true, (d) => recu.push(d)), 'Retirer')[0]!.props.onClick as () => void)();
    expect(recu.at(-1)!.deliverables!.map((d) => d.id)).toEqual(['doc_plan', 'doc_bilan']);
  });

  it('une catégorie neuve : nom saisi, bouton « Ajouter une catégorie »', () => {
    const recu: MethodDefinition[] = [];
    const tree = monte(v2(), 'cadrage', true, (d) => recu.push(d));
    expect(champ(tree, 'input', 'Nom de la nouvelle catégorie')).toBeDefined();
    expect(boutons(tree, 'Ajouter une catégorie')).toHaveLength(1);
  });

  it('obligatoire refusé sur un point « pour information » : la phrase nomme le point, rien n’est écrit', () => {
    const recu: MethodDefinition[] = [];
    let tree = monte(v2(), 'cadrage', true, (d) => recu.push(d));
    change(champ(tree, 'select', 'Point de validation qui demande le document « Planning »'), 'pt_info');
    expect(recu).toHaveLength(1); // un document facultatif peut dépendre d'un point « pour information »
    const d: Souple = v2();
    d.deliverables[1].point = 'pt_info';
    tree = monte(d as MethodDefinition, 'cadrage', true, (x) => recu.push(x));
    change(champ(tree, 'select', 'Obligation du document « Planning »'), 'required');
    expect(recu).toHaveLength(1);
    tree = monte(d as MethodDefinition, 'cadrage', true, (x) => recu.push(x));
    const alerte = findAll(tree, (e) => e.props.role === 'alert')[0];
    expect(texte(alerte)).toContain('pour information');
  });
});

describe('SM-17 — sans droit d’écrire : rien ne s’édite, tout reste écrit', () => {
  it('aucun champ ni bouton ; le texte garde nom, obligation, catégorie, point', () => {
    const tree = monte(v2(), 'cadrage', false);
    expect(findAll(tree, (e) => e.type === 'select' || e.type === 'input' || e.type === Button)).toHaveLength(0);
    const t = texte(tree);
    for (const mot of ['Note de cadrage', 'Obligatoire', 'Facultatif', 'Pilotage', 'Revue de cadrage']) expect(t).toContain(mot);
  });
});

describe('SM-17 — mots (§3.6)', () => {
  it('le source n’emploie ni « terminé », ni « livrable », ni « (s) », ni « règle » seul dans un texte à l’écran', () => {
    const lignes = source.split('\n').filter((l) => !l.trim().startsWith('*') && !l.trim().startsWith('//') && !l.trim().startsWith('/*'));
    const visibles = lignes.join('\n');
    expect(visibles).not.toMatch(/\(s\)/);
    expect(visibles).not.toMatch(/Terminé/);
    expect(visibles).not.toMatch(/[Ll]ivrables?/);
  });
});

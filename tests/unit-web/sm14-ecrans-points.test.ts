/**
 * SM-14 — écrans des points de validation (critères (4), (5) et (7) d'ARBITRAGE ; L2 de SM-13). Seul essai du lot qui monte un écran :
 * `StepPoints` et `MilestoneEditor` sont appelés comme fonctions, crochets React tenus par l'essai (harnais de `sm13-ecrans-v2`),
 * aucun document, aucun appel au noyau. Accessibilité (clavier, 1024×640, 1366×768) : e2e `sm14-points`.
 */
import { isValidElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { STEP_COLORS } from '../../src/core/studio/milestone-editing';
import source from '../../src/renderer/features/studio/StepPoints.tsx?raw';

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
    useId: () => 'id-essai',
    unmount() {
      f.slots = [];
      f.effects = [];
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useCallback' | 'useEffect' | 'useContext' | 'useId') => {
    const theirs = real[name] as unknown as (...a: unknown[]) => unknown;
    const mine = fake[name] as unknown as (...a: unknown[]) => unknown;
    return (...a: unknown[]) => (fake.on ? mine(...a) : theirs(...a));
  };
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: either('useCallback'), useEffect: either('useEffect'), useContext: either('useContext'), useId: either('useId') };
});

const { StepColor, StepPoints } = await import('../../src/renderer/features/studio/StepPoints');
const { MilestoneEditor } = await import('../../src/renderer/features/studio/MilestoneEditor');
const { Button } = await import('../../src/renderer/components/ui');

type Souple = any;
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

/** v2 : deux points à la première étape, un « pour information », un « obligatoire » demandé par un document obligatoire. */
const v2 = (): MethodDefinition => {
  const d: Souple = { ...structuredClone(phasesMethod), key: 'user.sm14_ecran', formatVersion: 2 };
  d.deliverables = [{ id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', point: 'pt_revue', typeKey: 'livrable', obligation: 'required' }];
  d.phases[0].points = [
    { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
    { id: 'pt_revue', label: 'Revue de cadrage', level: 'required', derogable: true, checks: [] },
  ];
  return d as MethodDefinition;
};
const monte = (def: MethodDefinition, canEdit = true, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(StepPoints, { def, stepKey: 'cadrage', canEdit, onChange });
const selectNiveau = (tree: El, label: string) => findAll(tree, (e) => e.type === 'select' && String(e.props['aria-label']).startsWith('Niveau') && String(e.props['aria-label']).includes(label))[0];
const boutons = (tree: El, label: string) => findAll(tree, (e) => e.type === Button && texte(e.props.children) === label);

beforeEach(() => fake.unmount());

describe('SM-14 (1) — deux points par étape, deux niveaux écrits en toutes lettres', () => {
  it('chaque point a son niveau (« Pour information » ou « Obligatoire ») ; le prérequis et l’exception se règlent par `MilestoneEditor`', () => {
    const tree = monte(v2());
    const editeurs = findAll(tree, (e) => e.type === MilestoneEditor);
    expect(editeurs).toHaveLength(2);
    expect(selectNiveau(tree, 'Point d’information')?.props.value).toBe('info');
    expect(selectNiveau(tree, 'Revue de cadrage')?.props.value).toBe('required');
    const options = findAll(selectNiveau(tree, 'Revue de cadrage'), (e) => e.type === 'option').map((o) => texte(o.props.children));
    expect(options).toEqual(['Pour information', 'Obligatoire']);
    // L'exception justifiée n'a de sens que pour un point « obligatoire ».
    expect(editeurs[0]!.props.exceptionAllowed).toBe(false);
    expect(editeurs[1]!.props.exceptionAllowed).not.toBe(false);
    // Un point d'étape est toujours au format 2 : ses prérequis reçoivent un identifiant.
    expect(editeurs.every((e) => e.props.withIds === true)).toBe(true);
  });

  it('retoucher un point remplace ce point dans la méthode, sans toucher aux autres', () => {
    const recu: MethodDefinition[] = [];
    const tree = monte(v2(), true, (d) => recu.push(d));
    const editeur = findAll(tree, (e) => e.type === MilestoneEditor)[1]!;
    editeur.props.onChange({ id: 'pt_revue', label: 'Revue finale', level: 'required', derogable: true, checks: [] });
    const points = (recu[0]!.phases[0] as Souple).points;
    expect(points.map((p: Souple) => [p.id, p.label])).toEqual([['pt_info', 'Point d’information'], ['pt_revue', 'Revue finale']]);
  });

  it('ajouter, monter, descendre, retirer : un bouton chacun, au clavier', () => {
    const recu: MethodDefinition[] = [];
    const tree = monte(v2(), true, (d) => recu.push(d));
    (boutons(tree, 'Ajouter un point de validation')[0]!.props.onClick as () => void)();
    expect((recu.at(-1)!.phases[0] as Souple).points).toHaveLength(3);
    (boutons(tree, 'Descendre')[0]!.props.onClick as () => void)();
    expect((recu.at(-1)!.phases[0] as Souple).points.map((p: Souple) => p.id)).toEqual(['pt_revue', 'pt_info']);
    (boutons(tree, 'Retirer')[1]!.props.onClick as () => void)();
    expect((recu.at(-1)!.phases[0] as Souple).points.map((p: Souple) => p.id)).toEqual(['pt_info']);
    expect(boutons(tree, 'Monter')[0]!.props.disabled).toBe(true);
    expect(boutons(tree, 'Descendre')[1]!.props.disabled).toBe(true);
  });

  it('sans droit d’écrire : aucun champ ni bouton d’écriture, les niveaux restent écrits', () => {
    const tree = monte(v2(), false);
    expect(findAll(tree, (e) => e.type === 'select')).toHaveLength(0);
    expect(findAll(tree, (e) => e.type === Button)).toHaveLength(0);
    const t = texte(tree);
    expect(t).toContain('Pour information');
    expect(t).toContain('Obligatoire');
  });
});

describe('SM-14 (4) — « pour information » refusé quand un document obligatoire demande le point', () => {
  it('le niveau ne change pas ; la phrase nomme le document ; elle disparaît quand le niveau est rétabli', () => {
    const recu: MethodDefinition[] = [];
    let tree = monte(v2(), true, (d) => recu.push(d));
    (selectNiveau(tree, 'Revue de cadrage')!.props.onChange as (e: unknown) => void)({ target: { value: 'info' } });
    expect(recu).toHaveLength(0);
    tree = monte(v2(), true, (d) => recu.push(d));
    const alerte = findAll(tree, (e) => e.props.role === 'alert')[0];
    expect(alerte, 'phrase de refus affichée').toBeDefined();
    expect(texte(alerte)).toContain('Note de cadrage');
    (selectNiveau(tree, 'Point d’information')!.props.onChange as (e: unknown) => void)({ target: { value: 'required' } });
    expect((recu.at(-1)!.phases[0] as Souple).points[0].level).toBe('required');
  });
});

// ERG-20 (audit du 21/12/2026) : la couleur est sortie de `StepPoints` dans `StepColor` (rendu par `StepPanel` sous le nom de l'étape).
// En édition, le nom de la couleur est l'option choisie de la liste (plus de `.studio-color-name` à côté) ; en lecture seule, il est
// écrit dans `.studio-color-name`. L'échantillon n'existe que si une couleur est choisie, toujours caché aux lecteurs d'écran.
describe('SM-14 (5) — la couleur n’est jamais seule', () => {
  const avecCouleur = (value: string | undefined): MethodDefinition => {
    const d: Souple = v2();
    if (value) d.phases[0].color = value;
    return d;
  };
  const couleur = (def: MethodDefinition, canEdit = true, onChange: (d: MethodDefinition) => void = () => undefined) => rendre(StepColor, { def, stepKey: 'cadrage', canEdit, onChange });
  /** Nom écrit : en édition, le texte de l'option choisie (une seule option porte la valeur) ; en lecture seule, `.studio-color-name`. */
  const nomAffiche = (tree: El): string => {
    const liste = findAll(tree, (e) => e.type === 'select')[0];
    if (liste) {
      const choisie = findAll(liste, (e) => e.type === 'option' && e.props.value === liste.props.value);
      expect(choisie, 'une option porte la valeur de la liste').toHaveLength(1);
      return texte(choisie[0]!.props.children);
    }
    return texte(findAll(tree, (e) => String(e.props.className ?? '').includes('studio-color-name'))[0]);
  };
  const echantillons = (tree: El) => findAll(tree, (e) => String(e.props.className ?? '').includes('studio-swatch'));

  it('chaque couleur de la liste est écrite avec son nom, à côté d’un échantillon caché aux lecteurs d’écran', () => {
    expect(STEP_COLORS).toHaveLength(8);
    for (const c of STEP_COLORS) {
      for (const canEdit of [true, false]) {
        fake.unmount();
        const tree = couleur(avecCouleur(c.value), canEdit);
        expect(nomAffiche(tree), `${c.name} (${canEdit ? 'édition' : 'lecture'})`).toBe(c.name);
        const echantillon = echantillons(tree);
        expect(echantillon).toHaveLength(1);
        expect(echantillon[0]!.props['aria-hidden']).toBe(true);
      }
    }
    // En édition, la liste est nommée par son libellé visible.
    fake.unmount();
    const tree = couleur(avecCouleur(STEP_COLORS[0]!.value));
    const libelle = findAll(tree, (e) => e.type === 'label')[0]!;
    expect(texte(libelle.props.children)).toBe('Couleur de l’étape');
    expect(libelle.props.htmlFor).toBe(findAll(tree, (e) => e.type === 'select')[0]!.props.id);
  });

  it('une couleur de la liste écrite avec une autre casse (méthode reçue) garde son nom, en édition comme en lecture', () => {
    const c = STEP_COLORS.find((x) => x.value !== x.value.toUpperCase()) ?? STEP_COLORS[0]!;
    const autreCasse = c.value === c.value.toUpperCase() ? c.value.toLowerCase() : c.value.toUpperCase();
    for (const canEdit of [true, false]) {
      fake.unmount();
      const tree = couleur(avecCouleur(autreCasse), canEdit);
      expect(nomAffiche(tree), canEdit ? 'édition' : 'lecture').toBe(c.name);
      expect(echantillons(tree)).toHaveLength(1);
    }
  });

  it('sans couleur : « Aucune » ; couleur inconnue : « Couleur personnalisée ‹valeur› »', () => {
    for (const canEdit of [true, false]) {
      fake.unmount();
      const sans = couleur(avecCouleur(undefined), canEdit);
      expect(nomAffiche(sans)).toBe('Aucune');
      expect(echantillons(sans), 'aucun échantillon sans couleur').toHaveLength(0);
      fake.unmount();
      expect(nomAffiche(couleur(avecCouleur('#123456'), canEdit))).toBe('Couleur personnalisée #123456');
    }
  });

  it('choisir une couleur pose sa valeur sur l’étape ; « Aucune » la retire ; en lecture seule le nom reste écrit', () => {
    const recu: MethodDefinition[] = [];
    const tree = couleur(avecCouleur(undefined), true, (d) => recu.push(d));
    const liste = findAll(tree, (e) => e.type === 'select')[0]!;
    (liste.props.onChange as (e: unknown) => void)({ target: { value: STEP_COLORS[1]!.value } });
    expect(recu.at(-1)!.phases[0]!.color).toBe(STEP_COLORS[1]!.value);
    (liste.props.onChange as (e: unknown) => void)({ target: { value: '' } });
    expect(recu.at(-1)!.phases[0]).not.toHaveProperty('color');
    fake.unmount();
    const lecture = couleur(avecCouleur(STEP_COLORS[3]!.value), false);
    expect(findAll(lecture, (e) => e.type === 'select')).toHaveLength(0);
    expect(nomAffiche(lecture)).toBe(STEP_COLORS[3]!.name);
  });

  it('la couleur n’est plus dans `StepPoints` (une seule liste de couleurs dans le panneau)', () => {
    expect(findAll(monte(avecCouleur(STEP_COLORS[0]!.value)), (e) => e.type === 'select' && String(e.props['aria-label'] ?? '').startsWith('Couleur'))).toHaveLength(0);
  });
});

describe('SM-14 (7 d’ARBITRAGE) — aucun écran ni aucun texte ne propose « bloquant » comme niveau d’un point', () => {
  it('ni dans le texte rendu, ni dans les options de niveau, ni dans la source de l’écran', () => {
    const tree = monte(v2());
    expect(texte(tree)).not.toMatch(/bloquant/i);
    for (const s of findAll(tree, (e) => e.type === 'select')) {
      expect(findAll(s, (e) => e.type === 'option').map((o) => texte(o.props.children)).join(' ')).not.toMatch(/bloquant/i);
    }
    expect(source).not.toMatch(/bloquant/i);
  });
});

describe('SM-14 (L2 de SM-13) — `MilestoneEditor` d’un point', () => {
  const def = v2();
  const phase = def.phases[0]!;
  const rendu = (props: Record<string, unknown>): El =>
    rendre(MilestoneEditor as never, { def, milestone: { id: 'pt_revue', label: 'Revue', level: 'required', checks: [] }, phase, base: ['phases', 0, 'points', 1], title: 'Point de validation', onChange: () => undefined, ...props });

  it('« Exception justifiée permise » n’est proposée que si l’exception a un sens (point « obligatoire », sortie, clôture)', () => {
    const casse = (tree: El) => findAll(tree, (e) => e.type === 'input' && e.props.type === 'checkbox');
    expect(casse(rendu({}))).toHaveLength(1);
    expect(casse(rendu({ exceptionAllowed: true }))).toHaveLength(1);
    expect(casse(rendu({ exceptionAllowed: false }))).toHaveLength(0);
  });

  it('un prérequis ajouté à un point reçoit un identifiant neuf (`withIds`) ; sans `withIds`, aucun (brouillon encore au format 1)', () => {
    const recu: Souple[] = [];
    const ajouter = (props: Record<string, unknown>) => {
      const tree = rendu({ onChange: (m: unknown) => recu.push(m), ...props });
      const bouton = findAll(tree, (e) => e.type === Button && texte(e.props.children) === '+ Fiche du projet…')[0]!;
      (bouton.props.onClick as () => void)();
      return recu.at(-1);
    };
    const avec = ajouter({ withIds: true });
    expect(avec.checks[0].id).toMatch(/^pre_[a-z0-9]+$/);
    const sans = ajouter({});
    expect(sans.checks[0]).not.toHaveProperty('id');
  });
});

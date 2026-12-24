/**
 * SM-13 (fiche, point 14 ; ARBITRAGE, acceptation (5) « sans que la personne le voie ») — seul essai du lot qui importe un module
 * d'écran. L'éditeur de brouillon est rendu sans document, crochets React tenus par l'essai (harnais de `sm11-versions-ecrans`),
 * appels au noyau simulés.
 * - (i) après un enregistrement dont la réponse diffère de l'envoi (forme minimale : `formatVersion` 2 → 1, tableau vide retiré),
 *   l'éditeur prend la définition rendue : « Toutes les modifications sont enregistrées », la sortie ne demande rien ; une retouche
 *   faite PENDANT l'enregistrement n'est pas perdue et reste « Modifications non enregistrées ».
 * - (ii) l'onglet « Général » n'affiche ni « format » ni numéro de format, pour un brouillon v1 comme v2.
 * - Limite connue de SM-13, corrigée par SM-14 (Demande L2) : `MilestoneEditor` ne retire plus en entier une sortie v2 qui ne porte que
 *   `id`, `description` ou `level` (l'attente est devenue un `it`).
 */
import { isValidElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { canonicalJson } from '../../src/core/domain/canonical';
import { phasesMethod } from '../../src/core/methods/builtin';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
const confirm = vi.fn<(message: string) => boolean>(() => false);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined, confirm };
// W4-4 : « Retour aux méthodes » demande la fenêtre de l'application (`askConfirm`), jamais la boîte du système. Ces rendus n'ont
// pas de document : la fenêtre est remplacée par un espion qui refuse — le geste ne doit alors rien faire.
const askConfirm = vi.hoisted(() => vi.fn(async (_request: Record<string, unknown>) => false));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm }));

/** Harnais repris de `tests/unit-web/sm11-versions-ecrans.test.ts` (relance 2 de SM-11) : crochets React tenus le temps d'un rendu. */
const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => void)[],
    toasts: [] as string[],
    calls: [] as { method: string; params: unknown }[],
    handlers: {} as Record<string, (params: Record<string, unknown>) => Promise<unknown>>,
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
      f.effects.push(() => {
        if (typeof s.cleanup === 'function') (s.cleanup as () => void)();
        s.cleanup = run();
      });
    },
    /** Aucun fournisseur autour de l'éditeur rendu seul : la navigation est absente (rendu isolé). */
    useContext: () => null,
    useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
    /** Démontage : chaque effet est nettoyé (délai de validation compris). */
    unmount() {
      for (const s of f.slots) if (typeof s.cleanup === 'function') (s.cleanup as () => void)();
      f.slots = [];
      f.effects = [];
    },
    call(method: string, params?: unknown): Promise<unknown> {
      f.calls.push({ method, params });
      const handler = f.handlers[method];
      return handler ? handler((params ?? {}) as Record<string, unknown>) : Promise.reject(new Error(`appel non prévu : ${method}`));
    },
  };
  return f;
});

vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = (name: 'useState' | 'useRef' | 'useMemo' | 'useCallback' | 'useEffect' | 'useContext' | 'useSyncExternalStore') => {
    const theirs = real[name] as unknown as (...a: unknown[]) => unknown;
    const mine = fake[name] as unknown as (...a: unknown[]) => unknown;
    return (...a: unknown[]) => (fake.on ? mine(...a) : theirs(...a));
  };
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useCallback: either('useCallback'), useEffect: either('useEffect'), useContext: either('useContext'), useSyncExternalStore: either('useSyncExternalStore') };
});
vi.mock('../../src/renderer/components/toast', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/components/toast')>();
  const toast = { success: (m: string) => void fake.toasts.push(m), error: (m: string) => void fake.toasts.push(m), info: (m: string) => void fake.toasts.push(m) };
  return { ...real, useToast: () => (fake.on ? toast : real.useToast()) };
});
vi.mock('../../src/renderer/api/client', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/client')>();
  return { ...real, call: (method: string, params?: unknown) => fake.call(method, params), onAppEvent: () => () => undefined };
});

const { DraftEditor } = await import('../../src/renderer/features/studio/DraftEditor');
const { dirtyGuards, LEAVE_FORM_MESSAGE } = await import('../../src/renderer/components/leave-guard');
const { MilestoneEditor } = await import('../../src/renderer/features/studio/MilestoneEditor');
const { PhaseTimeline } = await import('../../src/renderer/features/studio/PhaseTimeline');
const { Button } = await import('../../src/renderer/components/ui');

type Json = Record<string, any>;
type El = { type: unknown; props: Record<string, unknown> };
const findAll = (node: unknown, keep: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, keep, out);
  else if (isValidElement(node)) {
    const el = node as unknown as El;
    if (keep(el)) out.push(el);
    for (const v of Object.values(el.props)) findAll(v, keep, out);
  }
  return out;
};
/** Texte porté par un nœud (chaînes et nombres de ses enfants, dans l'ordre). */
const texte = (node: unknown): string => {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(texte).join('');
  if (isValidElement(node)) return texte((node as unknown as El).props.children);
  return '';
};
const etat = (tree: El): string => texte(findAll(tree, (e) => e.type === 'span' && e.props.role === 'status')[0]);
const press = (tree: El, label: string) => {
  const button = findAll(tree, (e) => e.type === Button && texte(e.props.children) === label)[0];
  expect(button, `bouton « ${label} »`).toBeDefined();
  (button!.props.onClick as () => void)();
};

/** Brouillon enregistré tel que le service le tient ; `definition` au choix. */
const record = (definition: MethodDefinition, checksum = 'empreinte-lue'): MethodVersionRecord =>
  ({ key: 'user.essai', version: '1.0.0', name: definition.name, description: '', status: 'draft', origin: 'user', createdAt: '2026-11-10T10:00:00.000Z', publishedAt: null, projectCount: 0, deprecation: null, definition, checksum, methodUid: 'uid-essai' }) as MethodVersionRecord;
const v1 = (): MethodDefinition => ({ ...structuredClone(phasesMethod), key: 'user.essai', version: '1.0.0' });
/** v2 dont les seuls membres neufs sont de ceux que la forme minimale retire ou qu'une retouche d'écran fait disparaître. */
const v2 = (): MethodDefinition => ({ ...v1(), formatVersion: 2, durationUnit: 'work' }) as MethodDefinition;
/** Ce que le service enregistre et rend : les membres vides retirés, toujours au format 2 (STU-05). */
const formeMinimale = (d: MethodDefinition): MethodDefinition => {
  const { deliverables, durationUnit, ...reste } = d as MethodDefinition & Json;
  const garde = { ...(deliverables?.length ? { deliverables } : {}), ...(durationUnit === 'work' ? { durationUnit } : {}) };
  return { ...reste, ...garde, formatVersion: 2 } as MethodDefinition;
};

let leftEditor = 0;
const renderEditor = (): El => {
  fake.i = 0;
  fake.on = true;
  let tree: El;
  try {
    tree = DraftEditor({ methodKey: 'user.essai', version: '1.0.0', onBack: () => void (leftEditor += 1), onPublished: () => undefined }) as unknown as El;
  } finally {
    fake.on = false;
  }
  for (const run of fake.effects.splice(0)) run();
  return tree;
};
const settle = async (): Promise<El> => {
  let tree = renderEditor();
  for (let n = 0; n < 12; n++) {
    await new Promise((r) => setTimeout(r, 0));
    tree = renderEditor();
  }
  return tree;
};
const called = (method: string) => fake.calls.filter((c) => c.method === method);
const timeline = (tree: El) => findAll(tree, (e) => e.type === PhaseTimeline)[0]!;
const ajouterUneEtape = (tree: El) => (timeline(tree).props.onAdd as () => void)();

let stored: MethodDefinition;
beforeEach(() => {
  fake.unmount();
  fake.calls = [];
  fake.toasts = [];
  leftEditor = 0;
  confirm.mockClear();
  askConfirm.mockClear();
  stored = v1();
  fake.handlers = {
    'access.status': async () => ({ team: false, currentAccount: null }),
    'methods.get': async () => record(stored),
    'methods.list': async () => [],
    'methods.validate': async () => ({ issues: [] }),
    'ui.waitingDrafts': async () => [],
    'methods.updateDraft': async (p) => record((stored = formeMinimale(p.definition as MethodDefinition)), 'empreinte-enregistree'),
  };
});
afterEach(() => fake.unmount());

describe('SM-13 (i) : l’éditeur prend la définition que le service a enregistrée', () => {
  it('brouillon v2 dont le dernier membre neuf disparaît : après « Enregistrer », la réponse (membre vide retiré, STU-05 : toujours au format 2) est prise — « Toutes les modifications sont enregistrées », sortie sans confirmation', async () => {
    // Brouillon tel qu'un autre poste ou l'API l'a écrit : déclaré 2, membre neuf vide (rendu tel quel par `methods.get`).
    stored = { ...v1(), formatVersion: 2, deliverables: [] } as unknown as MethodDefinition;
    let tree = await settle();
    expect(etat(tree)).toBe('Toutes les modifications sont enregistrées');
    ajouterUneEtape(tree);
    tree = renderEditor();
    expect(etat(tree)).toBe('Modifications non enregistrées');
    press(tree, 'Enregistrer le brouillon');
    tree = await settle();
    expect(called('methods.updateDraft')).toHaveLength(1);
    const envoye = called('methods.updateDraft')[0]!.params as { definition: MethodDefinition & Json };
    expect(envoye.definition.formatVersion).toBe(2);
    expect(stored.formatVersion).toBe(2);
    expect('deliverables' in stored).toBe(false);
    expect(canonicalJson(stored)).not.toBe(canonicalJson(envoye.definition));
    expect(etat(tree)).toBe('Toutes les modifications sont enregistrées');
    // La définition tenue par l'éditeur est celle que le service a rendue.
    expect(timeline(tree).props.phases).toEqual(stored.phases);
    press(tree, 'Retour aux méthodes');
    expect(confirm).not.toHaveBeenCalled();
    expect(askConfirm).not.toHaveBeenCalled();
    expect(leftEditor).toBe(1);
    // Un second enregistrement n'a rien à envoyer de différent : le bouton reste inactif.
    const save = findAll(tree, (e) => e.type === Button && texte(e.props.children) === 'Enregistrer le brouillon')[0]!;
    expect(save.props.disabled).toBe(true);
  });

  it('réponse identique à l’envoi (cas ordinaire d’une v1) : rien ne change, l’éditeur garde sa définition', async () => {
    // Le service rend une copie de même contenu (comme par le pont) : l'éditeur ne la prend pas à la place de la sienne.
    fake.handlers['methods.updateDraft'] = async (p) => record((stored = structuredClone(p.definition as MethodDefinition)), 'empreinte-enregistree');
    let tree = await settle();
    ajouterUneEtape(tree);
    tree = renderEditor();
    const tenue = timeline(tree).props.phases;
    press(tree, 'Enregistrer le brouillon');
    tree = await settle();
    expect(etat(tree)).toBe('Toutes les modifications sont enregistrées');
    expect(timeline(tree).props.phases).toBe(tenue);
  });

  it('une retouche faite PENDANT l’enregistrement n’est pas perdue et reste « Modifications non enregistrées »', async () => {
    stored = { ...v1(), formatVersion: 2, deliverables: [] } as unknown as MethodDefinition;
    let rendre: (r: MethodVersionRecord) => void = () => undefined;
    let tree = await settle();
    fake.handlers['methods.updateDraft'] = (p) =>
      new Promise((resolve) => {
        rendre = () => resolve(record((stored = formeMinimale(p.definition as MethodDefinition)), 'empreinte-enregistree'));
      });
    ajouterUneEtape(tree);
    tree = renderEditor();
    const avant = (timeline(tree).props.phases as unknown[]).length;
    press(tree, 'Enregistrer le brouillon');
    tree = await settle();
    // Enregistrement en cours : la personne ajoute encore une étape.
    ajouterUneEtape(tree);
    tree = renderEditor();
    expect((timeline(tree).props.phases as unknown[]).length).toBe(avant + 1);
    rendre(null as never);
    tree = await settle();
    expect((timeline(tree).props.phases as unknown[]).length, 'la retouche faite pendant l’enregistrement est gardée').toBe(avant + 1);
    expect(stored.phases.length).toBe(avant);
    expect(etat(tree)).toBe('Modifications non enregistrées');
    // RCI-05 : l'éditeur passe par le registre commun des saisies non enregistrées ; sa garde y est « sale ».
    expect(dirtyGuards()).toHaveLength(1);
    press(tree, 'Retour aux méthodes');
    expect(askConfirm).toHaveBeenCalledTimes(1);
    expect(askConfirm.mock.calls[0]![0]).toEqual({
      title: 'Quitter sans enregistrer ?',
      message: LEAVE_FORM_MESSAGE,
      confirmLabel: 'Quitter sans enregistrer',
      cancelLabel: 'Continuer la saisie',
    });
    expect(confirm).not.toHaveBeenCalled(); // aucune boîte du système
    await Promise.resolve();
    expect(leftEditor).toBe(0); // refusée : on reste dans l'éditeur
  });
});

describe('SM-13 (ii) : l’onglet « Général » ne montre ni « format » ni numéro de format', () => {
  for (const [nom, def] of [['v1', v1], ['v2', v2]] as const) {
    it(`brouillon ${nom}`, async () => {
      stored = def();
      let tree = await settle();
      // ERG-01 : la bascule « Réglages avancés » remplace les deux replis ; « Général » est la partie ouverte d'office.
      (findAll(tree, (e) => e.type === 'button' && e.props.id === 'studio-mode-advanced')[0]!.props.onClick as () => void)();
      tree = renderEditor();
      const general = findAll(tree, (e) => e.type === 'div' && e.props.id === 'studio-tab-general')[0];
      expect(general, 'onglet « Général » rendu').toBeDefined();
      const lu = texte(general);
      expect(lu).toContain('Le nom court et la version sont fixés à la création du brouillon.');
      expect(lu).toContain('user.essai');
      expect(lu).toContain('version 1.0.0');
      expect(lu).not.toMatch(/format/i);
      expect(lu).not.toContain('project-os/method');
      expect(lu).not.toMatch(/\bv[12]\b/);
    });
  }
});

describe('SM-13 : limite connue de l’éditeur de jalon (SM-14, Demande L2)', () => {
  // `MilestoneEditor` tient ses propres crochets (prérequis déplié, demande de dépliage) : rendu avec les crochets de l'essai.
  const rendu = (milestone: Json, onChange: (m: unknown) => void): El => {
    const def = v2();
    fake.i = 0;
    fake.on = true;
    try {
      return MilestoneEditor({ def, milestone: milestone as never, phase: def.phases[0]!, base: ['phases', 0, 'exit'], title: 'Jalon de sortie', onChange }) as unknown as El;
    } finally {
      fake.on = false;
    }
  };
  const effacerLeLibelle = (tree: El) => {
    const champ = findAll(tree, (e) => e.type === 'input' && e.props.placeholder === 'Facultatif')[0]!;
    (champ.props.onChange as (e: unknown) => void)({ target: { value: '' } });
  };

  it('témoin : une sortie v1 sans prérequis, libellé, exception ni décideur est retirée (comportement d’aujourd’hui, inchangé)', () => {
    const recu: unknown[] = [];
    effacerLeLibelle(rendu({ label: 'Fin', checks: [] }, (m) => recu.push(m)));
    expect(recu).toEqual([undefined]);
  });

  // Limite connue de SM-13, corrigée par SM-14 (`normalized()` ne retire un jalon que s'il ne porte AUCUN membre) : devenue un `it`.
  it('une sortie v2 qui ne porte que `id`, `description` ou `level` garde ses membres après une retouche (corrigé par SM-14, Demande L2)', () => {
    const recu: unknown[] = [];
    effacerLeLibelle(rendu({ id: 'pt_sortie', description: 'Sortie du cadrage', level: 'required', label: 'Fin', checks: [] }, (m) => recu.push(m)));
    expect(recu).toEqual([{ id: 'pt_sortie', description: 'Sortie du cadrage', level: 'required', checks: [] }]);
  });
});

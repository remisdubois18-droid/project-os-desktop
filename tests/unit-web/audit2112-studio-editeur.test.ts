/**
 * Demande n° 149 (audit du 21/12/2026) — éditeur de méthode refondu, écrans :
 * - `DraftEditor` (ERG-01, STU-09, RCI-05) : plus de replis `studio-more` ; vue simple à l'ouverture ; bascule vers les réglages
 *   avancés ; « Annuler » rend l'état d'avant un retrait d'étape, « Rétablir » le rétablit ; la sortie passe par le registre commun des
 *   saisies non enregistrées (brouillon modifié : fenêtre commune, refus → on reste, accord → on part ; garde retirée au démontage).
 * - `FieldsEditor` (ERG-01, STU-03) : champs repliés d'office, dépliés par `reveal` ou « Modifier », champ ajouté ouvert, refus
 *   sous le bon champ (`role="alert"`).
 * - `StepPanel` : un seul titre « Réunions… » (STU-18), couleur avant « Documents à fournir » (ERG-20), deux étapes de même nom
 *   (STU-07).
 * - `AdaptList.adaptEntries` (NOV-14) et `reveal-context.revealedIndex`.
 * Harnais de `sm13-ecrans-v2.test.ts` (crochets React tenus par l'essai, appels au noyau simulés) ; rendus statiques par
 * `react-dom/server` quand rien n'est à jouer. Parties pures (pile, chemins) : `tests/unit/audit2112-studio-editeur.test.ts`.
 */
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import { STARTER_MODULE_ID, type FieldDef, type MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import editeurSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
const confirm = vi.fn<(message: string) => boolean>(() => false);
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined, confirm };
const askConfirm = vi.hoisted(() => vi.fn(async (_request: Record<string, unknown>) => false));
vi.mock('../../src/renderer/components/confirm-dialog', () => ({ askConfirm }));

/** Harnais de `sm13-ecrans-v2` ; `nav` : valeur rendue par `useContext` (navigation de l'espace), `null` en rendu isolé. */
const fake = vi.hoisted(() => {
  type Slot = { has: boolean; value: unknown; deps?: readonly unknown[] | undefined; cleanup?: unknown };
  const changed = (a: readonly unknown[] | undefined, b: readonly unknown[] | undefined) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const f = {
    on: false,
    nav: null as unknown,
    slots: [] as Slot[],
    i: 0,
    effects: [] as (() => void)[],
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
    useContext: () => f.nav,
    useSyncExternalStore: (_subscribe: unknown, get: () => unknown) => get(),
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
  const toast = { success: () => undefined, error: () => undefined, info: () => undefined };
  return { ...real, useToast: () => (fake.on ? toast : real.useToast()) };
});
vi.mock('../../src/renderer/api/client', async (orig) => {
  const real = await orig<typeof import('../../src/renderer/api/client')>();
  return { ...real, call: (method: string, params?: unknown) => fake.call(method, params), onAppEvent: () => () => undefined };
});

const { DraftEditor } = await import('../../src/renderer/features/studio/DraftEditor');
const { PhaseTimeline } = await import('../../src/renderer/features/studio/PhaseTimeline');
const { StepPanel } = await import('../../src/renderer/features/studio/StepPanel');
const { AdaptList, adaptEntries } = await import('../../src/renderer/features/studio/AdaptList');
const { FieldsEditor } = await import('../../src/renderer/features/studio/FieldsEditor');
const { revealedIndex } = await import('../../src/renderer/features/studio/reveal-context');
const { SETTINGS_GROUPS, SETTINGS_TABS } = await import('../../src/renderer/features/studio/settings-groups');
const { FRISE } = await import('../../src/renderer/features/studio/mots-methodes');
const { Button, TabGroups } = await import('../../src/renderer/components/ui');
const { dirtyGuards, LEAVE_FORM_MESSAGE } = await import('../../src/renderer/components/leave-guard');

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
const rendre = <P,>(composant: (p: P) => unknown, props: P): El => {
  fake.i = 0;
  fake.on = true;
  try {
    return composant(props) as El;
  } finally {
    fake.on = false;
  }
};

// ——— Éditeur de brouillon ———

const record = (definition: MethodDefinition): MethodVersionRecord =>
  ({ key: 'user.essai', version: '1.0.0', name: definition.name, description: '', status: 'draft', origin: 'user', createdAt: '2026-12-21T10:00:00.000Z', publishedAt: null, projectCount: 0, deprecation: null, definition, checksum: 'empreinte', methodUid: 'uid-essai' }) as MethodVersionRecord;
const v1 = (): MethodDefinition => ({ ...structuredClone(phasesMethod), key: 'user.essai', version: '1.0.0' });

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
const etat = (tree: El): string => texte(findAll(tree, (e) => e.type === 'span' && e.props.role === 'status' && e.props['aria-live'] === 'polite')[0]);
const modeButton = (tree: El, mode: 'simple' | 'advanced') => findAll(tree, (e) => e.type === 'button' && e.props.id === `studio-mode-${mode}`)[0]!;
const buttonNamed = (tree: El, name: string) => findAll(tree, (e) => e.type === Button && (e.props['aria-label'] === name || texte(e.props.children) === name))[0];
const press = (tree: El, name: string) => {
  const b = buttonNamed(tree, name);
  expect(b, `bouton « ${name} »`).toBeDefined();
  expect(b!.props.disabled, `bouton « ${name} » actif`).not.toBe(true);
  (b!.props.onClick as () => void)();
};
const timeline = (tree: El) => findAll(tree, (e) => e.type === PhaseTimeline)[0];
const tabPanels = (tree: El) => findAll(tree, (e) => e.type === 'div' && typeof e.props.id === 'string' && e.props.id.startsWith('studio-tab-'));

beforeEach(() => {
  fake.unmount();
  fake.nav = null;
  fake.calls = [];
  leftEditor = 0;
  confirm.mockClear();
  askConfirm.mockReset();
  askConfirm.mockImplementation(async () => false);
  fake.handlers = {
    'access.status': async () => ({ team: false, currentAccount: null }),
    'methods.get': async () => record(v1()),
    'methods.list': async () => [],
    'methods.validate': async () => ({ issues: [] }),
    'ui.waitingDrafts': async () => [],
  };
});
afterEach(() => fake.unmount());

describe('ERG-01 : une bascule visible « Schéma | Réglages avancés » (D-763)', () => {
  it('plus aucun repli `details` « studio-more » / « studio-reglages », dans le rendu comme dans le source', async () => {
    const tree = await settle();
    expect(findAll(tree, (e) => e.type === 'details')).toHaveLength(0);
    expect(editeurSource).not.toMatch(/studio-more|studio-reglages|<details/);
  });

  it('à l’ouverture : la vue simple (frise, étape choisie, « Ce que vous pouvez adapter »), sans les parties des réglages', async () => {
    const tree = await settle();
    expect(modeButton(tree, 'simple').props['aria-pressed']).toBe(true);
    expect(modeButton(tree, 'advanced').props['aria-pressed']).toBe(false);
    expect(texte(modeButton(tree, 'simple').props.children)).toBe('Schéma');
    expect(texte(modeButton(tree, 'advanced').props.children)).toBe('Réglages avancés');
    expect(timeline(tree)).toBeDefined();
    expect(findAll(tree, (e) => e.type === StepPanel)).toHaveLength(1);
    expect(findAll(tree, (e) => e.type === AdaptList)).toHaveLength(1);
    expect(findAll(tree, (e) => e.type === TabGroups)).toHaveLength(0);
    expect(tabPanels(tree)).toHaveLength(0);
  });

  it('« Réglages avancés » : les dix parties en familles, « Général » ouverte ; plus d’étape ni de frise ; retour à la vue simple', async () => {
    let tree = await settle();
    (modeButton(tree, 'advanced').props.onClick as () => void)();
    tree = renderEditor();
    expect(modeButton(tree, 'advanced').props['aria-pressed']).toBe(true);
    expect(modeButton(tree, 'simple').props['aria-pressed']).toBe(false);
    const groupes = findAll(tree, (e) => e.type === TabGroups);
    expect(groupes).toHaveLength(1);
    expect(groupes[0]!.props.groups).toBe(SETTINGS_GROUPS);
    expect(SETTINGS_TABS).toHaveLength(10);
    expect(tabPanels(tree).map((p) => p.props.id)).toEqual(['studio-tab-general']);
    expect(timeline(tree)).toBeUndefined();
    expect(findAll(tree, (e) => e.type === StepPanel)).toHaveLength(0);
    expect(findAll(tree, (e) => e.type === AdaptList)).toHaveLength(0);
    // Une partie choisie s'ouvre seule.
    (groupes[0]!.props.onChange as (k: string) => void)('views');
    tree = renderEditor();
    expect(tabPanels(tree).map((p) => p.props.id)).toEqual(['studio-tab-views']);
    (modeButton(tree, 'simple').props.onClick as () => void)();
    tree = renderEditor();
    expect(timeline(tree)).toBeDefined();
    expect(tabPanels(tree)).toHaveLength(0);
  });

  it('« Ce que vous pouvez adapter » mène droit à la bonne partie des réglages avancés', async () => {
    let tree = await settle();
    (findAll(tree, (e) => e.type === AdaptList)[0]!.props.onOpen as (tab: string) => void)('views');
    tree = renderEditor();
    expect(modeButton(tree, 'advanced').props['aria-pressed']).toBe(true);
    expect(tabPanels(tree).map((p) => p.props.id)).toEqual(['studio-tab-views']);
  });
});

describe('STU-09 : « Annuler » rend l’état d’avant un retrait', () => {
  it('retirer une étape, annuler : la méthode est celle d’avant ; rétablir : l’étape repart', async () => {
    let tree = await settle();
    const avant = structuredClone(timeline(tree)!.props.phases);
    expect(buttonNamed(tree, 'Annuler la dernière modification')!.props.disabled).toBe(true);
    expect(buttonNamed(tree, 'Rétablir la modification annulée')!.props.disabled).toBe(true);
    const retiree = avant[1].key as string;
    (timeline(tree)!.props.onRemove as (k: string) => void)(retiree);
    tree = renderEditor();
    press(tree, FRISE.confirmRemove);
    tree = renderEditor();
    expect(timeline(tree)!.props.phases.map((p: { key: string }) => p.key)).not.toContain(retiree);
    expect(etat(tree)).toBe('Modifications non enregistrées');
    press(tree, 'Annuler la dernière modification');
    tree = renderEditor();
    expect(timeline(tree)!.props.phases).toEqual(avant);
    expect(etat(tree)).toBe('Toutes les modifications sont enregistrées');
    expect(buttonNamed(tree, 'Annuler la dernière modification')!.props.disabled).toBe(true);
    // Le bandeau « Annuler le retrait » ne vaut plus.
    expect(buttonNamed(tree, FRISE.undoRemove)).toBeUndefined();
    press(tree, 'Rétablir la modification annulée');
    tree = renderEditor();
    expect(timeline(tree)!.props.phases.map((p: { key: string }) => p.key)).not.toContain(retiree);
    expect(etat(tree)).toBe('Modifications non enregistrées');
  });
});

describe('RCI-05 : sortie de l’éditeur par le registre commun des saisies non enregistrées', () => {
  it('brouillon modifié : « Retour aux méthodes » et la navigation ouvrent la fenêtre commune ; refus → on reste, accord → on part ; garde retirée au démontage', async () => {
    const poses: unknown[] = [];
    fake.nav = { route: { kind: 'section', key: 'studio' }, navigate: () => undefined, setLeaveGuard: (g: unknown) => void poses.push(g) };
    let tree = await settle();
    const garde = poses[0] as () => Promise<boolean>;
    expect(typeof garde).toBe('function');
    // Propre : ni fenêtre, ni attente.
    expect(dirtyGuards()).toHaveLength(0);
    expect(await garde()).toBe(true);
    press(tree, 'Retour aux méthodes');
    expect(leftEditor).toBe(1);
    expect(askConfirm).not.toHaveBeenCalled();
    // Modifié.
    (timeline(tree)!.props.onAdd as () => void)();
    tree = renderEditor();
    expect(etat(tree)).toBe('Modifications non enregistrées');
    expect(dirtyGuards()).toHaveLength(1);
    askConfirm.mockResolvedValueOnce(false);
    expect(await garde()).toBe(false);
    expect(askConfirm.mock.calls[0]![0]).toEqual({ title: 'Quitter sans enregistrer ?', message: LEAVE_FORM_MESSAGE, confirmLabel: 'Quitter sans enregistrer', cancelLabel: 'Continuer la saisie' });
    askConfirm.mockResolvedValueOnce(false);
    press(tree, 'Retour aux méthodes');
    await new Promise((r) => setTimeout(r, 0));
    expect(leftEditor).toBe(1);
    askConfirm.mockResolvedValueOnce(true);
    press(tree, 'Retour aux méthodes');
    await new Promise((r) => setTimeout(r, 0));
    expect(leftEditor).toBe(2);
    expect(askConfirm).toHaveBeenCalledTimes(3);
    expect(askConfirm.mock.calls.every((c) => c[0]!.message === LEAVE_FORM_MESSAGE)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    fake.unmount();
    expect(dirtyGuards()).toHaveLength(0);
    expect(poses.at(-1)).toBeNull();
  });
});

// ——— Champs repliés ———

const CHAMPS: FieldDef[] = [
  { key: 'resume', label: 'Résumé', type: 'text' } as FieldDef,
  { key: 'niveau', label: 'Niveau', type: 'enum', options: [{ key: 'n1', label: 'Bas' }] } as FieldDef,
  { key: 'budget', label: 'Budget', type: 'number' } as FieldDef,
];
type FieldsProps = Parameters<typeof FieldsEditor>[0];
const champsHtml = (over: Partial<FieldsProps> = {}) =>
  renderToStaticMarkup(createElement(FieldsEditor, { fields: CHAMPS, idBase: ['projectFields'], types: [], scopeLabel: 'fiche projet', onChange: () => undefined, ...over }));
const cartes = (html: string) => html.split('<fieldset').slice(1);

describe('ERG-01, STU-03 : un champ tient sur une ligne', () => {
  it('replié d’office : la ligne dit le type, aucun réglage rendu ; « Modifier le champ X » non déplié', () => {
    const html = champsHtml();
    expect(cartes(html)).toHaveLength(3);
    for (const carte of cartes(html)) {
      expect(carte).toContain('data-field-open="false"');
      expect(carte).not.toContain('studio-field-details');
      expect(carte).toMatch(/aria-expanded="false"[^>]*aria-label="Modifier le champ/);
    }
    expect(html).not.toContain('id="studio-projectFields-0-label"');
    expect(html).toContain('aria-label="Modifier le champ Résumé"');
  });

  it('`reveal` déplie le champ visé, et lui seul', () => {
    const html = champsHtml({ reveal: { index: 1, n: 1 } });
    const ouvertes = cartes(html).map((c) => c.includes('data-field-open="true"'));
    expect(ouvertes).toEqual([false, true, false]);
    expect(html).toContain('id="studio-projectFields-1-label"');
    expect(html).not.toContain('id="studio-projectFields-0-label"');
    expect(html).toContain('aria-label="Replier le champ Niveau"');
  });

  it('« Modifier » déplie un seul champ à la fois ; un champ ajouté s’ouvre', () => {
    let fields = [...CHAMPS];
    const props = () => ({ fields, idBase: ['projectFields'], types: [], scopeLabel: 'fiche projet', onChange: (f: FieldDef[]) => void (fields = f) }) as FieldsProps;
    const lignes = (t: El) => findAll(t, (e) => typeof e.type === 'function' && 'onToggle' in e.props);
    let tree = rendre(FieldsEditor, props());
    expect(lignes(tree).map((l) => l.props.open)).toEqual([false, false, false]);
    (lignes(tree)[2]!.props.onToggle as () => void)();
    tree = rendre(FieldsEditor, props());
    expect(lignes(tree).map((l) => l.props.open)).toEqual([false, false, true]);
    (lignes(tree)[0]!.props.onToggle as () => void)();
    tree = rendre(FieldsEditor, props());
    expect(lignes(tree).map((l) => l.props.open)).toEqual([true, false, false]);
    // Ajout : le champ neuf est déplié, le curseur dans son libellé.
    const vise: string[] = [];
    vi.stubGlobal('document', { getElementById: (id: string) => ({ focus: () => vise.push(id) }) });
    (findAll(tree, (e) => e.type === 'input' && e.props.id === 'studio-projectFields-new-label')[0]!.props.onChange as (e: unknown) => void)({ target: { value: 'Échéance' } });
    tree = rendre(FieldsEditor, props());
    (findAll(tree, (e) => e.type === 'form')[0]!.props.onSubmit as (e: unknown) => void)({ preventDefault: () => undefined });
    expect(fields).toHaveLength(4);
    tree = rendre(FieldsEditor, props());
    expect(lignes(tree).map((l) => l.props.open)).toEqual([false, false, false, true]);
    expect(vise).toEqual(['studio-projectFields-3-label']);
    vi.unstubAllGlobals();
  });

  it('STU-03 : le refus est écrit sous la ligne du bon champ, en `role="alert"`, avec le lien vers la règle de la méthode', () => {
    const html = champsHtml({ refusal: { key: 'niveau', text: 'Cette question est lue par la règle de la méthode « Essai » : modifiez-la d’abord.', onGo: () => undefined } });
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(cartes(html).map((c) => c.includes('data-field-refusal'))).toEqual([false, true, false]);
    const carte = cartes(html)[1]!;
    expect(carte).toMatch(/<p role="alert"[^>]*data-field-refusal[^>]*>Cette question est lue par la règle de la méthode « Essai » : modifiez-la d’abord\./);
    expect(carte).toContain('>Aller à la règle de la méthode</button>');
    // Le refus se lit sans déplier le champ.
    expect(carte).toContain('data-field-open="false"');
    // Refus d'un champ absent de la liste : rien n'est montré.
    expect(champsHtml({ refusal: { key: 'disparu', text: 'x' } })).not.toContain('role="alert"');
  });
});

// ——— Panneau de l'étape ———

const avecReunionDeDepart = (): MethodDefinition => {
  const d = structuredClone(phasesMethod) as MethodDefinition;
  return {
    ...d,
    objectTypes: [...d.objectTypes, { key: 'reunion_essai', label: 'Réunion', pluralLabel: 'Réunions', refPrefix: 'REU', traits: ['meeting'], fields: [] }],
    modules: { ...(d.modules ?? {}), [STARTER_MODULE_ID]: { items: [{ typeKey: 'reunion_essai', title: 'Réunion de lancement', phase: d.phases[0]!.key }] } },
  } as MethodDefinition;
};
const panneau = (def: MethodDefinition, stepKey: string) =>
  renderToStaticMarkup(createElement(StepPanel, { def, stepKey, onRename: () => undefined, onOpenSettings: () => undefined, onSave: async () => true, onChangeDef: () => undefined }));

describe('Panneau de l’étape', () => {
  it('STU-18 : un seul titre « Réunions… », qui dit aussi les réunions créées au départ du projet', () => {
    const def = avecReunionDeDepart();
    const html = panneau(def, def.phases[0]!.key);
    expect(html.match(/<h3>Réunions/g)).toHaveLength(1);
    const bloc = html.slice(html.indexOf('data-step-meetings'));
    expect(bloc).toMatch(/data-starter-meetings[^>]*>Réunion créée au départ du projet : (<!-- -->)?Réunion de lancement(<!-- -->)?\./);
    expect(html).not.toContain('Aucune réunion de départ');
    // Sans réunion de départ : toujours un seul titre, et pas de phrase de départ.
    const sans = panneau(phasesMethod, phasesMethod.phases[0]!.key);
    expect(sans.match(/<h3>Réunions/g)).toHaveLength(1);
    expect(sans).not.toContain('data-starter-meetings');
  });

  it('ERG-20 : la couleur de l’étape est rendue une fois, sous son nom, avant « Documents à fournir »', () => {
    const html = panneau(phasesMethod, phasesMethod.phases[1]!.key);
    expect(html.match(/data-step-color/g)).toHaveLength(1);
    const titre = html.indexOf('<h2');
    const couleur = html.indexOf('data-step-color');
    const documents = html.indexOf('<h3>Documents à fournir');
    expect(titre).toBeGreaterThan(-1);
    expect(couleur).toBeGreaterThan(titre);
    expect(documents).toBeGreaterThan(couleur);
  });

  it('STU-07 : deux étapes du même nom : l’avertissement sous le nom, relié au champ ; nom unique : rien', () => {
    const d = structuredClone(phasesMethod) as MethodDefinition;
    d.phases[1] = { ...d.phases[1]!, label: d.phases[0]!.label };
    for (const k of [0, 1]) {
      const html = panneau(d, d.phases[k]!.key);
      expect(html.match(/data-same-step-name/g)).toHaveLength(1);
      expect(html).toContain(`Une autre étape s’appelle déjà « ${d.phases[0]!.label} »`);
      const id = /id="([^"]+)"[^>]*role="status"[^>]*data-same-step-name/.exec(html)?.[1];
      expect(id).toBeDefined();
      expect(html).toContain(`aria-describedby="${id}"`);
    }
    expect(panneau(d, d.phases[2]!.key)).not.toContain('data-same-step-name');
    expect(panneau(phasesMethod, phasesMethod.phases[0]!.key)).not.toContain('data-same-step-name');
  });
});

// ——— « Ce que vous pouvez adapter » et dépliage demandé ———

describe('NOV-14 : `adaptEntries`', () => {
  it('une ligne par partie, chacune vers une partie existante des réglages avancés, sans nom interne', () => {
    const def = v1();
    const lignes = adaptEntries(def);
    const parties = lignes.map((l) => l.tab);
    expect(new Set(parties).size).toBe(parties.length);
    expect(parties).toEqual(['projectFields', 'types', 'views', 'general']);
    for (const p of parties) expect(SETTINGS_TABS.map((t) => t.key)).toContain(p);
    const internes = [def.key, ...def.objectTypes.map((t) => t.key).filter((k) => /[_.]/.test(k)), ...def.workflows.map((w) => w.key).filter((k) => /[_.]/.test(k))];
    for (const l of lignes) {
      expect(l.action).toMatch(/^Ouvrir /);
      for (const t of [l.title, l.content, l.action]) {
        expect(t.trim(), l.tab).not.toBe('');
        expect(t).not.toMatch(/projectFields|objectTypes|conditionalRules|workflows|durationUnit|\bviews\b|\(s\)/);
        for (const k of internes) expect(t, `${l.tab} : « ${k} »`).not.toContain(k);
      }
    }
  });

  it('méthode vide : chaque ligne le dit en clair', () => {
    const vide = { ...v1(), projectFields: [], objectTypes: [], workflows: [], views: [], conditionalRules: [], description: '' } as MethodDefinition;
    expect(adaptEntries(vide).map((l) => l.content)).toEqual([
      'Aucun champ ajouté à la fiche du projet',
      'Aucun type d’élément',
      'Aucune vue',
      'Pas encore de description',
    ]);
  });

  it('chaque bouton porte le nom de son action et ouvre sa partie', () => {
    const ouvertes: string[] = [];
    const html = renderToStaticMarkup(createElement(AdaptList, { def: v1(), onOpen: (t) => void ouvertes.push(t) }));
    for (const l of adaptEntries(v1())) expect(html).toContain(`aria-label="${l.action}"`);
    const tree = AdaptList({ def: v1(), onOpen: (t) => void ouvertes.push(t) }) as unknown as El;
    for (const b of findAll(tree, (e) => e.type === Button)) (b.props.onClick as () => void)();
    expect(ouvertes).toEqual(adaptEntries(v1()).map((l) => l.tab));
  });
});

describe('`revealedIndex` : rang de la ligne repliée à déplier', () => {
  const base = ['phases', 0, 'exit', 'checks'] as const;
  it('rend le rang qui suit la base ; sinon `null`', () => {
    expect(revealedIndex({ segments: ['phases', '0', 'exit', 'checks', '1', 'message'], n: 1 }, base)).toBe(1);
    expect(revealedIndex({ segments: ['phases', '0', 'exit', 'checks', '0'], n: 2 }, base)).toBe(0);
    expect(revealedIndex(null, base)).toBeNull();
    // La base seule, ou plus court : rien à déplier.
    expect(revealedIndex({ segments: ['phases', '0', 'exit', 'checks'], n: 1 }, base)).toBeNull();
    expect(revealedIndex({ segments: ['phases'], n: 1 }, base)).toBeNull();
    // Autre jalon, autre étape : rien.
    expect(revealedIndex({ segments: ['phases', '1', 'exit', 'checks', '0'], n: 1 }, base)).toBeNull();
    expect(revealedIndex({ segments: ['closure', 'checks', '0'], n: 1 }, base)).toBeNull();
    // Après la base, autre chose qu'un rang : rien.
    expect(revealedIndex({ segments: ['phases', '0', 'exit', 'checks', 'x'], n: 1 }, base)).toBeNull();
    expect(revealedIndex({ segments: ['closure', 'checks', '2', 'message'], n: 1 }, ['closure', 'checks'])).toBe(2);
  });
});

/* ------------------------------------------------------------------ FormLayoutEditor */

describe('Volet « Formulaire » (ERG-01) : une ligne par section', () => {
  it('Méthode par phases, type « Document » : chaque section est repliée, sa ligne dit son nom et ses champs', async () => {
    const { FormLayoutEditor } = await import('../../src/renderer/features/studio/FormLayoutEditor');
    const ti = phasesMethod.objectTypes.findIndex((t) => t.key === 'document');
    const html = renderToStaticMarkup(createElement(FormLayoutEditor, { type: phasesMethod.objectTypes[ti]!, ti, onChange: () => undefined }));
    const plis = [...html.matchAll(/<details class="studio-details studio-fold"( open="")?><summary>([^<]*)<span class="muted small">([^<]*)/g)].map((m) => [m[2]! + m[3]!, m[1] !== undefined]);
    expect(plis).toEqual([
      // La fiche se compose d'abord à la souris (D-911) : le réglage sans glisser tient en une ligne.
      ['Régler les sections sans glisser · 3 sections', false],
      ['Section Le document · 3 champs', false],
      ['Section Procès-verbal de mise en production · 6 champs, repliée à l’ouverture', false],
      ['Section Dossier d’exploitation · 10 champs, repliée à l’ouverture', false],
    ]);
    // Un problème dans une section repliée se compte sur sa ligne, quelle que soit l'écriture du chemin.
    const issues = [`objectTypes.${ti}.form.sections.1.label`, `objectTypes[${ti}].form.sections[1]`, `objectTypes.${ti}.form.sections.10`, `objectTypes.${ti + 1}.form.sections.1`].map((path) => ({ path, message: 'À corriger' }));
    const marked = renderToStaticMarkup(createElement(FormLayoutEditor, { type: phasesMethod.objectTypes[ti]!, ti, issues, onChange: () => undefined }));
    const lines = [...marked.matchAll(/<summary>(Section .*?)<\/summary>/g)].map((m) => m[1]!.includes('2 '));
    expect(lines).toEqual([false, true, false]);
  });
});

/* ------------------------------------------------------------------ Simulation : types sans vue */

describe('Simulation : les types sans vue, nombreux, tiennent en une ligne à déplier', () => {
  it('regroupe au-delà de cinq, laisse les autres alertes en vue et ne perd aucune ligne', async () => {
    const { FindingsList } = await import('../../src/renderer/features/studio/SimulationPanel');
    const hidden = (n: number) => Array.from({ length: n }, (_, i) => ({ rule: 'type_without_view' as const, severity: 'info' as const, path: `objectTypes[${i}]`, message: `Type caché ${i}` }));
    const dead = { rule: 'dead_end' as const, severity: 'warning' as const, path: 'workflows[0]', message: 'Sans issue' };
    const many = renderToStaticMarkup(createElement(FindingsList, { findings: [dead, ...hidden(6)] }));
    expect(many).toContain('Information : 6 types n’apparaissent dans aucune vue');
    expect(many.indexOf('Sans issue')).toBeLessThan(many.indexOf('<details'));
    expect(many.match(/<li/g)).toHaveLength(7);
    const few = renderToStaticMarkup(createElement(FindingsList, { findings: [dead, ...hidden(5)] }));
    expect(few).not.toContain('<details');
    expect(few.match(/<li/g)).toHaveLength(6);
  });
});

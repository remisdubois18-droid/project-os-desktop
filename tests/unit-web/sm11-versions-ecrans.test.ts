/**
 * SM-11 — Écrans des versions, preuves unitaires (rendu statique + lecture des sources) : colonne « État » et « Archivée »,
 * « Archiver… » / « Restaurer », section « Brouillons archivés » et sa phrase, fenêtres d'archivage, note de version, clés des
 * brouillons archivés sautées, aucun ancien libellé. Les gestes (clic, clavier, relance) se prouvent à l'e2e (`sm11-versions.spec.ts`).
 * Relance 2 : l'archivage depuis l'éditeur est aussi prouvé sur l'éditeur rendu (constat 12 dans l'éditeur ; « Enregistrer puis
 * archiver » quand l'enregistrement échoue ou rencontre un conflit).
 */
import { createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuEntry } from '../../src/renderer/components/Menu';
import type { ArchivedDraft, MethodVersionRecord, MethodVersionSummary } from '../../src/core/contracts/entities';
import { simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import { simulateMethod } from '../../src/core/studio/simulation';
import archiveSource from '../../src/renderer/features/studio/ArchiveDialogs.tsx?raw';
import draftEditorSource from '../../src/renderer/features/studio/DraftEditor.tsx?raw';
import libraryDialogSource from '../../src/renderer/features/studio/LibraryDialog.tsx?raw';
import methodViewerSource from '../../src/renderer/features/studio/MethodViewer.tsx?raw';
import motsSource from '../../src/renderer/features/studio/mots-methodes.ts?raw';
import publishDialogSource from '../../src/renderer/features/studio/PublishDialog.tsx?raw';
import studioPageSource from '../../src/renderer/features/studio/StudioPage.tsx?raw';
import { withoutTags } from '../helpers/texte-html';

vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, PDFWorker: class {}, getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => undefined }) }));
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

/**
 * Éditeur rendu sans document (relance 2) : `DraftEditor` est appelé comme une fonction et ses crochets React (état,
 * références, effets) sont tenus ici le temps de cet appel seulement ; hors de lui, les crochets réels servent les rendus
 * statiques des autres essais. Les enfants (fenêtres, boutons) restent des éléments : on lit leurs propriétés et on
 * déclenche leurs gestes. Les appels au noyau passent par `fake.handlers`.
 */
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

const { ToastProvider } = await import('../../src/renderer/components/toast');
const archive = await import('../../src/renderer/features/studio/ArchiveDialogs');
const { versionAuthorship } = await import('../../src/renderer/features/studio/MethodViewer');
const { PublishDialog } = await import('../../src/renderer/features/studio/PublishDialog');
const { uniqueMethodKey } = await import('../../src/renderer/features/studio/CreateDialogs');
const { STATUS_LABELS } = await import('../../src/renderer/features/studio/labels');
const words = await import('../../src/renderer/features/studio/mots-methodes');
const { DraftEditor } = await import('../../src/renderer/features/studio/DraftEditor');
const { PhaseTimeline } = await import('../../src/renderer/features/studio/PhaseTimeline');
const { TrialPanel } = await import('../../src/renderer/features/studio/TrialPanel');
const { MenuButton } = await import('../../src/renderer/components/Menu');
const { Button, Modal } = await import('../../src/renderer/components/ui');
const { ApiError } = await import('../../src/renderer/api/client');

type El = { type: unknown; props: Record<string, unknown> };
/** Tous les éléments de l'arbre rendu (enfants et propriétés qui portent des éléments, comme le pied d'une fenêtre). */
const findAll = (node: unknown, keep: (e: El) => boolean, out: El[] = []): El[] => {
  if (Array.isArray(node)) for (const n of node) findAll(n, keep, out);
  else if (isValidElement(node)) {
    const el = node as unknown as El;
    if (keep(el)) out.push(el);
    for (const v of Object.values(el.props)) findAll(v, keep, out);
  }
  return out;
};
const archiveDialogOf = (tree: El) => findAll(tree, (e) => e.type === archive.ArchiveDraftDialog)[0];
const conflictDialogOf = (tree: El) => findAll(tree, (e) => e.type === Modal && e.props.title === 'Brouillon modifié ailleurs')[0];
const press = (tree: El, label: string) => {
  // « Archiver ce brouillon… » est dans le menu « … » (G-studio-35).
  const entry = findAll(tree, (e) => e.type === MenuButton).flatMap((e) => e.props.entries as MenuEntry[]).find((x) => x.label === label);
  if (entry) return entry.onSelect();
  const button = findAll(tree, (e) => e.type === Button && e.props.children === label)[0];
  expect(button, `bouton « ${label} »`).toBeDefined();
  (button!.props.onClick as () => void)();
};

/** Choisit une entrée du menu « … » de la barre de l'éditeur (geste rare). */
const choose = (tree: El, label: string) => {
  const entries = findAll(tree, (e) => e.type === MenuButton).flatMap((e) => e.props.entries as MenuEntry[]);
  const entry = entries.find((x) => x.label === label);
  expect(entry, `entrée « ${label} »`).toBeDefined();
  expect(entry!.disabled).toBeUndefined();
  entry!.onSelect();
};

const editorRecord = (over: Partial<MethodVersionRecord> = {}): MethodVersionRecord =>
  ({ ...summary({ key: 'user.essai', version: '1.0.0', status: 'draft', publishedAt: null, name: 'Essai' }), definition: structuredClone(simpleMethod_1_6_0), checksum: 'empreinte-lue', methodUid: 'uid-essai', ...over }) as MethodVersionRecord;
let leftEditor = 0;
/** Un rendu de l'éditeur, puis ses effets (comme React après l'affichage). */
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
/** Laisse aboutir les appels en cours, en rendant l'éditeur après chacun ; chaque rendu passe par `seen`. */
const settle = async (seen: (tree: El) => void = () => undefined): Promise<El> => {
  let tree = renderEditor();
  seen(tree);
  for (let n = 0; n < 12; n++) {
    await new Promise((r) => setTimeout(r, 0));
    tree = renderEditor();
    seen(tree);
  }
  return tree;
};
const called = (method: string) => fake.calls.filter((c) => c.method === method);
/** Ouvre l'éditeur sur un brouillon lu, modifie le brouillon (une étape ajoutée à la frise) et ouvre « Archiver ce brouillon… ». */
const openDirtyArchiveDialog = async (): Promise<El> => {
  let tree = await settle();
  expect(findAll(tree, (e) => e.type === PhaseTimeline), 'éditeur chargé').toHaveLength(1);
  (findAll(tree, (e) => e.type === PhaseTimeline)[0]!.props.onAdd as () => void)();
  tree = renderEditor();
  choose(tree, words.ABANDON_LABEL);
  return renderEditor();
};

beforeEach(() => {
  fake.unmount();
  fake.calls = [];
  fake.toasts = [];
  leftEditor = 0;
  fake.handlers = {
    'access.status': async () => ({ team: false, currentAccount: null }),
    'methods.get': async () => editorRecord(),
    'methods.list': async () => [],
    'methods.validate': async () => ({ issues: [] }),
    'methods.updateDraft': async (p) => editorRecord({ definition: p.definition as MethodVersionRecord['definition'], checksum: 'empreinte-enregistree' }),
    'methods.archiveDraft': async () => editorRecord(),
  };
});
afterEach(() => fake.unmount());

const plain = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const flat = (html: string) => withoutTags(html).replace(/&quot;/g, '"').replace(/&#x27;/g, '’').replace(/&amp;/g, '&');
const inProvider = (el: ReturnType<typeof createElement>) => renderToStaticMarkup(createElement(ToastProvider, null, el));

const summary = (over: Partial<MethodVersionSummary> = {}): MethodVersionSummary => ({
  key: 'user.chantiers',
  version: '1.0.0',
  name: 'Méthode Chantiers',
  description: '',
  status: 'published',
  origin: 'user',
  createdAt: '2026-10-01T10:00:00.000Z',
  publishedAt: '2026-10-02T10:00:00.000Z',
  projectCount: 0,
  deprecation: null,
  ...over,
});
const draft = (over: Partial<ArchivedDraft> = {}): ArchivedDraft => ({
  id: '0192f3b0-0000-7000-8000-000000000001',
  key: 'user.chantiers',
  version: '2.3.0',
  name: 'Méthode Chantiers',
  createdBy: 'Paul',
  archivedAt: '2026-11-01T09:00:00.000Z',
  archivedBy: 'Paul',
  reason: null,
  restoreAs: '2.3.0',
  ...over,
});
const FORBIDDEN_WORDS = /Déprécier|Dépréciée|Remettre en service|Abandonner|mettre de côté|\(s\)/;

describe('libellés d’état (Q-MOT)', () => {
  it('« Archivée » remplace « Dépréciée » ; la colonne s’appelle « État »', () => {
    expect(STATUS_LABELS).toEqual({ draft: 'Brouillon', published: 'Publiée', deprecated: 'Archivée' });
    expect(studioPageSource).toContain('<th scope="col">État</th>');
    expect(studioPageSource).not.toContain('<th scope="col">Statut</th>');
  });
  it('« Nouvelle version » est offerte sur chaque version d’une méthode de l’espace, plus seulement sur la dernière', () => {
    expect(studioPageSource).not.toMatch(/isLibraryKey\(m\.key\) && i === 0/);
    expect(studioPageSource).toMatch(/aria-label=\{`Nouvelle version de \$\{label\}`\}/);
  });
});

describe('brouillons archivés', () => {
  it('section repliée avec le nombre, la phrase annoncée, le bouton nommé par sa version et sa méthode', () => {
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [draft()], methods: [summary({ version: '2.2.0' })] }));
    expect(plain(html)).toContain('Brouillons archivés (1)');
    expect(plain(html)).toContain('Il sera restauré en version 2.3.0.');
    expect(html).toMatch(/aria-label="Restaurer le brouillon 2\.3\.0 de « Méthode Chantiers », archivé le [^"]+"/);
    expect(html).toContain('<details');
  });
  it('version prise : la phrase annonce la mineure suivante', () => {
    const methods = [summary({ version: '2.2.0' }), summary({ version: '2.3.0', status: 'draft', publishedAt: null })];
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [draft({ restoreAs: '2.4.0' })], methods }));
    expect(plain(html)).toContain('Il sera restauré en version 2.4.0 : la version 2.3.0 existe déjà.');
  });
  it('sans brouillon : aucune section', () => {
    expect(plain(inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [], methods: [] })))).not.toContain('Brouillons archivés');
  });
});

describe('fenêtres d’archivage', () => {
  it('version : motif obligatoire, bouton désactivé tant qu’il est vide, texte de l’aperçu', () => {
    const html = inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary({ projectCount: 2 }), onClose: () => undefined }));
    expect(plain(html)).toContain('Archiver « Méthode Chantiers » v1.0.0');
    expect(plain(html)).toContain('Motif de l’archivage');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Archiver la version<\/button>/);
    expect(plain(html)).toContain('La version ne sera plus proposée pour les nouveaux projets ni comme cible d’un changement de version.');
    expect(plain(html)).toContain('2 projets qui l’utilisent continuent');
    expect(plain(html)).toContain('Vous pourrez la restaurer.');
    expect(plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary({ projectCount: 1 }), onClose: () => undefined })))).toContain('1 projet qui l’utilise continue');
    expect(plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary(), onClose: () => undefined })))).toContain('aucun projet ne l’utilise');
  });
  it('brouillon : motif facultatif, rien n’est effacé', () => {
    const html = renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { name: 'Essai', version: '1.0.0', busy: false, error: null, onConfirm: () => undefined, onClose: () => undefined }));
    expect(plain(html)).toContain('Motif (facultatif)');
    expect(plain(html)).toContain('rien n’est effacé : vous pourrez le restaurer depuis « Brouillons archivés ». Les versions publiées ne sont pas touchées.');
    expect(plain(html)).toContain('Archiver le brouillon');
  });
});

describe('page d’une version et fenêtre de publication', () => {
  it('l’archivage et la restauration appellent directement (V1 locale sans comptes ni droits, D-428)', () => {
    expect(archiveSource).toMatch(/\bcall\('methods\.deprecate'/);
    expect(studioPageSource).toMatch(/\bcall\('methods\.reinstate'/);
    expect(studioPageSource).toMatch(/summary\.status === 'published' && \(\s*<Button aria-label=\{`Archiver la version/);
    expect(studioPageSource).toMatch(/summary\.status === 'deprecated' && \(\s*<Button aria-label=\{`Restaurer la version/);
    expect(draftEditorSource).toMatch(/\bcall\('methods\.archiveDraft'/);
    expect(studioPageSource).toContain('Archiver la version ${version} de « ${summary.name} »');
    expect(studioPageSource).toContain('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.');
  });
  it('la page dit qui a publié et quand, la note de version, À quels projets, et le bandeau « Archivée le … par … : … »', () => {
    expect(methodViewerSource).toContain('Fournie avec Project OS');
    expect(methodViewerSource).toMatch(/Publiée le \$\{formatDateTime\(record\.publishedAt\)\}/);
    expect(methodViewerSource).toContain('Brouillon créé le');
    expect(methodViewerSource).toContain('Note de version : {record.releaseNote}');
    expect(methodViewerSource).toContain('À quels projets : {record.appliesTo}');
    expect(methodViewerSource).toMatch(/Archivée le \{formatDateTime\(record\.deprecation\.at\)\} par \{record\.deprecation\.by\} : \{record\.deprecation\.reason\}/);
    expect(methodViewerSource).toContain('data-deprecation');
  });
  it('fenêtre de publication : texte d’E11 sans « supprimée » ni « mettre de côté », champ « Note de version (facultatif) »', () => {
    const def = structuredClone(simpleMethod_1_6_0);
    const html = renderToStaticMarkup(
      createElement(PublishDialog, { def, issues: [], impact: [], impactError: null, report: simulateMethod(def), busy: false, error: null, reminder: false, onCancel: () => undefined, onConfirm: () => undefined, onTryFirst: () => undefined }),
    );
    expect(flat(html)).toContain('La publication est irréversible. Une fois publiée, cette version ne peut plus être modifiée ; pour la faire évoluer, vous créerez une nouvelle version. Vos projets actuels ne changent pas.');
    expect(plain(html)).toContain('Note de version (facultatif)');
    expect(words.PUBLISH_TEXT).not.toMatch(/supprimée|mettre de côté/);
    expect(publishDialogSource).toMatch(/onConfirm\(releaseNote\.trim\(\)\)/);
    expect(draftEditorSource).toMatch(/\.\.\.\(releaseNote \? \{ releaseNote \} : \{\}\)/);
  });
});

describe('relance 1 — auteur d’une version importée (constat 11)', () => {
  const rec = (over: Record<string, unknown>) =>
    ({ key: 'user.x', version: '1.0.0', status: 'published', origin: 'user', createdAt: '2026-11-08T10:00:00.000Z', createdBy: 'Camille', publishedAt: '2026-11-08T10:00:00.000Z', publishedBy: 'Camille', ...over }) as never;
  it('une version importée ou prête à l’emploi ne nomme jamais la personne qui l’a importée ; une version publiée ici garde « Publiée le … par … »', () => {
    const imported = versionAuthorship(rec({ origin: 'imported' }));
    expect(imported).toMatch(/^Ajoutée à cet Espace de travail le /);
    expect(imported).not.toContain('Camille');
    expect(imported).not.toContain('Publiée');
    expect(versionAuthorship(rec({ origin: 'user' }))).toMatch(/^Publiée le .* par Camille$/);
    expect(versionAuthorship(rec({ origin: 'builtin' }))).toBe('Fournie avec Project OS');
  });
});

describe('relance 1 — archiver un brouillon modifié (constat 12)', () => {
  it('modifications non enregistrées : la fenêtre le dit, propose d’enregistrer d’abord ; sinon ni phrase ni bouton', () => {
    const base = { name: 'Essai', version: '1.0.0', busy: false, error: null, onConfirm: () => undefined, onClose: () => undefined };
    const dirty = plain(renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { ...base, unsaved: true, onSaveAndConfirm: () => undefined })));
    expect(dirty).toContain('modifications non enregistrées ne seront pas gardées');
    expect(dirty).toContain('Enregistrer puis archiver');
    const clean = plain(renderToStaticMarkup(createElement(archive.ArchiveDraftDialog, { ...base, unsaved: false })));
    expect(clean).not.toContain('non enregistrées');
    expect(clean).not.toContain('Enregistrer puis archiver');
    expect(clean).toContain('Archiver le brouillon');
  });
  it('l’éditeur n’archive jamais en silence depuis l’essai quand le brouillon est modifié (lecture du source)', () => {
    expect(draftEditorSource).toMatch(/onAbandon=\{\(\) => \{[^}]*if \(dirty\) \{(?:(?!return;|void abandon).)*setWindows\(\{[^}]*archiving: true/s);
  });
});

describe('relance 2 — la correction du constat 12 dans l’éditeur lui-même (éditeur rendu)', () => {
  it('brouillon non modifié : « Archiver ce brouillon… » ouvre la fenêtre sans phrase ni « Enregistrer puis archiver »', async () => {
    let tree = await settle();
    choose(tree, words.ABANDON_LABEL);
    tree = renderEditor();
    const dialog = archiveDialogOf(tree);
    expect(dialog, 'fenêtre d’archivage').toBeDefined();
    expect(dialog!.props.unsaved).toBeFalsy();
  });
  it('brouillon modifié : la fenêtre ouverte par l’éditeur le dit et propose « Enregistrer puis archiver »', async () => {
    const dialog = archiveDialogOf(await openDirtyArchiveDialog());
    expect(dialog, 'fenêtre d’archivage').toBeDefined();
    expect(dialog!.props.unsaved).toBe(true);
    expect(typeof dialog!.props.onSaveAndConfirm).toBe('function');
  });
  it('« Archiver le brouillon » sur un brouillon modifié archive la dernière version enregistrée, celle que l’écran a lue', async () => {
    const dialog = archiveDialogOf(await openDirtyArchiveDialog());
    (dialog!.props.onConfirm as (reason: string) => void)('');
    await settle();
    expect(called('methods.updateDraft')).toHaveLength(0);
    expect(called('methods.archiveDraft').map((c) => (c.params as { checksum: string }).checksum)).toEqual(['empreinte-lue']);
  });
  it('« Enregistrer puis archiver » enregistre d’abord, puis archive l’état enregistré (son empreinte), et revient aux méthodes', async () => {
    const dialog = archiveDialogOf(await openDirtyArchiveDialog());
    (dialog!.props.onSaveAndConfirm as (reason: string) => void)('fin de l’essai');
    await settle();
    expect(fake.calls.map((c) => c.method).filter((m) => m === 'methods.updateDraft' || m === 'methods.archiveDraft')).toEqual(['methods.updateDraft', 'methods.archiveDraft']);
    expect(called('methods.archiveDraft')[0]!.params).toMatchObject({ checksum: 'empreinte-enregistree', reason: 'fin de l’essai' });
    expect(leftEditor).toBe(1);
  });
  it('depuis l’essai, brouillon modifié : l’essai se ferme et la fenêtre d’archivage s’ouvre, sans rien archiver', async () => {
    let tree = await settle();
    (findAll(tree, (e) => e.type === PhaseTimeline)[0]!.props.onAdd as () => void)();
    tree = renderEditor();
    press(tree, words.TRY_LABEL);
    tree = renderEditor();
    const trial = findAll(tree, (e) => e.type === TrialPanel)[0];
    expect(trial, 'essai ouvert').toBeDefined();
    (trial!.props.onAbandon as () => void)();
    tree = await settle();
    expect(findAll(tree, (e) => e.type === TrialPanel)).toHaveLength(0);
    expect(archiveDialogOf(tree)?.props.unsaved).toBe(true);
    expect(called('methods.archiveDraft')).toHaveLength(0);
  });
});

describe('relance 2 — « Enregistrer puis archiver » quand l’enregistrement échoue', () => {
  it('enregistrement refusé : la fenêtre d’archivage reste ouverte, dit que l’enregistrement a échoué et que rien n’est archivé ; aucun archivage', async () => {
    fake.handlers['methods.updateDraft'] = async () => {
      throw new ApiError('VALIDATION', 'Le nom de la méthode est vide.');
    };
    const dialog = archiveDialogOf(await openDirtyArchiveDialog());
    (dialog!.props.onSaveAndConfirm as (reason: string) => void)('');
    const tree = await settle();
    expect(called('methods.updateDraft')).toHaveLength(1);
    expect(called('methods.archiveDraft')).toHaveLength(0);
    const after = archiveDialogOf(tree);
    expect(after, 'la fenêtre reste ouverte').toBeDefined();
    const message = (after!.props.error as { message: string } | null)?.message ?? '';
    expect(message, 'la fenêtre dit l’échec').toContain('Le brouillon n’a pas pu être enregistré : il n’est pas archivé.');
    expect(message).toContain('Le nom de la méthode est vide.');
    expect(leftEditor).toBe(0);
  });
  it('conflit : la fenêtre d’archivage se ferme avant que « Brouillon modifié ailleurs » s’ouvre ; jamais les deux à la fois ; aucun archivage', async () => {
    fake.handlers['methods.updateDraft'] = async () => {
      throw new ApiError('CONFLICT', 'Le brouillon a été modifié ailleurs.');
    };
    const dialog = archiveDialogOf(await openDirtyArchiveDialog());
    let reread: (r: MethodVersionRecord) => void = () => undefined;
    fake.handlers['methods.get'] = () => new Promise((resolve) => (reread = resolve));
    (dialog!.props.onSaveAndConfirm as (reason: string) => void)('');
    let both = 0;
    const seen = (t: El) => void (archiveDialogOf(t) && conflictDialogOf(t) && (both += 1));
    let tree = await settle(seen);
    // Relecture de la version enregistrée ailleurs en cours : la fenêtre d'archivage est déjà fermée.
    expect(called('methods.get').length).toBeGreaterThan(1);
    expect(archiveDialogOf(tree), 'fenêtre d’archivage fermée avant le choix').toBeUndefined();
    expect(conflictDialogOf(tree)).toBeUndefined();
    reread(editorRecord({ checksum: 'empreinte-ailleurs' }));
    tree = await settle(seen);
    expect(conflictDialogOf(tree), 'choix « Brouillon modifié ailleurs »').toBeDefined();
    expect(archiveDialogOf(tree)).toBeUndefined();
    expect(both, 'rendus montrant les deux fenêtres l’une sous l’autre').toBe(0);
    expect(called('methods.archiveDraft')).toHaveLength(0);
    expect(leftEditor).toBe(0);
  });
});

describe('relance 1 — noms accessibles des restaurations (constats 16, 18)', () => {
  it('deux brouillons archivés de la même version ont deux noms différents (date d’archivage) ; chaque bouton est relié à sa phrase', () => {
    const a = draft({ id: '0192f3b0-0000-7000-8000-00000000000a', archivedAt: '2026-11-01T09:00:00.000Z' });
    const b = draft({ id: '0192f3b0-0000-7000-8000-00000000000b', archivedAt: '2026-11-02T15:30:00.000Z' });
    const html = inProvider(createElement(archive.ArchivedDraftsSection, { drafts: [a, b], methods: [summary({ version: '2.2.0' })] }));
    const names = [...html.matchAll(/aria-label="(Restaurer le brouillon[^"]*)"/g)].map((m) => m[1]);
    expect(names).toHaveLength(2);
    expect(new Set(names).size, `noms : ${names.join(' | ')}`).toBe(2);
    const described = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]!);
    expect(described).toHaveLength(2);
    for (const id of described) expect(html, `phrase ${id}`).toMatch(new RegExp(`id="${id}"[^>]*>Il sera restauré`));
  });
  it('la page d’une version archivée et « Méthodes prêtes à l’emploi » relient le bouton à sa phrase ; la bibliothèque dit la version et la phrase d’ARB-R-08 (lecture du source)', () => {
    expect(studioPageSource).toMatch(/aria-describedby=\{`restore-version-note-/);
    expect(libraryDialogSource).toContain('La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.');
    expect(libraryDialogSource).toMatch(/aria-label=\{`Restaurer « \$\{def\.name\} » v\$\{def\.version\}`\}/);
    expect(libraryDialogSource).toMatch(/aria-describedby=/);
  });
});

describe('abandon devenu archivage', () => {
  it('les noms exportés gardent leur forme, les textes changent', () => {
    expect(words.ABANDON_LABEL).toBe('Archiver ce brouillon…');
    expect(words.ABANDON_CATALOG_LABEL).toBe('Archiver');
    expect(words.abandonCatalogName('Maison', '1.0.0')).toBe('Archiver le brouillon « Maison » v1.0.0');
    expect(words.abandonConfirm('Maison', '1.0.0')).toContain('rien n’est effacé');
    expect(words.RELEASE_NOTE_LABEL).toBe('Note de version (facultatif)');
  });
  it('plus aucun deleteDraft dans les écrans ; le catalogue relit l’empreinte avant d’archiver', () => {
    for (const [file, source] of [['StudioPage', studioPageSource], ['DraftEditor', draftEditorSource], ['ArchiveDialogs', archiveSource]] as const) expect(source, file).not.toContain('methods.deleteDraft');
    expect(studioPageSource).toMatch(/call\('methods\.get', \{ key: m\.key, version: m\.version \}\)[\s\S]*archiveDraft/);
    expect(draftEditorSource).toMatch(/checksum, \.\.\.\(methodUid \? \{ methodUid \} : \{\}\), \.\.\.\(reason \? \{ reason \} : \{\}\)/);
  });
  it('aucun ancien libellé (« Déprécier », « Dépréciée », « Remettre en service », « Abandonner », « mettre de côté », « (s) ») sur ces écrans', () => {
    for (const [file, source] of [
      ['StudioPage', studioPageSource],
      ['ArchiveDialogs', archiveSource],
      ['PublishDialog', publishDialogSource],
      ['mots-methodes', motsSource],
      ['LibraryDialog', libraryDialogSource],
    ] as const) {
      expect(source, file).not.toMatch(/Déprécier|Dépréciée|Remettre en service|Abandonner|mettre de côté/);
    }
    expect(studioPageSource).not.toMatch(/[a-zé]\(s\)/);
    expect(archiveSource).not.toMatch(/[a-zé]\(s\)/);
    expect(methodViewerSource).not.toMatch(/projet\(s\)/);
    const rendered = plain(inProvider(createElement(archive.ArchiveVersionDialog, { summary: summary(), onClose: () => undefined })));
    expect(rendered).not.toMatch(FORBIDDEN_WORDS);
  });
});

describe('clés réservées par les brouillons archivés', () => {
  it('uniqueMethodKey saute une clé que ne porte plus qu’un brouillon archivé', () => {
    expect(uniqueMethodKey('Méthode X', [])).toBe('user.methode_x');
    expect(uniqueMethodKey('Méthode X', [], ['user.methode_x'])).toBe('user.methode_x_2');
    expect(uniqueMethodKey('Méthode X', [{ key: 'user.methode_x_2' }], ['user.methode_x'])).toBe('user.methode_x_3');
  });
  it('l’assistant ajoute les clés archivées à celles de methods.list (lecture du source)', async () => {
    // SM-25 : le client commun des deux assistants vit dans WizardPages.tsx (GUIDED_API).
    const wizard = (await import('../../src/renderer/features/studio/WizardPages.tsx?raw')).default;
    expect(wizard).toContain("call('methods.archivedDrafts'");
  });
});

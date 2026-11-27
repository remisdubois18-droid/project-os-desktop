/**
 * BAO-14, relance 1 de l'étape 4 (UC-25) — bouton « Procès-verbal » par campagne, branché sur la fenêtre de génération par le
 * contrat d'interface (D-274) : `FeatureModule.documentGenerator` (fourni par le module des documents), `documentGenerator()`
 * du registre, `ProjectContext.generateDocument` (rendu par la page projet).
 *
 * - fournisseur : le module des documents rend `GenerateDialog` avec `templateId`, `restrictLists` et `restrictNotes` de la demande ;
 * - page : un fournisseur → `generateDocument` présent ; aucun (ou copie partielle) → absent ; état de la demande hors du `useMemo` ;
 * - bouton : absent sans `generateDocument`, sans le droit `documents.generate` (« non », « partiel », pas encore lu), projet clos ;
 *   présent une fois par campagne sinon ; au clic, modèles lus par le lecteur donné (`callIfAllowed` à l'écran), demande = celle
 *   de `pvDialogProps`, listes limitées à la campagne. Rendu statique, `useQuery` simulé (décisions données).
 */
import { createElement, isValidElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { TemplateDetail, TemplateSummary } from '../../src/core/contracts/api/documents';
import type { Item, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { pvDialogProps } from '../../src/core/quality/proces-verbal';
import pageSource from '../../src/renderer/features/projects/ProjectPage.tsx?raw';
import tabSource from '../../src/renderer/features/quality/RecetteTab.tsx?raw';
import type { GenerateDocumentRequest, ProjectContext } from '../../src/renderer/features/types';
import { item } from '../fixtures/bao14/items';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';

type Perm = 'yes' | 'no' | 'partial';
let pvDecision: { permission: Perm; account: undefined } | undefined;
const fetchers: (() => unknown)[] = [];
const decisionSpy = vi.fn(async () => ({ permission: 'yes', account: undefined }));
vi.mock('../../src/renderer/components/permissions', async (orig) => ({ ...(await orig<object>()), decisionFor: (...a: unknown[]) => decisionSpy(...(a as [])) }));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const f = String(fetcher);
    fetchers.push(fetcher);
    if (f.includes('documents.generate')) return { data: pvDecision, error: null, loading: pvDecision === undefined, reload: () => undefined };
    if (f.includes('links.list')) return { data: [], error: null, loading: false, reload: () => undefined };
    if (f.includes('phases.overview')) return { data: null, error: null, loading: false, reload: () => undefined };
    return { data: { permission: 'no', account: undefined }, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }), ToastProvider: () => null }));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({ usePrefs: () => null }));
vi.mock('../../src/renderer/features/projects/module-panels', () => ({ ModulePanels: () => null }));
vi.mock('../../src/renderer/features/projects/NewProjectWizard', () => ({ NewProjectWizard: () => null }));

const { RecetteTab, openProcesVerbal, PV_BUTTON } = await import('../../src/renderer/features/quality/RecetteTab');
const { generateDocumentEntry } = await import('../../src/renderer/features/projects/ProjectPage');
const { documentGenerator } = await import('../../src/renderer/features/registry');
const { documentsFeature } = await import('../../src/renderer/features/documents');
const { GenerateDialog } = await import('../../src/renderer/features/documents/GenerateDialog');

const def = methodePV();
const config = resolveQualityConfig(def).config!;
const items: Item[] = [
  item('c1', 'campagne', 'en_cours', { fin: '2031-10-31' }, { ref: 'CP-1', title: 'Recette 1' }),
  item('c2', 'campagne', 'en_cours', { fin: '2031-09-30' }, { ref: 'CP-2', title: 'Recette 2' }),
  item('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1' }),
  item('t2', 'cas_test', 'a_executer', {}, { ref: 'CT-2' }),
  item('x1', 'execution', 'reussie', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-1' }),
  item('x2', 'execution', 'reussie', { cas_test: 't2', campagne: 'c2' }, { ref: 'EXE-2' }),
  item('a1', 'anomalie', 'ouverte', { cas_test: 't1', gravite: 'majeure' }, { ref: 'ANO-1' }),
  item('a2', 'anomalie', 'ouverte', { cas_test: 't2', gravite: 'majeure' }, { ref: 'ANO-2' }),
  item('r1', 'reserve', 'ouverte', { campagne: 'c1' }, { ref: 'RS-1' }),
  item('r2', 'reserve', 'ouverte', { campagne: 'c2' }, { ref: 'RS-2' }),
];
const ctxOf = (extra: Partial<ProjectContext> = {}, project: Partial<Project> = {}): ProjectContext => ({
  project: { id: 'p1', name: 'Projet', status: 'active', methodKey: def.key, methodVersion: def.version, ...project } as Project,
  method: { key: def.key, version: def.version, definition: def } as unknown as MethodVersionRecord,
  items,
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
  ...extra,
});
const tab = (ctx: ProjectContext) => renderToStaticMarkup(createElement(RecetteTab, { ctx }));
const buttons = (html: string) => html.match(/data-quality="proces-verbal"/g)?.length ?? 0;

describe('fournisseur : le module des documents déclare la fenêtre de génération', () => {
  it('`documentGenerator()` du registre rend celui du module des documents (un seul fournisseur)', () => {
    expect(documentsFeature.documentGenerator).toBeDefined();
    expect(documentGenerator()).toBe(documentsFeature.documentGenerator);
  });

  it('`render` rend `GenerateDialog` avec le modèle, les listes restreintes et les phrases de la demande ; fermer = `close`', () => {
    const close = vi.fn();
    const request: GenerateDocumentRequest = { templateId: 'tpl', restrictLists: [{ typeKey: 'execution', itemIds: ['x1'] }], restrictNotes: ['Listes limitées.'] };
    const el = documentsFeature.documentGenerator!.render(ctxOf(), request, close) as ReactElement<Record<string, unknown>>;
    expect(isValidElement(el)).toBe(true);
    expect(el.type).toBe(GenerateDialog);
    expect(el.props).toMatchObject({ templateId: 'tpl', restrictLists: request.restrictLists, restrictNotes: request.restrictNotes, onClose: close });
    expect(el.props.ctx).toMatchObject({ project: { id: 'p1' } });
    (el.props.onDone as (id: string) => void)('d1');
    expect(close).toHaveBeenCalledTimes(1);
    // Sans modèle choisi d'avance : la fenêtre laisse choisir (aucun modèle imposé).
    const free = documentsFeature.documentGenerator!.render(ctxOf(), { restrictLists: [], restrictNotes: [] }, close) as ReactElement<Record<string, unknown>>;
    expect(free.props.templateId).toBeNull();
  });
});

describe('page projet : `generateDocument` seulement avec un fournisseur', () => {
  it('un fournisseur → `generateDocument` présent (ouvre la demande) ; aucun → absent ; copie partielle → absent', () => {
    const open = vi.fn();
    const withOne = generateDocumentEntry(documentGenerator(), false, open);
    expect(typeof withOne.generateDocument).toBe('function');
    withOne.generateDocument!({ restrictLists: [], restrictNotes: [] });
    expect(open).toHaveBeenCalledWith({ restrictLists: [], restrictNotes: [] });
    expect('generateDocument' in generateDocumentEntry(null, false, open)).toBe(false);
    expect('generateDocument' in generateDocumentEntry(documentGenerator(), true, open)).toBe(false);
  });

  it('source : registre lu par `documentGenerator()`, aucun import du module des documents, état hors du `useMemo`, rendu par le fournisseur', () => {
    expect(pageSource).not.toMatch(/from ['"]\.\.\/documents/);
    expect(pageSource).toMatch(/documentGenerator\(\)/);
    const memo = pageSource.indexOf('const ctx: ProjectContext | null = useMemo(');
    const state = pageSource.indexOf('useState<GenerateDocumentRequest | null>(null)');
    expect(state).toBeGreaterThan(0);
    expect(state).toBeLessThan(memo);
    expect(pageSource.slice(memo, pageSource.indexOf('[detail.data, items.data', memo))).toContain('...generateDocumentEntry(generator, ');
    expect(pageSource).toMatch(/generator\.render\(ctx, docRequest, closeDocRequest\)/);
  });
});

describe('bouton « Procès-verbal » par campagne', () => {
  it('avec `generateDocument`, le droit « oui » et un projet qui s’écrit : un bouton par campagne', () => {
    pvDecision = { permission: 'yes', account: undefined };
    const html = tab(ctxOf({ generateDocument: () => undefined }));
    expect(buttons(html)).toBe(2);
    expect(html).toContain(`>${PV_BUTTON}<`);
    expect(html).toContain('aria-label="Procès-verbal de la campagne CP-1 — Recette 1"');
  });

  it('sans `generateDocument` (aucun fournisseur) : aucun bouton, et le droit n’est pas lu ; avec : lu pour le projet', async () => {
    pvDecision = { permission: 'yes', account: undefined };
    const readOf = async (ctx: ProjectContext) => {
      fetchers.length = 0;
      decisionSpy.mockClear();
      const html = tab(ctx);
      await fetchers.find((f) => String(f).includes('documents.generate'))!();
      return { html, calls: decisionSpy.mock.calls as unknown[][] };
    };
    const without = await readOf(ctxOf());
    expect(buttons(without.html)).toBe(0);
    expect(without.calls.filter((c) => c[0] === 'documents.generate')).toEqual([]);
    const withGen = await readOf(ctxOf({ generateDocument: () => undefined }));
    expect(withGen.calls.filter((c) => c[0] === 'documents.generate')).toEqual([['documents.generate', 'p1']]);
  });

  it('sans le droit `documents.generate` (« non », « partiel », pas encore lu) : aucun bouton', () => {
    for (const d of [{ permission: 'no' as const, account: undefined }, { permission: 'partial' as const, account: undefined }, undefined]) {
      pvDecision = d;
      expect(buttons(tab(ctxOf({ generateDocument: () => undefined })))).toBe(0);
    }
  });

  it('projet clos ou archivé : aucun bouton, même avec le droit', () => {
    pvDecision = { permission: 'yes', account: undefined };
    expect(buttons(tab(ctxOf({ generateDocument: () => undefined }, { status: 'closed' } as Partial<Project>)))).toBe(0);
    expect(buttons(tab(ctxOf({ generateDocument: () => undefined }, { status: 'archived' } as Partial<Project>)))).toBe(0);
  });

  it('au clic : modèles lus par le lecteur donné ; demande = `pvDialogProps` ; listes limitées à la campagne', async () => {
    const templates = [
      { id: 'tpl-pv', originRef: 'generique.pv_recette v1', typeKey: 'document', publishedVersion: 1 },
      { id: 'tpl-autre', originRef: null, typeKey: 'document', publishedVersion: 1 },
    ] as unknown as TemplateSummary[];
    const detail = { ...templates[0], versions: [{ version: 1, status: 'published', bindings: PV_BINDINGS }] } as unknown as TemplateDetail;
    const calls: unknown[][] = [];
    const read = (async (m: string, p: unknown, projectId: string) => {
      calls.push([m, p, projectId]);
      return m === 'documents.listTemplates' ? templates : detail;
    }) as never;
    const generate = vi.fn();
    const ctx = ctxOf();
    const campaign = items[0]!;
    await openProcesVerbal({ ctx, config, campaign, read, generate });
    expect(calls).toEqual([
      ['documents.listTemplates', { projectId: 'p1' }, 'p1'],
      ['documents.getTemplate', { templateId: 'tpl-pv' }, 'p1'],
    ]);
    const expected = pvDialogProps({ def, config, items, campaign, templates, docTypes: ['document'], bindings: PV_BINDINGS as never });
    expect(generate).toHaveBeenCalledWith(expected);
    const request = generate.mock.calls[0]![0] as GenerateDocumentRequest;
    expect(request.templateId).toBe('tpl-pv');
    expect(Object.fromEntries(request.restrictLists.map((r) => [r.typeKey, r.itemIds]))).toEqual({ execution: ['x1'], cas_test: ['t1'], anomalie: ['a1'], reserve: ['r1'] });
    expect(request.restrictNotes[0]).toBe('Listes limitées à la campagne « CP-1 — Recette 1 ».');
  });

  it('au clic, droit de lire les modèles non acquis (lecteur → null) : la fenêtre s’ouvre sans modèle imposé, listes toujours limitées', async () => {
    const generate = vi.fn();
    await openProcesVerbal({ ctx: ctxOf(), config, campaign: items[1]!, read: (async () => null) as never, generate });
    const request = generate.mock.calls[0]![0] as GenerateDocumentRequest;
    expect(request.templateId).toBeNull();
    expect(Object.fromEntries(request.restrictLists.map((r) => [r.typeKey, r.itemIds]))).toEqual({ execution: ['x2'], cas_test: ['t2'], anomalie: ['a2'], reserve: ['r2'] });
  });

  it('source : l’onglet passe `callIfAllowed` comme lecteur des modèles et n’importe rien du module des documents', () => {
    expect(tabSource).toMatch(/read: callIfAllowed/);
    expect(tabSource).not.toMatch(/features\/documents|from ['"]\.\.\/documents/);
  });
});

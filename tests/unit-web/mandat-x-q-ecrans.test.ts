/**
 * Mandat D-288, tranche X-Q — écrans des chaînes (rendu react-dom/server, `useQuery` simulé, reconnu par ce qu'il lit) :
 * - RAID : colonne « Traitement » (deux sens), boutons « Créer une action de traitement » et « Le risque s’est réalisé »
 *   seulement sur un projet modifiable ; projet archivé ; lecture des liens en échec (phrase sans liste) ;
 * - Recette : « Exécutions en échec » et « Ouvrir une réserve » ; copie partielle (`PARTIAL_TEXT`) ; panneau de refus du procès-verbal (`role=alert`) ; `generate` direct
 *   sans réserve bloquante ;
 * - geste commun `linked-create` : verrou contre le double clic, « Relier à nouveau » qui ne rejoue que le lien, « Annuler »
 *   = `items.delete` avec le `rev` de création puis `links.delete`, pluriels par `plural()`.
 * (Fichier `.test.ts` : la configuration des essais ne prend que ce suffixe dans `tests/unit-web`.)
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/renderer/api/client';
import type { Item, Link, MethodVersionRecord, Project } from '../../src/core/contracts/entities';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { pvDialogProps } from '../../src/core/quality/proces-verbal';
import { item as q, link as qlink } from '../fixtures/bao14/items';
import { methodePV, methodeRecette } from '../fixtures/bao14/methode';
import { item as raidItem, raidItems, raidMethod } from '../fixtures/raid/projet';
import { phasesMethod } from '../../src/core/methods/builtin';

const state = vi.hoisted(() => ({
  levels: { data: undefined as unknown, error: null as unknown, loading: false },
  treat: { data: undefined as unknown, error: null as unknown, loading: false },
  qlinks: { data: undefined as unknown, error: null as unknown, loading: false },
  allowedCalls: [] as string[],
  allowed: null as unknown,
  run: false,
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fetcher: () => unknown) => {
    const src = String(fetcher);
    if (state.run) void (fetcher() as Promise<unknown>)?.catch?.(() => undefined);
    if (src.includes('loadRiskLevels')) return state.levels;
    if (src.includes('loadTreatments')) return state.treat;
    if (src.includes('links.list')) return state.qlinks;
    if (src.includes('phases.overview')) return { data: null, error: null, loading: false };
    return { data: undefined, error: null, loading: true };
  },
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (method: string) => {
    state.allowedCalls.push(method);
    return state.allowed;
  },
}));

const { RaidTab } = await import('../../src/renderer/features/raid/RaidTab');
const { RecetteTab, RecetteView, PvRefusal, requestProcesVerbal, PARTIAL_TEXT } = await import('../../src/renderer/features/quality/RecetteTab');
const { FailedExecutions } = await import('../../src/renderer/features/quality/FailedExecutions');
const { LinkedCreation, LinkedCreateView, LinkedCreate } = await import('../../src/renderer/components/linked-create');
const { treatmentColumn } = await import('../../src/renderer/features/raid/RaidTreatments');
const { RiskSheetTreatment } = await import('../../src/renderer/features/raid/RiskSheetTreatment');
const { computeTreatments, treatmentTypes, REALIZED_NOTE } = await import('../../src/core/raid/treatments');
const { resolveRaidConfig } = await import('../../src/core/raid/config');
const { pvRefusalNote } = await import('../../src/core/quality/chains');
const { failedExecutions } = await import('../../src/core/quality/chains');
const { qualityOverview } = await import('../../src/core/quality/campaigns');

beforeEach(() => {
  state.levels = { data: { status: 'unconfigured', explanation: 'Non configuré.', issues: [] }, error: null, loading: false };
  state.treat = { data: undefined, error: null, loading: false };
  state.qlinks = { data: [], error: null, loading: false };
  state.allowedCalls.length = 0;
  state.allowed = null;
  state.run = false;
});

/* ------------------------------------------------------------------ RAID */

const rdef = raidMethod(true);
const rctx = (project: Partial<Project> = {}) =>
  ({
    project: { id: 'p1', name: 'P', status: 'active', ...project } as Project,
    method: { key: 'm', version: '1.0.0', definition: rdef } as unknown as MethodVersionRecord,
    items: raidItems(),
    moduleData: {},
    openItem: () => undefined,
    createItem: () => undefined,
    showTab: () => undefined,
    showView: () => undefined,
  }) as never;
const raid = (project: Partial<Project> = {}) => renderToStaticMarkup(createElement(RaidTab, { ctx: rctx(project) }));
const rl = (id: string, fromId: string, toId: string): Link => ({ id, projectId: 'p1', fromId, toId, kind: 'relates', createdAt: '2026-11-01T00:00:00.000Z', createdBy: 'Essai' });
const section = (html: string, key: string) => html.slice(html.indexOf(`data-raid-section="${key}"`), html.indexOf('</section>', html.indexOf(`data-raid-section="${key}"`)));

describe('RAID : colonne « Traitement »', () => {
  it('liens lus : colonne dans les sections Risques, Problèmes et Actions ; deux sens affichés', () => {
    state.treat.data = [rl('l1', 'id-A-1', 'id-RQ-1'), rl('l2', 'id-PB-1', 'id-RQ-1')];
    const h = raid();
    for (const key of ['risks', 'problems', 'actions']) expect(section(h, key)).toContain('>Traitement<');
    expect(section(h, 'decisions')).not.toContain('>Traitement<');
    const risks = section(h, 'risks');
    expect(risks).toContain('A-1 Relancer le fournisseur');
    expect(risks).toContain('PB-1 Matériau non conforme');
    expect(risks).toContain('Aucun traitement relié');
    expect(section(h, 'actions')).toContain('Traite :');
    expect(section(h, 'problems')).toContain('Risque d’origine :');
  });

  it('projet modifiable : un bouton de chaque geste par risque ; « réalisé » absent si un problème est déjà relié', () => {
    state.treat.data = [rl('l2', 'id-PB-1', 'id-RQ-1')];
    const risks = section(raid(), 'risks');
    expect(risks).toContain('aria-label="Créer une action de traitement pour RQ-2"');
    expect(risks).toContain('aria-label="RQ-2 : le risque s’est réalisé"');
    expect(risks).toContain('aria-label="Créer une action de traitement pour RQ-1"');
    expect(risks).not.toContain('aria-label="RQ-1 : le risque s’est réalisé"');
  });

  it('« réalisé » relu : le geste reste monté (son état, sa phrase et « Annuler » restent), seul le bouton initial est masqué', () => {
    // Relecture X-Q (bloquant S22) : démonter le geste dès que le lien posé est relu perdait la confirmation et « Annuler ».
    const ctx = rctx();
    const state0 = resolveRaidConfig(rdef);
    const links = [rl('l2', 'id-PB-1', 'id-RQ-1')];
    const t = computeTreatments(rdef, state0, raidItems(), links);
    const col = treatmentColumn(ctx, 'risks', t, treatmentTypes(rdef, state0), true)!;
    const gestures = (id: string) => {
      const cell = col.cells({ id })[0] as ReactElement<object>;
      const tree = (cell.type as (p: object) => ReactNode)(cell.props);
      const found: ReactElement<{ offered?: boolean; label: string }>[] = [];
      const walk = (n: ReactNode): void => {
        if (Array.isArray(n)) return n.forEach(walk);
        if (!isValidElement(n)) return;
        if (n.type === LinkedCreate) found.push(n as never);
        walk((n.props as { children?: ReactNode }).children);
      };
      walk(tree);
      return found.map((g) => [String(g.key).slice(0, 2), g.props.offered !== false]);
    };
    // RQ-1 a déjà un problème relié : le geste « réalisé » est toujours là (même clé), non offert ; RQ-2 : offert.
    expect(gestures('id-RQ-1')).toEqual([
      ['a-', true],
      ['p-', false],
    ]);
    expect(gestures('id-RQ-2')).toEqual([
      ['a-', true],
      ['p-', true],
    ]);
  });

  it('opportunité : une action de traitement, jamais « Le risque s’est réalisé », dans le tableau comme dans la fiche (D-570)', () => {
    const items = [raidItem('risque', 'RQ-1', 'Retard de livraison', 'identifie', { nature: 'menace' }), raidItem('risque', 'RQ-4', 'Subvention possible', 'identifie', { nature: 'opportunite' }), raidItem('probleme', 'PB-1', 'Dossier incomplet', 'ouvert', {})];
    const raidState = resolveRaidConfig(phasesMethod);
    const links = [rl('l1', 'id-PB-1', 'id-RQ-4')];
    const ctx = { ...(rctx() as object), method: { definition: phasesMethod }, items } as never;
    const inTable = (id: string) => renderToStaticMarkup(treatmentColumn(ctx, 'risks', computeTreatments(phasesMethod, raidState, items, []), treatmentTypes(phasesMethod, raidState), true)!.cells({ id })[0] as ReactElement);
    const inSheet = (item: Item) => renderToStaticMarkup(createElement(RiskSheetTreatment, { projectId: 'p1', item, method: { definition: phasesMethod }, items, writable: true, openItem: () => undefined } as never));
    state.treat.data = [];
    expect(inTable('id-RQ-1')).toContain('Le risque s’est réalisé');
    expect(inSheet(items[0]!)).toContain('Le risque s’est réalisé');
    for (const html of [inTable('id-RQ-4'), inSheet(items[1]!)]) {
      expect(html).toContain('Créer une action de traitement');
      expect(html).not.toContain('réalisé');
    }
    // Problème relié avant cette règle, ou à la main : il reste visible, sans dire « Risque réalisé ».
    state.treat.data = links;
    expect(inSheet(items[1]!)).toMatch(/Problèmes : .*PB-1 Dossier incomplet/);
  });

  it('projet archivé ou clôturé : aucun bouton', () => {
    state.treat.data = [];
    for (const status of ['archived', 'closed'] as const) {
      const h = raid({ status });
      expect(h).not.toContain('Créer une action de traitement');
      expect(h).not.toContain('le risque s’est réalisé');
    }
  });

  it('lecture des liens en échec : la phrase, sans colonne ni liste ni bouton', () => {
    state.treat.error = { message: 'Fichier verrouillé.' };
    const h = raid();
    expect(h).toContain('data-raid="traitements-non-lus"');
    expect(h).toContain('Les liens de ce projet n’ont pas pu être lus : les traitements des risques ne sont pas affichés.');
    expect(h).not.toContain('>Traitement<');
  });
});

/* ------------------------------------------------------------------ Recette */

const qdef = methodePV();
const qconfig = resolveQualityConfig(qdef).config!;
const qitems = (): Item[] => [
  q('c1', 'campagne', 'en_cours', { fin: '2031-10-31' }, { ref: 'CP-1', title: 'Recette 1' }),
  q('t1', 'cas_test', 'a_executer', {}, { ref: 'CT-1', title: 'Connexion' }),
  q('x1', 'execution', 'en_echec', { cas_test: 't1', campagne: 'c1' }, { ref: 'EXE-1', title: 'Contre-test' }),
  q('r1', 'reserve', 'bloquante', { campagne: 'c1' }, { ref: 'RS-1', title: 'Fiche absente' }),
];
const qctx = (items = qitems(), project: Partial<Project> = {}, extra: Record<string, unknown> = {}) =>
  ({
    project: { id: 'p1', name: 'P', status: 'active', ...project } as Project,
    method: { key: qdef.key, version: qdef.version, definition: qdef } as unknown as MethodVersionRecord,
    items,
    moduleData: {},
    openItem: () => undefined,
    createItem: () => undefined,
    showTab: () => undefined,
    showView: () => undefined,
    ...extra,
  }) as never;
const recette = (items = qitems(), project: Partial<Project> = {}, extra: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(RecetteTab, { ctx: qctx(items, project, extra) }));

describe('Recette : exécutions en échec', () => {
  it('« Exécutions en échec » et « Ouvrir une réserve » ; réserve reliée listée', () => {
    state.qlinks.data = [];
    const h = recette();
    expect(h).toContain('data-quality="echecs"');
    expect(h).toContain('Exécutions en échec');
    expect(h).toContain('aria-label="Ouvrir une réserve pour EXE-1"');
    state.qlinks.data = [qlink('r1', 'x1', 'relates')];
    expect(recette()).toContain('RS-1 Fiche absente');
  });

  it('lecture des liens en échec : la phrase, sans liste des réserves reliées ni bouton', () => {
    state.qlinks = { data: undefined, error: { message: 'Fichier verrouillé.' }, loading: false };
    const h = recette();
    expect(h).toContain('Les liens de ce projet n’ont pas pu être lus : les réserves reliées à chaque exécution ne sont pas affichées.');
    expect(h).not.toContain('Ouvrir une réserve pour');
  });

  it('méthode sans champ de campagne des réserves : la page le dit', () => {
    const def = methodeRecette('test.sans', { ...structuredClone(qconfig), reserves: { typeKey: 'reserve' } });
    const items = qitems();
    const ctx = { ...(qctx(items) as object), method: { key: def.key, version: def.version, definition: def } } as never;
    const h = renderToStaticMarkup(createElement(RecetteTab, { ctx }));
    expect(h).toContain('La méthode ne relie pas une réserve à sa campagne');
  });

  it('projet clôturé ou archivé : la liste, aucun bouton', () => {
    for (const status of ['closed', 'archived'] as const) expect(recette(qitems(), { status })).not.toContain('Ouvrir une réserve pour');
  });

  it('copie partielle : panneau limité aux réserves lues, phrase `PARTIAL_TEXT`, aucun bouton', () => {
    state.qlinks.data = [qlink('r1', 'x1', 'relates')];
    const failed = failedExecutions(qdef, qconfig, qitems(), state.qlinks.data as Link[]);
    const h = renderToStaticMarkup(
      createElement(FailedExecutions, { ctx: qctx(qitems(), { copy: true } as Partial<Project>), def: qdef, config: qconfig, failed, linksRead: true, canCreate: false, call: (async () => null) as never, partial: PARTIAL_TEXT }),
    );
    expect(h).toContain(PARTIAL_TEXT);
    expect(h).toContain('RS-1');
    expect(h).not.toContain('Ouvrir une réserve pour');
  });
});

describe('Recette : garde du procès-verbal', () => {
  const read = (async () => []) as never;

  it('sans réserve bloquante : `generate` directement, avec `pvDialogProps`', async () => {
    const items = qitems().map((i) => (i.id === 'r1' ? { ...i, state: 'levee' } : i));
    const generate = vi.fn();
    const refuse = vi.fn();
    const out = await requestProcesVerbal({ ctx: qctx(items), config: qconfig, campaign: items[0]!, links: [], read, generate, refuse });
    expect(out).toBe('opened');
    expect(refuse).not.toHaveBeenCalled();
    expect(generate).toHaveBeenCalledWith(pvDialogProps({ def: qdef, config: qconfig, items, campaign: items[0]!, templates: [], docTypes: ['document'], bindings: null, listBindings: null }));
  });

  it('réserve bloquante : refus au point d’entrée, `generate` non appelé', async () => {
    const items = qitems();
    const generate = vi.fn();
    const refuse = vi.fn();
    expect(await requestProcesVerbal({ ctx: qctx(items), config: qconfig, campaign: items[0]!, links: [], read, generate, refuse })).toBe('refused');
    expect(generate).not.toHaveBeenCalled();
    expect(refuse).toHaveBeenCalledWith(items[0], [items[3]]);
  });

  it('panneau de refus : `role=alert`, réserves nommées, geste « procès-verbal de refus ou d’ajournement »', () => {
    const items = qitems();
    const h = renderToStaticMarkup(createElement(PvRefusal, { ctx: qctx(items), campaign: items[0]!, reserves: [items[3]!], partial: false, onRefusalPv: () => undefined, onClose: () => undefined }));
    expect(h).toContain('role="alert"');
    expect(h).toContain('Procès-verbal favorable refusé');
    expect(h).toContain('1 réserve bloquante ouverte');
    expect(h).toContain('RS-1 Fiche absente');
    expect(h).toContain('Procès-verbal de refus ou d’ajournement');
    const without = renderToStaticMarkup(createElement(PvRefusal, { ctx: qctx(items), campaign: items[0]!, reserves: [items[3]!], partial: false, onRefusalPv: null, onClose: () => undefined }));
    expect(without).not.toContain('Procès-verbal de refus ou d’ajournement');
  });

  it('vue : le panneau s’affiche dans la section des campagnes quand il est demandé', () => {
    const items = qitems();
    const overview = qualityOverview(qdef, qconfig, items, []);
    const h = renderToStaticMarkup(
      createElement(RecetteView, {
        ctx: qctx(items),
        def: qdef,
        config: qconfig,
        overview,
        decisions: [],
        prepare: null,
        refusal: createElement(PvRefusal, { ctx: qctx(items), campaign: items[0]!, reserves: [items[3]!], partial: false, onRefusalPv: null, onClose: () => undefined }),
      }),
    );
    expect(h).toContain('data-quality="pv-refus"');
  });

  /** Rendu de `RecetteTab` dont on garde l'arbre rendu (`RecetteView` et ses props) pour appeler les gestes câblés. */
  const tabTree = (ctx: unknown) => {
    let tree: ReactElement<Record<string, unknown>> | null = null;
    const Capture = () => {
      tree = (RecetteTab as unknown as (p: { ctx: unknown }) => ReactElement<Record<string, unknown>>)({ ctx });
      return null;
    };
    renderToStaticMarkup(createElement(Capture));
    return tree! as ReactElement<{ pv: { busy: boolean; open: (c: Item) => void; openRefusal?: (c: Item, b: Item[]) => void } | null; links: Link[] }>;
  };
  // Méthode sans `reserves.campaignField` : la réserve bloquante n'est reliée à la campagne que par un lien `relates` vers l'exécution.
  const sansChamp = () => {
    const def = methodePV('test.sans.champ');
    (def.modules!.quality as { reserves: Record<string, unknown> }).reserves = { typeKey: 'reserve' };
    const items = qitems().map((i) => (i.id === 'r1' ? { ...i, fields: {} } : i));
    return { def, items, config: resolveQualityConfig(def).config! };
  };
  const ctxOf = (def: ReturnType<typeof methodePV>, items: Item[], generate: unknown) =>
    ({ ...(qctx(items, {}, { generateDocument: generate }) as object), method: { key: def.key, version: def.version, definition: def } }) as never;
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('onglet câblé : réserve bloquante reliée seulement par lien (méthode sans champ de campagne) → « Procès-verbal » refusé, `generate` non appelé', async () => {
    const { def, items } = sansChamp();
    state.qlinks.data = [qlink('r1', 'x1', 'relates')];
    state.allowed = [];
    const generate = vi.fn();
    const tree = tabTree(ctxOf(def, items, generate));
    expect(tree.props.pv!.busy).toBe(false);
    tree.props.pv!.open(items[0]!);
    await flush();
    expect(generate).not.toHaveBeenCalled();
    expect(state.allowedCalls).not.toContain('documents.listTemplates');
    // Même onglet sans le lien : la fenêtre s'ouvre (la garde ne refuse que ce qu'elle compte).
    state.qlinks.data = [];
    tabTree(ctxOf(def, items, generate)).props.pv!.open(items[0]!);
    await flush();
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('onglet câblé : « Procès-verbal de refus ou d’ajournement » ouvre la fenêtre avec la phrase du refus en tête', async () => {
    const { def, items } = sansChamp();
    state.qlinks.data = [qlink('r1', 'x1', 'relates')];
    state.allowed = [];
    const generate = vi.fn();
    const tree = tabTree(ctxOf(def, items, generate));
    tree.props.pv!.openRefusal!(items[0]!, [items[3]!]);
    await flush();
    expect(generate).toHaveBeenCalledTimes(1);
    expect((generate.mock.calls[0]![0] as { restrictNotes: string[] }).restrictNotes[0]).toBe(pvRefusalNote([items[3]!]));
  });

  it('liens en cours de lecture : « Procès-verbal » désactivé ; lecture en échec : la page le dit près du bouton', () => {
    state.qlinks.data = undefined;
    const pending = recette(qitems(), {}, { generateDocument: () => undefined });
    expect(pending).toMatch(/<button[^>]*disabled[^>]*data-quality="proces-verbal"/);
    expect(tabTree(qctx(qitems(), {}, { generateDocument: () => undefined })).props.pv!.busy).toBe(true);
    state.qlinks.data = [];
    expect(recette(qitems(), {}, { generateDocument: () => undefined })).not.toMatch(/<button[^>]*disabled[^>]*data-quality="proces-verbal"/);
    expect(recette(qitems(), {}, { generateDocument: () => undefined })).not.toContain('data-quality="pv-sans-liens"');
    state.qlinks = { data: undefined, error: { message: 'Fichier verrouillé.' }, loading: false };
    const unread = recette(qitems(), {}, { generateDocument: () => undefined });
    expect(unread).toContain('data-quality="pv-sans-liens"');
    expect(unread).toContain('une réserve bloquante reliée seulement par un lien n’est pas comptée');
    expect(unread).not.toMatch(/<button[^>]*disabled[^>]*data-quality="proces-verbal"/);
    // Sans le bouton (projet clôturé), la phrase n'est pas dite.
    expect(recette(qitems(), { status: 'closed' }, { generateDocument: () => undefined })).not.toContain('data-quality="pv-sans-liens"');
  });

  it('tableau des campagnes : les réserves reliées seulement par lien sont dites à côté du compte (même règle que la garde)', () => {
    const { def, items } = sansChamp();
    state.qlinks.data = [qlink('r1', 'x1', 'relates')];
    const h = renderToStaticMarkup(createElement(RecetteTab, { ctx: ctxOf(def, items, undefined) }));
    const row = h.slice(h.indexOf('data-campaign="CP-1"'), h.indexOf('</tr>', h.indexOf('data-campaign="CP-1"')));
    expect(row).toContain('data-count="reserves">0<');
    expect(row).toContain('data-count="reserves-liens"');
    expect(row).toContain('+ 1 reliée par lien, dont 1 bloquante');
    state.qlinks.data = [];
    expect(renderToStaticMarkup(createElement(RecetteTab, { ctx: ctxOf(def, items, undefined) }))).not.toContain('data-count="reserves-liens"');
  });

  it('sans la fenêtre de génération ou projet clôturé : bouton « Procès-verbal » absent', () => {
    expect(recette(qitems(), {})).not.toContain('data-quality="proces-verbal"');
    expect(recette(qitems(), { status: 'closed' }, { generateDocument: () => undefined })).not.toContain('data-quality="proces-verbal"');
    expect(recette(qitems(), {}, { generateDocument: () => undefined })).toContain('data-quality="proces-verbal"');
  });
});

/* ------------------------------------------------------------------ geste commun */

type Sent = [string, Record<string, unknown>];
function fakeCall(opts: { failLink?: number; failDelete?: 'conflict' } = {}) {
  const sent: Sent[] = [];
  let links = 0;
  const call = (async (m: string, p: Record<string, unknown>) => {
    sent.push([m, p]);
    await Promise.resolve();
    if (m === 'items.create') return { id: 'n1', ref: 'A-12', title: String(p.title), rev: 3 };
    if (m === 'links.create') {
      links += 1;
      if (opts.failLink !== undefined && links <= opts.failLink) throw new ApiError('INTERNAL', 'Coupure.');
      return { id: `lk${links}` };
    }
    if (m === 'items.delete') {
      if (opts.failDelete === 'conflict') throw new ApiError('CONFLICT', 'Modifié depuis.');
      return { id: 'n1', rev: 4 };
    }
    return null;
  }) as never;
  return { call, sent };
}
const input = { projectId: 'p1', sourceId: 'id-RQ-1', draft: { typeKey: 'action', title: 'Traitement', fields: {} } };

describe('geste commun : créer puis relier', () => {
  it('double clic : une seule création, un seul lien', async () => {
    const { call, sent } = fakeCall();
    const g = new LinkedCreation(call);
    await Promise.all([g.create(input), g.create(input)]);
    expect(sent.map((s) => s[0])).toEqual(['items.create', 'links.create']);
    expect(sent[1]![1]).toEqual({ projectId: 'p1', fromId: 'n1', toId: 'id-RQ-1', kind: 'relates' });
    expect(g.snapshot.phase).toBe('linked');
  });

  it('lien en panne : élément gardé ; « Relier à nouveau » ne rejoue que le lien ; « créer » de nouveau ne recrée pas', async () => {
    const { call, sent } = fakeCall({ failLink: 1 });
    const g = new LinkedCreation(call);
    await g.create(input);
    expect(g.snapshot.phase).toBe('unlinked');
    await g.relink();
    expect(g.snapshot.phase).toBe('linked');
    await g.create(input);
    expect(sent.map((s) => s[0])).toEqual(['items.create', 'links.create', 'links.create']);
  });

  it('« Annuler » : `items.delete` avec le `rev` de création, puis `links.delete`', async () => {
    const { call, sent } = fakeCall();
    const g = new LinkedCreation(call);
    await g.create(input);
    await g.undo();
    expect(sent.slice(2)).toEqual([
      ['items.delete', { id: 'n1', rev: 3 }],
      ['links.delete', { id: 'lk1' }],
    ]);
    expect(g.snapshot).toMatchObject({ phase: 'undone', removedLinks: 1 });
  });

  it('« Annuler » d’un élément modifié depuis : gardé, avec son lien (aucun `links.delete`)', async () => {
    const { call, sent } = fakeCall({ failDelete: 'conflict' });
    const g = new LinkedCreation(call);
    await g.create(input);
    await g.undo();
    expect(g.snapshot.phase).toBe('kept');
    expect(sent.map((s) => s[0])).toEqual(['items.create', 'links.create', 'items.delete']);
  });

  it('vue : états et pluriels', () => {
    const base = { label: 'Créer une action de traitement', ariaLabel: 'Créer une action de traitement pour RQ-1', sourceRef: 'RQ-1', onCreate: () => undefined, onRelink: () => undefined, onUndo: () => undefined, onOpen: () => undefined };
    const it12 = { id: 'n1', ref: 'A-12', title: 'Traitement', rev: 3 } as Item;
    const view = (snapshot: object, extra: object = {}) => renderToStaticMarkup(createElement(LinkedCreateView, { ...base, busy: false, snapshot: { item: null, link: null, error: null, removedLinks: 0, ...snapshot } as never, ...extra }));
    expect(view({ phase: 'idle' })).toContain('Créer une action de traitement');
    expect(view({ phase: 'idle' }, { busy: true })).toMatch(/<button[^>]*disabled/);
    expect(view({ phase: 'linked', item: it12, link: { id: 'lk1' } })).toContain('Élément A-12 créé et relié à RQ-1');
    expect(view({ phase: 'linked', item: it12, link: { id: 'lk1' } })).toContain('>Annuler<');
    const broken = view({ phase: 'unlinked', item: it12, error: 'Coupure.' });
    expect(broken).toContain('role="alert"');
    expect(broken).toContain('Relier à nouveau');
    expect(view({ phase: 'undone', item: it12, removedLinks: 1 })).toContain('1 lien retiré');
    expect(view({ phase: 'undone', item: it12, removedLinks: 0 })).toContain('aucun lien à retirer');
    expect(view({ phase: 'kept', item: it12, link: { id: 'lk1' } })).toContain('modifié depuis sa création : il est gardé, avec son lien');
  });

  it('vue non offerte (élément déjà relié, relu) : rien à l’état initial ; confirmation, phrase et « Annuler » gardés ensuite', () => {
    const base = { label: 'Le risque s’est réalisé', ariaLabel: 'RQ-1 : le risque s’est réalisé', sourceRef: 'RQ-1', note: REALIZED_NOTE, onCreate: () => undefined, onRelink: () => undefined, onUndo: () => undefined, onOpen: () => undefined };
    const pb = { id: 'n1', ref: 'PB-4', title: 'Retard', rev: 3 } as Item;
    const view = (snapshot: object, offered: boolean) =>
      renderToStaticMarkup(createElement(LinkedCreateView, { ...base, offered, busy: false, snapshot: { item: null, link: null, error: null, removedLinks: 0, ...snapshot } as never }));
    expect(view({ phase: 'idle' }, false)).toBe('');
    expect(view({ phase: 'idle' }, true)).toContain('aria-label="RQ-1 : le risque s’est réalisé"');
    const linked = view({ phase: 'linked', item: pb, link: { id: 'lk1' } }, false);
    expect(linked).toContain('Élément PB-4 créé et relié à RQ-1.');
    expect(linked).toContain(REALIZED_NOTE);
    expect(linked).toContain('Ouvrir PB-4');
    expect(linked).toContain('>Annuler<');
    const undone = view({ phase: 'undone', item: pb, removedLinks: 1 }, false);
    expect(undone).toContain('Élément PB-4 mis à la corbeille (restaurable) ; 1 lien retiré');
    expect(undone).not.toContain('<button');
    expect(view({ phase: 'failed', error: 'Refusé.' }, false)).toContain('Rien n’a été créé : Refusé.');
    expect(view({ phase: 'failed', error: 'Refusé.' }, false)).not.toContain('<button');
  });
});

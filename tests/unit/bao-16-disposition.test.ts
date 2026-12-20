/**
 * BAO-16, relance D-264/D-265, étape E1 (UC-15) — le fichier du tableau de bord suit **la disposition choisie**.
 * - Règle unique de la composition par défaut d'un projet (`projectDefaultDashboard`, `core/domain/dashboard.ts`) :
 *   encarts de modules dans l'ordre des rangs de l'écran (Météo 5, Risques 20, Budget 30, Marchés et achats 34,
 *   Documents 40), « Documents à examiner » selon le type Document ou `moduleData.documents` ; rangs du noyau égaux aux
 *   `order` des `cockpitCards` des modules d'écran ; le Studio (`defaultDashboard`) emploie le même ordre.
 * - Plan de l'export (`dashboardExportPlan`, `core/documents/dashboard-print.ts`) : ordre de la méthode sans disposition ;
 *   encart masqué absent, encart déplacé à sa place ; liste de vue au libellé de l'encart, liste entière, filtre par
 *   catégorie d'état ; encart de module connu jamais « non repris » ; encart inconnu nommé ; encart retiré ignoré.
 * - Document (`dashboardPrintDocument`) : tableaux dans l'ordre du plan ; « À vérifier », « Propositions à valider »,
 *   « Dernières modifications » (8 au plus).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item, Proposal } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { MODULE_DASHBOARD_CARDS, defaultDashboard, projectDefaultDashboard } from '../../src/core/domain/dashboard';
import { dashboardExportPlan, dashboardPrintDocument, type DashboardPrintInput } from '../../src/core/documents/dashboard-print';
import { withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod } from '../../src/core/methods/builtin';
import { hybride_1_0_0 } from '../../src/core/methods/library/hybride-1.0.0';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { composedCardIds } from '../../src/core/ui/dashboard';
import type { DashboardOverlay } from '../../src/core/ui/layout';

const TODAY = '2031-02-01';
const withoutDocuments = (d: MethodDefinition): MethodDefinition => ({ ...d, objectTypes: d.objectTypes.map((t) => ({ ...t, traits: t.traits.filter((x) => x !== 'document') })) });
/** Méthode qui montre tous les encarts de modules : risques, budget, marchés (bloc), documents (type). */
const full: MethodDefinition = { ...withRecommendedRisks(withRecommendedFinance(simpleMethod)), modules: { ...(withRecommendedRisks(withRecommendedFinance(simpleMethod)).modules ?? {}), procurement: {} } };
const ids = (cards: ReturnType<typeof projectDefaultDashboard>) => composedCardIds(cards);
const overlay = (over: Partial<DashboardOverlay>): DashboardOverlay => ({ format: 'project-os/ui-dashboard', version: 1, methodKey: 'm', seenMethodVersion: '1.0.0', order: [], hidden: [], known: [], ...over });

let seq = 0;
function item(typeKey: string, state: string, fields: Record<string, unknown> = {}, over: Partial<Item> = {}): Item {
  seq += 1;
  return { id: `i${seq}`, projectId: 'p', typeKey, ref: `A-${seq}`, title: `Élément ${seq}`, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '2031-01-01T00:00:00.000Z', createdBy: 'x', updatedAt: '2031-01-01T00:00:00.000Z', updatedBy: 'x', deletedAt: null, ...over } as Item;
}
const doc = (def: MethodDefinition, plan: ReturnType<typeof dashboardExportPlan>, items: Item[] = [], extra: Partial<DashboardPrintInput> = {}) =>
  dashboardPrintDocument({ projectName: 'P', projectCode: null, today: TODAY, projectActive: true, def, cockpit: computeCockpit(def, items, TODAY), items, cards: plan.cards, omitted: plan.omitted, footer: 'f', ...extra });
const headings = (d: ReturnType<typeof doc>) => d.tables.map((t) => t.heading);

describe('règle unique de la composition par défaut (point 2 bis)', () => {
  it('encarts de modules dans l’ordre des rangs de l’écran : Risques (remonté après les décisions, D2), Météo, Budget, Marchés et achats, Documents', () => {
    expect(ids(projectDefaultDashboard(full, {}))).toEqual([
      'builtin:retards',
      'builtin:blocages',
      'builtin:prochain-jalon',
      'builtin:decisions',
      'module:risks',
      'builtin:avancement',
      'builtin:prochaine-action',
      'builtin:prochaine-reunion',
      'module:reports',
      'module:finance',
      'module:procurement',
      'module:documents',
      'builtin:alertes',
      'builtin:propositions',
      'builtin:activite',
    ]);
    // Point de départ du Studio (sans projet) : même ordre.
    expect(ids(defaultDashboard(full)).filter((x) => x.startsWith('module:'))).toEqual(['module:risks', 'module:reports', 'module:finance', 'module:procurement', 'module:documents']);
  });

  it('« Documents à examiner » : absent sans type Document ni `moduleData.documents`, présent avec l’un des deux', () => {
    const bare = withoutDocuments(simpleMethod);
    expect(ids(projectDefaultDashboard(bare, {}))).not.toContain('module:documents');
    expect(ids(projectDefaultDashboard(bare, { documents: false }))).not.toContain('module:documents');
    expect(ids(projectDefaultDashboard(bare, { documents: true }))).toContain('module:documents');
    expect(ids(projectDefaultDashboard(simpleMethod, {}))).toContain('module:documents');
    // Studio, sans projet : encart possible pour toute méthode (inchangé).
    expect(ids(defaultDashboard(bare))).toContain('module:documents');
  });

  it('rangs du noyau égaux aux `order` des `cockpitCards` des modules d’écran', () => {
    const root = join(__dirname, '../../src/renderer/features');
    const screen = new Map<string, number>();
    for (const dir of readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      let text: string;
      try {
        text = readFileSync(join(root, dir.name, 'index.tsx'), 'utf8');
      } catch {
        continue;
      }
      const block = text.split('cockpitCards:')[1];
      if (!block) continue;
      const key = /\bkey:\s*'([a-z_]+)'/.exec(block)![1]!;
      const order = Number(/\border:\s*(\d+)/.exec(block)![1]);
      screen.set(key, order);
    }
    expect(screen.size).toBe(MODULE_DASHBOARD_CARDS.length);
    for (const c of MODULE_DASHBOARD_CARDS) expect(c.order, c.key).toBe(screen.get(c.key));
    const orders = MODULE_DASHBOARD_CARDS.map((c) => c.order);
    expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });
});

describe('plan de l’export : la disposition choisie', () => {
  it('sans disposition : la disposition de la méthode, dans son ordre ; rien d’omis pour les encarts repris', () => {
    const plan = dashboardExportPlan({ def: withoutDocuments(full), moduleData: {}, overlay: null, methodVersion: '1.0.0' });
    // Étapes E3 et E4 : « Météo du projet » et « Marchés et achats » repris ; plus rien d'omis pour un encart connu.
    expect(plan.cards.map((c) => c.id)).toEqual(ids(projectDefaultDashboard(withoutDocuments(full), {})));
    expect(plan.omitted).toEqual([]);
    const d = doc(full, plan);
    // D2 (audit du 18/12/2026) : « Risques principaux » juste après « Décisions attendues », comme à l'écran.
    expect(headings(d).slice(0, 8)).toEqual(['En retard (0)', 'Blocages (0)', 'Prochain jalon', 'Décisions attendues (0)', 'Risques principaux', 'Avancement', 'Prochaine action', 'Prochaine réunion']);
    expect(headings(d).slice(-3)).toEqual(['À vérifier (0)', 'Propositions à valider', 'Dernières modifications']);
    expect(headings(d)).not.toContain('Encarts non repris');
  });

  it('disposition qui masque « Blocages » et met « Retards » en tête : « Blocages » absent, « En retard » premier', () => {
    // L'écran enregistre l'ordre entier (`DashboardPersonalization`, `order: l.map((x) => x.id)`).
    const base = ids(projectDefaultDashboard(simpleMethod, {}));
    const order = ['builtin:retards', ...base.filter((x) => x !== 'builtin:retards')];
    const plan = dashboardExportPlan({ def: simpleMethod, moduleData: {}, overlay: overlay({ order, hidden: ['builtin:blocages'], known: base }), methodVersion: '1.0.0' });
    expect(plan.cards[0]!.id).toBe('builtin:retards');
    expect(plan.cards.map((c) => c.id)).not.toContain('builtin:blocages');
    const h = headings(doc(simpleMethod, plan));
    expect(h[0]).toBe('En retard (0)');
    expect(h.some((x) => x?.startsWith('Blocages'))).toBe(false);
  });

  it('encart masqué : sa lecture n’est jamais demandée (`sections`)', () => {
    const shown = dashboardExportPlan({ def: full, moduleData: {}, overlay: null, methodVersion: '1' });
    expect(shown.sections).toEqual(expect.arrayContaining(['budget', 'risks', 'proposals', 'activity']));
    const hidden = dashboardExportPlan({ def: full, moduleData: {}, overlay: overlay({ hidden: ['module:finance', 'builtin:propositions', 'builtin:activite'] }), methodVersion: '1' });
    expect(hidden.sections).not.toContain('budget');
    expect(hidden.sections).not.toContain('proposals');
    expect(hidden.sections).not.toContain('activity');
    // Jalon d'étape : seulement si la méthode a des étapes.
    expect(shown.sections).not.toContain('milestone');
  });

  it('méthode composée avec une liste de vue (`pret.hybride`) : tableau au libellé de l’encart, éléments ouverts seulement, liste entière', () => {
    const def = hybride_1_0_0;
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1.0.0' });
    expect(plan.cards.map((c) => c.id)).toEqual(composedCardIds(def.dashboard!.cards));
    expect(plan.omitted).toEqual([]);
    const wf = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'iteration')!.workflow)!;
    const active = wf.states.find((s) => s.category === 'active')!.key;
    const todo = wf.states.find((s) => s.category === 'todo')!.key;
    const items = [1, 2, 3, 4, 5].map((n) => item('iteration', active, {}, { title: `Itération ${n}` })).concat([item('iteration', todo, {}, { title: 'Itération future' })]);
    const d = doc(def, plan, items);
    const view = d.tables.find((t) => t.heading?.startsWith('Itération en cours'))!;
    expect(view.heading).toBe('Itération en cours (5)');
    expect(view.rows.map((r) => r[1])).toEqual(['Itération 1', 'Itération 2', 'Itération 3', 'Itération 4', 'Itération 5']);
    expect(headings(d).indexOf('Itération en cours (5)')).toBe(2);
  });

  it('encart de module connu jamais « non repris » ; encart inconnu nommé ; encart retiré par la méthode ignoré', () => {
    const def: MethodDefinition = { ...full, dashboard: { cards: [{ kind: 'module', key: 'risks' }, { kind: 'module', key: 'finance' }, { kind: 'module', key: 'factice' }, { kind: 'builtin', key: 'retards' }] } };
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: overlay({ order: ['builtin:decisions', 'builtin:retards'], hidden: ['view:ancienne#1'] }), methodVersion: '1' });
    expect(plan.cards.map((c) => c.id)).toEqual(['module:risks', 'module:finance', 'builtin:retards']);
    expect(plan.omitted).toEqual([{ label: 'Encart d’un module', reason: 'Cet encart n’est pas repris dans le fichier.' }]);
    expect(headings(doc(def, plan))).toContain('Encarts non repris');
  });

  it('encart de module que le projet n’a pas (Documents sans type ni données) : ni tableau, ni « non repris » (l’écran ne l’affiche pas)', () => {
    const def: MethodDefinition = { ...withoutDocuments(simpleMethod), dashboard: { cards: [{ kind: 'builtin', key: 'retards' }, { kind: 'module', key: 'documents' }] } };
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
    expect(plan.cards.map((c) => c.id)).toEqual(['builtin:retards']);
    expect(plan.omitted).toEqual([]);
  });
});

describe('encarts repris : « À vérifier », « Propositions à valider », « Dernières modifications »', () => {
  const plan = dashboardExportPlan({ def: simpleMethod, moduleData: {}, overlay: overlay({ order: ['builtin:alertes', 'builtin:propositions', 'builtin:activite'] }), methodVersion: '1' });

  it('non lus (section non demandée) : une phrase, jamais une liste vide qui se lirait « aucune »', () => {
    const d = doc(simpleMethod, plan);
    const p = d.tables.find((t) => t.heading === 'Propositions à valider')!;
    expect(p.rows).toEqual([['Votre compte ne lit pas les propositions de ce projet.']]);
    expect(d.tables.find((t) => t.heading === 'Dernières modifications')!.rows).toEqual([['Votre compte ne lit pas l’historique de ce projet.']]);
  });

  it('propositions lues : titre, nature, auteur, date ; « Dernières modifications » : 8 lignes au plus, action en clair', () => {
    const proposals = [
      { id: 'p1', kind: 'create', payload: { title: 'Nouvelle action', fields: {} }, createdBy: 'Camille', createdAt: '2031-01-20T10:00:00.000Z', sourceKind: 'meeting' },
      { id: 'p2', kind: 'transition', payload: { title: 'Recette', fields: {} }, createdBy: 'Dominique', createdAt: '2031-01-21T10:00:00.000Z', sourceKind: 'ai' },
    ] as unknown as Proposal[];
    const known = item('action', 'a_faire', {}, { title: 'Recenser les besoins', ref: 'A-1' });
    const events = Array.from({ length: 12 }, (_, i) => ({ seq: i, id: `e${i}`, at: `2031-01-${String(10 + i).padStart(2, '0')}T09:00:00.000Z`, actorId: 'a', actorName: 'Camille', projectId: 'p', entityKind: 'item', entityId: i === 0 ? known.id : `x${i}`, action: i === 0 ? 'transitioned' : 'created', changes: [], data: {}, correlationId: null })) as unknown as HistoryEvent[];
    const d = doc(simpleMethod, plan, [known], { proposals, activity: events });
    const p = d.tables.find((t) => t.heading?.startsWith('Propositions à valider'))!;
    expect(p.heading).toBe('Propositions à valider (2)');
    expect(p.rows.map((r) => r[0])).toEqual(['Nouvelle action', 'Changement de statut de Recette']);
    expect(p.rows[0]).toContain('Camille');
    // Demande BAO-16-R5 : colonne « Origine », libellés de la table unique du noyau (`PROPOSAL_SOURCE_LABELS`), comme l'écran.
    expect(p.columns).toEqual(['Proposition', 'Origine', 'Proposé par', 'Le']);
    expect(p.rows.map((r) => r[1])).toEqual(['réunion', 'assistant']);
    const a = d.tables.find((t) => t.heading === 'Dernières modifications')!;
    expect(a.rows).toHaveLength(8);
    expect(a.rows[0]![2]).toBe('Changement de statut');
    expect(a.rows[0]![3]).toBe('A-1 « Recenser les besoins »');
    expect(a.rows[1]![3]).toBe('—');
    expect(a.rows[0]![1]).toBe('Camille');
  });

  it('« À vérifier » : éléments ouverts qui déclenchent un contrôle, avec les messages', () => {
    // Règle de la méthode simple : une action en cours devrait avoir un responsable.
    const items = [item('action', 'en_cours', {}, { title: 'Sans responsable' })];
    const d = doc(simpleMethod, plan, items);
    const w = d.tables.find((t) => t.heading?.startsWith('À vérifier'))!;
    expect(w.heading).toBe('À vérifier (1)');
    expect(w.rows[0]![1]).toBe('Sans responsable');
    expect(w.rows[0]!.at(-1)).toBe('Une action en cours ou bloquée devrait avoir un responsable.');
  });
});

describe('étape E2 : « Documents à examiner »', () => {
  const def = simpleMethod; // type Document : encart affiché
  const summary = (over: Record<string, unknown>) => ({ item: item('document', 'brouillon', {}, over.item as Partial<Item>), typeLabel: 'Document', stateLabel: 'Validé', category: 'done', templateId: null, templateName: null, currentVersion: 3, archived: false, workingCopy: 'unchanged', awaitingReview: false, updatedAt: '2031-01-01T00:00:00.000Z', ...over });

  it('encart repris (jamais « non repris ») ; sa lecture est demandée par le plan', () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
    expect(plan.cards.map((c) => c.id)).toContain('module:documents');
    expect(plan.omitted.map((o) => o.label)).not.toContain('Documents à examiner');
    expect(plan.sections).toContain('documents');
    const hidden = dashboardExportPlan({ def, moduleData: {}, overlay: overlay({ hidden: ['module:documents'] }), methodVersion: '1' });
    expect(hidden.sections).not.toContain('documents');
  });

  it('liste entière des documents signalés par la règle du noyau (`documentReviewSignal`), les autres absents', () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
    const docs = [
      summary({ item: { title: 'Plan validé, version 3 à examiner', ref: 'DOC-1' }, awaitingReview: true, currentVersion: 3, stateLabel: 'Validé' }),
      summary({ item: { title: 'Note modifiée hors application', ref: 'DOC-2' }, workingCopy: 'modified', currentVersion: 1, stateLabel: 'En cours' }),
      summary({ item: { title: 'Document sans signal', ref: 'DOC-3' } }),
      ...[4, 5, 6, 7, 8, 9].map((n) => summary({ item: { title: `Document ${n}`, ref: `DOC-${n}` }, workingCopy: 'modified' })),
    ];
    const d = doc(def, plan, [], { documents: docs as never });
    const t = d.tables.find((x) => x.heading?.startsWith('Documents à examiner'))!;
    // L'écran n'en montre que 5 ; le fichier les donne tous.
    expect(t.heading).toBe('Documents à examiner (8)');
    expect(t.columns).toEqual(['Réf.', 'Titre', 'Type', 'État', 'Version', 'À examiner']);
    expect(t.rows[0]).toEqual(['DOC-1', 'Plan validé, version 3 à examiner', 'Document', 'Validé', '3', 'Version 3 postérieure à la version au statut « Validé ».']);
    expect(t.rows[1]![5]).toBe('Fichier modifié hors application, à enregistrer.');
    expect(JSON.stringify(t.rows)).not.toContain('Document sans signal');
  });

  it('non lus (compte sans droit) : la phrase de l’écran', () => {
    const plan = dashboardExportPlan({ def, moduleData: {}, overlay: null, methodVersion: '1' });
    const t = doc(def, plan).tables.find((x) => x.heading === 'Documents à examiner')!;
    expect(t.rows).toEqual([['Vous n’avez pas accès aux documents de ce projet.']]);
  });
});

describe('Demande BAO-16-R5 : origine d’une proposition, table unique du noyau', () => {
  it('`PROPOSAL_SOURCE_LABELS` vit dans `src/core/journal/` ; l’écran le lit par le réexport de `history-text.ts` (même objet)', async () => {
    const core = await import('../../src/core/journal/proposal-sources');
    const screen = await import('../../src/renderer/features/projects/history-text');
    expect(screen.PROPOSAL_SOURCE_LABELS).toBe(core.PROPOSAL_SOURCE_LABELS);
    expect(core.PROPOSAL_SOURCE_LABELS).toEqual({ meeting: 'réunion', import: 'import', ai: 'assistant', connector: 'connecteur', extension: 'extension' });
    const text = readFileSync(join(__dirname, '../../src/renderer/features/projects/history-text.ts'), 'utf8');
    expect(text).not.toMatch(/PROPOSAL_SOURCE_LABELS: Record/);
  });

  it('origine inconnue : écrite telle quelle, comme l’écran', () => {
    const plan = dashboardExportPlan({ def: simpleMethod, moduleData: {}, overlay: null, methodVersion: '1' });
    const proposals = [{ id: 'p1', kind: 'create', payload: { title: 'X', fields: {} }, createdBy: 'C', createdAt: '2031-01-20T10:00:00.000Z', sourceKind: 'nouvelle-source' }] as unknown as Proposal[];
    const t = doc(simpleMethod, plan, [], { proposals }).tables.find((x) => x.heading?.startsWith('Propositions à valider'))!;
    expect(t.rows[0]![1]).toBe('nouvelle-source');
  });
});

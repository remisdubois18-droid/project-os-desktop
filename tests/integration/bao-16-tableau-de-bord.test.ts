/**
 * BAO-16, étape 1 (UC-15) — `documents.exportDashboard` sur l'API réelle (port d'impression `fakePrinter` : il rend un PDF
 * factice, l'essai lit le HTML reçu par le port ; le PDF réel est prouvé par l'e2e). Mêmes nombres que `computeCockpit`
 * sur le même jeu ; élément illisible absent du PDF et du classeur ; projet hors des droits refusé ; encarts facultatifs
 * lus seulement s'ils sont demandés (aucun refus inscrit pour voir, piège D-257) ; destination ; sans imprimeur.
 * Aucun essai ne dépend du jour (date de situation fixée par l'appel).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { exportDashboard } from '../../src/backend/modules/documents/bao16-dashboard';
import type { ModuleContext } from '../../src/backend/modules/types';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { budgetCockpitChartModel, chartTable } from '../../src/core/documents/chart-svg';
import { withRecommendedFinance } from '../../src/core/finance';
import { formatAmount } from '../../src/core/finance/format';
import { procurementCockpitFigures, withRecommendedProcurement } from '../../src/core/procurement';
import { WEATHER_CARD_EMPTY, WEATHER_CARD_UNREAD, weatherCardText } from '../../src/core/reports/weather';
import { readSheet } from '../../src/core/imports/xlsx';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import type { DashboardOverlay } from '../../src/core/ui/layout';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { makePdf } from '../fixtures/visionneuse/pdf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const TODAY = '2031-02-01';
const WS = { kind: 'workspace' } as const;
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;
let otherId: string;
let methodKey: string;
const ids: Record<string, string> = {};

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'test.bao16', name: 'Méthode BAO-16' });
  const def: MethodDefinition = withRecommendedRisks(withRecommendedFinance(draft.definition));
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await app.call('methods.publish', { key: draft.key, version: draft.version });
  methodKey = draft.key;
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey })).id;
  otherId = (await app.call('projects.create', { name: 'Autre projet', code: 'OTH', methodKey })).id;
  const mk = async (key: string, typeKey: string, title: string, fields: Record<string, unknown> = {}, state?: string, project = projectId) => {
    const it = await app.call('items.create', { projectId: project, typeKey, title, fields } as never);
    ids[key] = it.id;
    if (state) await app.call('items.transition', { id: it.id, rev: it.rev, to: state } as never);
  };
  await mk('late', 'action', 'Recenser les besoins', { echeance: '2031-01-10' });
  await mk('blocked', 'action', 'Rédiger le cahier', { echeance: '2031-03-20' }, 'bloquee');
  await mk('next', 'action', 'Planifier la recette', { echeance: '2031-03-01' });
  await mk('done', 'action', 'Ouvrir le projet', {}, 'en_cours');
  await mk('decision', 'decision', 'Choisir l’hébergeur', { date_decision: '2031-02-15' });
  await mk('meeting', 'reunion', 'Comité de pilotage', { date_reunion: '2031-02-10' });
  await mk('risk', 'risque', 'Retard du prestataire', { probabilite: 'probable', impact: 'fort' });
  await mk('cost', 'ligne_budgetaire', 'Licences', { montant_prevu: 1500 });
  await mk('secret', 'action', 'Secret ailleurs', { echeance: '2031-01-05' }, undefined, otherId);
});
afterEach(() => env.cleanup());

type Extra = Partial<{ sections: ('milestone' | 'budget' | 'risks' | 'proposals' | 'activity' | 'documents' | 'weather' | 'procurement' | 'budgetChart')[]; format: 'pdf' | 'xlsx'; overwrite: boolean; projectId: string; today: string }>;
const exportTo = (name: string, extra: Extra = {}) =>
  app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, name), ...extra } as never);
const lastHtml = () => printer.calls[printer.calls.length - 1]!.html;
const xlsxRows = (file: string) => {
  const sheet = zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return readSheet(sheet, [], new Set(), false).records.map((r) => r.cells.filter((c, i, all) => c !== '' || all.slice(i).some((x) => x !== '')));
};
const denials = () => app.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'")!.n;

async function member(name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) {
  await app.call('access.enableTeam', { confirm: true });
  const acc = await app.call('access.createAccount', { name });
  const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
  await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
  await app.call('access.selectAccount', { accountId: acc.id });
}
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const canExport: AccessPermission = { grant: { kind: 'capability', method: 'documents.exportDashboard' }, scope: WS };

describe('tableau de bord exporté : les nombres du calcul unique', () => {
  it('PDF A4 portrait : mêmes nombres que `computeCockpit` sur le même jeu ; encarts de base ; date de situation', async () => {
    const r = await exportTo('tdb.pdf');
    expect(r).toMatchObject({ format: 'pdf', replaced: false, truncated: 0 });
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(printer.calls[0]!.options).toEqual({ orientation: 'portrait', pageSize: 'A4' });
    const html = lastHtml();
    const detail = await app.call('projects.get', { id: projectId });
    const cockpit = computeCockpit(detail.method.definition, await app.call('items.list', { projectId }), TODAY);
    expect(cockpit.overdue.map((e) => e.title)).toEqual(['Recenser les besoins']);
    expect(html).toContain('Tableau de bord — PRJ — Refonte intranet');
    expect(html).toContain('Situation au 01/02/2031');
    expect(html).toContain(`En retard (${cockpit.overdue.length})`);
    expect(html).toContain(`Blocages (${cockpit.blocked.length})`);
    // Chaque encart porte sa propre liste (celle de `computeCockpit`).
    const section = (from: string, to: string) => html.slice(html.indexOf(`<h2>${from}`), html.indexOf(`<h2>${to}`));
    expect(section('En retard', 'Blocages')).toContain('Recenser les besoins');
    expect(section('En retard', 'Blocages')).not.toContain('Rédiger le cahier');
    expect(section('Blocages', 'Décisions attendues')).toContain('Rédiger le cahier');
    expect(section('Blocages', 'Décisions attendues')).not.toContain('Recenser les besoins');
    expect(html.slice(html.indexOf('<h2>Décisions attendues'))).toContain('Choisir l’hébergeur');
    expect(html).toContain(`Décisions attendues (${cockpit.pendingDecisions.length})`);
    for (const p of cockpit.progress) {
      expect(html).toContain(`<td>${p.label}</td><td>${p.done}</td><td>${p.open}</td><td>${p.cancelled}</td><td>${p.total - p.cancelled}</td>`);
    }
    // Prochaine action : la première action ouverte non bloquée, par échéance (règle de `computeCockpit`).
    expect(cockpit.nextAction!.title).toBe('Recenser les besoins');
    expect(html).toContain('Comité de pilotage');
    expect(html).toContain('10/01/2031');
    // Lectures non demandées : ni budget, ni risques, ni jalon d'étape ; leurs encarts le disent (jamais une liste vide).
    expect(html).not.toContain('Licences');
    expect(html).not.toContain('Retard du prestataire');
    expect(html).toContain('Votre compte ne lit pas le budget de ce projet.');
    expect(html).not.toContain('Secret ailleurs');
    // Disposition de la méthode (aucune personnalisation) : 7 encarts de base, Météo (E3), Risques, Budget, Documents à
    // examiner (E2), « À vérifier », Propositions, Dernières modifications ; plus rien d'omis (méthode sans marchés). Mandat D-288,
    // l3-4b : la méthode de l'essai suit la charge, l'encart « Avancement » ajoute ses deux tableaux de mesures (retouche de la coordination).
    expect(r.tables).toBe(16);
    expect(r.omitted).toEqual([]);
    expect(html).not.toContain('Encarts non repris');
  });

  it('classeur : une feuille, valeurs du même calcul, relu par le lecteur du produit', async () => {
    const r = await exportTo('tdb.xlsx', { format: 'xlsx' });
    expect(r).toMatchObject({ format: 'xlsx', tables: 16 });
    expect(printer.calls).toHaveLength(0);
    const rows = xlsxRows(r.path);
    expect(rows[0]).toEqual(['Tableau de bord — PRJ — Refonte intranet']);
    expect(rows).toContainEqual(['En retard (1)']);
    const lateRow = rows.find((x) => x[1] === 'Recenser les besoins')!;
    expect(lateRow.slice(1)).toEqual(['Recenser les besoins', 'Action', 'À faire', '—', '10/01/2031']);
    const detail = await app.call('projects.get', { id: projectId });
    const cockpit = computeCockpit(detail.method.definition, await app.call('items.list', { projectId }), TODAY);
    for (const p of cockpit.progress) expect(rows).toContainEqual([p.label, String(p.done), String(p.open), String(p.cancelled), String(p.total - p.cancelled), p.ratio === null ? 'Sans objet' : `${Math.round(p.ratio * 100)} %`]);
    expect(zipEntries(r.path).find((e) => e.name === 'xl/workbook.xml')!.data.toString('utf8')).toContain('name="Tableau de bord"');
  });

  it('encarts demandés : jalon de l’étape, budget et risques ouverts lus et écrits', async () => {
    await exportTo('complet.pdf', { sections: ['milestone', 'budget', 'risks'] });
    const html = lastHtml();
    const phases = await app.call('phases.overview', { projectId });
    expect(html).toContain(phases.milestoneLabel!);
    expect(html).toContain('<h2>Budget</h2>');
    expect(html).toMatch(/<td>Montant prévu<\/td><td>1\s500 €<\/td>/);
    expect(html).toContain('Risques principaux (1)');
    expect(html).toContain('Retard du prestataire');
  });
});

describe('le serveur ne croit pas l’écran', () => {
  it('compte qui ne lit qu’une partie des types : refus entier (`items.list`), aucun titre dans l’erreur, rien d’écrit', async () => {
    await member('Limité', [group('projects'), canExport, { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } }]);
    const err = await exportTo('lim.pdf').catch((e: unknown) => e as { code: string });
    expect(err).toMatchObject({ code: 'FORBIDDEN' });
    for (const s of ['Recenser les besoins', 'Rédiger le cahier', 'Choisir l’hébergeur', 'Retard du prestataire']) expect(JSON.stringify(err)).not.toContain(s);
    expect(existsSync(join(env.root, 'lim.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });

  it('lecture partielle servie par `items.list` (copie partielle) : élément illisible absent du PDF et du classeur ; les nombres sont ceux des éléments lus', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId });
    const shown = full.filter((i) => i.id === ids.late! || i.id === ids.meeting!);
    const sent: string[] = [];
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string) => (calls.push(m), m === 'projects.get' ? detail : m === 'items.list' ? shown : m === 'ui.getPreferences' ? { entries: [] } : Promise.reject(new Error(`appel inattendu ${m}`))) },
      print: { htmlToPdf: async (html: string) => (sent.push(html), new TextEncoder().encode('%PDF-1.7')) },
    } as unknown as ModuleContext;
    const base = { projectId, today: TODAY, sections: [] as never[], overwrite: false };
    await exportDashboard(ctx, { ...base, format: 'pdf', targetPath: join(env.root, 'partiel.pdf') });
    const x = await exportDashboard(ctx, { ...base, format: 'xlsx', targetPath: join(env.root, 'partiel.xlsx') });
    const text = JSON.stringify(xlsxRows(x.path));
    for (const hidden of ['Rédiger le cahier', 'Planifier la recette', 'Choisir l’hébergeur', 'Retard du prestataire', 'Licences', 'Secret ailleurs']) {
      expect(sent[0]).not.toContain(hidden);
      expect(text).not.toContain(hidden);
    }
    for (const seen of ['Recenser les besoins', 'Comité de pilotage']) {
      expect(sent[0]).toContain(seen);
      expect(text).toContain(seen);
    }
    expect(sent[0]).toContain('Blocages (0)');
    expect(sent[0]).toContain('Décisions attendues (0)');
    expect(sent[0]).toContain('<td>Actions</td><td>0</td><td>1</td><td>0</td><td>1</td>');
    // Sans section demandée, seules les lectures de base partent (aucune lecture « pour voir ») : projet, disposition, éléments, et
    // l'aperçu des droits (toujours permis, sans trace) qui décide la mention « lecture partielle » (1b-R1-D4, D-274, intégration).
    // Mandat D-288, l3-4b : le tableau « Temps » est lu pour les mesures de l'avancement (lecture toujours permise, aucun refus).
    expect([...new Set(calls)]).toEqual(['projects.get', 'ui.getPreferences', 'items.list', 'access.myPermissions', 'timesheets.summary']);
  });

  it('projet hors des droits du compte : refusé, rien d’écrit, port non appelé', async () => {
    await member('Ailleurs', [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: WS }, { grant: { kind: 'group', group: 'documents', nature: 'read' }, scope: WS }, group('items')], { kind: 'project', projectId: otherId });
    await expect(exportTo('x.pdf')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(exportTo('x.xlsx', { format: 'xlsx' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'x.pdf'))).toBe(false);
    expect(existsSync(join(env.root, 'x.xlsx'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });

  it('piège D-257 : sans section demandée, aucun refus inscrit même pour un compte sans droit sur le budget, les risques ni les étapes', async () => {
    await member('Sans budget', [group('projects'), group('items'), canExport]);
    const before = denials();
    await exportTo('a.pdf');
    await exportTo('a.xlsx', { format: 'xlsx' });
    expect(denials()).toBe(before);
    // Une section demandée sans droit est une erreur claire, rien n'est écrit (et le refus est inscrit, comme tout appel refusé).
    await expect(exportTo('b.pdf', { sections: ['budget'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'b.pdf'))).toBe(false);
    expect(denials()).toBe(before + 1);
  });
});

describe('destination et imprimeur', () => {
  it('extension imposée selon le format ; destination dans l’espace refusée ; dossier absent refusé', async () => {
    expect((await exportTo('tdb')).path).toBe(join(env.root, 'tdb.pdf'));
    expect((await exportTo('tdb2', { format: 'xlsx' })).path).toBe(join(env.root, 'tdb2.xlsx'));
    for (const bad of ['CON.xlsx', 'a:b.pdf', 'setup.exe']) await expect(exportTo(bad)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(exportTo(join('absent', 'x.pdf'))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const wsDir = join(env.workspacesDir, 'ws');
    await expect(app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'xlsx', targetPath: join(wsDir, 'x.xlsx') })).rejects.toMatchObject({ code: expect.any(String) });
    expect(existsSync(join(wsDir, 'x.xlsx'))).toBe(false);
  });

  it('remplacement seulement avec `overwrite`', async () => {
    const target = join(env.root, 'deja.xlsx');
    writeFileSync(target, 'ancien');
    await expect(exportTo('deja.xlsx', { format: 'xlsx' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(target, 'utf8')).toBe('ancien');
    expect((await exportTo('deja.xlsx', { format: 'xlsx', overwrite: true })).replaced).toBe(true);
    expect(readFileSync(target).subarray(0, 2).toString('latin1')).toBe('PK');
  });

  it('un PDF que le port ne rend pas est refusé : rien d’écrit', async () => {
    printer.htmlToPdf = async () => new TextEncoder().encode('pas un pdf');
    await expect(exportTo('faux.pdf')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(env.root, 'faux.pdf'))).toBe(false);
  });

  it('sans imprimeur : `UNSUPPORTED` pour le PDF, le classeur reste possible', async () => {
    // Espace distinct, ouvert par une application sans imprimeur (modèle de `documents-export-pdf-print.test.ts`).
    const env2 = testEnv();
    try {
      const bare = env2.makeApp();
      await bare.call('workspace.create', { directory: join(env2.workspacesDir, 'ws'), name: 'WS' });
      const p2 = (await bare.call('projects.create', { name: 'Sans imprimeur', code: 'SI', methodKey: 'builtin.simple' })).id;
      const to = (name: string, format: 'pdf' | 'xlsx') => bare.call('documents.exportDashboard', { projectId: p2, today: TODAY, sections: [], format, targetPath: join(env2.root, name) });
      await expect(to('sans.pdf', 'pdf')).rejects.toMatchObject({ code: 'UNSUPPORTED' });
      expect(existsSync(join(env2.root, 'sans.pdf'))).toBe(false);
      expect((await to('sans.xlsx', 'xlsx')).format).toBe('xlsx');
      expect(existsSync(join(env2.root, 'sans.xlsx'))).toBe(true);
    } finally {
      env2.cleanup();
    }
  });

  it('opérations forgées : refus entier avant toute écriture', async () => {
    await expect(exportTo('f.pdf', { format: 'docx' as never })).rejects.toBeDefined();
    await expect(exportTo('f.pdf', { sections: ['activite' as never] })).rejects.toBeDefined();
    await expect(exportTo('f.pdf', { sections: ['layout' as never] })).rejects.toBeDefined();
    await expect(exportTo('f.pdf', { today: '1er février' })).rejects.toBeDefined();
    await expect(app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, 'f.pdf'), title: 'forgé' } as never)).rejects.toBeDefined();
    expect(existsSync(join(env.root, 'f.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
});

describe('disposition choisie (relance D-264, étape E1)', () => {
  const headings = (html: string) => [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]!.replace(/ \(\d+\)$/, ''));
  const overlayOf = async (order: string[], hidden: string[]): Promise<DashboardOverlay> => {
    const detail = await app.call('projects.get', { id: projectId });
    return { format: 'project-os/ui-dashboard', version: 1, methodKey, seenMethodVersion: detail.method.version, order, hidden, known: order };
  };
  // L'écran enregistre l'ordre entier (`DashboardPersonalization`) : `first(id)` met l'encart en tête, les autres suivent.
  const BASE = ['builtin:avancement', 'builtin:prochaine-action', 'builtin:prochaine-reunion', 'builtin:prochain-jalon', 'builtin:retards', 'builtin:blocages', 'builtin:decisions', 'module:reports', 'module:risks', 'module:finance', 'module:documents', 'builtin:alertes', 'builtin:propositions', 'builtin:activite'];
  const first = (id: string) => [id, ...BASE.filter((x) => x !== id)];
  const methodOrder = async () => {
    await exportTo('ordre.pdf');
    return headings(lastHtml());
  };

  it('la disposition est celle du compte qui exporte : deux comptes, deux dispositions, deux fichiers différents', async () => {
    expect((await methodOrder()).slice(0, 3)).toEqual(['Avancement', 'Prochaine action', 'Prochaine réunion']);
    const owner = await app.call('access.enableTeam', { confirm: true });
    // Propriétaire : « En retard » en tête, « Blocages » masqué.
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data: await overlayOf(first('builtin:retards'), ['builtin:blocages']) });
    const bea = await app.call('access.createAccount', { name: 'Béa' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [group('projects'), group('items'), canExport, { grant: { kind: 'group', group: 'default' }, scope: WS }] });
    await app.call('access.assign', { accountId: bea.id, roleId: role.id, scope: WS });
    await app.call('access.selectAccount', { accountId: bea.id });
    // Béa : « Décisions attendues » en tête, « Avancement » et « En retard » masqués.
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data: await overlayOf(first('builtin:decisions'), ['builtin:avancement', 'builtin:retards']) });
    const before = denials();
    await exportTo('bea.pdf');
    const beaHeadings = headings(lastHtml());
    expect(denials()).toBe(before);
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
    await exportTo('proprietaire.pdf');
    const ownerHeadings = headings(lastHtml());
    expect(ownerHeadings[0]).toBe('En retard');
    expect(ownerHeadings).not.toContain('Blocages');
    expect(ownerHeadings).toContain('Avancement');
    expect(beaHeadings[0]).toBe('Décisions attendues');
    expect(beaHeadings).not.toContain('Avancement');
    expect(beaHeadings).not.toContain('En retard');
    expect(beaHeadings).toContain('Blocages');
    expect(readFileSync(join(env.root, 'bea.pdf'))).toBeDefined();
  });

  it('disposition gardée sur le poste (`ui.setStationPreferences`) : suivie, elle prime sur celle de l’espace', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    await app.call('access.enableTeam', { confirm: true });
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data: await overlayOf(first('builtin:blocages'), []) });
    await app.call('workspace.close');
    // Même espace, même compte, poste inscrit dont le jeton appartient à un autre compte (modèle `ui-preferences.test.ts`).
    const modules = BACKEND_MODULES.map((m) =>
      m.id === 'sync'
        ? { ...m, createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => ({ ...m.createHandlers!(ctx), 'sync.node': () => ({ state: 'registered', node: 'n1', since: null, tokenAccountId: 'compte-d-une-autre-personne' }) }) }
        : m,
    );
    const station = env.makeApp({ modules, printer });
    await station.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect((await station.call('ui.getPreferences')).writesTo).toBe('station');
    const detail = await station.call('projects.get', { id: projectId });
    await station.call('ui.setStationPreferences', { scope: `dashboard:${methodKey}`, data: { format: 'project-os/ui-dashboard', version: 1, methodKey, seenMethodVersion: detail.method.version, order: first('builtin:prochaine-reunion'), hidden: ['builtin:avancement'], known: BASE } });
    await station.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, 'poste.pdf') });
    const h = headings(lastHtml());
    expect(h[0]).toBe('Prochaine réunion');
    expect(h).not.toContain('Avancement');
    expect(h[1]).not.toBe('Blocages');
  });

  it('classeur : même ordre que le PDF, encart masqué absent', async () => {
    const base = await methodOrder();
    expect(base).toContain('Décisions attendues');
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data: await overlayOf(first('builtin:decisions'), ['builtin:prochaine-action']) });
    const r = await exportTo('perso.xlsx', { format: 'xlsx' });
    const rows = xlsxRows(r.path).map((x) => x[0]);
    const firstTable = rows.findIndex((x) => x === 'Décisions attendues (1)');
    expect(firstTable).toBeGreaterThan(0);
    expect(rows.slice(0, firstTable).some((x) => x === 'Avancement')).toBe(false);
    expect(rows).not.toContain('Prochaine action');
  });

  it('section demandée mais encart masqué : jamais lue ; propositions et historique lus seulement s’ils sont demandés', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const all = await app.call('items.list', { projectId });
    const calls: string[] = [];
    let prefs: unknown = { entries: [] };
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), m === 'ui.getPreferences' ? prefs : app.call(m as never, a as never)) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const base = { projectId, today: TODAY, format: 'xlsx' as const, overwrite: true };
    await exportDashboard(ctx, { ...base, sections: [], targetPath: join(env.root, 's1.xlsx') });
    expect(calls).not.toContain('proposals.list');
    expect(calls).not.toContain('history.list');
    calls.length = 0;
    await exportDashboard(ctx, { ...base, sections: ['proposals', 'activity', 'budget'], targetPath: join(env.root, 's2.xlsx') });
    expect(calls).toEqual(expect.arrayContaining(['proposals.list', 'history.list', 'finance.budget']));
    // Encarts masqués par la disposition : la section demandée n'est pas lue.
    prefs = { entries: [{ scope: `dashboard:${methodKey}`, data: { format: 'project-os/ui-dashboard', version: 1, methodKey, seenMethodVersion: detail.method.version, order: [], hidden: ['builtin:propositions', 'builtin:activite', 'module:finance'], known: [] } }] };
    calls.length = 0;
    const r = await exportDashboard(ctx, { ...base, sections: ['proposals', 'activity', 'budget'], targetPath: join(env.root, 's3.xlsx') });
    expect(calls).not.toContain('proposals.list');
    expect(calls).not.toContain('history.list');
    expect(calls).not.toContain('finance.budget');
    const rows = xlsxRows(r.path).map((x) => x[0]);
    expect(rows.some((x) => x?.startsWith('Propositions à valider'))).toBe(false);
    expect(rows).not.toContain('Budget');
    expect(all.length).toBeGreaterThan(0);
  });

  it('« Dernières modifications » lues : 8 au plus, action en clair, élément lu nommé', async () => {
    const r = await exportTo('activite.xlsx', { format: 'xlsx', sections: ['activity', 'proposals'] });
    const rows = xlsxRows(r.path);
    const at = rows.findIndex((x) => x[0] === 'Dernières modifications');
    expect(at).toBeGreaterThan(0);
    expect(rows[at + 1]).toEqual(['Date', 'Auteur', 'Action', 'Objet']);
    const body = rows.slice(at + 2).filter((x) => x.length === 4 && /\d{2}\/\d{2}\/\d{4}/.test(x[0]!));
    expect(body.length).toBe(8);
    expect(body.map((x) => x[2])).toContain('Changement d’état');
    expect(body.some((x) => /« (Rédiger le cahier|Ouvrir le projet|Licences|Retard du prestataire) »/.test(x[3]!))).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('Secret ailleurs');
    expect(rows).toContainEqual(['Propositions à valider (0)']);
  });

  it('liste de vue d’une méthode composée, compte qui ne lit qu’un type (lecture partielle servie) : aucun élément d’un autre type, liste entière', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const full = await app.call('items.list', { projectId });
    const def = detail.method.definition;
    const actionsView = def.views.find((v) => v.typeKeys.length === 1 && v.typeKeys[0] === 'action') ?? { key: 'v-actions', label: 'Actions', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title'] };
    const composed = {
      ...detail,
      method: { ...detail.method, definition: { ...def, views: def.views.some((v) => v.key === actionsView.key) ? def.views : [...def.views, actionsView], dashboard: { cards: [{ kind: 'view', view: actionsView.key, label: 'Toutes les actions ouvertes', limit: 1 }, { kind: 'builtin', key: 'retards' }] } } },
    };
    const shown = full.filter((i) => i.typeKey === 'action');
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string) => (m === 'projects.get' ? composed : m === 'items.list' ? shown : m === 'ui.getPreferences' ? { entries: [] } : Promise.reject(new Error(`appel inattendu ${m}`))) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const r = await exportDashboard(ctx, { projectId, today: TODAY, sections: [], format: 'xlsx', targetPath: join(env.root, 'vue.xlsx'), overwrite: false });
    const rows = xlsxRows(r.path);
    // Liste entière (l'encart de l'écran n'en montre qu'une, `limit: 1`) : les quatre actions ouvertes lues.
    expect(rows[2]).toEqual(['Toutes les actions ouvertes (4)']);
    const text = JSON.stringify(rows);
    for (const t of ['Recenser les besoins', 'Rédiger le cahier', 'Planifier la recette', 'Ouvrir le projet']) expect(text).toContain(t);
    for (const t of ['Choisir l’hébergeur', 'Comité de pilotage', 'Retard du prestataire', 'Licences', 'Secret ailleurs']) expect(text).not.toContain(t);
    expect(r.tables).toBe(2);
  });
});

describe('étape E2 : « Documents à examiner » (lecture `documents.list` sous les droits)', () => {
  /** Deux documents signalés (version plus récente qu'une version validée ; copie de travail modifiée) et un sans signal. */
  async function documentsFixture() {
    const pdf = (name: string, pages: number) => {
      const f = join(env.root, name);
      writeFileSync(f, makePdf(pages));
      return f;
    };
    // Document validé (état « Terminé », catégorie `done`), puis nouvelle version : à examiner.
    const validated = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: pdf('plan-v1.pdf', 1), title: 'Plan de recette' });
    await app.call('items.transition', { id: validated.item.id, rev: validated.item.rev, to: 'termine' } as never);
    await app.call('documents.importVersion', { documentId: validated.item.id, sourcePath: pdf('plan-v2.pdf', 2) });
    // Copie de travail modifiée hors application.
    const edited = await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: pdf('note.pdf', 1), title: 'Note de cadrage' });
    writeFileSync(edited.workingPath!, makePdf(3));
    await app.call('documents.importFile', { projectId, typeKey: 'document', sourcePath: pdf('calme.pdf', 1), title: 'Compte rendu calme' });
    const listed = await app.call('documents.list', { projectId });
    expect(listed.find((d) => d.item.title === 'Plan de recette')!.awaitingReview).toBe(true);
    expect(listed.find((d) => d.item.title === 'Note de cadrage')!.workingCopy).toBe('modified');
  }

  it('document validé avec une version plus récente et copie de travail modifiée : listés, avec le signal du noyau ; document sans signal absent', async () => {
    await documentsFixture();
    const r = await exportTo('docs.xlsx', { format: 'xlsx', sections: ['documents'] });
    expect(r.omitted.map((o) => o.label)).not.toContain('Documents à examiner');
    const rows = xlsxRows(r.path);
    const at = rows.findIndex((x) => x[0] === 'Documents à examiner (2)');
    expect(at).toBeGreaterThan(0);
    expect(rows[at + 1]).toEqual(['Réf.', 'Titre', 'Type', 'État', 'Version', 'À examiner']);
    const body = rows.slice(at + 2, at + 4);
    const plan = body.find((x) => x[1] === 'Plan de recette')!;
    expect(plan.slice(2)).toEqual(['Document', 'Terminé', '2', 'Version 2 postérieure à la version au statut « Terminé ».']);
    expect(body.find((x) => x[1] === 'Note de cadrage')![5]).toBe('Fichier modifié hors application, à enregistrer.');
    expect(JSON.stringify(rows)).not.toContain('Compte rendu calme');
    // PDF : même tableau.
    await exportTo('docs.pdf', { sections: ['documents'] });
    expect(lastHtml()).toContain('Documents à examiner (2)');
    expect(lastHtml()).toContain('Plan de recette');
  });

  it('section non demandée : aucun appel `documents.list`, l’encart le dit', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), m === 'projects.get' ? detail : app.call(m as never, a as never)) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const r = await exportDashboard(ctx, { projectId, today: TODAY, sections: [], format: 'xlsx', targetPath: join(env.root, 'sans-docs.xlsx'), overwrite: false });
    expect(calls).not.toContain('documents.list');
    const rows = xlsxRows(r.path);
    const at = rows.findIndex((x) => x[0] === 'Documents à examiner');
    expect(rows[at + 2]).toEqual(['Vous n’avez pas accès aux documents de ce projet.']);
  });

  it('compte sans droit sur les documents : section non demandée par l’écran, aucun refus inscrit ; demandée quand même : erreur claire, rien d’écrit', async () => {
    await documentsFixture();
    await member('Sans documents', [group('projects'), group('items'), canExport]);
    const before = denials();
    const r = await exportTo('sans-droit.xlsx', { format: 'xlsx' });
    expect(denials()).toBe(before);
    const text = JSON.stringify(xlsxRows(r.path));
    for (const t of ['Plan de recette', 'Note de cadrage']) expect(text).not.toContain(t);
    expect(text).toContain('Vous n’avez pas accès aux documents de ce projet.');
    await expect(exportTo('force.xlsx', { format: 'xlsx', sections: ['documents'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'force.xlsx'))).toBe(false);
  });
});


describe('étape E3 : « Météo du projet » (lecture `report.latest` sous les droits)', () => {
  // Lignes du tableau `heading` (après sa ligne de colonnes), jusqu'au tableau suivant de cette méthode (« Risques
  // principaux », rang 20) : le lecteur du produit saute les lignes vides.
  const rowsAfter = (rows: string[][], heading: string) => {
    const at = rows.findIndex((x) => x[0] === heading);
    expect(at, heading).toBeGreaterThan(0);
    return rows.slice(at + 2, rows.findIndex((x, i) => i > at && x[0]!.startsWith('Risques principaux')));
  };

  it('point publié : le texte de l’encart (`weatherCardText`), PDF et classeur ; place de l’encart dans la disposition', async () => {
    await app.call('report.create', { projectId, reportDate: '2031-01-28', weather: 'bad', weatherNote: 'Prestataire en retard sur la recette.' });
    const latest = (await app.call('report.latest', { projectId }))!;
    const expected = weatherCardText(latest.report).lines;
    expect(expected[0]).toBe('⛈ En difficulté');
    const r = await exportTo('meteo.xlsx', { format: 'xlsx', sections: ['weather'] });
    expect(r.omitted).toEqual([]);
    const rows = xlsxRows(r.path);
    expect(rowsAfter(rows, 'Météo du projet')).toEqual(expected.map((l) => [l]));
    await exportTo('meteo.pdf', { sections: ['weather'] });
    const html = lastHtml();
    for (const l of expected) expect(html).toContain(`<td>${l}</td>`);
    // Rang 5 : premier encart de module, juste après « Décisions attendues ».
    const h = [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]!);
    expect(h[h.findIndex((x) => x.startsWith('Décisions attendues')) + 1]).toBe('Météo du projet');
  });

  it('sans point : la phrase de l’écran ; section non demandée : aucun appel `report.latest`, « non lue » (BAO-7-D14, D-267)', async () => {
    const r = await exportTo('sans-point.xlsx', { format: 'xlsx', sections: ['weather'] });
    expect(rowsAfter(xlsxRows(r.path), 'Météo du projet')).toEqual([[WEATHER_CARD_EMPTY]]);
    await app.call('report.create', { projectId, reportDate: '2031-01-28', weather: 'good', weatherNote: 'Point publié non lu.' });
    const detail = await app.call('projects.get', { id: projectId });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), m === 'projects.get' ? detail : app.call(m as never, a as never)) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const x = await exportDashboard(ctx, { projectId, today: TODAY, sections: [], format: 'xlsx', targetPath: join(env.root, 'non-lu.xlsx'), overwrite: false });
    expect(calls).not.toContain('report.latest');
    const rows = xlsxRows(x.path);
    expect(rowsAfter(rows, 'Météo du projet')).toEqual([[WEATHER_CARD_UNREAD]]);
    expect(JSON.stringify(rows)).not.toContain('Point publié non lu.');
  });

  it('encart masqué par la disposition : absent, jamais lu même demandé', async () => {
    await app.call('report.create', { projectId, reportDate: '2031-01-28', weather: 'watch', weatherNote: 'Caché' });
    const detail = await app.call('projects.get', { id: projectId });
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data: { format: 'project-os/ui-dashboard', version: 1, methodKey, seenMethodVersion: detail.method.version, order: [], hidden: ['module:reports'], known: [] } });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), app.call(m as never, a as never)) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const r = await exportDashboard(ctx, { projectId, today: TODAY, sections: ['weather'], format: 'xlsx', targetPath: join(env.root, 'masque.xlsx'), overwrite: false });
    expect(calls).not.toContain('report.latest');
    const rows = xlsxRows(r.path);
    expect(rows.map((x) => x[0])).not.toContain('Météo du projet');
    expect(JSON.stringify(rows)).not.toContain('Caché');
  });

  it('compte qui ne lit pas les points : section non demandée, aucun refus inscrit, « non lue » (BAO-7-D14, D-267) ; demandée quand même : erreur claire, rien d’écrit', async () => {
    await app.call('report.create', { projectId, reportDate: '2031-01-28', weather: 'bad', weatherNote: 'Réservé' });
    // `report.latest` est du groupe `projects` : ce compte lit le projet par la seule capacité `projects.get`.
    await member('Sans météo', [{ grant: { kind: 'capability', method: 'projects.get' }, scope: WS }, group('items'), canExport]);
    const before = denials();
    const r = await exportTo('sans-meteo.xlsx', { format: 'xlsx' });
    expect(denials()).toBe(before);
    const rows = xlsxRows(r.path);
    expect(rowsAfter(rows, 'Météo du projet')).toEqual([[WEATHER_CARD_UNREAD]]);
    expect(JSON.stringify(rows)).not.toContain('Réservé');
    await expect(exportTo('force-meteo.xlsx', { format: 'xlsx', sections: ['weather'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'force-meteo.xlsx'))).toBe(false);
  });
});

describe('étape E4 : « Marchés et achats » (lecture `procurement.summary` sous les droits)', () => {
  let pId: string;
  let mKey: string;
  const HOSTILE = '<script>alert(1)</script> & "q" =HYPERLINK("http://x")';
  beforeEach(async () => {
    const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao16m', name: 'Méthode marchés BAO-16' });
    const def: MethodDefinition = withRecommendedProcurement(withRecommendedFinance(draft.definition));
    await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    mKey = draft.key;
    pId = (await app.call('projects.create', { name: 'Achats', code: 'ACH', methodKey: mKey })).id;
    const fo = await app.call('items.create', { projectId: pId, typeKey: 'fournisseur', title: 'Fournisseur' });
    const mc = await app.call('items.create', { projectId: pId, typeKey: 'marche', title: HOSTILE, fields: { numero: 'M-1', titulaire: fo.id, montant_initial: 1000, plafond: 1000, date_fin: '2040-12-31', preavis_jours: 60 } });
    await app.call('items.create', { projectId: pId, typeKey: 'commande', title: 'Commande 1', fields: { marche: mc.id, montant: 1250.5 } });
    await app.call('items.create', { projectId: pId, typeKey: 'facture', title: 'Facture 1', fields: { marche: mc.id, montant: 400 } });
  });
  const exportP = (name: string, extra: Extra = {}) => exportTo(name, { projectId: pId, ...extra });

  it('mêmes chiffres que l’encart (`procurementCockpitFigures` sur `procurement.summary`), PDF et classeur ; alertes', async () => {
    const s = await app.call('procurement.summary', { projectId: pId });
    const f = procurementCockpitFigures(s);
    expect(f.openContracts).toBe(1);
    expect(f.alertCount).toBeGreaterThan(0);
    const r = await exportP('marches.xlsx', { format: 'xlsx', sections: ['procurement'] });
    expect(r.omitted).toEqual([]);
    const rows = xlsxRows(r.path);
    expect(rows).toContainEqual(['Marchés ouverts', String(f.openContracts)]);
    expect(rows).toContainEqual(['Consommé (marchés ouverts)', `${formatAmount(f.consumed)} ${f.currency}`]);
    expect(rows).toContainEqual(['Facturé (marchés ouverts)', `${formatAmount(f.invoiced)} ${f.currency}`]);
    expect(rows).toContainEqual([`Alertes des marchés et achats (${f.alertCount})`]);
    for (const a of f.alerts) expect(rows.some((x) => x[1] === a.message)).toBe(true);
    await exportP('marches.pdf', { sections: ['procurement'] });
    expect(lastHtml()).toContain('<h2>Marchés et achats</h2>');
    expect(lastHtml()).toContain(`<td>Marchés ouverts</td><td>${f.openContracts}</td>`);
  });

  it('texte hostile (titre d’un marché repris par une alerte) : échappé dans le PDF, texte sans formule dans le classeur', async () => {
    await app.call('report.create', { projectId: pId, reportDate: '2031-01-28', weather: 'bad', weatherNote: HOSTILE });
    const s = await app.call('procurement.summary', { projectId: pId });
    expect(s.alerts.some((a) => a.message.includes('<script>'))).toBe(true);
    await exportP('hostile.pdf', { sections: ['procurement', 'weather'] });
    const html = lastHtml();
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    const r = await exportP('hostile.xlsx', { format: 'xlsx', sections: ['procurement', 'weather'] });
    const sheet = zipEntries(r.path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    expect(sheet).not.toMatch(/<(?:\w+:)?f[\s>/]/);
    expect(sheet).not.toContain('<script>');
    expect(sheet).toContain('=HYPERLINK(&quot;http://x&quot;)');
    for (const c of sheet.match(/<c [^>]*>/g)!) expect(c).toContain('t="inlineStr"');
  });

  it('encart masqué : absent, jamais lu même demandé ; méthode sans bloc : encart absent', async () => {
    const detail = await app.call('projects.get', { id: pId });
    await app.call('ui.setPreferences', { scope: `dashboard:${mKey}`, data: { format: 'project-os/ui-dashboard', version: 1, methodKey: mKey, seenMethodVersion: detail.method.version, order: [], hidden: ['module:procurement'], known: [] } });
    const calls: string[] = [];
    const ctx = {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), app.call(m as never, a as never)) },
      print: { htmlToPdf: async () => new TextEncoder().encode('%PDF-1.7') },
    } as unknown as ModuleContext;
    const r = await exportDashboard(ctx, { projectId: pId, today: TODAY, sections: ['procurement'], format: 'xlsx', targetPath: join(env.root, 'm-masque.xlsx'), overwrite: false });
    expect(calls).not.toContain('procurement.summary');
    expect(xlsxRows(r.path).map((x) => x[0])).not.toContain('Marchés et achats');
    // Projet de la méthode sans bloc (premier projet) : encart absent, même demandé.
    const other = await exportTo('sans-bloc.xlsx', { format: 'xlsx', sections: ['procurement'] });
    expect(xlsxRows(other.path).map((x) => x[0])).not.toContain('Marchés et achats');
    expect(other.omitted).toEqual([]);
  });

  it('compte qui ne lit pas les marchés : section non demandée, aucun refus inscrit, phrase de l’écran ; demandée quand même : erreur claire', async () => {
    await member('Sans marchés', [group('projects'), group('items'), canExport]);
    const before = denials();
    const r = await exportP('sans-marches.xlsx', { format: 'xlsx' });
    expect(denials()).toBe(before);
    const rows = xlsxRows(r.path);
    const at = rows.findIndex((x) => x[0] === 'Marchés et achats');
    expect(rows[at + 2]).toEqual(['Lecture des marchés et achats non accordée à votre rôle.']);
    expect(rows.some((x) => x[0]?.startsWith('Alertes des marchés'))).toBe(false);
    await expect(exportP('force-marches.xlsx', { format: 'xlsx', sections: ['procurement'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'force-marches.xlsx'))).toBe(false);
  });
});

describe('étape E5 : graphique du budget dans le PDF, ses valeurs en tableau dans le classeur', () => {
  const spyCtx = async (calls: string[]) => {
    const detail = await app.call('projects.get', { id: projectId });
    return {
      requireSession: () => ({ info: { directory: join(env.workspacesDir, 'ws') } }),
      app: { call: async (m: string, a: unknown) => (calls.push(m), m === 'projects.get' ? detail : app.call(m as never, a as never)) },
      print: { htmlToPdf: async (html: string) => (printer.calls.push({ html, options: {} } as never), new TextEncoder().encode('%PDF-1.7')) },
    } as unknown as ModuleContext;
  };

  it('PDF : la figure (SVG en ligne, sans script ni lien) puis son tableau équivalent, même modèle que l’encart ; fichier `%PDF-`', async () => {
    const budget = await app.call('finance.budget', { projectId });
    const equivalent = chartTable(budgetCockpitChartModel(budget));
    expect(equivalent.rows.length).toBeGreaterThan(0);
    const r = await exportTo('graphique.pdf', { sections: ['budget', 'budgetChart'] });
    expect(r.omitted).toEqual([]);
    expect(readFileSync(r.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const html = lastHtml();
    const h2 = html.indexOf('<h2>Graphique du budget</h2>');
    expect(h2).toBeGreaterThan(html.indexOf('<h2>Budget</h2>'));
    const svgAt = html.indexOf('<svg ', h2);
    expect(svgAt).toBeGreaterThan(h2);
    const tableAt = html.indexOf('<table>', html.indexOf('</svg>', svgAt));
    const table = html.slice(tableAt, html.indexOf('</table>', tableAt));
    expect(table).toContain(`<th>${equivalent.columns.join('</th><th>')}</th>`);
    for (const row of equivalent.rows) expect(table).toContain(`<tr><td>${row.join('</td><td>')}</td></tr>`);
    expect(html.match(/<svg /g)).toHaveLength(1);
    expect(html).not.toMatch(/<script|foreignObject|href=|url\(|<img/i);
    expect(html).toContain('img-src \'none\'');
  });

  it('classeur : les valeurs du graphique en tableau, toutes en texte (aucune formule)', async () => {
    const budget = await app.call('finance.budget', { projectId });
    const equivalent = chartTable(budgetCockpitChartModel(budget));
    const r = await exportTo('graphique.xlsx', { format: 'xlsx', sections: ['budget', 'budgetChart'] });
    const rows = xlsxRows(r.path);
    const at = rows.findIndex((x) => x[0] === 'Graphique du budget');
    expect(at).toBeGreaterThan(rows.findIndex((x) => x[0] === 'Budget'));
    expect(rows[at + 1]).toEqual(equivalent.columns);
    expect(rows.slice(at + 2, at + 2 + equivalent.rows.length)).toEqual(equivalent.rows);
    const sheet = zipEntries(r.path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
    expect(sheet).not.toContain('<f>');
  });

  it('une seule lecture du budget pour le tableau et la figure ; graphique non demandé : pas de figure', async () => {
    const calls: string[] = [];
    await exportDashboard(await spyCtx(calls), { projectId, today: TODAY, sections: ['budget', 'budgetChart'], format: 'pdf', targetPath: join(env.root, 'une-lecture.pdf'), overwrite: false });
    expect(calls.filter((m) => m === 'finance.budget')).toHaveLength(1);
    await exportTo('sans-graphique.pdf', { sections: ['budget'] });
    expect(lastHtml()).not.toMatch(/<svg|Graphique du budget/);
  });

  it('encart « Budget » masqué : graphique demandé, jamais lu ni écrit', async () => {
    const detail = await app.call('projects.get', { id: projectId });
    const known = ['builtin:avancement', 'builtin:prochaine-action', 'builtin:prochaine-reunion', 'builtin:prochain-jalon', 'builtin:retards', 'builtin:blocages', 'builtin:decisions', 'module:reports', 'module:risks', 'module:finance', 'module:documents', 'builtin:alertes', 'builtin:propositions', 'builtin:activite'];
    const data: DashboardOverlay = { format: 'project-os/ui-dashboard', version: 1, methodKey, seenMethodVersion: detail.method.version, order: known, hidden: ['module:finance'], known };
    await app.call('ui.setPreferences', { scope: `dashboard:${methodKey}`, data });
    const calls: string[] = [];
    await exportDashboard(await spyCtx(calls), { projectId, today: TODAY, sections: ['budget', 'budgetChart'], format: 'pdf', targetPath: join(env.root, 'masque.pdf'), overwrite: false });
    expect(calls).not.toContain('finance.budget');
    expect(lastHtml()).not.toMatch(/<svg|Graphique|Totaux du budget|Licences/);
  });

  it('droits : compte sans lecture du budget — ni graphique ni tableau, aucun signe d’existence, aucun refus inscrit ; demandé quand même : erreur claire, rien d’écrit', async () => {
    await member('Sans budget', [group('projects'), group('items'), canExport]);
    const before = denials();
    const pdf = await exportTo('sans-budget.pdf');
    const html = lastHtml();
    expect(readFileSync(pdf.path).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(html).not.toMatch(/<svg|Graphique|Totaux du budget|1\s500/);
    const xlsx = await exportTo('sans-budget.xlsx', { format: 'xlsx' });
    expect(JSON.stringify(xlsxRows(xlsx.path))).not.toMatch(/Graphique|Totaux du budget|Montant prévu/);
    expect(denials()).toBe(before);
    await expect(exportTo('force-graphique.pdf', { sections: ['budgetChart'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(join(env.root, 'force-graphique.pdf'))).toBe(false);
  });
});

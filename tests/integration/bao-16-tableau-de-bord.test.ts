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
import { withRecommendedFinance } from '../../src/core/finance';
import { readSheet } from '../../src/core/imports/xlsx';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { zipEntries } from '../fixtures/formats/odf-builder';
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

type Extra = Partial<{ sections: ('milestone' | 'budget' | 'risks')[]; format: 'pdf' | 'xlsx'; overwrite: boolean; projectId: string; today: string }>;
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
    // Encarts non demandés : ni budget, ni risques, ni jalon d'étape.
    expect(html).not.toContain('Licences');
    expect(html).not.toContain('Retard du prestataire');
    expect(html).not.toContain('<h2>Budget</h2>');
    expect(html).not.toContain('Secret ailleurs');
    expect(r.tables).toBe(7);
  });

  it('classeur : une feuille, valeurs du même calcul, relu par le lecteur du produit', async () => {
    const r = await exportTo('tdb.xlsx', { format: 'xlsx' });
    expect(r).toMatchObject({ format: 'xlsx', tables: 7 });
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
    expect(html).toContain('Risques ouverts (1)');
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
      app: { call: async (m: string) => (calls.push(m), m === 'projects.get' ? detail : m === 'items.list' ? shown : Promise.reject(new Error(`appel inattendu ${m}`))) },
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
    // Sans section demandée, seules les deux lectures de base partent (aucune lecture « pour voir »).
    expect([...new Set(calls)]).toEqual(['projects.get', 'items.list']);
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
    await expect(exportTo('f.pdf', { today: '1er février' })).rejects.toBeDefined();
    await expect(app.call('documents.exportDashboard', { projectId, today: TODAY, sections: [], format: 'pdf', targetPath: join(env.root, 'f.pdf'), title: 'forgé' } as never)).rejects.toBeDefined();
    expect(existsSync(join(env.root, 'f.pdf'))).toBe(false);
    expect(printer.calls).toHaveLength(0);
  });
});

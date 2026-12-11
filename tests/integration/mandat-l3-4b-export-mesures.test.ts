/**
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; suites de l3-3 et l3-4, complète L3.7-b) — `documents.exportDashboard` sur l'API réelle :
 * les quatre mesures de l'avancement, en indicateurs de comité, sous le tableau « Avancement » du PDF et du classeur.
 * - Recette du mandat (lot 3, point 7) : actions à 1 j (terminée) et 9 j, 2 j saisis → 50 %, 10 %, 2 j, 7 j ; unité, date d'arrêté
 *   (date de situation), règle, exclusions, sources ; remarques (rappel « pas de l'avancement, pas des euros »).
 * - Titres des tableaux inchangés (tableau des indicateurs et remarques sans titre).
 * - `timesheets.summary` lu seulement si l'encart « Avancement » est repris **et** la méthode suit la charge.
 * - Panne : tableau « Temps » illisible → réalisé et reste « non lus » (`MEASURE_TIMES_UNREAD_TEXT`), jamais 0.
 * - Accès limité : lecteur partiel → mention `PARTIAL_READ_DASHBOARD_NOTE`, sources « que votre compte lit », ni la charge ni le temps
 *   d'un élément qu'il ne lit pas ; aucun refus inscrit.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { MEASURE_DISTINCT_TEXT, MEASURE_TIMES_UNREAD_TEXT } from '../../src/core/domain/cockpit';
import { PARTIAL_READ_DASHBOARD_NOTE } from '../../src/core/finance';
import { readSheet } from '../../src/core/imports/xlsx';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TODAY = '2027-01-14';

async function world(withLoad = true) {
  env = testEnv();
  const printer: FakePrinter = fakePrinter();
  const app: BackendApp = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Mesures' });
  const base = pilotageSimpleMethod();
  const def = withLoad ? { ...base, key: 'essai.l34b_mesures', name: 'Méthode avec charge' } : { ...simpleMethod_1_3_0, key: 'essai.l34b_sans', name: 'Méthode sans charge' };
  await app.call('methods.importDefinition', { definition: def });
  const p = await app.call('projects.create', { name: 'Tablettes', methodKey: def.key });
  const a1 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Cadrer', fields: withLoad ? { charge: 1 } : {} } as never);
  const a2 = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Réaliser', fields: withLoad ? { charge: 9 } : {} } as never);
  await app.call('items.transition', { id: a1.id, rev: (await app.call('items.get', { id: a1.id })).rev, to: withLoad ? 'terminee' : (await doneState(app, p.id)) } as never);
  if (withLoad) {
    const claire = (await app.call('people.add', { name: 'Claire' })).people.find((x) => x.name === 'Claire')!.id;
    await app.call('timesheets.setFor', { projectId: p.id, personId: claire, entries: [{ itemId: a2.id, day: '2027-01-11', quantity: 2 }] });
  }
  const out = join(env.root, 'sorties');
  mkdirSync(out, { recursive: true });
  return { app, printer, p, a1, a2, out, def };
}
type W = Awaited<ReturnType<typeof world>>;

/** État « terminé » de l'action de la méthode fournie (méthode sans charge). */
async function doneState(app: BackendApp, projectId: string): Promise<string> {
  const def = (await app.call('projects.get', { id: projectId })).method.definition;
  const t = def.objectTypes.find((x) => x.key === 'action')!;
  const wf = def.workflows.find((x) => x.key === t.workflow)!;
  return wf.states.find((s) => s.category === 'done')!.key;
}

const exportTo = (w: W, name: string, format: 'pdf' | 'xlsx') => w.app.call('documents.exportDashboard', { projectId: w.p.id, today: TODAY, sections: [], format, targetPath: join(w.out, name) });
const lastHtml = (w: W) => w.printer.calls[w.printer.calls.length - 1]!.html;
const headings = (html: string) => [...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1]!);
const sheetXml = (file: string) => zipEntries(file).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
const rowsOf = (file: string) => readSheet(sheetXml(file), [], new Set(), false).records.map((r) => r.cells.filter((c, i, all) => c !== '' || all.slice(i).some((x) => x !== '')));
const denials = (w: W) => w.app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;

/** Méthodes appelées par l'export (le module lit par `ctx.app.call`, l'application même). */
function recording(w: W, fail?: string) {
  const calls: string[] = [];
  const real = w.app.call.bind(w.app);
  (w.app as { call: unknown }).call = (m: string, p: unknown) => {
    calls.push(m);
    return m === fail ? Promise.reject(new Error('lecture en échec')) : (real as (m: string, p: unknown) => Promise<unknown>)(m, p);
  };
  return { calls, restore: () => ((w.app as { call: unknown }).call = real) };
}

describe('mandat-l3-4b — quatre mesures de l’avancement dans l’export du tableau de bord (BAO-16)', () => {
  it('recette 1 j / 9 j : 50 %, 10 %, 2 j, 7 j dans le classeur et le PDF, avec unité, date d’arrêté, règle, exclusions, sources ; titres inchangés', async () => {
    const w = await world();
    const x = await exportTo(w, 'tdb.xlsx', 'xlsx');
    const rows = rowsOf(x.path);
    const row = (label: string) => rows.find((r) => r[0] === label);
    expect(row('Indicateur')).toEqual(['Indicateur', 'Valeur', 'Unité', 'Arrêté au', 'Règle et exclusions', 'Sources']);
    expect(row('Actions : éléments terminés')!.slice(1, 4)).toEqual(['50 % (1 sur 2)', '% des éléments (en nombre)', '14/01/2027']);
    expect(row('Part de la charge prévue portée par les actions terminées')!.slice(1, 4)).toEqual(['10 % (1 j sur 10 j prévus)', '% de la charge prévue (j)', '14/01/2027']);
    expect(row('Part de la charge prévue portée par les actions terminées')![4]).toContain('Exclusions : éléments annulés ou supprimés');
    expect(row('Part de la charge prévue portée par les actions terminées')![5]).toBe('charge prévue des éléments du projet');
    expect(row('Charge réalisée (temps saisis)')!.slice(1, 3)).toEqual(['2 j', 'j']);
    expect(row('Reste à faire')!.slice(1, 3)).toEqual(['7 j', 'j']);
    expect(rows).toContainEqual(['Remarques']);
    expect(rows).toContainEqual([MEASURE_DISTINCT_TEXT]);
    // Ordre : tableau « Avancement », puis les indicateurs, puis les remarques, avant l'encart suivant.
    const at = (t: string) => rows.findIndex((r) => r[0] === t);
    expect(at('Avancement')).toBeLessThan(at('Indicateur'));
    expect(at('Indicateur')).toBeLessThan(at('Remarques'));
    // Aucune formule dans le classeur (valeurs écrites).
    expect(sheetXml(x.path)).not.toContain('<f>');

    await exportTo(w, 'tdb.pdf', 'pdf');
    const html = lastHtml(w);
    for (const t of ['10 % (1 j sur 10 j prévus)', '2 j', '7 j', '14/01/2027', MEASURE_DISTINCT_TEXT]) expect(html, t).toContain(t);
    // Titres des tableaux : ceux d'avant (les indicateurs et les remarques n'ont pas de titre).
    expect(headings(html).slice(0, 3)).toEqual(['Avancement', 'Prochaine action', 'Prochaine réunion']);
    expect(headings(html)).not.toContain('Indicateurs du comité');
    expect(x.tables).toBe((await exportTo(w, 'tdb2.xlsx', 'xlsx')).tables);
  }, 90_000);

  it('`timesheets.summary` lu seulement si l’encart « Avancement » est repris et la méthode suit la charge', async () => {
    const w = await world();
    const rec = recording(w);
    try {
      await exportTo(w, 'avec.pdf', 'pdf');
      expect(rec.calls).toContain('timesheets.summary');
      rec.calls.length = 0;
      const detail = await w.app.call('projects.get', { id: w.p.id });
      await w.app.call('ui.setPreferences', {
        scope: `dashboard:${detail.method.key}`,
        data: { format: 'project-os/ui-dashboard', version: 1, methodKey: detail.method.key, seenMethodVersion: detail.method.version, order: [], hidden: ['builtin:avancement'], known: [] },
      });
      rec.calls.length = 0;
      await exportTo(w, 'masque.pdf', 'pdf');
      expect(rec.calls).not.toContain('timesheets.summary');
      expect(lastHtml(w)).not.toContain('Part de la charge prévue');
      expect(lastHtml(w)).not.toContain(MEASURE_DISTINCT_TEXT);
    } finally {
      rec.restore();
    }
  }, 90_000);

  it('méthode sans charge : aucun tableau « Temps » lu, aucun tableau ajouté (le fichier garde sa forme d’avant)', async () => {
    const w = await world(false);
    const rec = recording(w);
    try {
      const x = await exportTo(w, 'sans.xlsx', 'xlsx');
      expect(rec.calls).not.toContain('timesheets.summary');
      const rows = rowsOf(x.path);
      expect(rows.find((r) => r[0] === 'Indicateur')).toBeUndefined();
      expect(rows).not.toContainEqual(['Remarques']);
      expect(JSON.stringify(rows)).not.toContain(MEASURE_DISTINCT_TEXT);
    } finally {
      rec.restore();
    }
  }, 90_000);

  it('panne : tableau « Temps » illisible → réalisé et reste dits non lus, jamais 0 ; l’export aboutit', async () => {
    const w = await world();
    const rec = recording(w, 'timesheets.summary');
    try {
      await exportTo(w, 'panne.pdf', 'pdf');
    } finally {
      rec.restore();
    }
    const html = lastHtml(w);
    expect(html).toContain(MEASURE_TIMES_UNREAD_TEXT);
    expect(html).toContain('10 % (1 j sur 10 j prévus)');
    expect(html).not.toContain('<td>2 j</td>');
    expect(html).not.toContain('<td>0 j</td>');
  }, 90_000);

  it('accès limité : lecteur partiel — mention de lecture partielle, sources « que votre compte lit », ni la charge ni le temps de l’action qu’il ne lit pas ; aucun refus inscrit', async () => {
    const w = await world();
    const camille = (await w.app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    // Témoin : le lecteur de tout le projet lit « du projet », sans mention.
    await exportTo(w, 'camille.pdf', 'pdf');
    expect(lastHtml(w)).toContain('charge prévue des éléments du projet');
    expect(lastHtml(w)).not.toContain(PARTIAL_READ_DASHBOARD_NOTE);
    const scope = { kind: 'project', projectId: w.p.id } as const;
    const perms: AccessPermission[] = [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope },
      { grant: { kind: 'capability', method: 'items.list' }, scope },
      { grant: { kind: 'capability', method: 'documents.exportDashboard' }, scope },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: w.a1.id } },
    ];
    const bob = await w.app.call('access.createAccount', { name: 'Bob' });
    await w.app.call('access.assign', { accountId: bob.id, roleId: (await w.app.call('access.createRole', { name: 'Une action', permissions: perms })).id, scope });
    await w.app.call('access.selectAccount', { accountId: bob.id });
    const n = denials(w);
    await exportTo(w, 'bob.pdf', 'pdf');
    const html = lastHtml(w);
    expect(html).toContain(PARTIAL_READ_DASHBOARD_NOTE);
    expect(html).toContain('charge prévue des éléments que votre compte lit');
    expect(html).not.toContain('charge prévue des éléments du projet');
    for (const t of ['Réaliser', '9 j', '10 j prévus', '2 j']) expect(html, t).not.toContain(t);
    expect(html).toContain('100 % (1 j sur 1 j prévus)');
    expect(denials(w)).toBe(n);
    await w.app.call('access.selectAccount', { accountId: camille.id });
  }, 90_000);
});

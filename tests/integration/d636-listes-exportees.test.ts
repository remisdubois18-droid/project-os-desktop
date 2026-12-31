/** D-636, D-638 : les listes d'un projet et de tous les projets écrites en Excel, relues dans le fichier ; un nombre y reste un nombre. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ExportSheet, RegisterKey } from '../../src/core/contracts/api/documents-exports';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { qualityList } from '../../src/core/documents/project-lists-print';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { QualityConfig } from '../../src/core/quality/config';
import { RACI_KINDS } from '../../src/core/stakeholders';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { passerCommande } from '../helpers/achats';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter } from '../helpers/print';

const TODAY = '2026-12-28';
let env: TestEnv;
let app: BackendApp;
let printer: ReturnType<typeof fakePrinter>;
let n = 0;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Listes' });
});
afterEach(() => env.cleanup());

const target = (format = 'xlsx') => join(env.root, `liste-${++n}.${format}`);
/** Lignes de la feuille ; un nombre du classeur est rendu en nombre. */
function rowsOf(path: string): (string | number)[][] {
  const xml = zipEntries(path).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  return [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((r) => [...r[1]!.matchAll(/<c [^>]*?(?:\/>|>(.*?)<\/c>)/gs)].map((c) => {
    const v = /<v>([^<]*)<\/v>/.exec(c[1] ?? '');
    return v ? Number(v[1]) : [...(c[1] ?? '').matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((t) => t[1]).join('');
  }));
}
const list = async (projectId: string, register: RegisterKey, more: { month?: string } = {}) => {
  const out = await app.call('documents.exportRegister', { projectId, register, today: TODAY, format: 'xlsx', targetPath: target(), ...more });
  return { out, rows: rowsOf(out.path) };
};
const sheet = async (s: ExportSheet) => {
  const out = await app.call('documents.exportSheet', { sheet: s, today: TODAY, format: 'xlsx', targetPath: target() });
  return { out, rows: rowsOf(out.path) };
};
const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields } as never);
const project = async (name: string, methodKey = 'builtin.phases') => (await app.call('projects.create', { name, methodKey })).id;

describe('listes d’un projet (D-636)', () => {
  it('temps : cumul par élément et par personne, puis le détail d’un mois, notes exclues', async () => {
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    const p = await project('Alpha', 'exemple.simple_pilotage');
    await app.call('people.add', { name: 'Zoé' });
    const { people } = await app.call('people.add', { name: 'Paul' });
    const id = (name: string) => people.find((x) => x.name === name)!.id;
    const a = await make(p, 'action', 'Rédiger');
    const set = (name: string, day: string, quantity: number, note?: string) => app.call('timesheets.setFor', { projectId: p, personId: id(name), entries: [{ itemId: a.id, day, quantity, ...(note ? { note } : {}) }] });
    await set('Zoé', '2026-11-30', 1);
    await set('Zoé', '2026-12-01', 0.5, 'NOTE PRIVÉE');
    await set('Paul', '2026-12-31', 2);
    await set('Paul', '2027-01-01', 4);

    const whole = await list(p, 'times');
    expect(whole.rows).toContainEqual(['Paul', 6]);
    expect(whole.rows.findIndex((r) => r[0] === 'Paul')).toBeLessThan(whole.rows.findIndex((r) => r[0] === 'Zoé'));
    expect(whole.rows.some((r) => String(r[0]).startsWith('Décembre'))).toBe(false);

    const month = await list(p, 'times', { month: '2026-12' });
    // 46357 : le 1er décembre 2026 dans un classeur.
    expect(month.rows.filter((r) => r[3] === 'Rédiger')).toEqual([[46357, 'Zoé', a.ref, 'Rédiger', 0.5], [46387, 'Paul', a.ref, 'Rédiger', 2]]);
    expect(month.rows).toContainEqual(['Paul', 2]);
    expect(JSON.stringify(month.rows)).not.toContain('NOTE PRIVÉE');
    expect(JSON.stringify((await list(p, 'times', { month: '2025-01' })).rows)).toContain('Aucun temps en janvier 2025.');
    await expect(list(p, 'times', { month: '2026-13' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('parties prenantes et qui fait quoi ; plan de communication', async () => {
    const p = await project('Beta');
    const s = await make(p, 'partie_prenante', 'Comité des usagers', { influence: 'forte', interet: 'faible', attentes: 'Être consulté' });
    const a = await make(p, 'action', 'Tester');
    await app.call('links.create', { projectId: p, fromId: s.id, toId: a.id, kind: RACI_KINDS.C });
    const { rows, out } = await list(p, 'stakeholders');
    expect(out.rows).toBe(1);
    expect(rows.find((r) => r[1] === 'Comité des usagers')).toEqual(expect.arrayContaining(['Forte', 'Faible', 'Être consulté']));
    expect(rows).toContainEqual([`${a.ref} Tester`, '—', '—', 'Comité des usagers', '—']);

    await make(p, 'communication_prevue', 'Lettre aux usagers', { destinataire: s.id, echeance: '2026-12-21' });
    const plan = (await list(p, 'communications')).rows.find((r) => r[1] === 'Lettre aux usagers')!;
    // D-1402 : une vraie date dans le classeur (21/12/2026), le retard dans sa colonne.
    expect(plan.slice(2, 4)).toEqual([46377, 'En retard de 4 jours de travail']);
    expect(plan).toContain(`${s.ref} Comité des usagers`);
  });

  it('marchés : montants en nombres, pièces et avenants de chaque marché', async () => {
    const p = await project('Gamma');
    const m = await make(p, 'marche', 'Hébergement', { montant_initial: 1000 });
    const av = await make(p, 'avenant', 'Rallonge', { marche: m.id, montant: 250.5 });
    // D-866 : un avenant compte une fois signé.
    await app.call('items.transition', { id: av.id, rev: av.rev, to: 'en_cours' });
    const bc = await make(p, 'commande', 'Bon 1', { marche: m.id, montant: 400, date_piece: '2026-12-01' });
    // D-773 : une commande compte une fois passée.
    await passerCommande((method, params) => app.call(method as never, params as never), bc.id);
    const { rows } = await list(p, 'procurement');
    const line = rows.find((r) => r[1] === 'Hébergement')!;
    expect(line.slice(8)).toEqual([1000, 250.5, 1250.5, 400, 0, 850.5]);
    expect(rows.find((r) => r[1] === 'Bon 1')).toEqual(expect.arrayContaining([m.ref, 46357, 400]));
    expect(rows.find((r) => r[1] === 'Rallonge')).toEqual(expect.arrayContaining([m.ref, 250.5]));
  });

  it('recette : campagnes, réserves et cas de test ; points d’avancement', async () => {
    const p = await project('Delta');
    const c = await make(p, 'campagne', 'Campagne 1', { debut: '2026-12-01' });
    const t = await make(p, 'cas_de_test', 'Se connecter');
    const x = await make(p, 'execution', 'Essai 1', { cas_de_test: t.id, campagne: c.id });
    await make(p, 'anomalie', 'Écran blanc', { execution: x.id });
    await make(p, 'reserve', 'Logo flou', { campagne: c.id });
    const { rows } = await list(p, 'quality');
    expect(rows.find((r) => r[1] === 'Campagne 1')!.slice(3)).toEqual([46357, '—', 0, 0, 1, 0, '1 (mineure : 1)', 1]);
    expect(rows.find((r) => r[1] === 'Logo flou')).toContain(c.ref);
    expect(rows).toContainEqual([x.ref, 'Essai 1', `${t.ref} Se connecter`, `${c.ref} Campagne 1`, 'À exécuter']);
    expect(rows.find((r) => r[1] === 'Écran blanc')).toEqual(expect.arrayContaining(['Mineure', `${x.ref} Essai 1`]));

    await app.call('report.create', { projectId: p, reportDate: '2026-12-01', weather: 'watch', weatherNote: 'Un retard' });
    expect((await list(p, 'reports')).rows).toContainEqual([46357, 'À surveiller', 'Un retard', expect.any(String)]);
  });

  it('liste vide ou absente de la méthode : refus dit, aucun fichier ; le PDF porte les mêmes lignes', async () => {
    const simple = await project('Zeta', 'builtin.simple');
    await expect(list(simple, 'reports')).rejects.toThrow('Cette liste est vide : rien à exporter.');
    await expect(list(simple, 'procurement')).rejects.toThrow('La méthode de ce projet ne règle pas les marchés et les achats : rien à exporter.');
    await make(simple, 'partie_prenante', 'Voisins <proches>');
    await app.call('documents.exportRegister', { projectId: simple, register: 'stakeholders', today: TODAY, format: 'pdf', targetPath: target('pdf') });
    expect(printer.calls.at(-1)!.html).toContain('Voisins &lt;proches&gt;');
  });
});

it('recette avec des exigences : chacune, ses cas de test, et ce qui n’a pas d’exigence', () => {
  const test = (ref: string) => ({ id: ref, ref, title: `Cas ${ref}`, last: { outcome: 'failed' as const, source: 'test' as const, executionId: null, campaignId: null }, openAnomalyIds: [] });
  const none = { open: 0, blocked: 0, lifted: 0, cancelled: 0 };
  const trace = {
    rows: [
      { id: 'E-1', ref: 'E-1', title: 'Se connecter', tests: [test('CT-1')], actionIds: [], reserveIds: [], untested: false },
      { id: 'E-2', ref: 'E-2', title: 'Imprimer', tests: [], actionIds: [], reserveIds: [], untested: true },
    ],
    orphanTests: [test('CT-2')],
    hiddenRequirementTests: [test('CT-3')],
  };
  const { tables } = qualityList(simpleMethod as MethodDefinition, {} as QualityConfig, [], { campaigns: [], anomalyScope: null, anomalies: { open: 0, bySeverity: [] }, openAnomalies: [], reserves: [], reserveCounts: none }, trace);
  expect(tables.map((t) => t.rows.map((r) => r.slice(0, 4)))).toEqual([
    [['E-1', 'Se connecter', 'CT-1 Cas CT-1', 'En échec'], ['E-2', 'Imprimer', 'Aucun cas de test', '—'], ['—', 'Sans exigence', 'CT-2 Cas CT-2', 'En échec'], ['—', 'Exigence introuvable', 'CT-3 Cas CT-3', 'En échec']],
  ]);
});

describe('listes de tous les projets', () => {
  it('décisions : seulement celles demandées, dans leur ordre, avec le projet', async () => {
    const [a, b] = [await project('Alpha'), await project('Beta')];
    await make(a, 'decision', 'Choisir A');
    await make(b, 'decision', 'Choisir B');
    await make(b, 'decision', 'Non demandée');
    const { entries } = await app.call('decisions.register', {});
    const key = (title: string) => entries.find((e) => e.title === title)!.key;
    const { rows, out } = await sheet({ kind: 'decisions', keys: [key('Choisir B'), 'inconnue', key('Choisir A')] });
    expect(out.count).toBe(2);
    expect(rows.filter((r) => String(r[3]).startsWith('Choisir')).map((r) => [r[1], r[3]])).toEqual([['Beta', 'Choisir B'], ['Alpha', 'Choisir A']]);
    expect(JSON.stringify(rows)).not.toContain('Non demandée');
  });

  it('tâches : statut, responsable, dates et retard ; un projet clôturé n’y est plus', async () => {
    const [a, b] = [await project('Alpha'), await project('Beta', 'builtin.simple')];
    const late = await make(a, 'action', 'En retard', { responsable: 'Zoé', debut: '2026-12-01', echeance: '2026-12-21' });
    const other = await make(b, 'action', 'Ailleurs');
    const ask = [{ projectId: a, ids: [late.id, 'inconnue'] }, { projectId: b, ids: [other.id] }];
    const { rows, out } = await sheet({ kind: 'tasks', projects: ask });
    expect(out.count).toBe(2);
    const line = rows.find((r) => r[2] === 'En retard')!;
    expect([line[0], line[5], line[6], line[7]]).toEqual(['Alpha', 'Zoé', 46357, 46377]);
    expect(line[8]).toMatch(/^En retard/);
    const { project: closing } = await app.call('projects.get', { id: b });
    await app.call('projects.close', { id: b, rev: closing.rev, kind: 'approved', comment: 'Fini.' });
    await expect(sheet({ kind: 'tasks', projects: ask.slice(1) })).rejects.toThrow('Aucune tâche à exporter.');
  });

  it('risques et problèmes : niveau de chaque méthode, nature et retard (D-638)', async () => {
    const [a, b] = [await project('Alpha'), await project('Beta', 'builtin.simple')];
    const r = await make(a, 'risque', 'Panne', { echeance_traitement: '2026-12-21' });
    const p = await make(b, 'probleme', 'Accès perdu', { pilote: 'Zoé' });
    const { rows } = await sheet({ kind: 'risks', rows: [{ projectId: b, id: p.id }, { projectId: a, id: r.id }, { projectId: a, id: p.id }] });
    const lines = rows.filter((x) => x[0] === 'Alpha' || x[0] === 'Beta');
    expect(lines.map((x) => [x[0], x[2], x[3]])).toEqual([['Beta', 'Accès perdu', 'Problème'], ['Alpha', 'Panne', 'Risque']]);
    expect(lines[1]![8]).toMatch(/^En retard/);
  });
});

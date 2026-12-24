/** D-532 : ce qui est déjà enregistré garde une fiche devenue illisible, et rien ne l'oublie sans le dire (points, comptes rendus, portefeuille, export). */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ReportFrozen } from '../../src/core/contracts/api/reports';
import { readSheet } from '../../src/core/imports/xlsx';
import { emptyReport, REPORT_TEMPLATES } from '../../src/core/portfolio/report-templates';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

const JOUR = '2026-12-24';
let env: TestEnv;
let app: BackendApp;
let dossier: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp({ defaultUserName: 'Ana' });
  dossier = mkdtempSync(join(tmpdir(), 'suites-'));
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => {
  env.cleanup();
  rmSync(dossier, { recursive: true, force: true });
});

const db = () => app.requireSession().db;
const projet = async (name: string, methodKey = 'builtin.simple'): Promise<string> => (await app.call('projects.create', { name, code: name.toUpperCase(), methodKey })).id;
const action = (projectId: string, title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const abimer = (id: string) => db().run(`UPDATE items SET fields = '{"description":{"a":1}}' WHERE id = ?`, id);
const sansType = (id: string) => db().run("UPDATE items SET type_key = 'disparu' WHERE id = ?", id);
const jeter = async (id: string) => app.call('items.delete', { id, rev: (await app.call('items.get', { id })).rev });
const refus = (f: Promise<unknown>) => f.then(() => null, (e: { code?: string; message: string }) => ({ code: e.code, message: e.message }));
const partie = (fichier: string, nom: string) => zipEntries(fichier).find((e) => e.name === nom)!.data.toString('utf8');
const lignes = (fichier: string) => readSheet(partie(fichier, 'xl/worksheets/sheet1.xml'), [], new Set(), false).records.map((r) => r.cells);

describe('un point d’avancement déjà enregistré', () => {
  it('garde une fiche devenue illisible, à l’écran, dans la suite et dans son fichier Word', async () => {
    const p = await projet('Alpha');
    const point = async (reportDate: string) => (await app.call('report.create', { projectId: p, reportDate, weather: 'good', weatherNote: '' })).id;
    const champ = await action(p, 'Relancer le devis', { echeance: '2020-01-01' });
    await point('2026-12-23');
    const [type, jetee] = [await action(p, 'Signer le bail', { echeance: '2020-01-02' }), await action(p, 'Jetée', { echeance: '2020-01-03' })];
    const id = await point(JOUR);
    abimer(champ.id);
    sansType(type.id);
    await jeter(jetee.id);
    const lu = await app.call('report.get', { id });
    expect(lu.snapshot.map((x) => x.id).sort()).toEqual([champ.id, type.id].sort());
    const depuis = JSON.stringify((await app.call('report.latest', { projectId: p }))!.context.since);
    expect(depuis).toContain('Signer le bail');
    expect(depuis).not.toContain('Relancer le devis');
    const targetPath = join(dossier, 'point.docx');
    await app.call('report.exportWord', { projectId: p, reportId: id, targetPath });
    const texte = partie(targetPath, 'word/document.xml');
    for (const titre of ['Relancer le devis', 'Signer le bail']) expect(texte).toContain(titre);
    expect(texte).not.toContain('Aucun élément en retard');
    expect(texte).not.toContain('Jetée');
  }, 90_000);

  it('ne garde pas le titre d’une fiche effacée pour de bon, prochaine action et prochaine réunion comprises', async () => {
    const p = await projet('Alpha');
    const a = await action(p, 'Titre à effacer', { echeance: '2027-01-15' });
    const r = await app.call('items.create', { projectId: p, typeKey: 'reunion', title: 'Réunion à effacer', fields: { date_reunion: '2027-01-10' } });
    const { id } = await app.call('report.create', { projectId: p, reportDate: JOUR, weather: 'good', weatherNote: '' });
    const fige = () => (JSON.parse(db().get<{ snapshot: string }>('SELECT snapshot FROM progress_reports WHERE id = ?', id)!.snapshot) as { frozen: ReportFrozen }).frozen;
    expect([fige().nextAction?.title, fige().nextMeeting?.title]).toEqual(['Titre à effacer', 'Réunion à effacer']);
    for (const x of [a, r]) await jeter(x.id);
    await app.call('trash.purge', { projectId: p, targets: [a, r].map((x) => ({ kind: 'item' as const, id: x.id })) });
    expect([fige().nextAction, fige().nextMeeting]).toEqual([null, null]);
    expect(JSON.stringify(await app.call('report.get', { id }))).not.toContain('à effacer');
    expect(JSON.stringify(await app.call('report.latest', { projectId: p, sections: ['baseline'] }))).not.toContain('à effacer');
    await app.call('report.exportWord', { projectId: p, reportId: id, targetPath: join(dossier, 'point.docx') });
    expect(partie(join(dossier, 'point.docx'), 'word/document.xml')).not.toContain('à effacer');
  }, 90_000);
});

describe('un compte rendu', () => {
  const reunion = async (p: string, title: string, itemId?: string): Promise<string> => {
    const { meeting } = await app.call('meetings.schedule', { projectId: p, title, date: '2026-12-22' });
    await app.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Suivi', ...(itemId ? { itemId } : {}) });
    await app.call('meetings.generateMinutes', { meetingId: meeting.id });
    return meeting.id;
  };
  /** Décision prise en séance, reprise par le compte rendu. */
  const decision = async (projectId: string, toId: string) => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Garder le fournisseur' });
    const lien = await app.call('links.create', { projectId, fromId: d.id, toId, kind: 'decided_in' });
    await app.call('meetings.generateMinutes', { meetingId: toId });
    return { ...d, lien: lien.id };
  };

  it('ne se publie pas sans une fiche qu’il cite : le brouillon et le refus la nomment ; une autre réunion se publie', async () => {
    const p = await projet('Alpha');
    const f = await action(p, 'Relancer le devis');
    const [cite, autre] = [await reunion(p, 'Point 1', f.id), await reunion(p, 'Point 2')];
    sansType(f.id);
    const brouillon = (await app.call('meetings.get', { meetingId: cite })).minutesDraft!;
    expect(brouillon.dayGaps?.[0]).toBe(`${f.ref} « Relancer le devis » : cette fiche ne se lit pas, ce brouillon ne la reprend pas ou pas en entier.`);
    expect(await refus(app.call('meetings.publishMinutes', { meetingId: cite }))).toEqual({
      code: 'WORKSPACE_INVALID',
      message: `Cette fiche citée par la réunion ne se lit pas : ${f.ref} « Relancer le devis ». Rien n’a été publié, pour ne pas l’oublier sans le dire. Pour publier sans elle, retirez-la de la réunion.`,
    });
    // Régénérer ne contourne pas le refus.
    await app.call('meetings.generateMinutes', { meetingId: cite });
    expect(await refus(app.call('meetings.publishMinutes', { meetingId: cite }))).toMatchObject({ code: 'WORKSPACE_INVALID' });
    const lue = await app.call('meetings.get', { meetingId: cite });
    expect(lue.minutesVersions).toEqual([]);
    expect((await app.call('meetings.publishMinutes', { meetingId: autre })).version).toBe(1);
    // La phrase dit vrai : le point retiré, la réunion se publie.
    await app.call('meetings.removeAgendaPoint', { id: lue.agenda[0]!.id });
    await app.call('meetings.generateMinutes', { meetingId: cite });
    expect((await app.call('meetings.publishMinutes', { meetingId: cite })).version).toBe(1);
  }, 90_000);

  it('ne se publie pas sans une décision prise en séance devenue illisible, sauf retirée de la réunion', async () => {
    const p = await projet('Alpha');
    const m = await reunion(p, 'Point 1');
    const d = await decision(p, m);
    abimer(d.id);
    await app.call('meetings.generateMinutes', { meetingId: m });
    expect((await refus(app.call('meetings.publishMinutes', { meetingId: m })))?.message).toContain(`${d.ref} « Garder le fournisseur »`);
    await app.call('links.delete', { id: d.lien });
    await app.call('meetings.generateMinutes', { meetingId: m });
    expect((await app.call('meetings.publishMinutes', { meetingId: m })).version).toBe(1);
  }, 90_000);

  it('le refus ne conseille pas de retirer une fiche née d’une proposition de la réunion', async () => {
    const p = await projet('Alpha');
    const m = await reunion(p, 'Point 1');
    const { proposal } = await app.call('meetings.createProposal', { meetingId: m, targetTypeKey: 'action', title: 'Relancer le devis' });
    const { item } = await app.call('meetings.acceptProposal', { id: proposal.id });
    sansType(item.id);
    await app.call('meetings.generateMinutes', { meetingId: m });
    expect((await refus(app.call('meetings.publishMinutes', { meetingId: m })))?.message).toBe(
      `Cette fiche citée par la réunion ne se lit pas : ${item.ref} « Relancer le devis ». Rien n’a été publié, pour ne pas l’oublier sans le dire.`,
    );
  }, 90_000);

  it('déjà publié, il s’exporte entier : son texte est figé', async () => {
    const p = await projet('Alpha');
    const m = await reunion(p, 'Point 1');
    const d = await decision(p, m);
    await app.call('meetings.publishMinutes', { meetingId: m });
    const html = async (nom: string) => {
      await app.call('meetings.exportMinutes', { meetingId: m, version: 1, format: 'html', targetPath: join(dossier, nom) });
      return readFileSync(join(dossier, nom), 'utf8');
    };
    const avant = await html('avant.html');
    expect(avant).toContain('Garder le fournisseur');
    sansType(d.id);
    expect(await html('apres.html')).toBe(avant);
  }, 90_000);
});

describe('le portefeuille', () => {
  const DEUX = '2 fiches du projet « Alpha » ne se lisent pas : elles ne sont pas comptées.';
  const UNE = '1 fiche du projet « Beta » ne se lit pas : elle n’est pas comptée.';

  it('ne ferme pas, ne compte pas ces fiches et le dit, par projet ; le reste ne change pas', async () => {
    const [a, b, c] = [await projet('Alpha'), await projet('Beta'), await projet('Gamma')];
    const [champ, type, saine, jetee] = [await action(a, 'Champ'), await action(a, 'Type'), await action(a, 'Saine', { echeance: '2020-01-01' }), await action(a, 'Jetée')];
    const origine = await action(b, 'Origine');
    await action(c, 'Autre');
    expect(await app.call('portfolio.overview', { today: JOUR })).not.toHaveProperty('unreadable');
    abimer(champ.id);
    sansType(type.id);
    await jeter(jetee.id);
    abimer(jetee.id);
    db().run(`UPDATE items SET origin = '{"kind":"ailleurs"}' WHERE id = ?`, origine.id);
    const lu = await app.call('portfolio.overview', { today: JOUR });
    expect(lu.unreadable).toEqual([
      { projectId: a, projectName: 'Alpha', count: 2 },
      { projectId: b, projectName: 'Beta', count: 1 },
    ]);
    const ligne = lu.rows.find((r) => r.projectId === a)!;
    expect(ligne.progress).toMatchObject({ applicable: true, value: { counted: 1 } });
    expect(ligne.overdue.applicable && ligne.overdue.value.map((x) => x.id)).toEqual([saine.id]);
    // Les autres vues du portefeuille lisent les mêmes projets : aucune ne se ferme.
    for (const [m, params] of [['portfolio.workload', { period: 'week' }], ['portfolio.roadmap', { today: JOUR }], ['portfolio.priorities', {}], ['portfolio.targets', { projectId: a }], ['portfolio.selections', { today: JOUR }]] as const) {
      expect(await refus(app.call(m, params as never)), m).toBeNull();
    }
    // Réparée (une sauvegarde plus ancienne, par exemple), la fiche compte de nouveau.
    db().run(`UPDATE items SET origin = '{"kind":"manual"}' WHERE id = ?`, origine.id);
    expect((await app.call('portfolio.overview', { today: JOUR })).unreadable).toEqual([{ projectId: a, projectName: 'Alpha', count: 2 }]);
  }, 90_000);

  it('chaque fichier produit porte la phrase', async () => {
    const [a, b] = [await projet('Alpha'), await projet('Beta')];
    for (const f of [await action(a, 'Un'), await action(a, 'Deux')]) abimer(f.id);
    await action(a, 'Saine');
    sansType((await action(b, 'Trois')).id);
    const commun = { today: JOUR, format: 'xlsx' as const };
    const tete = async (nom: string, ecrire: (targetPath: string) => Promise<unknown>) => {
      await ecrire(join(dossier, nom));
      const l = lignes(join(dossier, nom)).map((x) => x.filter(Boolean).join('|'));
      return l.slice(l.indexOf('À savoir') + 1, l.indexOf('À savoir') + 4).filter((x) => x.includes('ne se li'));
    };
    expect(await tete('portefeuille.xlsx', (targetPath) => app.call('documents.exportPortfolio', { ...commun, projectIds: [a, b], targetPath }))).toEqual([DEUX, UNE]);
    const rapport = await app.call('portfolio.saveReport', { name: 'R', definition: emptyReport('€', REPORT_TEMPLATES[0]!.widgets) });
    expect(await tete('rapport.xlsx', (targetPath) => app.call('documents.exportSheet', { ...commun, sheet: { kind: 'report', id: rapport.id, reading: [] }, targetPath }))).toEqual([DEUX, UNE]);
    const programme = await app.call('portfolio.saveProgram', { name: 'Prog' });
    await app.call('portfolio.classifyProject', { projectId: b, programId: programme.id, direction: null });
    expect(await tete('programme.xlsx', (targetPath) => app.call('documents.exportSheet', { ...commun, sheet: { kind: 'program', id: programme.id }, targetPath }))).toEqual([UNE]);
    const essai = await app.call('portfolio.saveSelection', { name: 'Essai', budget: null, currency: '€', loadDays: null, entries: [] });
    expect(await tete('choix.xlsx', (targetPath) => app.call('documents.exportSheet', { ...commun, sheet: { kind: 'selection', id: essai.id }, targetPath }))).toEqual([DEUX, UNE]);
  }, 90_000);

  it('les dépendances disent les fiches liées qui manquent, à l’écran et dans le diagramme', async () => {
    const [a, b] = [await projet('Alpha'), await projet('Beta')];
    const [un, deux, trois, libre] = [await action(a, 'Un'), await action(a, 'Deux'), await action(b, 'Trois'), await action(b, 'Libre')];
    for (const [fromId, toId] of [[un.id, deux.id], [un.id, trois.id]] as const) await app.call('links.create', { projectId: a, fromId, toId, kind: 'depends_on' });
    for (const f of [trois, libre]) abimer(f.id);
    const lu = await app.call('portfolio.dependencies', { today: JOUR });
    expect(lu.edges.map((e) => [e.downstream.itemId, e.upstream.itemId])).toEqual([[un.id, deux.id]]);
    // Une fiche sans lien n'enlève rien à cette page.
    expect(lu.unreadable).toEqual([{ projectId: b, projectName: 'Beta', count: 1 }]);
    const targetPath = join(dossier, 'graphe.vsdx');
    expect(await app.call('portfolio.exportDependenciesVsdx', { today: JOUR, targetPath })).toMatchObject({ nodes: 2, edges: 1 });
    expect(partie(targetPath, 'visio/pages/page1.xml')).toContain(UNE);
    abimer(deux.id);
    const rien = await refus(app.call('portfolio.exportDependenciesVsdx', { today: JOUR, targetPath: join(dossier, 'rien.vsdx') }));
    expect(rien).toMatchObject({ code: 'VALIDATION' });
    expect(rien!.message).toContain(UNE);
  }, 90_000);
});

describe('exporter toutes les données', () => {
  it('le refus nomme les fiches, corbeille comprise, avec ou sans les noms des autres personnes', async () => {
    const p = await projet('Alpha');
    const [vive, jetee] = [await action(p, 'Relancer le devis'), await action(p, 'Signer le bail')];
    await jeter(jetee.id);
    abimer(jetee.id);
    for (const privacy of [{}, { anonymizeOthers: true }]) {
      expect(await refus(app.call('backup.exportData', { destination: join(dossier, 'e.json'), plain: true, privacy })), JSON.stringify(privacy)).toEqual({
        code: 'WORKSPACE_INVALID',
        message: `Projet « Alpha », cette fiche ne se lit pas : ${jetee.ref} « Signer le bail » (dans la corbeille). Rien n’a été écrit, pour ne pas l’oublier sans le dire.`,
      });
    }
    sansType(vive.id);
    expect((await refus(app.call('backup.exportData', { destination: join(dossier, 'e.json'), plain: true })))?.message).toContain(`${jetee.ref} « Signer le bail » (dans la corbeille) et ${vive.ref} « Relancer le devis ».`);
    expect(readdirSync(dossier)).toEqual([]);
  }, 90_000);
});

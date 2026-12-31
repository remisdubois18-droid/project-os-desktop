/**
 * Import d'un planning Microsoft Project : jalons, tâches désactivées et demi-journées (D-1236 ; UC-06, UC-16), API réelle :
 * - un jalon devient un élément sur une seule date, sous le type choisi ; un second import le retrouve et ne crée rien ;
 * - le jalon de démarrage tombe le matin : la tâche qui le suit garde ses dates, son lien porte un jour de moins ;
 * - sans type choisi, les jalons restent des tâches d'un jour, et l'aperçu le dit ;
 * - une tâche désactivée n'est pas importée d'office, et peut l'être ; une tâche d'un midi à un midi est annoncée.
 */
import { halvesOf } from '../../src/core/domain/day-halves';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings } from '../../src/core/contracts/api/imports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Ouverture du local', code: 'OL', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

interface Task {
  uid: number;
  name: string;
  start: string;
  finish: string;
  hours: number;
  after?: number;
  /** Marqué jalon malgré sa durée. */
  flagged?: true;
  extra?: string;
}

const task = (t: Task) =>
  `<Task><UID>${t.uid}</UID><ID>${t.uid}</ID><Name>${t.name}</Name><OutlineLevel>1</OutlineLevel><OutlineNumber>${t.uid}</OutlineNumber><Start>${t.start}</Start><Finish>${t.finish}</Finish><Duration>PT${t.hours}H0M0S</Duration><DurationFormat>7</DurationFormat><Milestone>${t.hours === 0 || t.flagged ? 1 : 0}</Milestone><Summary>0</Summary><PercentComplete>0</PercentComplete>${t.extra ?? ''}${t.after ? `<PredecessorLink><PredecessorUID>${t.after}</PredecessorUID><Type>1</Type><LinkLag>0</LinkLag></PredecessorLink>` : ''}</Task>`;

function planning(tasks: Task[], name = 'planning.xml'): string {
  const path = join(env.root, name);
  writeFileSync(path, `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><Name>Local</Name><DefaultStartTime>08:00:00</DefaultStartTime><DefaultFinishTime>17:00:00</DefaultFinishTime><MinutesPerDay>480</MinutesPerDay><Tasks>${tasks.map(task).join('')}</Tasks></Project>`);
  return path;
}

const PLANNING: Task[] = [
  { uid: 1, name: 'Lancement', start: '2027-03-01T08:00:00', finish: '2027-03-01T08:00:00', hours: 0 },
  { uid: 2, name: 'Choisir le local', start: '2027-03-01T08:00:00', finish: '2027-03-05T17:00:00', hours: 40, after: 1 },
  { uid: 3, name: 'Local choisi', start: '2027-03-05T17:00:00', finish: '2027-03-05T17:00:00', hours: 0, after: 2 },
  { uid: 4, name: 'Aménager', start: '2027-03-08T08:00:00', finish: '2027-03-12T17:00:00', hours: 40, after: 3 },
];
const KEEP: ImportSettings = { keepHierarchy: true, keepProgress: true, keepLinks: true };

const preview = (sourcePath: string, settings: ImportSettings) => app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action', settings });
async function run(sourcePath: string, settings: ImportSettings) {
  const p = await preview(sourcePath, settings);
  return app.call('imports.execute', { target: { projectId }, sourcePath, typeKey: 'action', settings, fingerprint: p.fingerprint });
}
const itemsByTitle = async () => new Map((await app.call('items.list', { projectId })).map((i) => [i.title, i]));

describe('jalons d’un planning', () => {
  it('créés sous leur type, sur une seule date, retrouvés au second import et retirés par l’annulation', async () => {
    const path = planning(PLANNING);
    const settings: ImportSettings = { ...KEEP, milestoneTypeKey: 'mise_en_production' };
    const p = await preview(path, settings);
    expect(p.milestones).toEqual({ count: 2, typeKey: 'mise_en_production', proposed: 'mise_en_production', types: [{ key: 'mise_en_production', label: 'Mise en production' }] });
    expect(p.rows.map((r) => r.typeLabel ?? '')).toEqual(['Mise en production', '', 'Mise en production', '']);
    expect(p.rows.flatMap((r) => r.warnings)).toEqual([]);
    const batch = await run(path, settings);
    expect(batch.settings.milestoneTypeKey).toBe('mise_en_production');
    const items = await itemsByTitle();
    expect(items.get('Lancement')).toMatchObject({ typeKey: 'mise_en_production', fields: { debut: '2027-03-01' } });
    expect(items.get('Local choisi')).toMatchObject({ typeKey: 'mise_en_production', fields: { debut: '2027-03-05' } });
    expect(items.get('Aménager')).toMatchObject({ typeKey: 'action', fields: { debut: '2027-03-08', echeance: '2027-03-12' } });

    // Le jalon du matin : un jour de moins sur le lien qui le suit ; celui du soir : rien.
    const links = await app.call('links.list', { projectId, kind: 'depends_on' });
    const lagAfter = (title: string) => links.find((l) => l.toId === items.get(title)!.id)?.lagDays ?? 0;
    expect([lagAfter('Lancement'), lagAfter('Local choisi')]).toEqual([-1, 0]);
    expect(p.links).toMatchObject({ created: 3, ignored: 0, adjusted: 1 });

    // Second import, avec ou sans type choisi : tout est retrouvé, rien n'est créé.
    for (const again of [settings, { ...KEEP, milestoneTypeKey: '' }]) {
      const q = await preview(path, again);
      expect(q.counts).toMatchObject({ create: 0, unchanged: 4 });
      expect(q.links).toMatchObject({ created: 0, existing: 3, ignored: 0 });
    }
    // Jalon déplacé dans le fichier : sa date suit, sous le champ de son type.
    const moved = await preview(planning(PLANNING.map((t) => (t.uid === 3 ? { ...t, start: '2027-03-10T17:00:00', finish: '2027-03-10T17:00:00' } : t))), settings);
    expect(moved.rows[2]).toMatchObject({ status: 'update', changes: [{ after: '10/03/2027' }] });

    await app.call('imports.revert', { id: batch.id, reason: 'Essai' });
    expect((await itemsByTitle()).size).toBe(0);
  });

  it('sans type choisi : tâches d’un jour, et l’aperçu le dit', async () => {
    const path = planning(PLANNING);
    const p = await preview(path, KEEP);
    expect(p.milestones).toMatchObject({ count: 2, typeKey: '', proposed: 'mise_en_production' });
    expect(p.rows[0]!.warnings).toEqual([expect.stringContaining('repris comme une tâche d’un jour')]);
    expect(p.links).toMatchObject({ adjusted: 0 });
    await run(path, KEEP);
    expect((await itemsByTitle()).get('Lancement')!.typeKey).toBe('action');
    // Un import plus tard avec le type des jalons : l'action déjà créée reste elle-même, jamais doublée.
    const typed = { ...KEEP, milestoneTypeKey: 'mise_en_production' };
    expect((await preview(path, typed)).counts).toMatchObject({ create: 0, unchanged: 4 });
    // Ce jalon avance ou recule dans le fichier : l'action suit, toujours sur un seul jour.
    for (const day of ['2027-03-03', '2027-03-10']) {
      const moved = planning(PLANNING.map((t) => (t.uid === 3 ? { ...t, start: `${day}T17:00:00`, finish: `${day}T17:00:00` } : t)));
      const p2 = await preview(moved, typed);
      expect(p2.rows[2]).toMatchObject({ status: 'update', errors: [] });
      expect(p2.rows[2]!.typeLabel).toBeUndefined();
      await run(moved, typed);
      expect((await itemsByTitle()).get('Local choisi')).toMatchObject({ typeKey: 'action', fields: { debut: day, echeance: day } });
    }
  });

  it('un planning écrit par Project OS : le jalon est au soir de sa date, son lien garde son décalage', async () => {
    const lancement = await app.call('items.create', { projectId, typeKey: 'mise_en_production', title: 'Lancement', fields: { debut: '2027-03-01' } });
    const suite = await app.call('items.create', { projectId, typeKey: 'action', title: 'Aménager', fields: { debut: '2027-03-02', echeance: '2027-03-05' } });
    await app.call('links.create', { projectId, fromId: suite.id, toId: lancement.id, kind: 'depends_on' });
    const path = join(env.root, 'copie.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: path });
    const other = (await app.call('projects.create', { name: 'Copie', methodKey: 'builtin.simple' })).id;
    const settings = { ...KEEP, milestoneTypeKey: 'mise_en_production' };
    const p = await app.call('imports.preview', { target: { projectId: other }, sourcePath: path, typeKey: 'action', settings });
    expect(p.links).toMatchObject({ created: 1, adjusted: 0 });
  });

  it('aller et retour d’une tâche qui commence le jour de son jalon (-1 jour) : le lien garde son décalage, ici comme dans un autre projet (D-1468)', async () => {
    const typed = { ...KEEP, milestoneTypeKey: 'mise_en_production' };
    await run(planning(PLANNING), typed);
    const path = join(env.root, 'copie.xml');
    await app.call('documents.exportProjectPlanXml', { projectId, viewKey: 'planning', targetPath: path });
    // Un jalon est un instant, le soir : au matin, Microsoft Project placerait la suite un jour trop tôt.
    expect(/<Name>Lancement<\/Name>.*?<Start>(.*?)<\/Start><Finish>(.*?)<\/Finish>/s.exec(readFileSync(path, 'utf8'))!.slice(1)).toEqual(['2027-03-01T17:00:00', '2027-03-01T17:00:00']);
    expect((await preview(path, typed)).links).toMatchObject({ created: 0, existing: 3, ignored: 0, adjusted: 0 });

    const other = (await app.call('projects.create', { name: 'Copie', methodKey: 'builtin.simple' })).id;
    const into = { target: { projectId: other }, sourcePath: path, typeKey: 'action', settings: typed };
    const p = await app.call('imports.preview', into);
    expect(p.links).toMatchObject({ created: 3, adjusted: 0 });
    await app.call('imports.execute', { ...into, fingerprint: p.fingerprint });
    const lags = (await app.call('links.list', { projectId: other, kind: 'depends_on' })).map((l) => l.lagDays ?? 0);
    expect(lags.sort((x, y) => x - y)).toEqual([-1, 0, 0]);
  });

  it('un « jalon » qui dure reste une tâche', async () => {
    const p = await preview(planning([{ uid: 1, name: 'Recette', start: '2027-03-01T08:00:00', finish: '2027-03-03T17:00:00', hours: 24, flagged: true }]), KEEP);
    expect(p.milestones).toBeUndefined();
    expect(p.rows[0]!.warnings).toEqual(['Marquée « Jalon » dans le fichier, mais elle dure 3 jours : reprise comme une tâche.']);
  });
});

describe('ce que Project OS ne compte pas comme Microsoft Project', () => {
  it('tâche désactivée : pas importée d’office, reprise si la personne le demande', async () => {
    const path = planning([{ ...PLANNING[1]!, after: 0 }, { uid: 5, name: 'Option abandonnée', start: '2027-03-01T08:00:00', finish: '2027-06-30T17:00:00', hours: 640, extra: '<Active>0</Active>' }]);
    const p = await preview(path, KEEP);
    expect(p.rows[1]).toMatchObject({ status: 'skip', allowed: ['create', 'skip'], warnings: [expect.stringContaining('Tâche désactivée')] });
    const kept: ImportSettings = { ...KEEP, decisions: { 1: 'create' } };
    expect((await preview(path, kept)).rows[1]!.status).toBe('create');
    // Reprise puis annulée dans Project OS : le conseil de l'annuler n'est pas redonné.
    await run(path, kept);
    expect((await preview(path, KEEP)).rows[1]!.warnings).toEqual([expect.stringContaining('Annulez cet élément')]);
    const item = (await itemsByTitle()).get('Option abandonnée')!;
    await app.call('items.transition', { id: item.id, rev: item.rev, to: 'annulee' } as never);
    expect((await preview(path, KEEP)).rows[1]!.warnings).toEqual([expect.not.stringContaining('Annulez cet élément')]);
  });

  it('deux jours d’un midi à un midi : comptés en demi-journées, plus rien à signaler (D-1368)', async () => {
    const path = planning([
      { uid: 1, name: 'Peindre', start: '2027-03-01T13:00:00', finish: '2027-03-03T12:00:00', hours: 16 },
      { uid: 2, name: 'Sécher', start: '2027-03-03T13:00:00', finish: '2027-03-04T17:00:00', hours: 12, after: 1 },
      { uid: 3, name: 'Poser', start: '2027-03-05T08:00:00', finish: '2027-03-08T17:00:00', hours: 16, after: 2 },
    ]);
    const p = await preview(path, KEEP);
    expect(p.rows.map((r) => r.warnings)).toEqual([[], [], []]);
    await run(path, KEEP);
    const items = await itemsByTitle();
    expect(halvesOf(items.get('Peindre')!)).toEqual({ start: true, end: true });
    expect(halvesOf(items.get('Sécher')!)).toEqual({ start: true, end: false });
    expect(halvesOf(items.get('Poser')!)).toBeUndefined();
  });
});

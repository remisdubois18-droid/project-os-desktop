/**
 * T11c (UC-42) — cartes qui se répètent sur deux postes et un point réels, en processus (postes simulés : jamais deux PC), puis le **cas du dossier
 * partagé** (un projet donné, repris par un autre poste). Preuves : A ouvre le tableau, la carte est créée ; N reçoit les écritures ORDINAIRES et la ligne
 * d'exécution, et **N n'exécute rien** ; N qui ouvre le tableau APRÈS réception ne crée **aucune seconde carte** ; A donne le projet, B le reprend et ouvre
 * le tableau : **aucune seconde carte** ; deux postes qui réclament la même date avant de se recevoir convergent sur UNE ligne d'exécution (chacun a pu
 * créer sa carte : limite dite). Horloge réelle des postes (une horloge injectée dans le harnais à deux postes casse la synchronisation) : les dates en
 * découlent et rien n'est affirmé qui dépende du jour. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { callOf, context } from './t11-exec-montage';
import { boards, failedHere, rowsOf, settle, stripped, VIEW, world } from './t11-montage';
import { call as raw, relayKit, type RelayKit } from './f3-montage';
import type { TestEnv } from '../helpers/backend';

const T = ['automation_runs', 'automation_card_repeats'] as const;
const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
const GESTURES = ['items.create', 'board.placeCard', 'items.update', 'label.attach', 'checklist.add', 'board.archiveCards'];
const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -16); // hebdomadaire : FIRST, FIRST+7, FIRST+14 sont venues (une seule carte au rattrapage, deux dates manquées)
let kit: RelayKit | null = null;
let env2: TestEnv | null = null;
afterEach(() => {
  kit?.env.cleanup();
  env2?.cleanup();
  kit = null;
  env2 = null;
});

async function start() {
  const w = await world();
  const b = await boards(w);
  const pid = b.one.p.id;
  const tpl = (await w.a.call('board.saveTemplate', { projectId: pid, typeKey: 'action', title: 'Point hebdo', fields: {}, labelNames: [], entries: ['Préparer'] })).id;
  await settle(w);
  await w.a.call('automation.saveRepeat', { projectId: pid, viewKey: VIEW, templateId: tpl, column: b.one.b.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: 2 });
  await settle(w);
  return { w, pid, b };
}
const open = async (x: BackendApp, pid: string, rights: OpenRights = RIGHTS) => {
  const st = await x.call('automation.list', { projectId: pid });
  return runOpening(callOf(x), { ctx: await context(x, pid), repeats: st.cardRepeats, today: TODAY, station: 'poste', rights });
};
const cards = async (x: BackendApp, pid: string) => (await x.call('items.list', { projectId: pid })).filter((i) => i.title === 'Point hebdo' && !i.deletedAt);
const ownOps = (x: BackendApp) => x.requireSession().db.all<{ method: string }>('SELECT method FROM sync_ops');

describe('T11c : cartes qui se répètent sur deux postes et un point (UC-42)', () => {
  it('A ouvre le tableau : la carte est créée ; N reçoit les écritures ordinaires et la ligne, et n’exécute ni ne crée rien', async () => {
    const { w, pid } = await start();
    const nBefore = ownOps(w.n).length;
    const r = await open(w.a, pid);
    expect(r.created).toHaveLength(1);
    await settle(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    expect(await cards(w.n, pid)).toHaveLength(1); // l'écriture ordinaire de la carte est arrivée
    expect(rowsOf(w.n, 'automation_runs').filter((x) => x.source_kind === 'repeat')).toHaveLength(1);
    const own = ownOps(w.n).slice(nBefore);
    expect(own.filter((o) => GESTURES.includes(o.method) || o.method.startsWith('automation.'))).toEqual([]); // N n'a rien fait
  }, 300_000);

  it('N ouvre le tableau APRÈS réception : aucune seconde carte, rien d’écrit, aucun refus', async () => {
    const { w, pid } = await start();
    await open(w.a, pid);
    await settle(w);
    const before = (await w.n.call('items.list', { projectId: pid })).length;
    const own = ownOps(w.n).length;
    const r = await open(w.n, pid);
    expect(r.created).toEqual([]);
    expect(r.failures).toEqual([]);
    expect((await w.n.call('items.list', { projectId: pid })).length).toBe(before);
    expect(ownOps(w.n).length).toBe(own); // aucune écriture
    await settle(w);
    expect(await cards(w.a, pid)).toHaveLength(1);
    expect(rowsOf(w.a, 'automation_runs').filter((x) => x.source_kind === 'repeat')).toHaveLength(1);
  }, 300_000);

  it('A et N ouvrent le tableau avant de se recevoir : UNE seule ligne d’exécution partout, tables égales', async () => {
    const { w, pid } = await start();
    const [ra, rn] = [await open(w.a, pid), await open(w.n, pid)];
    expect(ra.created).toHaveLength(1);
    expect(rn.created).toHaveLength(1);
    await settle(w);
    for (const x of [w.a, w.n]) expect((await x.call('sync.conflicts', {})).filter((c) => c.kind !== 'reference')).toEqual([]);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(rowsOf(x, 'automation_runs').filter((r) => r.source_kind === 'repeat')).toHaveLength(1);
    }
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    // Ensuite plus rien ne se crée nulle part (limite dite : les deux postes ont pu créer leur carte avant de se recevoir).
    expect((await open(w.a, pid)).created).toEqual([]);
    expect((await open(w.n, pid)).created).toEqual([]);
  }, 400_000);
});

describe('T11c : le cas du dossier partagé (projet donné, repris par un autre poste)', () => {
  it('Paul ouvre le tableau (la carte est créée), donne le projet ; Marie le reprend et l’ouvre : aucune seconde carte', async () => {
    kit = await relayKit({ seedProject: false, start: `${TODAY}T09:00:00.000Z` });
    const { paul, marie } = kit;
    const project = await raw(paul.app, 'projects.create', { name: 'Tableau partagé', methodKey: 'builtin.board' });
    const pid = project.id as string;
    const [col] = (await raw(paul.app, 'board.createColumns', { projectId: pid, viewKey: VIEW, columns: [{ label: 'À faire', rank: '00000001V' }] })).columns;
    const detail = await raw(paul.app, 'projects.get', { id: pid });
    const typeKey = (detail.method.definition.objectTypes[0] as { key: string }).key;
    const tpl = (await raw(paul.app, 'board.saveTemplate', { projectId: pid, typeKey, title: 'Point hebdo', fields: {}, labelNames: [], entries: [] })).id as string;
    await raw(paul.app, 'automation.saveRepeat', { projectId: pid, viewKey: VIEW, templateId: tpl, column: col.id, unit: 'week', every: 1, firstOn: FIRST, dueOffset: null });
    const opened = await open(paul.app, pid);
    expect(opened.created).toHaveLength(1);
    const given = await raw(paul.app, 'projectfile.give', { projectId: pid, plain: true, to: 'Marie', until: addDays(TODAY, 20) });
    const path = `${kit.reserved}/${given.fileName}`;
    const insp = await raw(marie.app, 'projectfile.inspect', { filePath: path });
    await raw(marie.app, 'projectfile.take', { filePath: path, expected: { bodySha256: insp.bodySha256, offerId: insp.relay.offer?.relayId ?? null, motiveRequired: insp.relay.motiveRequired, signerFingerprint: insp.signature.fingerprint } });
    const before = (await raw(marie.app, 'items.list', { projectId: pid })).filter((i: { title: string }) => i.title === 'Point hebdo');
    expect(before).toHaveLength(1);
    // Marie ouvre le tableau : la ligne d'exécution est dans le fichier repris ; la date est faite, aucune seconde carte.
    const again = await open(marie.app, pid);
    expect(again.created).toEqual([]);
    expect(again.failures).toEqual([]);
    expect((await raw(marie.app, 'items.list', { projectId: pid })).filter((i: { title: string }) => i.title === 'Point hebdo')).toHaveLength(1);
    expect((await raw(marie.app, 'automation.list', { projectId: pid })).runs.filter((r: { sourceKind: string }) => r.sourceKind === 'repeat')).toHaveLength(1);
    // Marie, qui tient maintenant le projet, ouvrirait encore sans rien créer à la même date ; et la cadence suivante (hors de ce jour) n'est pas dans le futur proche.
    expect((await open(marie.app, pid)).created).toEqual([]);
  }, 400_000);
});

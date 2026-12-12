/**
 * T11c (UC-42) — cartes qui se répètent : le **cas du dossier partagé** (un projet donné, repris par un autre poste). Preuve : A donne
 * le projet, B le reprend et ouvre le tableau : **aucune seconde carte**. Horloge réelle des postes : les dates en découlent et rien
 * n'est affirmé qui dépende du jour. (Les essais à deux postes et un point ont été retirés avec le mode équipe, D-313.)
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { runOpening, type OpenRights } from '../../src/renderer/features/projects/views/automation-open';
import { callOf, context, VIEW } from './t11-exec-montage';
import { call as raw, relayKit, type RelayKit } from './f3-montage';

const RIGHTS: OpenRights = { create: true, placeCard: true, readLabels: true, attachLabels: true, addEntries: true, edit: true, press: true };
const TODAY = toIsoDate(new Date());
const FIRST = addDays(TODAY, -16); // hebdomadaire : FIRST, FIRST+7, FIRST+14 sont venues (une seule carte au rattrapage, deux dates manquées)
let kit: RelayKit | null = null;
afterEach(() => {
  kit?.env.cleanup();
  kit = null;
});

const open = async (x: BackendApp, pid: string, rights: OpenRights = RIGHTS) => {
  const st = await x.call('automation.list', { projectId: pid });
  return runOpening(callOf(x), { ctx: await context(x, pid), repeats: st.cardRepeats, today: TODAY, station: 'poste', rights });
};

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

/**
 * Supprimer ou effacer un projet partagé, sur de vrais ordinateurs : le geste arrive chez tout le monde, et l'écran le dit (`sharedReach`).
 * Arrêter d'abord le partage laisse à chacun sa copie. La durée de conservation, elle, n'efface jamais un projet partagé.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runRetentionTick } from '../../src/backend/modules/retention';
import { sharedReach } from '../../src/core/team/reach';
import { ana, equipeAssemblee, membre, projetPartage, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
afterEach(() => void vi.useRealTimers());

const projets = async (o: Ordinateur, deleted?: 'only') => (await o.call('projects.list', deleted ? { deleted } : undefined)).map((p) => p.name);
const supprime = async (o: Ordinateur, id: string) => o.call('projects.delete', { id, rev: o.s.projects.get(id).rev });
const annonce = async (o: Ordinateur, projectId: string) => sharedReach(await o.call('team.project', { projectId }), await o.call('team.overview'));

describe('projet partagé', () => {
  it('supprimé puis effacé par Ana, il part aussi chez Bo : la fenêtre nomme Bo et propose d’arrêter le partage', async () => {
    const { bo, projet } = await projetPartage();
    expect(await annonce(ana, projet)).toEqual({ names: ['Bo'], mine: false, canStop: true });
    expect(await annonce(bo, projet)).toMatchObject({ names: ['Ana'], canStop: false });

    await supprime(ana, projet);
    await tour(ana, bo);
    expect([await projets(bo), await projets(bo, 'only')]).toEqual([[], ['Site public']]);

    expect(await annonce(ana, projet)).toMatchObject({ names: ['Bo'], canStop: true });
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(ana, bo);
    expect(await projets(bo, 'only')).toEqual([]);
  }, 60_000);

  it('partage arrêté d’abord : la suppression et l’effacement restent chez Ana, Bo garde le projet et son travail', async () => {
    const { bo, projet } = await projetPartage();
    await bo.call('items.create', { projectId: projet, typeKey: 'action', title: 'Travail de Bo' });
    await tour(bo, ana);
    await ana.call('team.unshareProject', { projectId: projet });
    expect(await annonce(ana, projet)).toBeNull();
    await supprime(ana, projet);
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(ana, bo, ana, bo);
    expect(await projets(ana, 'only')).toEqual([]);
    expect(await projets(bo)).toEqual(['Site public']);
    expect(await bo.fiches(projet)).toEqual(['Travail de Bo', 'Écrire le cahier des charges']);
  }, 60_000);

  it('partage arrêté après la suppression : Bo garde sa copie dans ses projets supprimés, et la restaure', async () => {
    const { bo, projet } = await projetPartage();
    await supprime(ana, projet);
    await tour(ana, bo);
    await ana.call('team.unshareProject', { projectId: projet });
    await ana.call('trash.purgeProject', { projectId: projet, confirmName: 'Site public' });
    await tour(ana, bo, ana, bo);
    await bo.call('projects.restore', { id: projet, rev: bo.s.projects.get(projet).rev });
    expect(await projets(bo)).toEqual(['Site public']);
    expect(await bo.fiches(projet)).toEqual(['Écrire le cahier des charges']);
  }, 60_000);
});

it('la durée de conservation n’efface pas un projet partagé, même à échéance ; le partage arrêté, elle s’applique', async () => {
  const jour = (d: string) => vi.setSystemTime(new Date(`${d}T10:00:00.000Z`));
  const { bo, projet } = await projetPartage();
  const depart = new Date().getUTCFullYear();
  await ana.call('projects.close', { id: projet, rev: ana.s.projects.get(projet).rev, kind: 'approved', comment: 'Terminé' });
  await tour(ana, bo);
  vi.useFakeTimers({ toFake: ['Date'] });
  const regle = async (mode: 'announce' | 'erase') => {
    const { fingerprint } = await ana.call('retention.preview', { years: 1, mode });
    await ana.call('retention.setRule', { years: 1, mode, fingerprint });
  };
  const vue = async () => (await ana.call('retention.state')).projects.find((p) => p.id === projet);
  jour(`${depart + 2}-02-01`);
  await regle('announce');
  await regle('erase');
  expect(await vue()).toMatchObject({ block: 'shared', due: false, eraseOn: null });
  await expect(ana.call('retention.eraseNow', { projectId: projet, confirmName: 'Site public' })).rejects.toThrow(/partagé/);
  jour(`${depart + 2}-06-01`);
  await ana.call('retention.reminderShown');
  jour(`${depart + 2}-09-01`);
  expect(await runRetentionTick(ana.app)).toBe('idle');
  expect(ana.s.projects.get(projet).name).toBe('Site public');

  await ana.call('team.unshareProject', { projectId: projet });
  expect(await vue()).toMatchObject({ block: null, due: true });
}, 60_000);

it('sans plus d’accès, ou hors de l’équipe : la page des durées ne dit pas « arrêtez le partage », qui n’est plus possible', async () => {
  const { bo, projet } = await projetPartage();
  await ana.call('projects.close', { id: projet, rev: ana.s.projects.get(projet).rev, kind: 'approved', comment: 'Terminé' });
  await tour(ana, bo);
  const vue = async () => (await bo.call('retention.state')).projects.find((p) => p.id === projet)?.block;
  expect(await vue()).toBe('shared');
  await ana.call('team.setAccess', { projectId: projet, memberId: (await membre(bo)).id, access: { kind: 'none' } });
  await tour(ana, bo);
  expect(await vue()).toBe('no_access');
  const { fingerprint } = await bo.call('retention.preview', { years: 1, mode: 'announce' });
  await bo.call('retention.setRule', { years: 1, mode: 'announce', fingerprint });
  await expect(bo.call('retention.eraseNow', { projectId: projet, confirmName: 'Site public' })).rejects.toThrow(/plus accès/);
  await ana.call('team.removeMember', { memberId: (await membre(bo)).id });
  await tour(ana, bo);
  expect(await vue()).toBe('no_access');
}, 60_000);

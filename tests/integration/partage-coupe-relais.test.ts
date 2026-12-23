/**
 * Projet donné ou rendu pendant que le dossier partagé se tait (D-490) : le don reste donné, son fichier part au retour du dossier, et
 * jamais deux personnes ne tiennent le même projet.
 */
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { sharedFolders } from '../../src/backend/shared/folders';
import { SHARED_FOLDER_RULES } from '../../src/backend/shared/rules';
import { PENDING_WRITES_DIR, pendingWritesOf } from '../../src/backend/workspace/pending-writes';
import { PartageMuet } from '../helpers/partage-muet';
import { call, callConfirmed, relayKit, type RelayKit } from './f3-montage';
import { takeAt } from './f3-retour-montage';

const rules = { ...SHARED_FOLDER_RULES };
let kit: RelayKit;
let partage: PartageMuet;

beforeEach(async () => {
  kit = await relayKit();
  partage = new PartageMuet(kit.shared);
  sharedFolders.useProgram(partage.launch);
  partage.attenteCourte(200);
  Object.assign(SHARED_FOLDER_RULES, { unreachableForMs: 0 });
});
afterEach(() => {
  partage.retire();
  kit.env.cleanup();
  Object.assign(SHARED_FOLDER_RULES, rules);
});

const donner = (to = 'Marie', until: string | null = '2026-11-14') => call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to, until });
const lignes = (app = kit.paul.app) => call(app, 'projectfile.relays', {});
const retour = async (app = kit.paul.app) => {
  partage.muetA = null;
  await partage.revenu();
  await pendingWritesOf(app.requireSession()).settle(true);
};
const carnet = (directory: string) => readdirSync(join(directory, PENDING_WRITES_DIR), { recursive: true }).map(String);

it('don : dit en attente, projet déjà donné, contenu gardé chiffré, puis déposé au retour', async () => {
  partage.muetA = 'depositNew';
  const r = await donner();
  expect(r).toMatchObject({ filePending: true, to: 'Marie' });
  expect(r.warnings.join(' ')).toMatch(/dès que le dossier répondra/);
  expect(await lignes()).toMatchObject([{ state: 'open', role: 'gave', fileWritten: false, filePending: true }]);
  await expect(donner('Léa')).rejects.toMatchObject({ details: { reason: 'relay_busy' } });
  const traces = carnet(kit.paul.directory).filter((n) => /ligne$|fichier$/.test(n));
  expect(traces).toHaveLength(2);
  for (const n of traces) expect(readFileSync(join(kit.paul.directory, PENDING_WRITES_DIR, n)).includes('Déménagement')).toBe(false);

  await retour();
  expect(kit.files()).toEqual([r.fileName]);
  expect((await lignes())[0]).toMatchObject({ fileWritten: true });
  expect((await lignes())[0].filePending).toBeUndefined();
  expect(kit.paul.app.requireSession().db.all("SELECT 1 AS x FROM events WHERE action = 'relay_given'")).toHaveLength(1);
  expect(carnet(kit.paul.directory)).toEqual([]);
});

it('don dont le fichier était bien passé : un seul fichier, ligne complétée', async () => {
  Object.assign(partage, { muetA: 'depositNew', faitQuandMeme: true });
  const r = await donner();
  expect(r.filePending).toBe(true);
  await retour();
  expect(kit.files()).toEqual([r.fileName]);
  expect((await lignes())[0]).toMatchObject({ fileWritten: true });
});

it('main reprise avant le retour : le fichier passé entre-temps est retiré, un nouveau don part normalement', async () => {
  Object.assign(partage, { muetA: 'depositNew', faitQuandMeme: true });
  const premier = await donner();
  // L'application n'attend plus le geste, qui finit de son côté : il peut lui rester son fichier provisoire à retirer.
  await expect.poll(() => kit.files(), { timeout: 5_000 }).toContain(premier.fileName);
  await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Le dossier ne répond plus' });
  await retour();
  expect(kit.files()).toEqual([]);
  const second = await donner('Léa');
  expect(second.filePending).toBeUndefined();
  expect(kit.files()).toEqual([second.fileName]);
});

it('application fermée pendant la coupure : le fichier part à l’ouverture suivante', async () => {
  partage.muetA = 'depositNew';
  const r = await donner();
  await kit.paul.app.call('workspace.close');
  partage.muetA = null;
  partage.retour();
  await kit.paul.app.call('workspace.open', { directory: kit.paul.directory });
  await expect.poll(() => kit.files(), { timeout: 5_000 }).toEqual([r.fileName]);
  await expect.poll(async () => (await lignes())[0].fileWritten).toBe(true);
});

it('retour d’un prêt : rendu et en lecture seule tout de suite, fichier de retour déposé plus tard', async () => {
  const don = await donner();
  await takeAt(join(kit.reserved, don.fileName), kit.marie);
  partage.muetA = 'depositNew';
  const rendu = await call(kit.marie.app, 'projectfile.handBack', { projectId: kit.seed.projectId, plain: true });
  expect(rendu.filePending).toBe(true);
  expect((await lignes(kit.marie.app))[0]).toMatchObject({ state: 'closed', closedReason: 'handed_back', filePending: true });
  await retour(kit.marie.app);
  expect(kit.files()).toEqual([don.fileName, rendu.fileName].sort());
  expect((await lignes(kit.marie.app))[0]).toMatchObject({ state: 'closed', fileWritten: true });
});

it('un autre partage, qui a lui aussi son dossier réservé, à la même place : le projet donné n’y est jamais déposé', async () => {
  partage.muetA = 'depositNew';
  const don = await donner();
  partage.muetA = null;
  await partage.revenu();
  const ailleurs = `${kit.shared}-ailleurs`;
  renameSync(kit.shared, ailleurs);
  mkdirSync(kit.reserved, { recursive: true });
  const writes = pendingWritesOf(kit.paul.app.requireSession());
  await writes.settle(true);
  expect(readdirSync(kit.reserved)).toEqual([]);
  expect((await lignes())[0]).toMatchObject({ filePending: true });
  rmSync(kit.shared, { recursive: true });
  renameSync(ailleurs, kit.shared);
  await writes.settle(true);
  expect(kit.files()).toEqual([don.fileName]);
});

it.each([['absent', false], ['vide', true]] as const)('main reprise pendant que le dossier est %s : la ligne attend, et le fichier arrivé est retiré au retour', async (_nom, vide) => {
  Object.assign(partage, { muetA: 'depositNew', faitQuandMeme: true });
  const don = await donner();
  expect(don.filePending).toBe(true);
  Object.assign(partage, { muetA: null, faitQuandMeme: false });
  await partage.revenu();
  const ailleurs = `${kit.shared}-ailleurs`;
  renameSync(kit.shared, ailleurs);
  if (vide) mkdirSync(kit.shared);
  await call(kit.paul.app, 'projectfile.reclaim', { projectId: kit.seed.projectId, motive: 'Le dossier ne répond plus' });
  const writes = pendingWritesOf(kit.paul.app.requireSession());
  await writes.settle(true);
  expect(carnet(kit.paul.directory)).not.toEqual([]);
  if (vide) rmSync(kit.shared, { recursive: true });
  renameSync(ailleurs, kit.shared);
  await writes.settle(true);
  expect(carnet(kit.paul.directory)).toEqual([]);
  expect(kit.files()).not.toContain(don.fileName);
});

it('projet donné dont le fichier attend encore : l’effacer est refusé, puis possible une fois la main reprise, sans rien garder', async () => {
  partage.muetA = 'depositNew';
  await donner();
  const { projectId } = kit.seed;
  const { project } = await call(kit.paul.app, 'projects.get', { id: projectId });
  kit.paul.app.requireSession().db.run("UPDATE projects SET deleted_at = '2026-01-01T00:00:00.000Z' WHERE id = ?", projectId);
  const effacer = () => callConfirmed(kit.paul.app, 'trash.purgeProject', { projectId, confirmName: project.name });
  await expect(effacer()).rejects.toThrow(/attend encore de partir/);
  await call(kit.paul.app, 'projectfile.reclaim', { projectId, motive: 'Le dossier ne répond plus' });
  await effacer();
  await expect.poll(() => carnet(kit.paul.directory).filter((n) => n.endsWith('fichier'))).toEqual([]);
  await retour();
  expect(kit.files()).toEqual([]);
});

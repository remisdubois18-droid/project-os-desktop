/** Entrée dans l'équipe et textes longs, quand le dossier partagé perd un fichier ou répond entre deux lectures. */
import { cpSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { BOOK_TIMES } from '../../src/backend/modules/team/changes/book';
import { OFFER_WAIT } from '../../src/backend/modules/team/members/entrance';
import { entryRef } from '../../src/backend/modules/team/members/entry-blobs';
import { readInvitationCode } from '../../src/backend/modules/team/members/invitation-code';
import { TeamFolderAway } from '../../src/backend/modules/team/transport/folder/causes';
import { FolderTransport } from '../../src/backend/modules/team/transport/folder/transport';
import { TEAM_LIMITS } from '../../src/core/contracts/team';
import { ana, dossier, equipeAssemblee, ordinateur, projetPartage, renomme, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();
const ATTENTE = { ...OFFER_WAIT };
afterEach(() => void Object.assign(OFFER_WAIT, ATTENTE));

/** L'invitation d'Ana ne se voit pas dans le dossier, ou y est tenue, pendant les `lectures` premières recherches. */
async function invitationEnRetard(lectures: number, tenue = false) {
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
  await ana.echange();
  const [vrai, invitation] = [FolderTransport.prototype.getBlob, entryRef(readInvitationCode(code), 'offer').name];
  const vues = { absentes: 0 };
  const lecture = vi.spyOn(FolderTransport.prototype, 'getBlob').mockImplementation(function (this: FolderTransport, ...args) {
    if (args[0].name !== invitation || vues.absentes >= lectures) return vrai.apply(this, args);
    vues.absentes += 1;
    return tenue ? Promise.reject(new TeamFolderAway('busy')) : Promise.resolve(null);
  });
  return { code, vues, revient: () => lecture.mockRestore() };
}

it.each([['ne se voie dans le dossier', false], ['ne se lise, tenue par un antivirus', true]])('code saisi avant que l’invitation %s : la demande l’attend, puis part', async (_quoi, tenue) => {
  OFFER_WAIT.everyMs = 20;
  const bo = await ordinateur('Bo');
  const { code, vues, revient } = await invitationEnRetard(3, tenue);
  await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier }).finally(revient);
  expect(vues.absentes).toBe(3);
  await tour(bo, ana, bo);
  expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', refused: null, controlWord: (await ana.equipe()).requests[0]!.controlWord });
}, 60_000);

it('aucune invitation à cet endroit : la demande cesse d’attendre et le dit, sans rien laisser ici', async () => {
  Object.assign(OFFER_WAIT, { forMs: 100, everyMs: 20 });
  const bo = await ordinateur('Bo');
  const { code, vues, revient } = await invitationEnRetard(Infinity);
  await expect(bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier })).rejects.toThrow(/Aucune invitation ne correspond/).finally(revient);
  expect(vues.absentes).toBeGreaterThan(1);
  expect([(await bo.call('team.overview')).kind, bo.coffre.keys().filter((k) => k.includes('team/'))]).toEqual(['none', []]);
  await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier });
  expect((await bo.call('team.overview')).kind).toBe('joining');
}, 60_000);

it('Espace de travail fermé pendant l’attente : elle cesse', async () => {
  OFFER_WAIT.everyMs = 20;
  const bo = await ordinateur('Bo');
  const { code, vues, revient } = await invitationEnRetard(Infinity);
  const demande = bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier }).then(() => 'partie', (e: Error) => e.message);
  await vi.waitFor(() => expect(vues.absentes).toBeGreaterThan(1));
  await bo.app.call('workspace.close');
  const ferme = performance.now();
  expect(await demande.finally(revient)).toMatch(/est fermé/);
  expect(performance.now() - ferme).toBeLessThan(OFFER_WAIT.forMs / 2);
}, 60_000);

it.each(['invitation', 'demande', 'mots', 'réponse'] as const)('dossier ramené à une copie d’avant l’étape « %s » : l’entrée va au bout', async (perdu) => {
  const copie = `${dossier}-copie`;
  const bo = await ordinateur('Bo');
  const autour = async (etape: typeof perdu, faire: () => Promise<unknown>): Promise<void> => {
    if (etape === perdu) cpSync(dossier, copie, { recursive: true });
    await faire();
    if (etape !== perdu) return;
    rmSync(dossier, { recursive: true });
    cpSync(copie, dossier, { recursive: true });
  };
  let code = '';
  await autour('invitation', async () => {
    ({ code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } }));
    await ana.echange();
  });
  await ana.echange();
  await autour('demande', async () => {
    await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier });
    await bo.echange();
  });
  await tour(bo);
  await autour('mots', () => ana.echange());
  await tour(ana, bo, ana, bo);
  await autour('réponse', async () => {
    await ana.call('team.answerRequest', { requestId: (await ana.equipe()).requests[0]!.id, accept: true });
    await ana.echange();
  });
  await tour(ana, bo, ana, bo);
  expect((await bo.call('team.overview')).kind).toBe('active');
}, 60_000);

it('les mots de contrôle arrivent pendant que l’invité les cherche : sa demande n’est pas prise pour celle d’un autre', async () => {
  const { code } = await ana.call('team.invite', { who: { kind: 'new', name: 'Bo', personId: null, admin: false } });
  await ana.echange();
  const bo = await ordinateur('Bo');
  await bo.call('team.join', { code, deviceLabel: 'Poste Bo', folderPath: dossier });
  const [vrai, tirage] = [FolderTransport.prototype.getBlob, entryRef(readInvitationCode(code), 'reveal').name];
  let absents = 0;
  const lecture = vi.spyOn(FolderTransport.prototype, 'getBlob').mockImplementation(async function (this: FolderTransport, ...args) {
    const lu = await vrai.apply(this, args);
    // Ana répond juste après la première lecture qui ne trouve rien.
    if (args[0].name === tirage && lu === null && absents++ === 0) await ana.echange();
    return lu;
  });
  await bo.echange().finally(() => lecture.mockRestore());
  expect(absents).toBeGreaterThan(0);
  await tour(bo);
  expect(await bo.call('team.overview')).toMatchObject({ kind: 'joining', refused: null, controlWord: (await ana.equipe()).requests[0]!.controlWord });
}, 60_000);

it('un texte long disparu avant que personne ne l’ait lu est remis par son auteur', async () => {
  Object.assign(TEAM_LIMITS, { cellChars: 1_000 });
  const { bo, projet, fiche } = await projetPartage();
  const contenus = (): string[] => (readdirSync(dossier, { recursive: true }) as string[]).filter((f) => f.includes('contenus')).map((f) => join(dossier, f)).filter((f) => statSync(f).isFile());
  const avant = new Set(contenus());
  const item = await ana.call('items.get', { id: fiche });
  await ana.call('items.update', { id: fiche, rev: item.rev, fields: { ...item.fields, description: 'mot '.repeat(2_000) } });
  await ana.echange();
  const textes = contenus().filter((f) => !avant.has(f) && statSync(f).size > 8_000);
  expect(textes.length).toBeGreaterThan(0);
  for (const f of textes) rmSync(f);
  await renomme(ana, fiche, 'Après le texte');
  await tour(ana, bo);
  const vraie = performance.now.bind(performance);
  const montre = vi.spyOn(performance, 'now').mockImplementation(() => vraie() + BOOK_TIMES.textsMs);
  await tour(ana, bo, ana, bo).finally(() => montre.mockRestore());
  expect(await bo.fiches(projet)).toEqual(['Après le texte']);
}, 60_000);

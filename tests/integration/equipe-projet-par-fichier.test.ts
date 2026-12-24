/** Un projet passe par l'équipe ou par un fichier, jamais par les deux : sinon il se ferme ici pendant que les collègues y travaillent. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { ana, env, equipeAssemblee, projetPartage, tour } from '../helpers/equipe-assemblee';

equipeAssemblee();

const dossier = (nom: string): string => {
  const d = join(env.root, nom);
  mkdirSync(d, { recursive: true });
  return d;
};

it('un projet partagé ne se donne pas par un fichier ; le partage arrêté, il se donne, puis ne se partage plus tant que le don est ouvert', async () => {
  const { bo, projet } = await projetPartage();
  await ana.call('documents.setFolder', { folderPath: dossier('commun') });
  const donne = () => ana.call('projectfile.give', { projectId: projet, plain: true, to: 'Cy', until: null });
  await expect(ana.call('projectfile.givePreview', { projectId: projet })).rejects.toMatchObject({ details: { reason: 'team_shared' } });
  await expect(donne()).rejects.toMatchObject({ details: { reason: 'team_shared' } });
  // Rien n'a été noté : le projet se modifie toujours ici, et l'échange continue.
  expect(await ana.call('projectfile.relays', {})).toEqual([]);
  await ana.call('items.create', { projectId: projet, typeKey: 'action', title: 'Suite' });
  await tour(ana, bo);
  expect(await bo.fiches(projet)).toContain('Suite');

  await ana.call('team.unshareProject', { projectId: projet });
  await donne();
  await expect(ana.call('team.shareProject', { projectId: projet, access: [] })).rejects.toThrow(/Ce projet (est prêté|a été donné) à|vous est prêté par/);
  await ana.call('projectfile.reclaim', { projectId: projet, motive: 'Partagé avec l’équipe' });
  await ana.call('team.shareProject', { projectId: projet, access: [] });
}, 60_000);

it('le fichier d’un projet que l’équipe apporte ne se reprend pas', async () => {
  const { bo, projet } = await projetPartage();
  await ana.call('projectfile.createSigner', {});
  const { path } = await ana.call('projectfile.build', { projectId: projet, filePath: join(dossier('cle-usb'), 'site.posprojet'), plain: true });
  await bo.call('projectfile.recognize', { filePath: path, name: 'Ana' });
  const vue = await bo.call('projectfile.inspect', { filePath: path });
  expect(vue.canApply).toBe(false);
  expect(vue.blockers[0]).toMatchObject({ reason: 'team_received' });
  const attendu = { bodySha256: vue.bodySha256, signerFingerprint: vue.signature.fingerprint! };
  await expect(bo.call('projectfile.apply', { filePath: path, expected: attendu })).rejects.toMatchObject({ details: { reason: expect.stringMatching(/team_received|already_present/) } });
  await expect(bo.call('projectfile.take', { filePath: path, expected: { ...attendu, offerId: null, motiveRequired: true }, motive: 'Copie de secours' })).rejects.toMatchObject({ details: { reason: 'team_received' } });
}, 60_000);

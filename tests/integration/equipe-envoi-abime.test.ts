/** Envoi abîmé dans le dossier partagé : l'écran dit de quel ordinateur il vient et quoi faire, et la personne le répare en ouvrant l'application. */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { TEAM_DIR } from '../../src/backend/modules/team/transport/folder/layout';
import { admet, ana, dossier, equipeAssemblee, ordinateur, passage, projetPartage, renomme, soi } from '../helpers/equipe-assemblee';

equipeAssemblee();

const envoisDe = (deviceId: string): string[] => {
  const racine = join(dossier, TEAM_DIR, deviceId);
  return readdirSync(racine, { recursive: true, encoding: 'utf8' }).map((f) => join(racine, f)).filter((f) => f.endsWith('.lots') && statSync(f).isFile());
};

it('chez un collègue, le nom de l’ordinateur et de la personne ; réparé dès qu’elle échange', async () => {
  const { bo, fiche } = await projetPartage();
  const cy = await ordinateur('Cy');
  await admet(ana, cy);
  const avant = new Set(envoisDe(soi(bo).device_id));
  await renomme(bo, fiche, 'Relu par Bo');
  await bo.echange();
  const [neuf] = envoisDe(soi(bo).device_id).filter((f) => !avant.has(f));
  writeFileSync(neuf!, 'abîmé');

  expect((await passage(ana)).problem).toMatchObject({ kind: 'damaged', message: 'Un envoi de l’ordinateur « Poste Bo » (Bo) est abîmé. Ses envois suivants attendent. Demandez à Bo d’y ouvrir Project OS : il le remettra tout seul.' });

  // Bo rouvre son application : ses fichiers sont contrôlés, et celui-là redéposé.
  await bo.call('workspace.close');
  await bo.call('workspace.open', { directory: bo.espace });
  await passage(bo);
  expect((await passage(ana)).problem).toBeNull();
  expect((await ana.call('items.get', { id: fiche })).title).toBe('Relu par Bo');
}, 120_000);

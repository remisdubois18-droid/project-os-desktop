/** « Consulter » un modèle : la partie locale sait d'où il vient, l'écran ne le lui dit pas (SEC-N17, D-538). */
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { zoneMarkIo } from '../../src/backend/util/zone-mark';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { ana, env, equipeAssemblee, ordinateur, admet, tour, type Ordinateur } from '../helpers/equipe-assemblee';

equipeAssemblee();
const io = { ...zoneMarkIo };
afterEach(() => void Object.assign(zoneMarkIo, io));

/** Bo importe un modèle à macros, le publie, et l'équipe le reçoit. */
async function modele(fichier: string) {
  const bo = await ordinateur('Bo');
  await admet(ana, bo, true);
  const sourcePath = join(env.root, fichier);
  copyFileSync(join(CORPUS_DIR, 'texte', fichier), sourcePath);
  const t = await bo.call('documents.importTemplate', { sourcePath, name: 'De Bo', methodKey: 'builtin.simple', typeKey: 'document', metadata: 'keep', acceptActiveContent: true });
  bo.marque();
  bo.s.tx(() => bo.s.db.run("UPDATE document_template_versions SET status = 'published', published_at = created_at, published_by = created_by WHERE template_id = ?", t.id));
  return { bo, id: t.id };
}
/** Ce que fait « Consulter », sous Windows : le chemin de la fiche du modèle, et rien d'autre. */
async function consulte(o: Ordinateur, templateId: string) {
  const marques: string[] = [];
  const { absolutePath } = (await o.call('documents.getTemplate', { templateId })).versions[0]!;
  Object.assign(zoneMarkIo, { platform: 'win32', read: () => { throw new Error('aucune marque'); }, write: (path: string) => void marques.push(path) });
  const { path, ...avis } = await o.call('documents.prepareFileOpen', { path: absolutePath });
  Object.assign(zoneMarkIo, io);
  return { ...avis, marque: marques.some((m) => m.startsWith(path)) };
}

it.each([['gardé chiffré', false], ['dans un « Dossier des documents » commun', true]] as const)('modèle à macros d’un collègue (%s) : avis et mode protégé ; chez qui l’a importé, ni l’un ni l’autre', async (_, commun) => {
  const { bo, id } = await modele('note.dotm');
  const folderPath = join(env.root, 'documents-ana');
  mkdirSync(folderPath);
  if (commun) await ana.call('documents.setFolder', { folderPath });
  await tour(bo, ana, ana);
  const recu = await consulte(ana, id);
  expect(recu).toMatchObject({ protectedView: true, marque: true });
  expect(recu.activeContent.join(' ')).toContain('Macros');
  expect(await consulte(bo, id)).toEqual({ protectedView: false, activeContent: [], marque: false });
});

it('l’écran ne peut pas dire qu’un modèle n’a pas été reçu', async () => {
  const { bo, id } = await modele('note.dotm');
  const { absolutePath: path } = (await bo.call('documents.getTemplate', { templateId: id })).versions[0]!;
  await expect(bo.call('documents.prepareFileOpen', { path, received: false } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
});

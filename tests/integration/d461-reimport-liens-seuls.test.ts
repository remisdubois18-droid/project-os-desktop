/**
 * D-461 (suite de D-424, UC-06, UC-16) — réimport d'un planning dont toutes les tâches sont déjà à jour mais dont des liens manquent :
 * l'import crée ces liens (un lot « liens seuls », annulable) au lieu d'être refusé ; sans rien à écrire (ni ligne ni lien), le refus
 * le dit clairement. API réelle (aperçu, exécution, historique, annulation du lot), XML de projet et MPX.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { ImportSettings, ImportTarget } from '../../src/core/contracts/api/imports';
import type { Link } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', code: 'PJ', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const XML = join(__dirname, '..', 'fixtures', 'planning-ms-project', '05-deux-types-de-lien.xml');

async function previewOf(target: ImportTarget, path: string, extra: ImportSettings = {}) {
  const p0 = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action' });
  const mapping = p0.columns.map((c) => ({ Nom: 'title', Début: 'field:debut', Fin: 'field:echeance' })[c.header] ?? '');
  const settings: ImportSettings = { mapping, keepLinks: true, ...extra };
  const preview = await app.call('imports.preview', { target, sourcePath: path, typeKey: 'action', settings });
  return { preview, settings };
}
const execute = (path: string, settings: ImportSettings, fingerprint: string) => app.call('imports.execute', { target: { projectId }, sourcePath: path, typeKey: 'action', settings, fingerprint });
const linkCount = async () => ((await app.call('links.list', { projectId, kind: 'depends_on' })) as Link[]).length;

describe('D-461 : réimport des liens seuls', () => {
  it('XML de projet : tâches déjà à jour, liens absents → les 8 liens sont créés ; puis rien à faire → refus clair ; annulation du lot', async () => {
    // Premier import sans les liens (case décochée) : les tâches entrent, aucun lien.
    const first = await previewOf({ projectId }, XML, { keepLinks: false });
    await execute(XML, first.settings, first.preview.fingerprint);
    expect(await linkCount()).toBe(0);

    // Réimport avec les liens : toutes les lignes inchangées, 8 liens à créer.
    const again = await previewOf({ projectId }, XML);
    expect(again.preview.rows.every((r) => r.status === 'unchanged')).toBe(true);
    expect(again.preview.counts.create + again.preview.counts.update).toBe(0);
    expect(again.preview.links).toMatchObject({ created: 8, existing: 0, ignored: 0 });
    const batch = await execute(XML, again.settings, again.preview.fingerprint);
    expect(batch.counts).toMatchObject({ created: 0, updated: 0 });
    expect(batch.links).toEqual(again.preview.links);
    expect(await linkCount()).toBe(8);
    const events = await app.call('history.list', { projectId });
    expect(JSON.stringify(events)).toContain('8 liens créés');

    // Troisième passage : rien à écrire, aucun lien ne manque → refus qui le dit, rien de créé.
    const third = await previewOf({ projectId }, XML);
    expect(third.preview.links).toMatchObject({ created: 0, existing: 8 });
    await expect(execute(XML, third.settings, third.preview.fingerprint)).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Rien à importer : toutes les lignes sont ignorées, inchangées ou en erreur, et aucun lien entre les tâches ne manque dans le projet.',
    });
    expect(await linkCount()).toBe(8);

    // Sans le réglage des liens : l'ancien refus, inchangé.
    const plain = await previewOf({ projectId }, XML, { keepLinks: false });
    await expect(execute(XML, plain.settings, plain.preview.fingerprint)).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Aucune ligne à importer : toutes les lignes sont ignorées, inchangées ou en erreur.',
    });

    // « Annuler le lot » du lot de liens seuls : les 8 liens sont retirés, les tâches restent.
    const items = (await app.call('items.list', { projectId })).length;
    await app.call('imports.revert', { id: batch.id, reason: 'Essai D-461' });
    expect(await linkCount()).toBe(0);
    expect((await app.call('items.list', { projectId })).length).toBe(items);
  });

  it('MPX : un lien retiré à la main est recréé par un réimport sans aucune ligne à écrire', async () => {
    const mpx = ['MPX,Microsoft Project for Windows,4.0,ANSI', '12,1,0,8:00,/,:,am,pm,0,0', '61,90,1,50,51,70', '70,1,Cadrer,04/01/27,08/01/27,', '70,2,Concevoir,06/01/27,15/01/27,1', '70,3,Réaliser,18/01/27,29/01/27,2', ''].join('\r\n');
    const path = join(env.root, 'liens.mpx');
    writeFileSync(path, mpx, 'latin1');
    const one = await previewOf({ projectId }, path);
    await execute(path, one.settings, one.preview.fingerprint);
    expect(await linkCount()).toBe(2);
    const [first] = (await app.call('links.list', { projectId, kind: 'depends_on' })) as Link[];
    await app.call('links.delete', { id: first!.id });

    const two = await previewOf({ projectId }, path);
    expect(two.preview.counts.create + two.preview.counts.update).toBe(0);
    expect(two.preview.links).toMatchObject({ created: 1, existing: 1 });
    const batch = await execute(path, two.settings, two.preview.fingerprint);
    expect(batch.links).toMatchObject({ created: 1, existing: 1 });
    expect(await linkCount()).toBe(2);
  });

  it('lien ajouté à la main entre l’aperçu et la confirmation : refus « ont changé depuis l’aperçu », rien de créé en double', async () => {
    const first = await previewOf({ projectId }, XML, { keepLinks: false });
    await execute(XML, first.settings, first.preview.fingerprint);
    const again = await previewOf({ projectId }, XML);
    expect(again.preview.links?.created).toBe(8);
    const items = await app.call('items.list', { projectId });
    const byTitle = new Map(items.map((i) => [i.title, i.id]));
    await app.call('links.create', { projectId, fromId: byTitle.get('B')!, toId: byTitle.get('A')!, kind: 'depends_on' });
    await expect(execute(XML, again.settings, again.preview.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await linkCount()).toBe(1);
  });
});

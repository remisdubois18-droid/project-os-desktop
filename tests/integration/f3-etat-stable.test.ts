/**
 * F3 étape 3 — le dernier état commun repose sur l’empreinte des lignes du projet : elle ne doit bouger ni par des lectures,
 * ni par la fermeture et la réouverture de l’espace, ni par une sauvegarde. Mesurée ici par le code de contrôle du corps du
 * fichier du projet (même sélection, mêmes transformations) fabriqué avant et après.
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { call, relayKit, type RelayKit } from './f3-montage';

let kit: RelayKit;
beforeAll(async () => {
  kit = await relayKit();
}, 240_000);
afterAll(() => kit?.env.cleanup());

let n = 0;
const bodyOf = async (): Promise<string> => (await call(kit.paul.app, 'projectfile.build', { projectId: kit.seed.projectId, filePath: join(kit.env.root, `stable-${++n}.posprojet`), plain: true })).bodySha256;

describe('F3 — état stable du projet', () => {
  it('les lectures ne changent pas l’empreinte', async () => {
    const before = await bodyOf();
    const a = kit.paul.app;
    const id = kit.seed.projectId;
    await call(a, 'projects.get', { id });
    await call(a, 'items.list', { projectId: id });
    await call(a, 'history.list', { projectId: id });
    await call(a, 'documents.list', { projectId: id });
    await call(a, 'phases.overview', { projectId: id }).catch(() => undefined);
    await call(a, 'items.get', { id: kit.seed.items.a1 });
    expect(await bodyOf()).toBe(before);
  });
  it('la fermeture et la réouverture de l’espace ne changent pas l’empreinte', async () => {
    const before = await bodyOf();
    await kit.paul.app.call('workspace.close');
    await kit.paul.app.call('workspace.open', { directory: kit.paul.directory });
    expect(await bodyOf()).toBe(before);
  }, 60_000);
  it('une sauvegarde ne change pas l’empreinte', async () => {
    const before = await bodyOf();
    await kit.paul.app.call('backup.create', { destination: join(kit.env.root, 'stable.zip') });
    expect(await bodyOf()).toBe(before);
  }, 60_000);
});

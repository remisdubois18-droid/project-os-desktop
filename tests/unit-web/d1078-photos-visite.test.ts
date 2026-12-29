/** D-1078 : lot de photos d'une visite, par l'API réelle ; ce qui ne passe pas est nommé, une photo nommée devient une réserve. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PathGrants } from '../../src/backend/app/path-grants';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { fileLinkId, fileLinkName, fileLinks } from '../../src/core/domain/link-fields';
import { attachPhotos, reservesFromPhotos } from '../../src/renderer/features/visits/visit-photos';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let visite: Item;
const call = ((m: never, p: never) => app.call(m, p)) as unknown as Parameters<typeof attachPhotos>[0];
const get = (id: string) => app.call('items.get', { id });
const photo = (name: string, side = 40) => {
  const path = join(env.root, name);
  writeFileSync(path, makePng(side, 30));
  return path;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.root, 'espace'), name: 'Essai' });
  projectId = (await app.call('projects.create', { name: 'Salle', methodKey: 'builtin.phases', methodVersion: '1.16.0' })).id;
  visite = await app.call('items.create', { projectId, typeKey: 'visite', title: 'Réception', fields: { lieu: 'Salle 12' } });
});
afterEach(() => env.cleanup());

describe('D-1078', () => {
  it('toutes les photos lisibles sont ajoutées, l’autre est nommée ; la suite du lot continue', async () => {
    const steps: number[] = [];
    const r = await attachPhotos(call, visite.id, 'photos', [photo('a.png', 40), join(env.root, 'absente.png'), photo('b.png', 50)], (n) => steps.push(n));
    expect(r.links.map(fileLinkName)).toEqual(['a.png', 'b.png']);
    expect(r.failed).toEqual([expect.stringMatching(/^absente\.png : /)]);
    expect(steps).toEqual([0, 1, 2]);
    expect((await get(visite.id)).fields.photos).toEqual(r.links);
  });

  it('au-delà de vingt, le reste est dit, rien n’est perdu', async () => {
    const paths = Array.from({ length: 22 }, (_, n) => photo(`p${n}.png`, 20 + n));
    const r = await attachPhotos(call, visite.id, 'photos', paths);
    expect([r.links.length, r.failed.length]).toEqual([20, 2]);
    expect(r.failed[0]).toMatch(/20 photos au plus/);
  });

  it('fiche changée entre-temps : relue une fois ; si elle refuse encore, les photos jointes sont dites, pas perdues', async () => {
    let refusals = 1;
    const stale = ((m: string, p: { id: string }) => (m === 'items.update' && refusals-- > 0 ? Promise.reject(new Error('changée ailleurs')) : app.call(m as never, p as never))) as unknown as typeof call;
    const ok = await attachPhotos(stale, visite.id, 'photos', [photo('a.png')]);
    expect(ok.unshown).toBeNull();
    expect((await get(visite.id)).fields.photos).toEqual(ok.links);
    refusals = 2;
    const no = await attachPhotos(stale, visite.id, 'photos', [photo('b.png', 50)]);
    expect(no).toMatchObject({ failed: [], unshown: 'changée ailleurs' });
    expect((await app.call('cardfile.list', { itemId: visite.id })).files).toHaveLength(2);
  });

  it('une photo nommée passe sur sa réserve ; les autres restent à la visite', async () => {
    const { links } = await attachPhotos(call, visite.id, 'photos', [photo('a.png', 40), photo('b.png', 50)]);
    const done: string[] = [];
    await reservesFromPhotos(call, { projectId, visitId: visite.id, visitField: 'photos', typeKey: 'reserve', photosField: 'photos', fields: { visite: visite.id, lieu: 'Salle 12' } }, [{ link: links[1]!, title: 'Joint à refaire' }], (l) => done.push(l));
    const [reserve] = await app.call('items.list', { projectId, typeKeys: ['reserve'] });
    expect(reserve).toMatchObject({ title: 'Joint à refaire', fields: { visite: visite.id, lieu: 'Salle 12' } });
    const [kept] = fileLinks(reserve!.fields.photos);
    expect(fileLinkName(kept!)).toBe('b.png');
    expect((await app.call('cardfile.image', { id: fileLinkId(kept!) })).imageType).toBe('image/png');
    expect((await get(visite.id)).fields.photos).toEqual([links[0]]);
    expect((await app.call('cardfile.list', { itemId: visite.id })).files.map((f) => f.fileName)).toEqual(['a.png']);
    expect(done).toEqual([links[1]]);
  });

  it('chaque fichier choisi a son accord, en lecture seule ; un voisin non choisi, non', async () => {
    const g = new PathGrants({ freeRoots: null });
    const [a, b, c] = ['a.png', 'b.png', 'c.png'].map((n) => photo(n));
    g.noteChoice('shell.chooseFiles', {}, { paths: [a, b], left: 0 });
    const context = { workspaceDir: null, documentsDir: null } as unknown as Parameters<PathGrants['check']>[2];
    const allowed = async (path: string) => (await g.check('cardfile.add', { itemId: visite.id, sourcePath: path }, context)) === null;
    expect(await Promise.all([a!, b!, c!].map(allowed))).toEqual([true, true, false]);
  });
});

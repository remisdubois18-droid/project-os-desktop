/**
 * MC20-K-1 (demande K-17, option a) : l'export `.vsdx` du graphe des dépendances lit les dépendances par l'API, donc
 * masquées comme l'onglet (MC19-K-8) : le fichier d'un compte qui ne lit pas un projet ne contient ni le titre, ni la
 * référence, ni le nom de ce projet ; il garde le lien, vers « élément d'un projet non accessible ». Le propriétaire voit tout.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readerFor } from '../../src/backend/modules/documents/readers';
import { ZipReader } from '../../src/backend/util/zip';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

/** Tout le texte de l'archive : nom et contenu décompressé de chaque partie. */
function everything(file: string): string {
  const z = ZipReader.open(file);
  try {
    return z.entries.map((e) => `${e.name}\n${z.read(e).toString('utf8')}`).join('\n');
  } finally {
    z.close();
  }
}

describe('MC20-K-1 : export .vsdx, objets d’un projet non lisible masqués dans le fichier', () => {
  it('Lou (Alpha seulement) : rien de Beta dans le fichier ; le propriétaire exporte les vrais titres', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable secret' });
    await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    const today = '2026-10-01';

    await app.call('access.selectAccount', { accountId: lou.id });
    const louFile = join(env.root, 'lou.vsdx');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today, projectId: alpha.id, targetPath: louFile });
    expect(r).toMatchObject({ nodes: 2, edges: 1 });
    expect(readerFor(louFile)!.paragraphs(louFile)).toEqual(['Page 1', 'élément d’un projet non accessible', `${down.ref} — Action Alpha (Alpha)`]);
    const all = everything(louFile);
    expect(all).not.toMatch(/Livrable secret|Beta/);
    // Les références sont propres à chaque projet (« A-1 » des deux côtés) : le libellé masqué n'en porte aucune (ci-dessus).
    expect(all).not.toContain(up.id);
    expect(all).not.toContain(beta.id);

    await app.call('access.selectAccount', { accountId: owner.id });
    const ownerFile = join(env.root, 'proprietaire.vsdx');
    await app.call('portfolio.exportDependenciesVsdx', { today, projectId: alpha.id, targetPath: ownerFile });
    expect(readerFor(ownerFile)!.paragraphs(ownerFile)).toEqual(['Page 1', `${up.ref} — Livrable secret (Beta)`, `${down.ref} — Action Alpha (Alpha)`]);
  });
});

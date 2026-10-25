/**
 * MC20-K-1 (demande K-17, option a) : l'export `.vsdx` du graphe des dépendances lit les dépendances par l'API, donc
 * masquées comme l'onglet (MC19-K-8) : le fichier d'un compte qui ne lit pas un projet ne contient ni le titre, ni la
 * référence, ni le nom de ce projet ; il garde le lien, vers « élément d'un projet non accessible ». Le propriétaire voit tout.
 *
 * Adapté par la tranche LST (annonce P-6 ; fiche `uc08-visibilite` §3.5 v19.3, point (8) de `REP-20261025-POINT-0344`,
 * R-48 Q-12/13) : l'objet d'un projet illisible **lié à un objet en clair** est réduit à sa référence, son titre et son
 * état (et « supprimé ») — dans le fichier, sa charge seule, « hors de la copie détenue » à la place du projet ; jamais
 * le nom ni l'identifiant du projet illisible.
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

describe('MC20-K-1 : export .vsdx, objets d’un projet non lisible réduits dans le fichier (LST)', () => {
  it('Lou (Alpha seulement) : l’objet de Beta par sa référence et son titre, sans le projet ; le propriétaire exporte les vrais titres', async () => {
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
    expect(readerFor(louFile)!.paragraphs(louFile)).toEqual(['Page 1', `${up.ref} — Livrable secret (hors de la copie détenue)`, `${down.ref} — Action Alpha (Alpha)`]);
    const all = everything(louFile);
    expect(all).not.toMatch(/Beta/);
    expect(all).not.toContain(up.id);
    expect(all).not.toContain(beta.id);

    await app.call('access.selectAccount', { accountId: owner.id });
    const ownerFile = join(env.root, 'proprietaire.vsdx');
    await app.call('portfolio.exportDependenciesVsdx', { today, projectId: alpha.id, targetPath: ownerFile });
    expect(readerFor(ownerFile)!.paragraphs(ownerFile)).toEqual(['Page 1', `${up.ref} — Livrable secret (Beta)`, `${down.ref} — Action Alpha (Alpha)`]);
  });
  it('aval et objet supprimé d’un projet illisible : deux nœuds distincts réduits, « [supprimé] » gardé, ni « Beta » ni identifiant (MC20-COORD-2, LST)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const a = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Socle Alpha' });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Aval secret' });
    const b2 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Supprimé secret' });
    await app.call('links.create', { projectId: beta.id, fromId: b1.id, toId: a.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b2.id, toId: a.id, kind: 'depends_on' });
    const cur = await app.call('items.get', { id: b2.id });
    await app.call('items.delete', { id: b2.id, rev: (cur as { rev: number }).rev });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    const file = join(env.root, 'lou-aval.vsdx');
    const r = await app.call('portfolio.exportDependenciesVsdx', { today: '2026-10-01', projectId: alpha.id, targetPath: file });
    expect(r).toMatchObject({ nodes: 3, edges: 2 });
    expect(readerFor(file)!.paragraphs(file)).toEqual(['Page 1', `${a.ref} — Socle Alpha (Alpha)`, `${b1.ref} — Aval secret (hors de la copie détenue)`, `${b2.ref} — Supprimé secret (hors de la copie détenue) [supprimé]`]);
    const all = everything(file);
    expect(all).not.toMatch(/Beta/);
    for (const id of [beta.id, b1.id, b2.id]) expect(all).not.toContain(id);
  });

  it('objet lisible titré comme le libellé masqué, dans un projet « projet non accessible » : écrit avec sa référence (MC20-COORD-1)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const p = await app.call('projects.create', { name: 'projet non accessible', methodKey: 'builtin.simple' });
    const q = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const fake = await app.call('items.create', { projectId: p.id, typeKey: 'action', title: 'élément d’un projet non accessible' });
    const a = await app.call('items.create', { projectId: q.id, typeKey: 'action', title: 'Action Alpha' });
    await app.call('links.create', { projectId: q.id, fromId: a.id, toId: fake.id, kind: 'depends_on' });
    const file = join(env.root, 'homonyme.vsdx');
    await app.call('portfolio.exportDependenciesVsdx', { today: '2026-10-01', projectId: q.id, targetPath: file });
    expect(readerFor(file)!.paragraphs(file)).toContain(`${fake.ref} — élément d’un projet non accessible (projet non accessible)`);
  });
});

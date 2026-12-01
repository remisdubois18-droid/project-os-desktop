/**
 * MC18-K-7 : `portfolio.exportDependenciesVsdx` au catalogue d'accès — même règle que `portfolio.dependencies` (lecture,
 * projet ou espace) : un compte qui lit les dépendances de son projet peut les exporter ; tout le portefeuille reste
 * refusé avec un message clair (libellé de la capacité, portée accordée).
 *
 * Adapté par l'étape 1b d'EQUIPE-DROITS (LST ; annonce P-6, passage CH-277 ; fiche `uc08-visibilite` §3.5 v19.3,
 * R-48 Q-12/13 « dépendance vers un projet qu'on ne lit pas : on en voit le titre et l'état ») :
 * une extrémité qui n'est pas en clair, **d'un autre projet** que l'extrémité en clair de la même arête, est **réduite**
 * (référence, titre, état, « supprimé » ; ni type, ni dates, ni nom ni statut de projet ; `nature: 'replacement'`) au
 * lieu d'être masquée ; une arête sans extrémité en clair reste masquée. Règles « en clair » (MC24-K-1) : objet lu et
 * « Lire les dépendances » sans condition sur ce projet, inchangées ; « projet lu » exige désormais la lecture de chaque
 * élément vivant du projet (décision 1 de la coordination, D-274) — la fiche du projet seule ne suffit plus.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ZipReader } from '../../src/backend/util/zip';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

const MASKED_TITLE = 'élément d’un projet non accessible';
/** Extrémité réduite (LST) : charge de la dépendance seule, comme sur une copie. */
const reduced = (title: string) => ({ title, nature: 'replacement', typeLabel: '', start: null, due: null, projectName: 'projet non accessible', projectStatus: 'active' });

describe('MC18-K-7 : export du graphe des dépendances', () => {
  it('lecture du projet : export permis pour ce projet ; tout le portefeuille : refus clair', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture et écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    const today = '2026-10-01';
    await app.call('portfolio.dependencies', { today, projectId: alpha.id });
    // Contrôle d'accès passé pour Alpha : l'appel va jusqu'au module (aucune dépendance : refus de validation, pas de droit).
    const own = await app.call('portfolio.exportDependenciesVsdx', { today, projectId: alpha.id, targetPath: join(env.root, 'alpha.vsdx') }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    if (own) expect(own.code).not.toBe('FORBIDDEN');
    await expect(app.call('portfolio.exportDependenciesVsdx', { today, targetPath: join(env.root, 'tout.vsdx') })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringMatching(/Exporter le graphe des dépendances.*accordée seulement sur le projet « Alpha »/),
    });
  });
});

describe('MC19-K-8 : graphe des dépendances, objets d’un projet non lisible masqués', () => {
  it('Lou (Alpha seulement) : l’extrémité de Beta est réduite à sa référence, son titre et son état (LST, R-48) ; le propriétaire la voit entière', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable Beta' });
    await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    const today = '2026-10-01';
    const seenBy = async (accountId: string) => {
      await app.call('access.selectAccount', { accountId });
      return (await app.call('portfolio.dependencies', { today, projectId: alpha.id })).edges[0]!;
    };
    const forLou = await seenBy(lou.id);
    expect(forLou.downstream.title).toBe('Action Alpha');
    expect(forLou.upstream).toMatchObject({ ...reduced('Livrable Beta'), ref: up.ref, stateLabel: 'À faire', category: 'todo', deleted: false });
    expect(JSON.stringify(forLou)).not.toContain('"Beta"');
    const forOwner = await seenBy(owner.id);
    expect(forOwner.upstream.title).toBe('Livrable Beta');
  });
});

describe('MC20-COORD-5 : lecture des dépendances d’un projet sans « Lire un projet »', () => {
  it('les objets de ce projet restent visibles ; ceux d’un projet non lu sont réduits (LST)', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable Beta' });
    await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
    await app.call('access.enableTeam', { confirm: true });
    const max = await app.call('access.createAccount', { name: 'Max' });
    const role = await app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: max.id });
    const e = (await app.call('portfolio.dependencies', { today: '2026-10-01', projectId: alpha.id })).edges[0]!;
    expect(e.downstream.title).toBe('Action Alpha');
    expect(e.upstream).toMatchObject(reduced('Livrable Beta'));
  });
});

/** Tout le texte d'un fichier `.vsdx` (nom et contenu de chaque partie). */
function fileText(file: string): string {
  const z = ZipReader.open(file);
  try {
    return z.entries.map((e) => `${e.name}\n${z.read(e).toString('utf8')}`).join('\n');
  } finally {
    z.close();
  }
}

describe('MC21-K-1, MC21-K-2 : règle de masquage par objet (essais KM2, KM3, KM3t du relecteur)', () => {
  /** Alpha (a1) dépend de Beta (b1 action secrète, b4 action lisible par objet, bd décision) ; Beta b1 dépend de Gamma g1. */
  const world = async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'BetaSecret', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'GammaSecret', methodKey: 'builtin.simple' });
    const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable XYZZY' });
    const b4 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Lisible PLOVER' });
    const bd = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision LISIBLE' });
    const g1 = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Gamma QUUX' });
    for (const to of [b1, b4, bd]) await app.call('links.create', { projectId: alpha.id, fromId: a1.id, toId: to.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b1.id, toId: g1.id, kind: 'depends_on' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const account = async (name: string, permissions: AccessPermission[], scope: { kind: 'project'; projectId: string } | { kind: 'workspace' }) => {
      await app.call('access.selectAccount', { accountId: owner.id });
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
      return acc;
    };
    return { app, alpha, beta, gamma, a1, b1, b4, bd, g1, owner, account };
  };
  const READ = { kind: 'nature', nature: 'read' } as const;
  const today = '2026-10-01';
  const titles = (o: { edges: { downstream: { title: string }; upstream: { title: string } }[] }) => [...new Set(o.edges.flatMap((e) => [e.downstream.title, e.upstream.title]))].sort();

  it('KM3 : lecture d’un seul objet de Beta : cet objet en clair, les autres objets de Beta liés à Alpha réduits (réponse et fichier)', async () => {
    const w = await world();
    const lou = await w.account('Lou2', [{ grant: READ, scope: { kind: 'workspace' } }], { kind: 'project', projectId: w.alpha.id });
    // Lecture d'un objet de Beta : attribution d'un rôle de lecture limité à l'objet b4.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const objRole = await w.app.call('access.createRole', { name: 'Objet b4', permissions: [{ grant: READ, scope: { kind: 'object', objectId: w.b4.id } }] });
    await w.app.call('access.assign', { accountId: lou.id, roleId: objRole.id, scope: { kind: 'workspace' } });
    await w.app.call('access.selectAccount', { accountId: lou.id });
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const o = await w.app.call('portfolio.dependencies', { today, projectId: w.alpha.id });
    expect(titles(o)).toEqual(['Action Alpha', 'Lisible PLOVER', 'Livrable XYZZY', 'Décision LISIBLE'].sort());
    expect(o.edges.find((e) => e.upstream.itemId === w.b1.id)!.upstream).toMatchObject(reduced('Livrable XYZZY'));
    expect(o.edges.find((e) => e.upstream.itemId === w.b4.id)!.upstream).toMatchObject({ title: 'Lisible PLOVER', projectName: 'BetaSecret', nature: 'real' });
    const file = join(env.root, 'km3.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today, projectId: w.alpha.id, targetPath: file });
    const text = fileText(file);
    // Le projet d'un objet lisible est nommé avec lui ; un objet illisible lié à Alpha : sa charge seule ; rien de Gamma.
    expect(text).not.toMatch(/QUUX|GammaSecret/);
    expect(text).toMatch(/Lisible PLOVER/);
    expect(text).toMatch(/Livrable XYZZY \(non consultable ici\)/);
  });

  it('KM3t : lecture du type « décision » de Beta : les actions de Beta liées à Alpha sont réduites (LST)', async () => {
    const w = await world();
    const lou = await w.account('Lou3', [{ grant: READ, scope: { kind: 'workspace' } }], { kind: 'project', projectId: w.alpha.id });
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const typeRole = await w.app.call('access.createRole', { name: 'Décisions Beta', permissions: [{ grant: READ, scope: { kind: 'type', typeKey: 'decision', projectId: w.beta.id } }] });
    await w.app.call('access.assign', { accountId: lou.id, roleId: typeRole.id, scope: { kind: 'workspace' } });
    await w.app.call('access.selectAccount', { accountId: lou.id });
    const o = await w.app.call('portfolio.dependencies', { today, projectId: w.alpha.id });
    expect(titles(o)).toEqual(['Action Alpha', 'Décision LISIBLE', 'Livrable XYZZY', 'Lisible PLOVER'].sort());
    for (const id of [w.b1.id, w.b4.id]) expect(o.edges.find((e) => e.upstream.itemId === id)!.upstream).toMatchObject({ nature: 'replacement', typeLabel: '', projectName: 'projet non accessible' });
    const file = join(env.root, 'km3t.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today, projectId: w.alpha.id, targetPath: file });
    expect(fileText(file)).not.toMatch(/QUUX|GammaSecret/);
  });

  it('KM2 : lecture des dépendances de tout l’espace et d’Alpha seulement : Beta réduit sur les arêtes d’Alpha, l’arête Beta → Gamma masquée', async () => {
    const w = await world();
    const max = await w.account('Max', [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } }], { kind: 'workspace' });
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const alphaRole = await w.app.call('access.createRole', { name: 'Lecture Alpha', permissions: [{ grant: READ, scope: { kind: 'workspace' } }] });
    await w.app.call('access.assign', { accountId: max.id, roleId: alphaRole.id, scope: { kind: 'project', projectId: w.alpha.id } });
    await w.app.call('access.selectAccount', { accountId: max.id });
    const o = await w.app.call('portfolio.dependencies', { today });
    expect(titles(o)).toEqual(['Action Alpha', 'Livrable XYZZY', 'Lisible PLOVER', 'Décision LISIBLE', MASKED_TITLE].sort());
    const beyond = o.edges.find((e) => e.upstream.itemId === w.g1.id)!;
    expect([beyond.downstream.title, beyond.upstream.title]).toEqual([MASKED_TITLE, MASKED_TITLE]);
    const file = join(env.root, 'km2.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today, targetPath: file });
    expect(fileText(file)).not.toMatch(/QUUX|BetaSecret|GammaSecret/);
  });
});

describe('MC23-K-1 : « Lire les dépendances » sur tout l’espace ne lève pas le masque d’un projet non lu dans les cas essayés (essais KL6, KM2s du relecteur)', () => {
  /** Alpha a1 dépend de Beta (b1, b3 supprimé, b4, décision) ; Beta b2 dépend d'Alpha a1 ; b1 dépend de Gamma g1 ; Beta clôturé dans KM2s. */
  const world = async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'BetaSecret', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'GammaSecret', methodKey: 'builtin.simple' });
    const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable XYZZY' });
    const b2 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Aval PLUGH' });
    const b3 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Supprime FROBOZZ' });
    const b4 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Lisible PLOVER' });
    const bd = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision LISIBLE' });
    const g1 = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Gamma QUUX' });
    for (const to of [b1, b3, b4, bd]) await app.call('links.create', { projectId: alpha.id, fromId: a1.id, toId: to.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b2.id, toId: a1.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b1.id, toId: g1.id, kind: 'depends_on' });
    await app.call('items.delete', { id: b3.id, rev: (await app.call('items.get', { id: b3.id })).rev });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    // Max : « Lire les dépendances » (groupe portefeuille) sur tout l'espace, et lecture d'Alpha seulement.
    const max = await app.call('access.createAccount', { name: 'Max' });
    const portfolio = await app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: portfolio.id, scope: { kind: 'workspace' } });
    const reader = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: reader.id, scope: { kind: 'project', projectId: alpha.id } });
    return { app, alpha, beta, gamma, a1, b1, b3, b4, bd, g1, owner, max };
  };
  const today = '2026-10-01';
  /** Jamais rendus à Max : l'objet de Gamma (arête sans extrémité en clair) et les noms des projets illisibles. */
  const SECRETS = /QUUX|BetaSecret|GammaSecret/;
  /** Objets de Beta liés à Alpha : réduits pour Max (LST, R-48) — référence, titre, état. */
  const BETA_TITLES = ['Livrable XYZZY', 'Aval PLUGH', 'Supprime FROBOZZ', 'Lisible PLOVER', 'Décision LISIBLE'];
  const ends = (o: { edges: { downstream: DependencyEndLike; upstream: DependencyEndLike }[] }) => o.edges.flatMap((e) => [e.downstream, e.upstream]);
  type DependencyEndLike = { projectId: string; title: string; projectName: string; ref: string };
  const clearTitles = (o: { edges: { downstream: DependencyEndLike; upstream: DependencyEndLike }[] }) =>
    [...new Set(ends(o).map((e) => e.title))].filter((t) => t !== 'élément d’un projet non accessible').sort();

  it('KL6 : onglet et export de Beta demandés par Max : Beta réduit sur les arêtes d’Alpha, Beta → Gamma masqué, Alpha en clair, page sans le nom de Beta', async () => {
    const w = await world();
    await w.app.call('access.selectAccount', { accountId: w.max.id });
    expect((await w.app.call('projects.list', {})).map((p: { name: string }) => p.name)).toEqual(['Alpha']);
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const o = await w.app.call('portfolio.dependencies', { today, projectId: w.beta.id });
    expect(o.edges.length).toBe(6);
    for (const e of o.edges) {
      const touchesAlpha = e.downstream.projectId === w.alpha.id || e.upstream.projectId === w.alpha.id;
      for (const end of [e.downstream, e.upstream]) {
        if (end.projectId === w.alpha.id) expect(end.title).toBe('Action Alpha');
        else if (touchesAlpha) {
          expect(end).toMatchObject(reduced(end.title));
          expect(end.ref).not.toBe('—');
          expect(BETA_TITLES).toContain(end.title);
        }
        else expect(end).toMatchObject({ title: MASKED_TITLE, ref: '—', projectName: 'projet non accessible' });
      }
    }
    expect(clearTitles(o)).toEqual(['Action Alpha', ...BETA_TITLES].sort());
    // L'objet supprimé de Beta garde son indicateur « supprimé » (charge D8).
    expect(ends(o).find((x) => (x as { itemId?: string }).itemId === w.b3.id)).toMatchObject({ deleted: true, title: 'Supprime FROBOZZ' });
    expect(JSON.stringify(o)).not.toMatch(SECRETS);
    const file = join(env.root, 'kl6.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today, projectId: w.beta.id, targetPath: file });
    const text = fileText(file);
    expect(text).not.toMatch(SECRETS);
    expect(text).toMatch(/Action Alpha/);
  });

  it('clause (b), décision 1 de l’étape 1b d’EQUIPE-DROITS : Max lit aussi la fiche de Beta (projects.get, sans lecture de ses objets) : Beta n’est plus en clair — réduit sur les arêtes d’Alpha, masqué sinon', async () => {
    const w = await world();
    const projectRead = await w.app.call('access.createRole', { name: 'Lire Beta', permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'workspace' } }] });
    await w.app.call('access.assign', { accountId: w.max.id, roleId: projectRead.id, scope: { kind: 'project', projectId: w.beta.id } });
    await w.app.call('access.selectAccount', { accountId: w.max.id });
    expect((await w.app.call('projects.get', { id: w.beta.id })).project.name).toBe('BetaSecret');
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const o = await w.app.call('portfolio.dependencies', { today, projectId: w.beta.id });
    expect(o.edges.length).toBe(6);
    for (const e of o.edges) {
      const touchesAlpha = e.downstream.projectId === w.alpha.id || e.upstream.projectId === w.alpha.id;
      for (const end of [e.downstream, e.upstream]) {
        // Comme pour un compte qui ne lit pas Beta (KL6) : lire la fiche du projet ne met plus ses objets en clair.
        if (end.projectId === w.alpha.id) expect(end.title).toBe('Action Alpha');
        else if (touchesAlpha) expect(end).toMatchObject(reduced(end.title));
        else expect(end).toMatchObject({ title: MASKED_TITLE, ref: '—', projectName: 'projet non accessible' });
      }
    }
    expect(JSON.stringify(o)).not.toMatch(SECRETS);
    // Forme définitive (MC24-K-4) : la règle ne dépend pas du projet demandé ; le portefeuille entier rend les mêmes titres.
    const all = await w.app.call('portfolio.dependencies', { today });
    expect(clearTitles(all)).toEqual(clearTitles(o));
  });

  it('KM2s : portefeuille entier avec les projets clôturés : hors d’Alpha, réduit sur les arêtes d’Alpha, masqué sinon ; auteur « — » sur les liens à aval qui n’est pas en clair', async () => {
    const w = await world();
    const betaRev = (await w.app.call('projects.get', { id: w.beta.id })).project.rev;
    const closed = await w.app.call('projects.close', { id: w.beta.id, rev: betaRev, kind: 'approved', comment: 'Clôture pour l’essai.' });
    expect(closed.status).toBe('closed');
    await w.app.call('access.selectAccount', { accountId: w.max.id });
    const o = await w.app.call('portfolio.dependencies', { today, includeClosed: true });
    expect(o.edges.length).toBe(6);
    for (const end of ends(o)) {
      if (end.projectId === w.alpha.id) expect(end.title).toBe('Action Alpha');
      else expect([...BETA_TITLES, MASKED_TITLE]).toContain(end.title);
    }
    expect(clearTitles(o)).toEqual(['Action Alpha', ...BETA_TITLES].sort());
    const maskedDown = o.edges.filter((e: { downstream: DependencyEndLike }) => e.downstream.projectId !== w.alpha.id);
    expect(maskedDown.length).toBe(2);
    for (const e of maskedDown) expect(e.createdBy).toBe('—');
    expect(JSON.stringify(o)).not.toMatch(SECRETS);
    const file = join(env.root, 'km2s.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today, includeClosed: true, targetPath: file });
    const text = fileText(file);
    expect(text).not.toMatch(SECRETS);
    expect(text).toMatch(/Dépendances du portefeuille/);
  });
});

describe('MC24-K-1, MC24-K-2 : règle de masquage, forme définitive (essais KN6, KN6c, KN4 du relecteur ; lecture d’un type ou d’un objet)', () => {
  const today = '2026-10-01';
  const MASKED = 'élément d’un projet non accessible';
  const SECRET_TITLES = ['Livrable XYZZY', 'Aval PLUGH', 'Supprime FROBOZZ', 'Lisible PLOVER', 'Décision LISIBLE', 'Gamma QUUX'];
  type End = { projectId: string; title: string; nature?: string };
  /** Titres des extrémités d'une nature (`real` : en clair ; `replacement` : réduites par LST). */
  const shown = (o: { edges: { downstream: End; upstream: End }[] }, nature: 'real' | 'replacement') =>
    [...new Set(o.edges.flatMap((e) => [e.downstream, e.upstream]).filter((x) => (x.nature ?? 'real') === nature && x.title !== MASKED).map((x) => x.title))].sort();
  /** Objets de Beta liés à Alpha (arêtes vues depuis l'action d'Alpha). */
  const BETA_LINKED = ['Livrable XYZZY', 'Aval PLUGH', 'Supprime FROBOZZ', 'Lisible PLOVER', 'Décision LISIBLE', 'Max'];

  /**
   * Même monde que KL6 (Alpha a1 → Beta b1, b3 supprimé, b4, décision ; Beta b2 → a1 ; b1 → Gamma g1), plus l'objet de
   * Beta « Max » lié depuis a1 (lisible par Max sous la règle « titre = @moi »). Max : « Lire les dépendances » (groupe
   * portefeuille) sur tout l'espace et lecture d'Alpha, plus la permission `extra` de l'essai.
   */
  const world = async (extra: (ids: { beta: string; b4: string }) => AccessPermission) => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'BetaSecret', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'GammaSecret', methodKey: 'builtin.simple' });
    const a1 = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const b1 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable XYZZY' });
    const b2 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Aval PLUGH' });
    const b3 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Supprime FROBOZZ' });
    const b4 = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Lisible PLOVER' });
    const bd = await app.call('items.create', { projectId: beta.id, typeKey: 'decision', title: 'Décision LISIBLE' });
    const bm = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Max' });
    const g1 = await app.call('items.create', { projectId: gamma.id, typeKey: 'action', title: 'Gamma QUUX' });
    for (const to of [b1, b3, b4, bd, bm]) await app.call('links.create', { projectId: alpha.id, fromId: a1.id, toId: to.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b2.id, toId: a1.id, kind: 'depends_on' });
    await app.call('links.create', { projectId: beta.id, fromId: b1.id, toId: g1.id, kind: 'depends_on' });
    await app.call('items.delete', { id: b3.id, rev: (await app.call('items.get', { id: b3.id })).rev });
    await app.call('access.enableTeam', { confirm: true });
    const max = await app.call('access.createAccount', { name: 'Max' });
    const role = await app.call('access.createRole', {
      name: 'Max',
      permissions: [
        { grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alpha.id } },
        extra({ beta: beta.id, b4: b4.id }),
      ],
    });
    await app.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: max.id });
    return { app, alpha, beta, b1, b4, bd, bm };
  };
  type World = Awaited<ReturnType<typeof world>>;

  /**
   * Onglet de Beta, onglet d'Alpha et portefeuille entier : mêmes objets en clair (`expected`), dans la réponse et dans
   * le fichier — la règle ne dépend pas du projet demandé (MC25-K-2). L'onglet d'Alpha ne contient pas Gamma.
   * LST (P-6, R-48 Q-12/13) : un objet de Beta lié à Alpha qui n'est pas en clair est réduit (référence, titre, état) ;
   * `beyond` : objet de Gamma réduit (arête Beta → Gamma dont l'aval est en clair), hors de l'onglet d'Alpha. Tout
   * autre objet reste masqué ou absent.
   */
  const expectClear = async (w: World, expected: string[], name: string, beyond: string[] = []) => {
    for (const projectId of [w.beta.id, w.alpha.id, undefined]) {
      const o = await w.app.call('portfolio.dependencies', { today, ...(projectId ? { projectId } : {}) });
      expect(shown(o, 'real')).toEqual([...expected].sort());
      const reducedHere = [...BETA_LINKED.filter((t) => !expected.includes(t)), ...(projectId === w.alpha.id ? [] : beyond)];
      expect(shown(o, 'replacement')).toEqual(reducedHere.sort());
      const visible = [...expected, ...reducedHere];
      const file = join(env.root, `${name}-${projectId === w.beta.id ? 'beta' : projectId ? 'alpha' : 'tout'}.vsdx`);
      await w.app.call('portfolio.exportDependenciesVsdx', { today, ...(projectId ? { projectId } : {}), targetPath: file });
      const text = fileText(file);
      for (const t of SECRET_TITLES.filter((x) => !visible.includes(x))) expect(text).not.toContain(t);
      for (const t of SECRET_TITLES.filter((x) => !visible.includes(x))) expect(JSON.stringify(o)).not.toContain(t);
      expect(text).not.toContain('GammaSecret');
      if (!expected.some((t) => t !== 'Action Alpha')) {
        expect(text).not.toContain('BetaSecret');
        expect(JSON.stringify(o)).not.toContain('BetaSecret');
      }
    }
  };

  const MOI = (field: string) => ({ op: 'eq' as const, field, value: '@moi' });

  it('KN6 : lecture de Beta sous la règle « titre = @moi » : seul l’objet « Max » est en clair, le reste de Beta lié à Alpha réduit', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: beta }, rule: MOI('title') }));
    await expect(w.app.call('projects.get', { id: w.beta.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await w.app.call('items.get', { id: w.bm.id })).title).toBe('Max');
    await expectClear(w, ['Action Alpha', 'Max'], 'kn6');
  });

  it('KN6c : « toutes les capacités » sur Beta sous la condition « responsable = @moi » : rien de Beta en clair (réduit sur les arêtes d’Alpha)', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'all' }, scope: { kind: 'project', projectId: beta }, rule: MOI('responsable') }));
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expectClear(w, ['Action Alpha'], 'kn6c');
  });

  it('KN4 : groupe portefeuille sur Beta sous condition : rien de Beta en clair (réduit sur les arêtes d’Alpha)', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'project', projectId: beta }, rule: MOI('title') }));
    await expectClear(w, ['Action Alpha'], 'kn4');
  });

  it('MC25-K-1 : groupe portefeuille sur Beta sous une condition sans « @moi » (titre ≠ « x », toujours vraie) : rien de Beta en clair', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'project', projectId: beta }, rule: { op: 'neq', field: 'title', value: 'x' } }));
    await expectClear(w, ['Action Alpha'], 'kn4b');
  });

  it('témoin (c) : groupe portefeuille sur Beta sans condition : tout Beta en clair, onglet et portefeuille entier ; Gamma réduit (LST)', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'project', projectId: beta } }));
    await expect(w.app.call('items.get', { id: w.b1.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expectClear(w, ['Action Alpha', 'Livrable XYZZY', 'Aval PLUGH', 'Supprime FROBOZZ', 'Lisible PLOVER', 'Décision LISIBLE', 'Max'], 'c', ['Gamma QUUX']);
  });

  it('MC24-K-2 (KN7) : lecture du type « décision » de Beta : dans l’onglet de Beta, seule la décision est en clair', async () => {
    const w = await world(({ beta }) => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'decision', projectId: beta } }));
    await expectClear(w, ['Action Alpha', 'Décision LISIBLE'], 'kn7');
  });

  it('MC24-K-2 (KN1) : lecture d’un seul objet de Beta : dans l’onglet de Beta, seul cet objet est en clair', async () => {
    const w = await world(({ b4 }) => ({ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: b4 } }));
    await expectClear(w, ['Action Alpha', 'Lisible PLOVER'], 'kn1');
  });
});

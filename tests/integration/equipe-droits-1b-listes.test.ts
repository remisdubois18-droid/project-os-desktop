/**
 * EQUIPE-DROITS, étape 1b (LST ; UC-08, UC-16, UC-21, UC-36 ; fiche UC08 § 3.5 ; R-48 Q-12 et Q-13 ; décisions 1 et 3 de la
 * coordination, D-274) : une liste ne rend que ce que le compte lit.
 * - `items.list` (et l'export d'une vue, qui s'en sert) : seulement les éléments que le compte lit, même décision qu'`items.get` ;
 * - `links.list` : retire un lien dont une extrémité **du projet demandé** n'est pas lue ; garde une dépendance vers ou depuis un
 *   **autre projet**, lue ou non (identifiants seuls sur le poste qui détient la cible, charge D8 pour une cible absente) ;
 * - vue des dépendances : l'extrémité non lue d'un autre projet, sur une arête vue, montre sa référence, son titre et son état,
 *   « non consultable ici » (ni type, ni dates, ni projet) ; une arête sans extrémité en clair reste masquée ; la clause « projet
 *   lu » ne met une extrémité en clair que si le compte lit chaque élément vivant du projet (décision 1).
 * Prénoms de la fiche UC08 : Tia (rôle de groupes), Wil (« Lister les objets » plus large que « Lire un objet »), Léa (lit tout
 * « Travaux »), Pia (« @moi »), Carla, Observateur (lit tout l'espace).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DependencyEnd, DependencyOverview } from '../../src/core/contracts/api/portfolio';
import type { Link } from '../../src/core/contracts/entities';
import type { Condition } from '../../src/core/contracts/method';
import { isMaskedEnd } from '../../src/core/access';
import { REPLACEMENT_END_LABEL } from '../../src/core/portfolio/dependencies';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-12-01';
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ME = (field: string): Condition => ({ op: 'eq', field, value: '@moi' });
const inProject = (projectId: string) => ({ kind: 'project', projectId }) as const;
/** Champs neutres d'une extrémité réduite (ceux d'une extrémité de remplacement) : ni type, ni dates, ni projet. */
const NEUTRAL = { typeLabel: '', start: null, due: null, projectName: 'projet non accessible', projectStatus: 'active', nature: 'replacement' };

/**
 * « Travaux » : l'action de Carla, une action de Bruno (SECRET-ACTION, datée), une décision (SECRET-DEC), l'action de Pia ;
 * « Fermé » : une action ; « Secret » : un amont en retard, un amont annulé, un aval. Liens : interne vers la décision, interne de
 * l'action de Pia vers celle de Bruno ; dépendances entre projets dans les deux sens ; une dépendance de « Secret » vers « Fermé »
 * (arête qu'aucun bout de « Travaux » ne touche) ; une dépendance de « Fermé » vers l'action de Bruno (décision 1).
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const ferme = await app.call('projects.create', { name: 'Fermé', methodKey: 'builtin.simple' });
  const secret = await app.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
  const mine = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Carla' } });
  const other = await app.call('items.create', {
    projectId: travaux.id,
    typeKey: 'action',
    title: 'SECRET-ACTION',
    fields: { responsable: 'Bruno', description: 'SECRET-A2', debut: '2026-05-01', echeance: '2026-05-20' },
  });
  const dec = await app.call('items.create', { projectId: travaux.id, typeKey: 'decision', title: 'SECRET-DEC', fields: { description: 'SECRET-D1' } });
  const pia = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Action de Pia', fields: { responsable: 'Pia' } });
  const far = await app.call('items.create', { projectId: ferme.id, typeKey: 'action', title: 'Livrer le local' });
  const late = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Livrable amont', fields: { debut: '2026-01-02', echeance: '2026-01-10' } });
  const cancelled = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Étude abandonnée', fields: { echeance: '2026-03-01' } });
  await app.call('items.transition', { id: cancelled.id, rev: cancelled.rev, to: 'annulee' });
  const down = await app.call('items.create', { projectId: secret.id, typeKey: 'action', title: 'Aval externe', fields: { debut: '2026-02-01' } });
  const link = (projectId: string, fromId: string, toId: string, kind = 'depends_on') => app.call('links.create', { projectId, fromId, toId, kind });
  const l = {
    toDec: await link(travaux.id, mine.id, dec.id, 'relates'),
    fromFerme: await link(ferme.id, far.id, mine.id),
    toLate: await link(travaux.id, mine.id, late.id),
    toCancelled: await link(travaux.id, mine.id, cancelled.id),
    fromSecret: await link(secret.id, down.id, mine.id),
    piaToOther: await link(travaux.id, pia.id, other.id),
    piaToLate: await link(travaux.id, pia.id, late.id),
    secretToFerme: await link(secret.id, down.id, far.id),
    fermeToOther: await link(ferme.id, far.id, other.id),
  };
  const individual = {
    items: await app.call('items.list', { projectId: travaux.id }),
    links: await app.call('links.list', { projectId: travaux.id, includeIncoming: true }),
    dependencies: await app.call('portfolio.dependencies', { today: TODAY, projectId: travaux.id }),
  };
  const owner = (await app.call('access.enableTeam', { confirm: true, accountName: 'Marc' })).currentAccount!;
  const member = async (name: string, permissions: AccessPermission[], scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } = WS) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    const role = await app.call('access.createRole', { name: `Rôle de ${name}`, permissions });
    await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope });
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  return { app, travaux, ferme, secret, mine, other, dec, pia, far, late, cancelled, down, l, individual, owner, member };
}
type World = Awaited<ReturnType<typeof world>>;

/** Cible absente du poste (copie, lot L5) : la charge D8 posée par le point, servie par le lien `l-pose` de « Travaux ». */
function poseCharge(w: World, category: 'active' | 'cancelled' = 'active') {
  const db = w.app.requireSession().db;
  db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-pose', ?, ?, 'objet-absent', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, w.travaux.id, w.mine.id);
  db.run(
    `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
     VALUES ('l-pose', 'objet-absent', ?, 'B-12', 'Fournir le réseau', ?, ?, 0, '2026-10-08T12:00:00Z')`,
    w.secret.id,
    category === 'cancelled' ? 'Annulée' : 'En cours',
    category,
  );
}

/**
 * Compteurs en boîte blanche sur le service d'accès de la session (celui que les appels emploient) : lectures d'éléments décidées
 * pour un filtrage (`itemReader`) et décisions `items.get` sur un objet précis (`decideFor`).
 */
function decisions(app: BackendApp) {
  const svc = accessService(app.requireSession()) as unknown as {
    itemReader: (...a: unknown[]) => unknown;
    decideFor: (method: string, target: { objectId?: string }) => unknown;
  };
  const readers = vi.spyOn(svc, 'itemReader');
  const decide = vi.spyOn(svc, 'decideFor');
  return {
    count: () => readers.mock.calls.length + decide.mock.calls.filter(([m, t]) => m === 'items.get' && t?.objectId !== undefined).length,
    reset: () => {
      readers.mockClear();
      decide.mockClear();
    },
  };
}

const ids = (links: Link[]) => links.map((x) => x.id).sort();
const sorted = (...list: string[]) => [...list].sort();
const endOf = (o: DependencyOverview, id: string): DependencyEnd => o.edges.flatMap((e) => [e.downstream, e.upstream]).find((x) => x.itemId === id)!;
const edgeOf = (o: DependencyOverview, linkId: string) => o.edges.find((e) => e.linkId === linkId)!;

describe('étape 1b : links.list ne rend que les liens dont les extrémités du projet demandé sont lues', () => {
  it('Tia (rôle de groupes, actions par type) : le lien vers la décision non lue est retiré ; les dépendances avec d’autres projets sont gardées, identifiants seuls ; charge D8 inchangée', async () => {
    const w = await world();
    poseCharge(w);
    await w.member('Tia', [
      { grant: group('projects', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('items', 'read'), scope: { kind: 'type', typeKey: 'action', projectId: w.travaux.id } },
      { grant: group('links', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('links', 'read'), scope: inProject(w.ferme.id) },
    ]);
    await expect(w.app.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('items.get', { id: w.far.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual(sorted(w.l.fromFerme.id, w.l.toLate.id, w.l.toCancelled.id, w.l.fromSecret.id, w.l.piaToOther.id, w.l.piaToLate.id, w.l.fermeToOther.id, 'l-pose'));
    const text = JSON.stringify(links);
    expect(text).not.toContain(w.dec.id);
    // Poste qui détient la cible : identifiants seuls (aucun champ nouveau) ; cible absente : charge D8 entière.
    for (const x of links.filter((y) => y.id !== 'l-pose')) expect(x.toEnd).toBeUndefined();
    expect(text).not.toMatch(/Livrer le local|Livrable amont|Aval externe|Étude abandonnée/);
    expect(links.find((x) => x.id === 'l-pose')!.toEnd).toEqual({
      itemId: 'objet-absent',
      projectId: w.secret.id,
      ref: 'B-12',
      title: 'Fournir le réseau',
      stateLabel: 'En cours',
      category: 'active',
      deleted: false,
      computedAt: '2026-10-08T12:00:00Z',
    });
    // Liste d'un seul élément (`itemId`) : même règle, le lien vers la décision n'y est plus.
    expect(ids(await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.mine.id }))).toEqual(sorted(w.l.toLate.id, w.l.toCancelled.id, 'l-pose'));
    // « Fermé » : ses dépendances vers « Travaux » partent d'une action que Tia ne lit pas : retirées.
    expect(await w.app.call('links.list', { projectId: w.ferme.id })).toEqual([]);
    // Appels concurrents de projets différents : chaque filtre décide sur le projet de **son** appel.
    const [a, b, c] = await Promise.all([
      w.app.call('links.list', { projectId: w.ferme.id }),
      w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true }),
      w.app.call('links.list', { projectId: w.ferme.id, includeIncoming: true }),
    ]);
    expect([a, ids(b), c]).toEqual([[], ids(links), []]);
  });

  it('Pia (« Travaux » sous « @moi ») : le lien interne vers une action qui ne la nomme pas est retiré ; sa dépendance vers « Secret » est gardée', async () => {
    const w = await world();
    await w.member('Pia', [
      { grant: group('items', 'read'), scope: inProject(w.travaux.id), rule: ME('responsable') },
      { grant: group('links', 'read'), scope: inProject(w.travaux.id) },
    ]);
    expect((await w.app.call('items.get', { id: w.pia.id })).title).toBe('Action de Pia');
    await expect(w.app.call('items.get', { id: w.other.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual([w.l.piaToLate.id]);
    expect(JSON.stringify(links)).not.toMatch(new RegExp(`${w.other.id}|${w.mine.id}|${w.dec.id}`));
  });

  it('Carla (« Lister » sans condition, « Lire un objet » sous « @moi ») : ses éléments et leurs dépendances avec d’autres projets ; le projet demandé est celui de l’appel', async () => {
    const w = await world();
    await w.member('Carla', [
      { grant: cap('items.list'), scope: WS },
      { grant: cap('links.list'), scope: WS },
      { grant: cap('items.get'), scope: WS, rule: ME('responsable') },
    ]);
    expect((await w.app.call('items.list', { projectId: w.travaux.id })).map((i) => i.title)).toEqual(['Relancer le fournisseur']);
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual(sorted(w.l.fromFerme.id, w.l.toLate.id, w.l.toCancelled.id, w.l.fromSecret.id));
    expect(JSON.stringify(links)).not.toMatch(new RegExp(`${w.dec.id}|${w.other.id}|${w.pia.id}`));
    // Liste faite seulement de dépendances vers un seul autre projet, dont Carla peut aussi lister les liens : le projet demandé
    // est lu dans l'appel (`params.projectId`), jamais déduit de la réponse — les deux dépendances de son action sont gardées.
    expect(ids(await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.mine.id, kind: 'depends_on' }))).toEqual(sorted(w.l.toLate.id, w.l.toCancelled.id));
    // Et « Secret » demandé : ses extrémités (que Carla ne lit pas) décident, pas celles de « Travaux » — rien n'est rendu.
    expect(await w.app.call('links.list', { projectId: w.secret.id, includeIncoming: true })).toEqual([]);
    expect(await w.app.call('items.list', { projectId: w.secret.id })).toEqual([]);
  });

  it('n5, liste d’un élément (`itemId`, avertissement avant suppression) : les dépendants d’un autre projet sont comptés, pas un dépendant non lu du même projet', async () => {
    const w = await world();
    await w.member('Bruno', [
      { grant: cap('items.list'), scope: WS },
      { grant: cap('links.list'), scope: WS },
      { grant: cap('items.get'), scope: WS, rule: ME('responsable') },
    ]);
    // L'action de Bruno a deux dépendants : l'action de Pia (même projet, non lue) et l'action de « Fermé » (autre projet).
    const dependants = await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.other.id, kind: 'depends_on', includeIncoming: true });
    expect(ids(dependants)).toEqual([w.l.fermeToOther.id]);
    expect(JSON.stringify(dependants)).not.toContain(w.pia.id);
    // Élément non lu demandé par `itemId` : rien (même réponse qu'un identifiant inconnu).
    expect(await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.mine.id, includeIncoming: true })).toEqual([]);
    expect(await w.app.call('links.list', { projectId: w.travaux.id, itemId: 'id-qui-n-existe-pas', includeIncoming: true })).toEqual([]);
  });
});

describe('étape 1b : items.list et l’export d’une vue ne rendent que les éléments lus', () => {
  it('Wil (« Lister les objets » sur tout l’espace, « Lire un objet » sur les actions) : avec `ids`, élément non lu et identifiant inconnu donnent la même réponse ; corbeille : même règle ; export des décisions sans décision', async () => {
    const w = await world();
    const wil = await w.member('Wil', [
      { grant: group('projects', 'read'), scope: WS },
      { grant: cap('items.get'), scope: { kind: 'type', typeKey: 'action' } },
      { grant: cap('items.list'), scope: WS },
      { grant: cap('documents.exportView'), scope: WS },
    ]);
    await expect(w.app.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const listed = await w.app.call('items.list', { projectId: w.travaux.id });
    expect(listed.map((i) => i.title).sort()).toEqual(['Action de Pia', 'Relancer le fournisseur', 'SECRET-ACTION']);
    expect(JSON.stringify(listed)).not.toMatch(/SECRET-DEC|SECRET-D1/);
    // Avec `ids` : élément non lu et identifiant inconnu donnent la même réponse (aucun oracle d'existence).
    const one = await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id] });
    expect(one.map((i) => i.id)).toEqual([w.mine.id]);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id, w.dec.id] })).toEqual(one);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id, 'id-qui-n-existe-pas'] })).toEqual(one);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.dec.id] })).toEqual([]);
    // Export d'une vue (appel imbriqué d'`items.list`) : la vue des décisions n'en porte aucune ; celle des actions, les lues.
    const decisionsFile = join(env.root, 'decisions.csv');
    const exported = await w.app.call('documents.exportView', { projectId: w.travaux.id, viewKey: 'decisions', format: 'csv', targetPath: decisionsFile });
    expect(exported.rows).toBe(0);
    expect(readFileSync(decisionsFile, 'utf8')).not.toMatch(/SECRET-DEC|SECRET-D1/);
    const actionsFile = join(env.root, 'actions.csv');
    await w.app.call('documents.exportView', { projectId: w.travaux.id, viewKey: 'actions', format: 'csv', targetPath: actionsFile });
    expect(readFileSync(actionsFile, 'utf8')).toMatch(/Relancer le fournisseur/);
    // Corbeille (`includeDeleted`) : même règle — la décision supprimée reste non rendue, l'action supprimée est rendue.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    await w.app.call('items.delete', { id: w.dec.id, rev: (await w.app.call('items.get', { id: w.dec.id })).rev });
    await w.app.call('items.delete', { id: w.pia.id, rev: (await w.app.call('items.get', { id: w.pia.id })).rev });
    await w.app.call('access.selectAccount', { accountId: wil.id });
    const trash = await w.app.call('items.list', { projectId: w.travaux.id, includeDeleted: true });
    expect(trash.map((i) => i.title).sort()).toEqual(['Action de Pia', 'Relancer le fournisseur', 'SECRET-ACTION']);
    expect(trash.find((i) => i.id === w.pia.id)!.deletedAt).toBeTruthy();
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.dec.id], includeDeleted: true })).toEqual([]);
  });

  it('lecteur d’un seul type, appel avec `typeKeys` : la liste du type est celle du poste seul ; rien d’un autre type', async () => {
    const w = await world();
    await w.member('Tom', [
      { grant: group('projects', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('items', 'read'), scope: { kind: 'type', typeKey: 'action', projectId: w.travaux.id } },
    ]);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, typeKeys: ['action'] })).toEqual(w.individual.items.filter((i) => i.typeKey === 'action'));
    await expect(w.app.call('items.list', { projectId: w.travaux.id, typeKeys: ['decision'] })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

describe('étape 1b : gardes — qui lit tout reçoit la même réponse, sans décision une à une', () => {
  it('Léa (lit tout « Travaux » par une attribution de projet) : listes du poste seul, compteur de décisions à zéro ; dépendances avec « Secret » gardées', async () => {
    const w = await world();
    await w.member('Léa', [{ grant: READ, scope: WS }], inProject(w.travaux.id));
    await expect(w.app.call('items.get', { id: w.late.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const counter = decisions(w.app);
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    const items = await w.app.call('items.list', { projectId: w.travaux.id });
    expect(counter.count()).toBe(0);
    expect(links).toEqual(w.individual.links);
    expect(items).toEqual(w.individual.items);
    expect(ids(links)).toEqual(expect.arrayContaining([w.l.toLate.id, w.l.fromSecret.id]));
  });

  it('Observateur (lit tout l’espace) : listes et vue des dépendances du poste seul, compteur à zéro ; poste seul : inchangé', async () => {
    const w = await world();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    await w.member('Observateur', [{ grant: READ, scope: WS }]);
    const counter = decisions(w.app);
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    expect(await w.app.call('items.list', { projectId: w.travaux.id })).toEqual(w.individual.items);
    expect(counter.count()).toBe(0);
    expect(await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id })).toEqual(w.individual.dependencies);
    // Poste seul (retour au mode individuel) : le filtre ne s'applique pas.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    await w.app.call('access.disableTeam', { reason: 'Retour au mode individuel (essai de l’étape 1b)' });
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    expect(await w.app.call('items.list', { projectId: w.travaux.id })).toEqual(w.individual.items);
    expect(await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id })).toEqual(w.individual.dependencies);
  });
});

describe('étape 1b : vue des dépendances — extrémité d’un autre projet réduite, jamais retirée ni masquée (R-48)', () => {
  it('Léa : les extrémités de « Secret » et de « Fermé » montrent référence, titre et état, sans projet, type ni dates ; amont annulé → conflit, amont en retard → aucun ; nombre de conflits juste', async () => {
    const w = await world();
    const lea = await w.member('Léa', [{ grant: READ, scope: WS }], inProject(w.travaux.id));
    // « Lire les dépendances » sur tout l'espace (portefeuille entier) : ne met en clair aucun objet d'un projet non lu.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const portfolio = await w.app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: group('portfolio', 'read'), scope: WS }] });
    await w.app.call('access.assign', { accountId: lea.id, roleId: portfolio.id, scope: WS });
    await w.app.call('access.selectAccount', { accountId: lea.id });
    await expect(w.app.call('items.get', { id: w.late.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const o = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    expect(endOf(o, w.late.id)).toEqual({ itemId: w.late.id, ref: w.late.ref, title: 'Livrable amont', deleted: false, stateLabel: 'À faire', category: 'todo', projectId: w.secret.id, ...NEUTRAL });
    expect(endOf(o, w.cancelled.id)).toMatchObject({ ref: w.cancelled.ref, title: 'Étude abandonnée', stateLabel: 'Annulée', category: 'cancelled', ...NEUTRAL });
    expect(endOf(o, w.down.id)).toMatchObject({ ref: w.down.ref, title: 'Aval externe', stateLabel: 'À faire', ...NEUTRAL });
    expect(endOf(o, w.far.id)).toMatchObject({ title: 'Livrer le local', ...NEUTRAL });
    // Les éléments de « Travaux », qu'elle lit tous, restent en clair — l'action de Bruno comprise (décision 1).
    expect(endOf(o, w.mine.id)).toMatchObject({ title: 'Relancer le fournisseur', projectName: 'Travaux', typeLabel: 'Action', nature: 'real' });
    expect(endOf(o, w.other.id)).toMatchObject({ title: 'SECRET-ACTION', projectName: 'Travaux', typeLabel: 'Action', start: '2026-05-01', due: '2026-05-20', nature: 'real' });
    // Aucune arête retirée : les sept dépendances de « Travaux » (cinq avec « Secret » ou « Fermé », deux internes ou entrantes).
    expect(o.edges.map((e) => e.linkId).sort()).toEqual(w.individual.dependencies.edges.map((e) => e.linkId).sort());
    // Conflits recalculés sur l'extrémité réduite : l'amont annulé en donne un ; l'amont en retard (une date) aucun.
    expect(edgeOf(o, w.l.toCancelled.id).conflicts.map((c) => c.kind)).toEqual(['upstream_cancelled']);
    expect(edgeOf(o, w.l.toCancelled.id).conflicts[0]!.message).toContain(`${w.cancelled.ref} « Étude abandonnée » (non consultable ici)`);
    expect(edgeOf(o, w.l.toLate.id).conflicts).toEqual([]);
    expect(edgeOf(o, w.l.piaToLate.id).conflicts).toEqual([]);
    // Poste seul : cinq arêtes en conflit (amont annulé ; quatre fois un amont en retard, deux de « Secret », deux fois l'action
    // de Bruno). Léa : trois — l'amont annulé et le retard de l'action de Bruno, qu'elle lit ; les deux retards de « Secret »
    // ne sont ni dits ni comptés, et leurs arêtes passent après celles en conflit.
    expect(w.individual.dependencies.conflictCount).toBe(5);
    expect(o.conflictCount).toBe(3);
    expect(o.edges.slice(0, 3).map((e) => e.linkId).sort()).toEqual(sorted(w.l.toCancelled.id, w.l.piaToOther.id, w.l.fermeToOther.id));
    expect(o.edges.slice(3).every((e) => e.conflicts.length === 0)).toBe(true);
    expect(edgeOf(o, w.l.fermeToOther.id).conflicts.map((c) => c.kind)).toEqual(['upstream_overdue']);
    // Aval d'un autre projet réduit : auteur du lien « — ».
    expect(edgeOf(o, w.l.fromSecret.id).createdBy).toBe('—');
    expect(edgeOf(o, w.l.toLate.id).createdBy).not.toBe('—');
    const text = JSON.stringify(o);
    expect(text).not.toMatch(/"Secret"|"Fermé"|2026-01-10|2026-01-02|2026-02-01|2026-03-01|10\/01\/2026/);
    expect(text).not.toContain('élément d’un projet non accessible');

    // Portefeuille entier : l'arête « Secret » → « Fermé » (aucune extrémité en clair) reste masquée, gardée.
    const all = await w.app.call('portfolio.dependencies', { today: TODAY });
    const hidden = edgeOf(all, w.l.secretToFerme.id);
    expect([isMaskedEnd(hidden.downstream), isMaskedEnd(hidden.upstream)]).toEqual([true, true]);
    expect(JSON.stringify(hidden)).not.toMatch(/Aval externe|Livrer le local/);
    expect(all.edges).toHaveLength(8);
    expect(all.conflictCount).toBe(all.edges.filter((e) => e.conflicts.length > 0).length);
    // Export `.vsdx`, tiré du même appel : référence, titre et mention ; jamais le nom du projet non lu.
    const file = join(env.root, 'travaux.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today: TODAY, projectId: w.travaux.id, targetPath: file });
    const page = zipEntries(file).map((e) => e.data.toString('utf8')).join('\n');
    expect(page).toContain(`${w.late.ref} — Livrable amont (${REPLACEMENT_END_LABEL})`);
    expect(page).toContain('(non consultable ici)');
    expect(page).not.toMatch(/Secret|Fermé|hors de la copie détenue/);
  });

  it('Pia (décision 1 : lit « Travaux » sous « @moi ») : dans l’onglet de « Fermé », l’action de Bruno est réduite, jamais en clair ; dans celui de « Travaux », elle reste masquée', async () => {
    const w = await world();
    await w.member('Pia', [
      { grant: group('projects', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('items', 'read'), scope: inProject(w.travaux.id), rule: ME('responsable') },
      { grant: group('links', 'read'), scope: inProject(w.travaux.id) },
      { grant: READ, scope: inProject(w.ferme.id) },
      { grant: group('portfolio', 'read'), scope: WS },
    ]);
    // Pia lit le projet « Travaux » (sa fiche), mais pas l'action de Bruno.
    expect((await w.app.call('projects.get', { id: w.travaux.id })).project.name).toBe('Travaux');
    await expect(w.app.call('items.get', { id: w.other.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const ferme = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.ferme.id });
    expect(endOf(ferme, w.far.id)).toMatchObject({ title: 'Livrer le local', projectName: 'Fermé', nature: 'real' });
    // L'action de Bruno : référence, titre et état seulement (comme pour un compte qui ne lit pas « Travaux », R-48).
    expect(endOf(ferme, w.other.id)).toEqual({ itemId: w.other.id, ref: w.other.ref, title: 'SECRET-ACTION', deleted: false, stateLabel: 'À faire', category: 'todo', projectId: w.travaux.id, ...NEUTRAL });
    expect(endOf(ferme, w.mine.id)).toMatchObject({ title: 'Relancer le fournisseur', ...NEUTRAL });
    expect(endOf(ferme, w.down.id)).toMatchObject({ title: 'Aval externe', ...NEUTRAL });
    expect(JSON.stringify(ferme)).not.toMatch(/"Travaux"|"Secret"|2026-05-01|2026-05-20|SECRET-A2|"Action"[^}]*SECRET-ACTION/);
    expect(edgeOf(ferme, w.l.fermeToOther.id).upstream.typeLabel).toBe('');

    const travaux = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    // Sa propre action : en clair ; l'action de Bruno, du même projet : masquée (R-48 porte sur un autre projet).
    const internal = edgeOf(travaux, w.l.piaToOther.id);
    expect(internal.downstream).toMatchObject({ title: 'Action de Pia', projectName: 'Travaux', nature: 'real' });
    expect(isMaskedEnd(internal.upstream)).toBe(true);
    // Sa dépendance vers « Secret » : réduite.
    expect(edgeOf(travaux, w.l.piaToLate.id).upstream).toMatchObject({ title: 'Livrable amont', ...NEUTRAL });
    // Arête entre une action de « Travaux » qu'elle ne lit pas et « Secret » : aucune extrémité en clair, masquée, gardée.
    const none = edgeOf(travaux, w.l.toLate.id);
    expect([isMaskedEnd(none.downstream), isMaskedEnd(none.upstream)]).toEqual([true, true]);
    expect(travaux.edges).toHaveLength(w.individual.dependencies.edges.length);
    // Par « Fermé », qu'elle lit, les actions de « Travaux » qui ne la nomment pas sont réduites (R-48) : jamais leurs dates.
    expect(edgeOf(travaux, w.l.fermeToOther.id).upstream).toMatchObject({ title: 'SECRET-ACTION', ...NEUTRAL });
    expect(edgeOf(travaux, w.l.fromFerme.id).upstream).toMatchObject({ title: 'Relancer le fournisseur', ...NEUTRAL });
    expect(JSON.stringify(travaux)).not.toMatch(/2026-05-20|2026-05-01|SECRET-A2|20\/05\/2026/);
    expect(travaux.conflictCount).toBe(travaux.edges.filter((e) => e.conflicts.length > 0).length);
  });

  it('clause « projet lu » : un compte qui lit chaque élément vivant de « Travaux » par ses types le voit en clair (pas seulement le lecteur sans condition)', async () => {
    const w = await world();
    await w.member('Yan', [
      { grant: group('projects', 'read'), scope: inProject(w.travaux.id) },
      { grant: group('items', 'read'), scope: { kind: 'type', typeKey: 'action', projectId: w.travaux.id } },
      { grant: group('items', 'read'), scope: { kind: 'type', typeKey: 'decision', projectId: w.travaux.id } },
      { grant: group('portfolio', 'read'), scope: WS },
    ]);
    const o = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    expect(endOf(o, w.other.id)).toMatchObject({ title: 'SECRET-ACTION', projectName: 'Travaux', nature: 'real' });
    expect(endOf(o, w.late.id)).toMatchObject({ title: 'Livrable amont', ...NEUTRAL });
  });

  it('poste à copie partielle : la charge D8 d’une cible absente reste telle quelle (liste et vue) ; sa mention devient « non consultable ici »', async () => {
    const w = await world();
    poseCharge(w, 'cancelled');
    await w.member('Léa', [{ grant: READ, scope: WS }], inProject(w.travaux.id));
    const posed = (await w.app.call('links.list', { projectId: w.travaux.id })).find((x) => x.id === 'l-pose')!;
    expect(posed.toEnd).toMatchObject({ itemId: 'objet-absent', ref: 'B-12', title: 'Fournir le réseau', stateLabel: 'Annulée', category: 'cancelled', computedAt: '2026-10-08T12:00:00Z' });
    const o = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    const e = edgeOf(o, 'l-pose');
    expect(e.upstream).toEqual({ itemId: 'objet-absent', ref: 'B-12', title: 'Fournir le réseau', deleted: false, stateLabel: 'Annulée', category: 'cancelled', projectId: w.secret.id, ...NEUTRAL });
    expect(e.conflicts.map((c) => c.message)).toEqual([expect.stringContaining('B-12 « Fournir le réseau » (non consultable ici)')]);
    expect(JSON.stringify(o.edges)).not.toContain('hors de la copie détenue');
  });
});

/**
 * Tranche `uc08-LST` (UC-08, UC-16, UC-21, UC-36 ; fiche `uc08-visibilite` v19.3 §3.5, fuite B1 ; R-48 Q-12/13 ;
 * point (8) de `REP-20261025-POINT-0344` ; demande C-37) : une liste ne rend que ce que le compte lit.
 * - `items.list` (et l'export d'une vue, qui s'en sert) : seulement les éléments que le compte lit, même décision
 *   que `items.get` ;
 * - `links.list` : retire un lien dont une extrémité **du projet demandé** n'est pas lue (celle par laquelle il est
 *   listé, et l'autre si elle est aussi dans ce projet) ; garde une dépendance vers ou depuis un **autre projet**,
 *   lue ou non — identifiants seuls sur le poste qui détient la cible, charge D8 (`toEnd`) pour une cible absente ;
 * - vue des dépendances : l'extrémité non lue d'un autre projet, sur une arête vue, montre sa référence, son titre et
 *   son état (ni type, ni dates, ni projet) ; une arête sans extrémité en clair reste masquée.
 * Rouges avant la tranche : Tia (rôle de groupes, `links.list`), Wil (« Lister les objets » plus large que « Lire un
 * objet », `items.list` et export d'une vue), Léa (lit tout « Travaux » : dépendances avec « Secret » dans l'onglet),
 * Pia (« @moi » : lien interne). Gardes : lecteur de tout, Carla (ses propres éléments), mode individuel.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { accessService } from '../../src/backend/modules/access';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { DependencyEnd } from '../../src/core/contracts/api/portfolio';
import type { Link } from '../../src/core/contracts/entities';
import type { Condition } from '../../src/core/contracts/method';
import { isMaskedEnd } from '../../src/core/access';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const WS = { kind: 'workspace' } as const;
const TODAY = '2026-10-25';
const cap = (method: string): AccessPermission['grant'] => ({ kind: 'capability', method });
const group = (g: string, nature: 'read' | 'write'): AccessPermission['grant'] => ({ kind: 'group', group: g, nature });
const READ: AccessPermission['grant'] = { kind: 'nature', nature: 'read' };
const ME = (field: string): Condition => ({ op: 'eq', field, value: '@moi' });

/**
 * « Travaux » : l'action de Carla, une action de Bruno (SECRET-ACTION), une décision (SECRET-DEC), l'action de Pia ;
 * « Fermé » : une action ; « Secret » : un amont en retard, un amont annulé, un aval. Liens : interne vers la décision,
 * interne de l'action de Pia vers celle de Bruno ; dépendances entre projets dans les deux sens ; une dépendance de
 * « Secret » vers « Fermé » (arête qu'aucun bout de « Travaux » ne touche).
 */
async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const travaux = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
  const ferme = await app.call('projects.create', { name: 'Fermé', methodKey: 'builtin.simple' });
  const secret = await app.call('projects.create', { name: 'Secret', methodKey: 'builtin.simple' });
  const mine = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { responsable: 'Carla' } });
  const other = await app.call('items.create', { projectId: travaux.id, typeKey: 'action', title: 'SECRET-ACTION', fields: { responsable: 'Bruno', description: 'SECRET-A2' } });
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
  };
  const individual = {
    items: await app.call('items.list', { projectId: travaux.id }),
    links: await app.call('links.list', { projectId: travaux.id, includeIncoming: true }),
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

/**
 * Compteurs en boîte blanche sur le service d'accès de la session (celui que les appels emploient) : lectures
 * d'éléments décidées pour un filtrage (`itemReader`) et décisions `items.get` sur un objet précis (`decideFor`).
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

describe('uc08-LST : links.list ne rend que les liens dont les extrémités du projet demandé sont lues', () => {
  it('Tia (rôle de groupes, actions par type) : le lien vers la décision illisible est retiré ; les dépendances avec d’autres projets sont gardées, identifiants seuls', async () => {
    const w = await world();
    // Cible absente du poste (copie, lot L5) : la charge D8 posée par le point, servie par le lien.
    const db = w.app.requireSession().db;
    db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-pose', ?, ?, 'objet-absent', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`, w.travaux.id, w.mine.id);
    db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-pose', 'objet-absent', ?, 'B-12', 'Fournir le réseau', 'En cours', 'active', 0, '2026-10-08T12:00:00Z')`,
      w.secret.id,
    );
    await w.member('Tia', [
      { grant: group('projects', 'read'), scope: { kind: 'project', projectId: w.travaux.id } },
      { grant: group('items', 'read'), scope: { kind: 'type', typeKey: 'action', projectId: w.travaux.id } },
      { grant: group('links', 'read'), scope: { kind: 'project', projectId: w.travaux.id } },
      { grant: group('links', 'read'), scope: { kind: 'project', projectId: w.ferme.id } },
    ]);
    await expect(w.app.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(w.app.call('items.get', { id: w.far.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual([w.l.fromFerme.id, w.l.toLate.id, w.l.toCancelled.id, w.l.fromSecret.id, w.l.piaToOther.id, w.l.piaToLate.id, 'l-pose'].sort());
    const text = JSON.stringify(links);
    expect(text).not.toContain(w.dec.id);
    // Poste qui détient la cible : identifiants seuls (aucun champ nouveau) ; cible absente : charge D8 entière.
    for (const x of links.filter((y) => y.id !== 'l-pose')) expect(x.toEnd).toBeUndefined();
    expect(text).not.toMatch(/Livrer le local|Livrable amont|Aval externe|Étude abandonnée/);
    expect(links.find((x) => x.id === 'l-pose')!.toEnd).toMatchObject({ itemId: 'objet-absent', ref: 'B-12', title: 'Fournir le réseau', stateLabel: 'En cours' });
    // Liste d'un seul élément : même règle (le lien vers la décision n'y est plus).
    expect(ids(await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.mine.id }))).toEqual([w.l.toLate.id, w.l.toCancelled.id, 'l-pose'].sort());
    // « Fermé » : sa dépendance vers « Travaux » part d'une action que Tia ne lit pas — retirée.
    expect(await w.app.call('links.list', { projectId: w.ferme.id })).toEqual([]);
    // Appels concurrents de projets différents : chaque filtre ne dépend que de sa réponse (avec « Fermé » pour projet,
    // la liste de « Travaux » garderait le lien vers la décision et perdrait celui de « Fermé »).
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
      { grant: group('items', 'read'), scope: { kind: 'project', projectId: w.travaux.id }, rule: ME('responsable') },
      { grant: group('links', 'read'), scope: { kind: 'project', projectId: w.travaux.id } },
    ]);
    expect((await w.app.call('items.get', { id: w.pia.id })).title).toBe('Action de Pia');
    await expect(w.app.call('items.get', { id: w.other.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual([w.l.piaToLate.id]);
    expect(JSON.stringify(links)).not.toContain(w.other.id);
  });

  it('Carla (« Lister les objets » et « Lister les liens » sans condition, « Lire un objet » sous « @moi ») : ses propres éléments et leurs dépendances avec d’autres projets', async () => {
    const w = await world();
    await w.member('Carla', [
      { grant: cap('items.list'), scope: WS },
      { grant: cap('links.list'), scope: WS },
      { grant: cap('items.get'), scope: WS, rule: ME('responsable') },
    ]);
    expect((await w.app.call('items.list', { projectId: w.travaux.id })).map((i) => i.title)).toEqual(['Relancer le fournisseur']);
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    expect(ids(links)).toEqual([w.l.fromFerme.id, w.l.toLate.id, w.l.toCancelled.id, w.l.fromSecret.id].sort());
    expect(JSON.stringify(links)).not.toMatch(new RegExp(`${w.dec.id}|${w.other.id}|${w.pia.id}`));
    // Limite écrite (a) de `filterLinks` : une réponse faite seulement de dépendances vers « Secret », dont Carla peut
    // aussi lister les liens, ne dit pas quel projet est demandé — chaque dépendance doit alors être lue des deux bouts.
    // Moins listé, jamais plus : le jour où le filtre reçoit les paramètres de l'appel, cet essai le dit.
    expect(await w.app.call('links.list', { projectId: w.travaux.id, itemId: w.mine.id, kind: 'depends_on' })).toEqual([]);
  });

  it('Léa lit tout « Travaux » : dépendances entrante et sortante avec « Secret » gardées sans décision ; l’onglet montre leurs extrémités par référence, titre et état', async () => {
    const w = await world();
    const lea = await w.member('Lea', [{ grant: READ, scope: WS }], { kind: 'project', projectId: w.travaux.id });
    // Lire les dépendances sur tout l'espace (portefeuille entier) : ne met en clair aucun objet d'un projet non lu.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    const portfolio = await w.app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: group('portfolio', 'read'), scope: WS }] });
    await w.app.call('access.assign', { accountId: lea.id, roleId: portfolio.id, scope: WS });
    await w.app.call('access.selectAccount', { accountId: lea.id });
    await expect(w.app.call('items.get', { id: w.late.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const counter = decisions(w.app);
    const links = await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true });
    const items = await w.app.call('items.list', { projectId: w.travaux.id });
    expect(counter.count()).toBe(0);
    expect(links).toEqual(w.individual.links);
    expect(items).toEqual(w.individual.items);

    const o = await w.app.call('portfolio.dependencies', { today: TODAY, projectId: w.travaux.id });
    const endOf = (id: string): DependencyEnd => o.edges.flatMap((e) => [e.downstream, e.upstream]).find((x) => x.itemId === id)!;
    const neutral = { typeLabel: '', start: null, due: null, projectName: 'projet non accessible', projectStatus: 'active', nature: 'replacement' };
    expect(endOf(w.late.id)).toEqual({ itemId: w.late.id, ref: w.late.ref, title: 'Livrable amont', deleted: false, stateLabel: 'À faire', category: 'todo', projectId: w.secret.id, ...neutral });
    expect(endOf(w.cancelled.id)).toMatchObject({ ref: w.cancelled.ref, title: 'Étude abandonnée', stateLabel: 'Annulée', category: 'cancelled', ...neutral });
    expect(endOf(w.down.id)).toMatchObject({ ref: w.down.ref, title: 'Aval externe', stateLabel: 'À faire', ...neutral });
    expect(endOf(w.far.id)).toMatchObject({ title: 'Livrer le local', ...neutral });
    expect(endOf(w.mine.id)).toMatchObject({ title: 'Relancer le fournisseur', projectName: 'Travaux', nature: 'real' });
    // Conflits recalculés sur l'extrémité réduite : l'amont annulé en donne un ; l'amont en retard (une date) aucun.
    const edge = (linkId: string) => o.edges.find((e) => e.linkId === linkId)!;
    expect(edge(w.l.toCancelled.id).conflicts.map((c) => c.kind)).toEqual(['upstream_cancelled']);
    expect(edge(w.l.toLate.id).conflicts).toEqual([]);
    expect(o.conflictCount).toBe(1);
    expect(o.edges[0]!.linkId).toBe(w.l.toCancelled.id);
    // Aval d'un autre projet réduit : auteur du lien « — ».
    expect(edge(w.l.fromSecret.id).createdBy).toBe('—');
    const text = JSON.stringify(o);
    expect(text).not.toMatch(/"Secret"|"Fermé"|2026-01-10|2026-01-02|2026-02-01|2026-03-01/);

    // Portefeuille entier : l'arête « Secret » → « Fermé » (aucune extrémité en clair) reste masquée, gardée.
    const all = await w.app.call('portfolio.dependencies', { today: TODAY });
    const hidden = all.edges.find((e) => e.linkId === w.l.secretToFerme.id)!;
    expect([isMaskedEnd(hidden.downstream), isMaskedEnd(hidden.upstream)]).toEqual([true, true]);
    expect(JSON.stringify(hidden)).not.toMatch(/Aval externe|Livrer le local/);
    // Export `.vsdx`, tiré du même appel : la charge seule, jamais le nom du projet illisible.
    const file = join(env.root, 'travaux.vsdx');
    await w.app.call('portfolio.exportDependenciesVsdx', { today: TODAY, projectId: w.travaux.id, targetPath: file });
    expect(readFileSync(file).length).toBeGreaterThan(0);
  });

  it('lecteur de tout l’espace : listes inchangées, sans décision une à une ; mode individuel inchangé', async () => {
    const w = await world();
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    await w.member('Observateur', [{ grant: READ, scope: WS }]);
    const counter = decisions(w.app);
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    expect(await w.app.call('items.list', { projectId: w.travaux.id })).toEqual(w.individual.items);
    expect(counter.count()).toBe(0);
    // Mode individuel (propriétaire du poste) : le filtre ne s'applique pas.
    await w.app.call('access.selectAccount', { accountId: w.owner.id });
    await w.app.call('access.disableTeam', { reason: 'Retour au mode individuel (essai LST)' });
    expect(await w.app.call('links.list', { projectId: w.travaux.id, includeIncoming: true })).toEqual(w.individual.links);
    expect(await w.app.call('items.list', { projectId: w.travaux.id })).toEqual(w.individual.items);
  });
});

describe('uc08-LST : items.list et l’export d’une vue ne rendent que les éléments lus', () => {
  it('Wil (« Lister les objets » sur tout l’espace, « Lire un objet » sur les actions) : ni décision ni identifiant inconnu ne change la réponse ; l’export des décisions est vide', async () => {
    const w = await world();
    await w.member('Wil', [
      { grant: group('projects', 'read'), scope: WS },
      { grant: cap('items.get'), scope: { kind: 'type', typeKey: 'action' } },
      { grant: cap('items.list'), scope: WS },
      { grant: cap('documents.exportView'), scope: WS },
    ]);
    await expect(w.app.call('items.get', { id: w.dec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const listed = await w.app.call('items.list', { projectId: w.travaux.id });
    expect(listed.map((i) => i.title).sort()).toEqual(['Action de Pia', 'Relancer le fournisseur', 'SECRET-ACTION']);
    expect(JSON.stringify(listed)).not.toMatch(/SECRET-DEC|SECRET-D1/);
    // Avec `ids` : élément illisible et identifiant inconnu donnent la même réponse (aucun oracle d'existence).
    const one = await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id] });
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id, w.dec.id] })).toEqual(one);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.mine.id, 'id-qui-n-existe-pas'] })).toEqual(one);
    expect(await w.app.call('items.list', { projectId: w.travaux.id, ids: [w.dec.id], includeDeleted: true })).toEqual([]);
    // Export d'une vue (appel imbriqué de `items.list`) : la vue des décisions n'en porte aucune ; celle des actions, les lues.
    const decisionsFile = join(env.root, 'decisions.csv');
    await w.app.call('documents.exportView', { projectId: w.travaux.id, viewKey: 'decisions', format: 'csv', targetPath: decisionsFile });
    expect(readFileSync(decisionsFile, 'utf8')).not.toMatch(/SECRET-DEC|SECRET-D1/);
    const actionsFile = join(env.root, 'actions.csv');
    await w.app.call('documents.exportView', { projectId: w.travaux.id, viewKey: 'actions', format: 'csv', targetPath: actionsFile });
    expect(readFileSync(actionsFile, 'utf8')).toMatch(/Relancer le fournisseur/);
  });

  it('lecteur de tout le projet par une attribution de projet : items.list entier, sans décision une à une', async () => {
    const w = await world();
    await w.member('Lea', [{ grant: READ, scope: WS }], { kind: 'project', projectId: w.travaux.id });
    const counter = decisions(w.app);
    expect(await w.app.call('items.list', { projectId: w.travaux.id })).toEqual(w.individual.items);
    expect(counter.count()).toBe(0);
  });
});

/**
 * Copies partielles de projet (lot L5-3b — arbitrage REP-20261009-1330 ; M111-1, Q-10 (ii), Q-11), sur
 * la chaîne réelle « poste → point → poste » (deux applications, un `PointAuthority`, le serveur HTTP
 * du point) : un compte dont la portée d'un projet est `partial` (lecture à règle « seulement mes
 * éléments », ou portée type/objet) reçoit au tirage v2 — les opérations ne couvrant jamais ces
 * lignes — les documents `project`/`item` des seuls objets qu'il lit (`items.get` décidé au point,
 * objet par objet, la règle évaluée sur les valeurs) ; il les lit sur son poste **en lecture seule**
 * (permission dérivée de la copie reçue, `access.check`), et les perd par `withdraw` quand la portée
 * ou la règle change. `entire` (réel servi par les opérations), `guest` (copies de réunion propres) et
 * `none` n'ont jamais de copie de projet ; un projet en partie sans objet lisible ne part pas (ni nom
 * ni existence). Mémoire `partial_copies:<nœud>` (`sync_state`, liée au compte, effacée au `leave`) :
 * seules les copies changées sont réémises ; la borne de 1000 copies est partagée avec réunions et
 * extrémités de liens.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessAccount } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import type { Item, Project } from '../../src/core/contracts/entities';
import { copyDocumentSchema, partialItemDocumentSchema, partialProjectDocumentSchema, SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2, type PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';

let env: TestEnv;
let server: Server | null = null;
afterEach(async () => {
  if (server) await new Promise<void>((r) => server!.close(() => r()));
  server = null;
  env?.cleanup();
});

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
  });
}

async function listen(authority: PointAuthority): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

const copyRows = (x: BackendApp, kind: 'project' | 'item') =>
  x.requireSession().db.all<{ id: string; seq: number; document: string; received_at: string }>(
    `SELECT id, seq, document, received_at FROM sync_copy_documents WHERE kind = ? ORDER BY id`,
    kind,
  );

/** Copies partielles de la réponse : documents `project`/`item` et leurs retraits. */
const partialOf = (v: PullResponseV2) =>
  v.copies.filter((c) => c.kind === 'project' || c.kind === 'item' || (c.kind === 'withdraw' && (c.copyKind === 'project' || c.copyKind === 'item')));

/** Capacités annoncées par un poste à jour à chaque tirage (`x-pos-caps`) — les tirages d'inspection le simulent. */
const CAPS = [SYNC_CAP_LINK_END, SYNC_CAP_PARTIAL_V2];

/**
 * Poste A : équipe (Camille administratrice) ; Lou a une lecture réglée « seulement mes éléments »
 * (portée `partial`), Bob lit Alpha entier, Ève et Zoé sont libres de rôle ; puis le point (archive de
 * A), son serveur, l'inscription de Camille et le jeton de Lou.
 */
async function chain(seed: (a: BackendApp, alpha: Project, ids: Record<'lou' | 'bob' | 'eve' | 'zoe', AccessAccount>) => Promise<void>) {
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const bob = await a.call('access.createAccount', { name: 'Bob' });
  const eve = await a.call('access.createAccount', { name: 'Ève' });
  const zoe = await a.call('access.createAccount', { name: 'Zoé' });
  // Lou : lecture sous règle « seulement mes éléments » → portée `partial` sur tout projet couvrant.
  const mesObjets = await a.call('access.createRole', {
    name: 'Mes objets',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: mesObjets.id, scope: { kind: 'workspace' } });
  // Bob : lecteur entier d'Alpha.
  const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });

  await seed(a, alpha, { lou, bob, eve, zoe });

  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point');
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  const url = `http://127.0.0.1:${await listen(authority)}`;

  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
  return { root, a, p, authority, url, alpha, camille, lou, bob, eve, zoe, lecture, tokLou };
}

describe('copies partielles de projet servies par le point et lues au poste (L5-3b)', () => {
  it('portée « partie » : documents servis, lus en lecture seule ; retraits, mémoire, portées', async () => {
    env = testEnv();
    let i1!: Item, i2!: Item, i3!: Item, beta!: Project, meeting!: { id: string };
    const { root, a, p, authority, url, alpha, lou, bob, eve, zoe, lecture, tokLou } = await chain(async (a, alpha, ids) => {
      i1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
      i2 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Zoé', fields: { responsable: 'Zoé' } });
      i3 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Sans responsable' });
      beta = await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
      await a.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Objet de Camille', fields: { responsable: 'Camille' } });
      ({ meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' }));
      await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: ids.eve.id });
    });

    // Poste B de Lou : jonction à portée nulle (aucun projet entier lisible), puis tirage des copies.
    const b = app('Lou-poste');
    const joined = await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(root, 'espaces', 'B') });
    const nodeB = joined.node;
    await b.call('access.selectAccount', { accountId: lou.id });
    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };

    /**
     * Les tirages d'inspection `authority.pull` ci-dessous mettent à jour la mémoire du point ; le
     * poste B ne recevrait alors rien à son propre tirage. Instantané/restauration de la mémoire pour
     * que `b.syncNow` rejoue la même remise et applique réellement les documents à B.
     */
    const memoKey = `partial_copies:${nodeB}`;
    const snap = () => p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, memoKey)?.value;
    const restore = (v: string | undefined) => {
      if (v === undefined) p.requireSession().db.run(`DELETE FROM sync_state WHERE key = ?`, memoKey);
      else
        p.requireSession().db.run(
          `INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
          memoKey,
          v,
        );
    };

    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });

    // Remis : le document `project` d'Alpha et le document `item` du seul objet que Lou y lit —
    // rien pour i2 (responsable « Zoé »), l'objet sans responsable, la réunion (type réunion : ni
    // champ ni portée ne la servent), ni Bêta (portée « partie » sans objet lisible : ni son nom).
    const projets = copyRows(b, 'project');
    const objets = copyRows(b, 'item');
    expect(projets.map((x) => x.id)).toEqual([alpha.id]);
    expect(objets.map((x) => x.id)).toEqual([i1.id]);
    const pdoc = partialProjectDocumentSchema.parse(JSON.parse(projets[0]!.document));
    expect(pdoc).toEqual({ projectId: alpha.id, name: 'Alpha', methodPart: { key: 'builtin.simple', version: alpha.methodVersion } });
    const idoc = partialItemDocumentSchema.parse(JSON.parse(objets[0]!.document));
    expect(idoc).toMatchObject({ id: i1.id, projectId: alpha.id, ref: i1.ref, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' }, rev: 1 });

    // Mémoire de remise durable, liée au compte (`sync_state` du point).
    const memory = p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `partial_copies:${nodeB}`)!;
    const mem = JSON.parse(memory.value) as { accountId: string; projects: Record<string, string>; items: Record<string, string> };
    expect(mem.accountId).toBe(lou.id);
    expect(Object.keys(mem.projects)).toEqual([alpha.id]);
    expect(Object.keys(mem.items)).toEqual([i1.id]);

    // Lectures du poste, accordées par la copie reçue (permission dérivée — la cible est absente
    // des tables réelles de B) : projet, liste, objets, transitions (vides), liens, historique.
    const detail = await b.call('projects.get', { id: alpha.id });
    expect(detail.project).toMatchObject({ id: alpha.id, name: 'Alpha', methodKey: 'builtin.simple', methodVersion: alpha.methodVersion });
    expect((await b.call('projects.list')).map((x: { id: string }) => x.id)).toEqual([alpha.id]);
    expect((await b.call('items.list', { projectId: alpha.id })).map((x: { id: string }) => x.id)).toEqual([i1.id]);
    const lu = await b.call('items.get', { id: i1.id });
    expect(lu).toMatchObject({ id: i1.id, projectId: alpha.id, title: 'Objet de Lou', fields: { responsable: 'Lou' }, rev: 1 });
    expect(await b.call('items.availableTransitions', { id: i1.id })).toEqual([]);
    expect(await b.call('links.list', { projectId: alpha.id })).toEqual([]);
    expect(await b.call('history.list', { projectId: alpha.id })).toEqual([]);
    // Ni un objet non copié, ni un projet non copié : le dérivé exige la copie détenue.
    await rejects(b.call('items.get', { id: i2.id }), 'FORBIDDEN');
    await rejects(b.call('items.list', { projectId: beta.id }), 'FORBIDDEN');
    // Lecture seule : toute écriture qui vise la copie est refusée.
    await rejects(b.call('items.update', { id: i1.id, rev: 1, title: 'Écriture refusée' }), 'FORBIDDEN');
    await rejects(b.call('projects.update', { id: alpha.id, rev: 1, name: 'Écriture refusée' }), 'FORBIDDEN');
    await rejects(b.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Écriture refusée' }), 'FORBIDDEN');

    // Mémoire : le tirage répété ne remet rien (documents identiques, empreintes connues).
    const again = (await authority.pull(louAuth, 0, { v2: true, node: nodeB, caps: CAPS })) as PullResponseV2;
    expect(partialOf(again)).toEqual([]);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b, 'item').map((x) => [x.id, x.received_at])).toEqual([[i1.id, objets[0]!.received_at]]);

    // Mémoire d'un autre compte : jamais reprise — tout est re-servi, documents valides au contrat.
    p.requireSession().db.run(`UPDATE sync_state SET value = ? WHERE key = ?`, JSON.stringify({ accountId: 'compte-inconnu', projects: {}, items: {} }), `partial_copies:${nodeB}`);
    const relu = (await authority.pull(louAuth, 0, { v2: true, node: nodeB, caps: CAPS })) as PullResponseV2;
    expect(relu.copies.map((c) => c.kind)).toEqual(['project', 'item']);
    for (const c of relu.copies) copyDocumentSchema.parse(c);

    // Changement de règle : i2 passe à Lou (remis), i1 en sort (retiré) — le projet reste.
    const courant1 = await a.call('items.get', { id: i1.id });
    const courant2 = await a.call('items.get', { id: i2.id });
    await a.call('items.update', { id: i1.id, rev: courant1.rev, fields: { responsable: 'Zoé' } });
    await a.call('items.update', { id: i2.id, rev: courant2.rev, fields: { responsable: 'Lou' } });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const avant1 = snap();
    const change = (await authority.pull(louAuth, 0, { v2: true, node: nodeB, caps: CAPS })) as PullResponseV2;
    expect(change.copies.map((c) => (c.kind === 'withdraw' ? `retire:${c.copyKind}` : c.kind))).toEqual(['item', 'retire:item']);
    expect((change.copies[0] as { id: string }).id).toBe(i2.id);
    expect((change.copies[1] as { id: string }).id).toBe(i1.id);
    restore(avant1);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b, 'item').map((x) => x.id)).toEqual([i2.id]);
    expect(copyRows(b, 'project').map((x) => x.id)).toEqual([alpha.id]);
    expect((await b.call('items.get', { id: i2.id })).title).toBe('Objet de Zoé');
    await rejects(b.call('items.get', { id: i1.id }), 'FORBIDDEN');

    // Projet promu de « partie » à « entier » : les copies servies sont retirées, le réel distribué.
    await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const avant2 = snap();
    const promu = (await authority.pull(louAuth, 0, { v2: true, node: nodeB, caps: CAPS })) as PullResponseV2;
    expect(promu.copies.map((c) => (c.kind === 'withdraw' ? `retire:${c.copyKind}` : c.kind))).toEqual(['retire:project', 'retire:item']);
    restore(avant2);
    const resync = await b.call('sync.syncNow');
    expect(resync).toMatchObject({ ok: true, realigned: true });
    expect(copyRows(b, 'project')).toEqual([]);
    expect(copyRows(b, 'item')).toEqual([]);
    // Réel servi par les opérations : Lou lit désormais tous les objets du projet.
    expect((await b.call('items.list', { projectId: alpha.id })).map((x: { id: string }) => x.id).sort()).toEqual([i1.id, i2.id, i3.id, meeting.id].sort());
    await rejects(b.call('items.update', { id: i1.id, rev: 1, title: 'Écriture refusée' }), 'FORBIDDEN'); // lecture seule : pas d'écriture

    // « invité » (Ève à la réunion, aucune autre lecture) : copie de réunion, jamais de copie de projet.
    const eveAuth = { accountId: eve.id, accountName: 'Ève', active: true };
    const nodeEve = (await authority.register(eveAuth, {})).node;
    const pullEve = (await authority.pull(eveAuth, 0, { v2: true, node: nodeEve, caps: CAPS })) as PullResponseV2;
    expect(pullEve.copies.some((c) => c.kind === 'meeting' && c.id === meeting.id)).toBe(true);
    expect(partialOf(pullEve)).toEqual([]);

    // « entier » (Bob lit Alpha) : opérations servies, aucune copie de projet.
    const bobAuth = { accountId: bob.id, accountName: 'Bob', active: true };
    const nodeBob = (await authority.register(bobAuth, {})).node;
    const pullBob = (await authority.pull(bobAuth, 0, { v2: true, node: nodeBob, caps: CAPS })) as PullResponseV2;
    expect(partialOf(pullBob)).toEqual([]);

    // « rien » (Zoé) : aucune copie d'aucun genre.
    const zoeAuth = { accountId: zoe.id, accountName: 'Zoé', active: true };
    const nodeZoe = (await authority.register(zoeAuth, {})).node;
    expect(((await authority.pull(zoeAuth, 0, { v2: true, node: nodeZoe, caps: CAPS })) as PullResponseV2).copies).toEqual([]);

    // Détachement du nœud : la mémoire des copies partielles est effacée (comme réunions et extrémités).
    await authority.leave(louAuth, { node: nodeB });
    expect(p.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, `partial_copies:${nodeB}`)).toBeUndefined();
  });

  it('borne des copies : 1000 par tirage ; les non émis sont re-servis au tirage suivant', { timeout: 180_000 }, async () => {
    env = testEnv();
    const { p, authority, lou } = await chain(async () => {});
    // 1005 objets lisibles par Lou au point (insérés directement : l'émetteur lit les tables du point).
    const pdb = p.requireSession().db;
    const alpha = pdb.get<{ id: string }>(`SELECT id FROM projects ORDER BY name LIMIT 1`)!;
    pdb.exec('BEGIN');
    try {
      for (let i = 0; i < 1005; i++) {
        pdb.run(
          `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, fields, phase, origin, created_at, created_by, updated_at, updated_by, rev)
           VALUES (?, ?, 'action', ?, ?, ?, 'a_faire', ?, NULL, '{"kind":"manual"}', 't', 'Point', 't', 'Point', 1)`,
          `itm-cap-${i}`,
          alpha.id,
          `A-${100 + i}`,
          100 + i,
          `Objet ${i}`,
          JSON.stringify({ responsable: 'Lou' }),
        );
      }
      pdb.exec('COMMIT');
    } catch (e) {
      pdb.exec('ROLLBACK');
      throw e;
    }
    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };
    const node = (await authority.register(louAuth, {})).node;
    // 1006 documents candidats (1 projet + 1005 objets) : 1000 servis, 6 reportés — jamais notés servis.
    const premier = (await authority.pull(louAuth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2;
    expect(premier.copies.length).toBe(1000);
    expect(premier.copies[0]).toMatchObject({ kind: 'project', id: alpha.id });
    const mem1 = JSON.parse(p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `partial_copies:${node}`)!.value) as { items: Record<string, string> };
    expect(Object.keys(mem1.items)).toHaveLength(999);
    const suite = (await authority.pull(louAuth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2;
    expect(suite.copies.length).toBe(6);
    expect(suite.copies.every((c) => c.kind === 'item')).toBe(true);
    const mem2 = JSON.parse(p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `partial_copies:${node}`)!.value) as { items: Record<string, string> };
    expect(Object.keys(mem2.items)).toHaveLength(1005);
    expect(((await authority.pull(louAuth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2).copies).toEqual([]);

    // Revue du 2026-10-14 zone 2 m2 : les 1005 objets déjà servis changent ; 5 ne sont pas émis ce tirage. Leur remise
    // précédente reste en mémoire : supprimés ensuite au point, ils reçoivent bien un retrait (jamais une copie oubliée).
    pdb.exec(`UPDATE items SET title = title || ' (modifié)', rev = rev + 1 WHERE id LIKE 'itm-cap-%'`);
    const modifies = (await authority.pull(louAuth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2;
    expect(modifies.copies.length).toBe(1000);
    const emis = new Set(modifies.copies.map((c) => c.id));
    const reportes = Array.from({ length: 1005 }, (_, i) => `itm-cap-${i}`).filter((id) => !emis.has(id));
    expect(reportes).toHaveLength(5);
    const mem3 = JSON.parse(p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `partial_copies:${node}`)!.value) as { items: Record<string, string> };
    expect(Object.keys(mem3.items)).toHaveLength(1005);
    for (const id of reportes) expect(mem3.items[id]).toBe(mem2.items[id]);
    pdb.run(`DELETE FROM items WHERE id IN (${reportes.map(() => '?').join(', ')})`, ...reportes);
    const retraits = (await authority.pull(louAuth, 0, { v2: true, node, caps: CAPS })) as PullResponseV2;
    expect(retraits.copies.filter((c) => c.kind === 'withdraw').map((c) => c.id).sort()).toEqual([...reportes].sort());
  });
});

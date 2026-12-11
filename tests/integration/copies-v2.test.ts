/**
 * MC118b du chantier K (arbitrage REP-20261009-2230, chaîne réelle poste ↔ point) :
 * - §1 `partial-v2` : capacité `x-pos-caps` annoncée au tirage — les documents `item` portent `state`
 *   (clé de l'état) ; sans la capacité, forme L5-3 inchangée ; le poste lit les deux formes ;
 * - §2 `GET /v1/history` + `sync.remoteHistory` : historique du point filtré événement par événement pour
 *   le compte du jeton, plafond 500, jamais persisté ; point ancien (404), arrêté ou sans jeton →
 *   `unavailable` avec raison lisible ;
 * - §3 `sync.fetchContent` : `present` sans demande, `fetched` en flux vérifié (taille + empreinte),
 *   `NOT_FOUND` sur 404/410, erreurs lisibles ;
 * - §4 `sync.fetchCopyAttachment` : seule une pièce **listée** par la copie de réunion détenue est
 *   récupérable (attribution M109-1b) ; cache `files/.copies/` propre au poste, purgé au retrait ou au
 *   remplacement sans la pièce ; nom hostile assaini ; ouverture hors ligne d'un fichier en cache.
 */
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { PosError } from '../../src/core/contracts/errors';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import { partialItemDocumentSchema, SYNC_CAP_PARTIAL_V2, type PartialItemDocument, type PullResponseV2 } from '../../src/core/sync';
import { readCopiesCacheMaxBytes } from '../../src/backend/modules/sync/service';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PIECE = 'PIECE-JOINTE-MC118b : ordre du jour annexé.';
const PIECE_BYTES = Buffer.byteLength(PIECE);
const SHA = createHash('sha256').update(PIECE).digest('hex');
const SHA_ABSENT = 'a'.repeat(64);

let env: TestEnv;
let server: Server | null = null;
let fake: Server | null = null;
afterEach(async () => {
  for (const s of [server, fake]) if (s) await new Promise<void>((r) => s!.close(() => r()));
  server = null;
  fake = null;
  env?.cleanup();
});

function app(name: string): BackendApp {
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: join(env.root, 'espaces'),
    defaultUserName: name,
  });
}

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

async function listen(authority: PointAuthority): Promise<number> {
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  server!.keepAliveTimeout = 120_000;
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  return (server!.address() as AddressInfo).port;
}

/** Serveur factice « point ancien » : 404 à toute demande (route `/v1/history` inconnue). */
async function listenFake404(): Promise<number> {
  fake = createServer((_req, res) => {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end('{"error":"not_found"}');
  });
  await new Promise<void>((r) => fake!.listen(0, '127.0.0.1', () => r()));
  return (fake!.address() as AddressInfo).port;
}

const copyRows = (x: BackendApp, kind: 'project' | 'item' | 'meeting') =>
  x.requireSession().db.all<{ id: string; document: string }>(`SELECT id, document FROM sync_copy_documents WHERE kind = ? ORDER BY id`, kind);

/**
 * Poste A : équipe (Camille administratrice) ; Lou a la lecture réglée « seulement mes éléments »
 * (portée `partial`) ; Ève est libre de rôle (invitée à venir) ; Mallory n'a rien. Puis le point
 * (archive de A), son serveur réel, l'inscription de Camille et les jetons par compte.
 */
async function chain(seed: (a: BackendApp, alpha: { id: string }, ids: { lou: { id: string }; eve: { id: string }; mallory: { id: string } }) => Promise<void>) {
  const root = env.root;
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const eve = await a.call('access.createAccount', { name: 'Ève' });
  const mallory = await a.call('access.createAccount', { name: 'Mallory' });
  const mesObjets = await a.call('access.createRole', {
    name: 'Mes objets',
    permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' }, rule: { op: 'eq', field: 'responsable', value: '@moi' } }],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: mesObjets.id, scope: { kind: 'workspace' } });

  await seed(a, alpha, { lou, eve, mallory });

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
  const issue = (accountId: string) => a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT }).then((r) => r.token as string);
  const [tokLou, tokEve, tokMallory] = await Promise.all([issue(lou.id), issue(eve.id), issue(mallory.id)]);

  const joinPoste = async (name: string, accountId: string, token: string) => {
    const x = app(name);
    const dir = join(root, 'espaces', name);
    const joined = await x.call('sync.join', { url, profile: 'poste', token, directory: dir });
    await x.call('access.selectAccount', { accountId });
    return { x, dir, joined: joined as { node: string } };
  };
  return { root, a, p, authority, url, alpha, camille, lou, eve, mallory, tokLou, tokEve, tokMallory, joinPoste };
}

describe('MC118b — copies v2, historique du point, contenus à la demande (REP-20261009-2230)', () => {
  it('partial-v2 : `state` servi seulement au nœud qui l’annonce ; le poste le rend, forme L5-3 acceptée', { timeout: 120_000 }, async () => {
    env = testEnv();
    let i1!: { id: string; state: string | null };
    const { authority, lou, tokLou, joinPoste } = await chain(async (a, alpha) => {
      i1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
      await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Zoé', fields: { responsable: 'Zoé' } });
    });
    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };
    const nodeV1 = (await authority.register(louAuth, {})).node;
    const nodeV2 = (await authority.register(louAuth, {})).node;

    // Sans la capacité : document `item` à la forme L5-3 — jamais la clé `state`.
    const v1 = (await authority.pull(louAuth, 0, { v2: true, node: nodeV1 })) as PullResponseV2;
    const doc1 = v1.copies.find((c) => c.kind === 'item' && c.id === i1.id);
    expect(doc1 && 'document' in doc1 ? (doc1.document as PartialItemDocument) : null).toBeTruthy();
    expect('state' in (doc1 as { document: object }).document).toBe(false);

    // Avec `partial-v2` annoncé (mémoire d'un autre nœud) : le document porte la clé de l'état.
    const v2 = (await authority.pull(louAuth, 0, { v2: true, node: nodeV2, caps: [SYNC_CAP_PARTIAL_V2] })) as PullResponseV2;
    const doc2 = v2.copies.find((c) => c.kind === 'item' && c.id === i1.id) as { document: PartialItemDocument };
    expect(doc2.document.state).toBe(i1.state);
    expect(partialItemDocumentSchema.safeParse(doc2.document).success).toBe(true);
    // Forme L5-3 toujours admise au contrat (poste ancien ou point sans la capacité) ; le schéma strict refuse
    // tout champ non prévu.
    const legacy: Record<string, unknown> = { ...doc2.document };
    delete legacy.state;
    expect(partialItemDocumentSchema.safeParse(legacy).success).toBe(true);
    expect(partialItemDocumentSchema.safeParse({ ...doc2.document, champImprevu: 1 }).success).toBe(false);

    // Le poste annonce `link-end,partial-v2` : son tirage reçoit `state` et `items.get` le rend.
    const b = await joinPoste('B', lou.id, tokLou);
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const stored = partialItemDocumentSchema.parse(JSON.parse(copyRows(b.x, 'item').find((r) => r.id === i1.id)!.document));
    expect(stored.state).toBe(i1.state);
    expect((await b.x.call('items.get', { id: i1.id })).state).toBe(i1.state);
  });

  it('remoteHistory : filtrage par compte au point, entityId/limit, point ancien ou arrêté → indisponible', { timeout: 180_000 }, async () => {
    env = testEnv();
    let i1!: { id: string };
    let i2!: { id: string };
    const { url, p, alpha, lou, mallory, tokLou, joinPoste } = await chain(async (a, alpha) => {
      i1 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Lou', fields: { responsable: 'Lou' } });
      i2 = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Objet de Zoé', fields: { responsable: 'Zoé' } });
    });
    const b = await joinPoste('B', lou.id, tokLou);
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });

    // Compte choisi non titulaire du jeton (règle M109-1b) : refus FORBIDDEN, jamais servi sous un autre compte.
    await b.x.call('access.selectAccount', { accountId: mallory.id });
    await rejects(b.x.call('sync.remoteHistory', { projectId: alpha.id }), 'FORBIDDEN');
    await b.x.call('access.selectAccount', { accountId: lou.id });

    // Filtré pour le compte du jeton : l'événement de l'objet de Lou est servi, celui de l'objet de Zoé est masqué.
    const rh = (await b.x.call('sync.remoteHistory', { projectId: alpha.id })) as { source: string; events?: { entityId: string }[]; fetchedAt?: string };
    expect(rh.source).toBe('point');
    expect(rh.fetchedAt).toBeTruthy();
    const ids = rh.events!.map((e) => e.entityId);
    expect(ids).toContain(i1.id);
    expect(ids).not.toContain(i2.id);
    // Jamais persisté : la table `events` du poste reste celle des opérations reçues (vide ici).
    expect(b.x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ?`, alpha.id)!.n).toBe(0);
    // `entityId` + `limit` : l'événement de l'objet de Lou seul, borné.
    const one = (await b.x.call('sync.remoteHistory', { projectId: alpha.id, entityId: i1.id, limit: 1 })) as { source: string; events: unknown[] };
    expect(one.source).toBe('point');
    expect(one.events).toHaveLength(1);
    // Plafond 500 appliqué aux événements **autorisés** (§2 — « le point lit puis filtre », la borne suit le
    // filtre) : 200 événements sur l'objet de Lou puis 400 sur celui de Zoé — les 400 plus récents sont masqués.
    // Borner avant de filtrer ne rendrait que ~100 événements autorisés ; la pagination `beforeSeq` de
    // l'autorité doit rendre **tous** les événements de l'objet de Lou (200 insérés + sa création).
    const pdb = p.requireSession().db;
    for (let n = 0; n < 200; n++) {
      pdb.run(`INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes) VALUES (?, 't', NULL, 'Camille', ?, 'item', ?, 'items.update', '[]')`, `ev-lou-${n}`, alpha.id, i1.id);
    }
    for (let n = 0; n < 400; n++) {
      pdb.run(`INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes) VALUES (?, 't', NULL, 'Camille', ?, 'item', ?, 'items.update', '[]')`, `ev-zoe-${n}`, alpha.id, i2.id);
    }
    const attendu = pdb.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND entity_id = ?`, alpha.id, i1.id)!.n;
    const capped = (await b.x.call('sync.remoteHistory', { projectId: alpha.id, limit: 500 })) as { source: string; events: { entityId: string }[] };
    expect(capped.source).toBe('point');
    expect(capped.events.length).toBe(attendu);
    expect(capped.events.every((e) => e.entityId === i1.id)).toBe(true);

    // CH-56 : pagination `before`/`nextBefore` au-delà de 500 événements **autorisés** — 600 événements de plus
    // sur l'objet de Lou (insérés après ceux de Zoé : les plus récents remplissent le premier lot brut de 500
    // à eux seuls, ce qui force un `nextBefore` dès la première page).
    for (let n = 200; n < 800; n++) {
      pdb.run(`INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes) VALUES (?, 't', NULL, 'Camille', ?, 'item', ?, 'items.update', '[]')`, `ev-lou-${n}`, alpha.id, i1.id);
    }
    const attendu2 = pdb.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE project_id = ? AND entity_id = ?`, alpha.id, i1.id)!.n;
    expect(attendu2).toBeGreaterThan(500);
    const page1 = (await b.x.call('sync.remoteHistory', { projectId: alpha.id, limit: 500 })) as { source: string; events: { id: string; seq: number; entityId: string }[]; nextBefore?: number };
    expect(page1.source).toBe('point');
    expect(page1.events.length).toBe(500);
    expect(page1.nextBefore).toBeTypeOf('number');
    // Page suivante : le reste, sans `nextBefore` (fin de l'historique autorisé), ordre descendant continu,
    // aucune perte ni doublon, les événements de l'objet de Zoé toujours masqués.
    const page2 = (await b.x.call('sync.remoteHistory', { projectId: alpha.id, limit: 500, before: page1.nextBefore })) as { source: string; events: { id: string; seq: number; entityId: string }[]; nextBefore?: number };
    expect(page2.source).toBe('point');
    expect(page2.events.length).toBe(attendu2 - 500);
    expect(page2.nextBefore).toBeUndefined();
    const all = [...page1.events, ...page2.events];
    expect(new Set(all.map((e) => e.id)).size).toBe(all.length);
    for (let i = 1; i < all.length; i++) expect(all[i - 1]!.seq).toBeGreaterThan(all[i]!.seq);
    expect(all.every((e) => e.entityId === i1.id)).toBe(true);
    // Le curseur passe aussi par la route HTTP réelle ; `before` invalide → 400 comme `limit`.
    const suite = await fetch(`${url}/v1/history?projectId=${alpha.id}&limit=500&before=${page1.nextBefore}`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(suite.status).toBe(200);
    const suiteBody = (await suite.json()) as { events: { entityId: string }[]; nextBefore?: number };
    expect(suiteBody.events.length).toBe(attendu2 - 500);
    expect(suiteBody.nextBefore).toBeUndefined();
    const badBefore = await fetch(`${url}/v1/history?projectId=${alpha.id}&before=abc`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(badBefore.status).toBe(400);
    // Preuve par la route HTTP réelle, sous le jeton de Lou : `limit` invalide refusé `400`.
    const http = await fetch(`${url}/v1/history?projectId=${alpha.id}&entityId=${i1.id}`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(http.status).toBe(200);
    const served = (await http.json()) as { events: { entityId: string }[] };
    expect(served.events.every((e) => e.entityId === i1.id)).toBe(true);
    const bad = await fetch(`${url}/v1/history?projectId=${alpha.id}&limit=-1`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(bad.status).toBe(400);

    // Point ancien (404 à `/v1/history`) : « indisponible » avec raison, jamais une erreur en clair.
    const g = app('G');
    await g.call('workspace.create', { directory: join(env.root, 'espaces', 'G'), name: 'G' });
    await g.call('access.enableTeam', { confirm: true, accountName: 'Gisèle' });
    await g.call('sync.configure', { url: `http://127.0.0.1:${await listenFake404()}`, profile: 'poste' });
    await g.call('sync.setToken', { token: 'x'.repeat(40) });
    const old = (await g.call('sync.remoteHistory', { projectId: alpha.id })) as { source: string; reason: string };
    expect(old.source).toBe('unavailable');
    expect(old.reason).toBeTruthy();

    // Point arrêté : indisponible ; jamais configuré : indisponible aussi (raison lisible).
    const port = (server!.address() as AddressInfo).port;
    await new Promise<void>((r) => server!.close(() => r()));
    server = null;
    const down = (await b.x.call('sync.remoteHistory', { projectId: alpha.id })) as { source: string };
    expect(down.source).toBe('unavailable');
    const h = app('H');
    await h.call('workspace.create', { directory: join(env.root, 'espaces', 'H'), name: 'H' });
    await h.call('access.enableTeam', { confirm: true, accountName: 'Henri' });
    const none = (await h.call('sync.remoteHistory', { projectId: alpha.id })) as { source: string; reason: string };
    expect(none).toMatchObject({ source: 'unavailable' });
    expect(port).toBeGreaterThan(0);
  });

  it('fetchContent : réservé au compte qui lit le projet en entier (invitée : NOT_FOUND sans requête, pièce par la copie) ; présent sans demande, récupéré et vérifié, 404 → NOT_FOUND, taille fausse → VALIDATION', { timeout: 180_000 }, async () => {
    const { readdirSync, rmSync } = await import('node:fs');
    env = testEnv();
    let meetingId!: string;
    let att!: { id: string };
    const { a, root, camille, lou, mallory, tokLou, joinPoste } = await chain(async (a, alpha, ids) => {
      const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
      meetingId = meeting.id;
      await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: ids.lou.id });
      const src = join(env.root, 'annexe.txt');
      writeFileSync(src, PIECE);
      att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true }); // dépôt PUT au point
    const b = await joinPoste('B', lou.id, tokLou);
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });

    const ABSENT = 'Contenu absent du point (jamais déposé, ou retiré).';
    const ref = { sha256: SHA, size: PIECE_BYTES };
    const magasin = (dir: string): string => join(dir, 'files', '.contents', SHA);
    // Relevé des demandes de contenu reçues par le point (écoute seule).
    const demandes: string[] = [];
    server!.on('request', (req) => {
      if ((req.url ?? '').startsWith('/v1/contents/')) demandes.push(`${req.method} ${req.url}`);
    });

    // Compte choisi non titulaire du jeton (même règle de compte, §3) : FORBIDDEN, même pour un contenu présent.
    await b.x.call('access.selectAccount', { accountId: mallory.id });
    await rejects(b.x.call('sync.fetchContent', ref), 'FORBIDDEN');
    await b.x.call('access.selectAccount', { accountId: lou.id });

    // SD-CONTENUS-EMPREINTE (D-1, choix (a)) : Lou lit Alpha **en partie** et n'est qu'invitée de la réunion — aucun projet
    // lu en entier ne désigne l'empreinte : refus du contenu absent, deux fois (contenu absent du magasin du poste, puis
    // présent), sans aucune demande au point.
    expect(existsSync(magasin(b.dir))).toBe(false);
    expect((await rejects(b.x.call('sync.fetchContent', ref), 'NOT_FOUND')).message).toBe(ABSENT);
    mkdirSync(join(b.dir, 'files', '.contents'), { recursive: true });
    writeFileSync(magasin(b.dir), PIECE);
    expect((await rejects(b.x.call('sync.fetchContent', ref), 'NOT_FOUND')).message).toBe(ABSENT);
    rmSync(magasin(b.dir), { force: true });
    expect(demandes).toEqual([]);
    // La voie de l'invitée reste ouverte : la pièce listée par la copie de réunion détenue est obtenue à l'octet.
    const copie = (await b.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id })) as { absolutePath: string };
    expect(readFileSync(copie.absolutePath, 'utf8')).toBe(PIECE);
    expect(existsSync(magasin(b.dir))).toBe(false);

    // Un compte qui lit Alpha en entier (Camille, poste D joint avec son jeton) : contenu retiré du magasin → récupéré en
    // flux vérifié ; seconde demande : `present` sans requête.
    const tokCamille = (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token as string;
    const d = await joinPoste('D', camille.id, tokCamille);
    expect(await d.x.call('sync.syncNow')).toMatchObject({ ok: true });
    rmSync(magasin(d.dir), { force: true });
    demandes.length = 0;
    expect(await d.x.call('sync.fetchContent', ref)).toEqual({ state: 'fetched' });
    expect(demandes).toHaveLength(1);
    expect(readFileSync(magasin(d.dir), 'utf8')).toBe(PIECE);
    expect(await d.x.call('sync.fetchContent', ref)).toEqual({ state: 'present' });
    expect(demandes).toHaveLength(1);
    // Taille fausse → VALIDATION (rien de rangé sous cette référence).
    await rejects(d.x.call('sync.fetchContent', { sha256: SHA, size: PIECE_BYTES + 1 }), 'VALIDATION');
    // Empreinte qu'aucune ligne ne désigne : refusée sur le poste, sans demande (elle était demandée au point avant le correctif).
    demandes.length = 0;
    expect((await rejects(d.x.call('sync.fetchContent', { sha256: SHA_ABSENT, size: 1 }), 'NOT_FOUND')).message).toBe(ABSENT);
    expect(demandes).toEqual([]);
    // Empreinte **désignée** dont le contenu n'est plus au point (fichier retiré de son magasin) : le point répond 404/410 → NOT_FOUND.
    const auPoint = (readdirSync(join(root, 'point'), { recursive: true }) as string[]).filter((f) => f.includes(SHA));
    expect(auPoint.length).toBeGreaterThan(0);
    for (const f of auPoint) rmSync(join(root, 'point', f), { recursive: true, force: true });
    rmSync(magasin(d.dir), { force: true });
    expect((await rejects(d.x.call('sync.fetchContent', ref), 'NOT_FOUND')).message).toBe(ABSENT);
    expect(demandes).toHaveLength(1);
    expect(existsSync(magasin(d.dir))).toBe(false);
    // Jamais configuré : erreur lisible (VALIDATION), pas de crash — pour un contenu qu'une ligne d'un projet lu désigne
    // (pièce jointe sur ce poste, puis contenu retiré de son magasin). Une empreinte qu'aucune ligne ne désigne y est
    // refusée avant, comme partout : « absent du point ».
    const h = app('H');
    const dirH = join(env.root, 'espaces', 'H');
    await h.call('workspace.create', { directory: dirH, name: 'H' });
    await h.call('access.enableTeam', { confirm: true, accountName: 'Henri' });
    expect((await rejects(h.call('sync.fetchContent', ref), 'NOT_FOUND')).message).toBe(ABSENT);
    const beta = await h.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const { meeting: reunionH } = await h.call('meetings.schedule', { projectId: beta.id, title: 'Point', date: '2026-10-10' });
    await h.call('meetings.addAttachment', { meetingId: reunionH.id, sourcePath: join(env.root, 'annexe.txt') });
    expect(await h.call('sync.fetchContent', ref)).toEqual({ state: 'present' });
    rmSync(magasin(dirH), { force: true });
    const e = await rejects(h.call('sync.fetchContent', ref), 'VALIDATION');
    expect(e.message).toContain('point');
  });

  it('fetchCopyAttachment : pièce listée récupérée au cache ; non listée, non titulaire, purge, hors ligne, nom hostile', { timeout: 240_000 }, async () => {
    env = testEnv();
    let meetingId!: string;
    let att!: { id: string; fileName: string; size: number; sha256: string };
    const { a, p, eve, tokEve, tokMallory, mallory, joinPoste } = await chain(async (a, alpha, ids) => {
      const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
      meetingId = meeting.id;
      await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: ids.eve.id });
      const src = join(env.root, 'annexe.txt');
      writeFileSync(src, PIECE);
      att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const c = await joinPoste('C', eve.id, tokEve);
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const docC = guestMeetingDocumentSchema.parse(JSON.parse(copyRows(c.x, 'meeting').find((r) => r.id === meetingId)!.document));
    expect(docC.attachments.map((x) => x.id)).toEqual([att.id]);

    // Pièce listée → récupérée au cache de la copie, octets conformes.
    const fetched = (await c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id })) as { absolutePath: string };
    expect(fetched.absolutePath).toContain(`meeting-${meetingId}`);
    expect(readFileSync(fetched.absolutePath, 'utf8')).toBe(PIECE);
    // Seconde demande : le cache répond (chemin identique).
    const again = (await c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id })) as { absolutePath: string };
    expect(again.absolutePath).toBe(fetched.absolutePath);
    // Revue du 2026-10-14 zone 2 m3 : fichier du cache altéré à taille égale → jamais servi tel quel ; la pièce est
    // redemandée au point et vérifiée (taille et empreinte) avant d'être rangée.
    writeFileSync(fetched.absolutePath, 'x'.repeat(Buffer.byteLength(PIECE)));
    const refetched = (await c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id })) as { absolutePath: string };
    expect(readFileSync(refetched.absolutePath, 'utf8')).toBe(PIECE);

    // Pièce non listée par la copie → NOT_FOUND (aucune demande possible : identifiant jamais cherché).
    await rejects(c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: 'piece-inconnue' }), 'NOT_FOUND');
    // Copie inconnue → NOT_FOUND.
    await rejects(c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: 'reunion-inconnue', attachmentId: att.id }), 'NOT_FOUND');

    // Autre compte choisi que le titulaire du jeton (Mallory existe dans l'espace de C) → FORBIDDEN : la
    // récupération se fait sous l'identité du titulaire, jamais sous un compte dont ce poste n'a pas le jeton.
    await c.x.call('access.selectAccount', { accountId: mallory.id });
    await rejects(c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id }), 'FORBIDDEN');
    await c.x.call('access.selectAccount', { accountId: eve.id });

    // Hors ligne : le fichier déjà en cache s'ouvre encore (le point est arrêté plus bas — ici on vérifie
    // l'absence de dépendance en coupant après l'ouverture du cache, voir fin du test).

    // Nom hostile : la pièce renommée au point (`..\evil\name.txt`) est assainie dans le cache.
    p.requireSession().db.run(`UPDATE meeting_attachments SET file_name = ? WHERE id = ?`, '../../evil\\name.txt', att.id);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true }); // pas d'op : la ligne du point change sans écriture de A
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true }); // copie re-servie (empreinte différente)
    const hostile = (await c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: att.id })) as { absolutePath: string };
    const base = hostile.absolutePath.split(/[\\/]/).pop()!;
    expect(base.startsWith(`${att.id}-`)).toBe(true);
    expect(base).not.toContain('..');
    expect(base).not.toContain('\\');
    expect(hostile.absolutePath).toContain(`meeting-${meetingId}`);

    // Copie remplacée sans la pièce (`removeAttachment`) : le fichier en cache est purgé.
    const doc1 = guestMeetingDocumentSchema.parse(JSON.parse(copyRows(c.x, 'meeting')[0]!.document));
    expect(doc1.attachments[0]!.fileName).toBe('../../evil\\name.txt'); // re-servi tel que porté
    const pdb = p.requireSession().db;
    pdb.run(`DELETE FROM meeting_attachments WHERE id = ?`, att.id);
    // Le document d'invité est recalculé : l'empreinte change → nouvelle remise sans la pièce.
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const doc2 = guestMeetingDocumentSchema.parse(JSON.parse(copyRows(c.x, 'meeting')[0]!.document));
    expect(doc2.attachments).toEqual([]);
    expect(existsSync(hostile.absolutePath)).toBe(false);

    // Remise d'une nouvelle pièce puis retrait de l'invitée : le dossier entier de la copie est purgé.
    const piece2 = { id: 'piece-2' };
    pdb.run(
      `INSERT INTO meeting_attachments (id, meeting_id, file_name, relative_path, size, sha256, added_by, added_at, project_id)
       VALUES (?, ?, 'annexe.txt', 'files/.factice/piece-2.txt', ?, ?, 'Point', 't', ?)`,
      piece2.id,
      meetingId,
      PIECE_BYTES,
      SHA,
      doc2.projectId,
    );
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const doc3 = guestMeetingDocumentSchema.parse(JSON.parse(copyRows(c.x, 'meeting')[0]!.document));
    expect(doc3.attachments.map((x) => x.id)).toEqual([piece2.id]);
    const second = (await c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: piece2.id })) as { absolutePath: string };
    expect(existsSync(second.absolutePath)).toBe(true);

    // Hors ligne (poste G configuré sur un port mort, copie détenue insérée à la main) : le fichier déjà en
    // cache s'ouvre sans demande ; une pièce non en cache répond une erreur de transport lisible.
    const g = app('G');
    await g.call('workspace.create', { directory: join(env.root, 'espaces', 'G'), name: 'G' });
    const gus = (await g.call('access.enableTeam', { confirm: true, accountName: 'Gus' })).currentAccount!;
    await g.call('sync.configure', { url: 'http://127.0.0.1:1', profile: 'poste' });
    await g.call('sync.setToken', { token: 'x'.repeat(40) });
    const gdoc = copyRows(c.x, 'meeting')[0]!;
    g.requireSession().db.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('meeting', ?, 0, ?, 't')`, meetingId, gdoc.document);
    // Titulaire du jeton = compte choisi sur G (règle M109-1b) : la copie insérée lui est attribuée.
    g.requireSession().db.run(`INSERT INTO sync_state (key, value) VALUES ('token_account', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify({ id: gus.id }));
    const miss = await rejects(g.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: piece2.id }), 'UNSUPPORTED');
    expect(miss.message).toBeTruthy();
    const gCache = join(env.root, 'espaces', 'G', 'files', '.copies', `meeting-${meetingId}`);
    mkdirSync(gCache, { recursive: true });
    writeFileSync(join(gCache, `${piece2.id}-annexe.txt`), PIECE);
    const offline = (await g.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: piece2.id })) as { absolutePath: string };
    expect(offline.absolutePath).toBe(join(gCache, `${piece2.id}-annexe.txt`));

    // Le poste de Mallory (aucun accès) : jamais de copie → NOT_FOUND, sans cache créé.
    const e = await joinPoste('E', mallory.id, tokMallory);
    await rejects(e.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: piece2.id }), 'NOT_FOUND');

    // Retrait de la participation au point : la copie est retirée au tirage → dossier purgé.
    pdb.run(`UPDATE meeting_participants SET account_id = NULL WHERE meeting_id = ? AND account_id = ?`, meetingId, eve.id);
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(c.x, 'meeting')).toEqual([]);
    expect(existsSync(second.absolutePath)).toBe(false);
  });

  it('quota .copies (CH-56) : borne par env, éviction des moins récemment servies, re-fetch propre', { timeout: 240_000 }, async () => {
    env = testEnv();
    // Borne volontairement basse pour la mesure : 16 Mio (plancher du réglage) contre 3 pièces de ~6 Mio.
    const previous = process.env.POS_COPIES_CACHE_MAX_MIB;
    process.env.POS_COPIES_CACHE_MAX_MIB = '16';
    // La borne lue depuis l'environnement : absente/invalide → 512 Mio, valeur valide → appliquée.
    expect(readCopiesCacheMaxBytes({}, () => {})).toBe(512 * 1024 * 1024);
    expect(readCopiesCacheMaxBytes({ POS_COPIES_CACHE_MAX_MIB: 'abc' }, () => {})).toBe(512 * 1024 * 1024);
    expect(readCopiesCacheMaxBytes({ POS_COPIES_CACHE_MAX_MIB: '1' }, () => {})).toBe(512 * 1024 * 1024);
    expect(readCopiesCacheMaxBytes({ POS_COPIES_CACHE_MAX_MIB: '16' })).toBe(16 * 1024 * 1024);
    try {
      const P = (byte: string) => Buffer.alloc(6 * 1024 * 1024, byte);
      let meetingId!: string;
      const atts: { id: string }[] = [];
      const { a, eve, tokEve, joinPoste } = await chain(async (a, alpha, ids) => {
        const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
        meetingId = meeting.id;
        await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: ids.eve.id });
        for (const [i, byte] of ['a', 'b', 'c'].entries()) {
          const src = join(env.root, `piece-${i}.bin`);
          writeFileSync(src, P(byte));
          atts.push(await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src }));
        }
      });
      expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
      const c = await joinPoste('C', eve.id, tokEve);
      expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });

      const fetchAtt = (id: string) => c.x.call('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId: meetingId, attachmentId: id }) as Promise<{ absolutePath: string }>;
      const p1 = await fetchAtt(atts[0]!.id);
      const p2 = await fetchAtt(atts[1]!.id);
      // Ordre LRU déterministe : la première pièce est marquée la plus ancienne.
      const old = new Date('2020-01-01T00:00:00Z');
      utimesSync(p1.absolutePath, old, old);
      const recent = new Date('2020-06-01T00:00:00Z');
      utimesSync(p2.absolutePath, recent, recent);
      // La troisième fait dépasser la borne (18 > 16) : la moins récemment servie (p1) est évincée, les autres restent.
      const p3 = await fetchAtt(atts[2]!.id);
      expect(existsSync(p1.absolutePath)).toBe(false);
      expect(existsSync(p2.absolutePath)).toBe(true);
      expect(existsSync(p3.absolutePath)).toBe(true);
      // Re-téléchargement propre de la pièce évincée : p2 (la moins récente des restantes) part à son tour.
      const p1b = await fetchAtt(atts[0]!.id);
      expect(readFileSync(p1b.absolutePath)).toEqual(P('a'));
      expect(existsSync(p2.absolutePath)).toBe(false);
      expect(existsSync(p3.absolutePath)).toBe(true);
    } finally {
      if (previous === undefined) delete process.env.POS_COPIES_CACHE_MAX_MIB;
      else process.env.POS_COPIES_CACHE_MAX_MIB = previous;
    }
  });
});

/**
 * Lot L7 « Preuve » du chantier K (R-48 ; arbitrage REP-20261009-1200-K-L7) : le parcours de collaboration
 * complet exécuté bout à bout sur la chaîne réelle — postes A/B/C/D/E (applications backend réelles, espaces
 * isolés) et un point de synchronisation réel en boucle locale (`PointAuthority` + serveur HTTP sur
 * `127.0.0.1`, port éphémère). Aucune fonction nouvelle : ce lot assemble la preuve des lots intégrés.
 *
 * Scénario prouvé (un seul fil, dans l'ordre) :
 * 1. A crée une réunion dans un espace à portée partielle (Bob ne lit qu'Alpha) et la synchronise au point ;
 * 2. le poste de Bob (lecteur du projet) reçoit la réunion **et** les octets de sa pièce jointe par
 *    `GET /v1/contents` — requêtes réelles relevées au serveur ;
 * 3. le poste de Lou (invitée active, **pas** lectrice du projet) reçoit une copie de réunion (`copies` du
 *    protocole 2, `sync_copy_documents`), lit le document invité et le contenu de la pièce jointe, sans
 *    jamais recevoir le projet ni la réunion comme objet ;
 * 4. le poste de Mallory (compte sans accès ni invitation) ne reçoit rien : ni opérations, ni copie, ni le
 *    contenu (`404`, corps sans identifiant ni nom du projet — l'existence n'est pas divulguée) ;
 * 5. un compte rendu publié est distribué ; deux écritures concurrentes du brouillon **fusionnent** (sections
 *    distinctes) par le texte transporté, rejeu déterministe ; une collision de révision produit un
 *    `CONFLICT` lisible au journal, rien n'est écrasé ;
 * 6. le retrait de l'invitée retire la copie (`withdraw`) ; le contenu passe `404` — **jamais `410`** — pour
 *    Lou, toujours `200` pour le lecteur ;
 * 7. la portée réduite est respectée (rien de Beta chez Bob), les extrémités de remplacement (`link_ends`)
 *    sont servies à l'état initial **et** au tirage (capacité `link-end`), les copies restent en lecture
 *    seule (`FORBIDDEN` à l'écriture) ;
 * 8. convergence finale : empreintes **bornées à la portée servie** identiques entre les copies et le point
 *    (`replicatedFingerprintsInScope` — le plein tableau divergerait volontairement sur les lignes hors
 *    portée), lignes de réunion identiques au point (hors horodatages d'écriture, posés par le rejeu).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { differingTables, replicatedFingerprints, replicatedFingerprintsInScope, replicatedTablesOf } from '../../src/backend/modules/sync/concordance';
import type { ScopeView } from '../../src/backend/modules/sync/scopes';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import { PosError } from '../../src/core/contracts/errors';
import { POS_ERROR_HEADER, type PullResponseV2 } from '../../src/core/sync';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const PIECE = 'PIECE-JOINTE-L7 : ordre du jour annexé.';
const PIECE_BYTES = Buffer.byteLength(PIECE); // taille en octets (UTF-8), pas en caractères
const SHA = createHash('sha256').update(PIECE).digest('hex');

let env: TestEnv;
let server: Server | null = null;
let authority: PointAuthority | null = null;
afterEach(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  authority?.close();
  authority = null;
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

/** Toutes les lignes d'une table (relevé stable). */
const rowsOf = (x: BackendApp, table: string) => x.requireSession().db.all(`SELECT * FROM ${table}`);

/** Lignes sans horodatage : le rejeu pose `at` du journal (horloge hybride), qui peut différer de `now()`. */
const rowsSansClock = (x: BackendApp, table: string) =>
  rowsOf(x, table).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.endsWith('_at'))));

/** Copies de réunion reçues au poste (table propre au poste, lecture seule). */
const copyRows = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; seq: number; document: string; received_at: string }>(`SELECT id, seq, document, received_at FROM sync_copy_documents WHERE kind = 'meeting' ORDER BY id`);

/** Portée servie enregistrée par le poste (`sync_state.served_scope`). */
function servedScope(x: BackendApp): { accountId: string; projects: string[]; reduced: boolean } | null {
  const row = x.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'served_scope'`);
  return row ? (JSON.parse(row.value) as { accountId: string; projects: string[]; reduced: boolean }) : null;
}

describe('L7 — preuve de collaboration R-48, chaîne réelle poste ↔ point ↔ postes', () => {
  it('réunion + pièce jointe : lecteur servi, invité copié puis retiré, tiers masqué ; convergence bornée', { timeout: 240_000 }, async () => {
    env = testEnv();
    const root = env.root;

    /* ------------------------------------------------ État initial de l'espace (poste A) ------------- */
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe L7' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const beta = (await a.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' })).id;
    const itemA = (await a.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Objet Alpha' })).id;
    const itemB = (await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta' })).id;
    // Lien inter-projets (Alpha → Beta) : servi à Bob avec une extrémité de remplacement.
    const link = await a.call('links.create', { projectId: alpha, fromId: itemA, toId: itemB, kind: 'depends_on' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const bob = await a.call('access.createAccount', { name: 'Bob' }); // lecteur d'Alpha
    const lou = await a.call('access.createAccount', { name: 'Lou' }); // invitée, jamais lectrice
    const dora = await a.call('access.createAccount', { name: 'Dora' }); // rédactrice d'Alpha
    const mallory = await a.call('access.createAccount', { name: 'Mallory' }); // sans accès ni invitation
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha } });
    // Écriture seule ne reçoit rien (reach.ts §16) : lecture + écriture pour que le poste de Dora ait Alpha.
    const redaction = await a.call('access.createRole', {
      name: 'Rédaction',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await a.call('access.assign', { accountId: dora.id, roleId: redaction.id, scope: { kind: 'project', projectId: alpha } });

    /* ------------------------------------------------------- Point réel en boucle locale ------------- */
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    authority = new PointAuthority(p, pointDir);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    // Relevé des requêtes brutes : la preuve du transport (PUT/GET /v1/contents, ?reduced=1) est matérielle.
    const seen: string[] = [];
    const original = server.listeners('request')[0] as (req: never, res: never) => void;
    server.removeAllListeners('request');
    server.on('request', (req, res) => {
      seen.push(`${req.method} ${req.url}`);
      original(req as never, res as never);
    });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // A : jeton de Camille puis inscription au point ; jetons par compte pour les autres postes.
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const issue = (accountId: string) => a.call('sync.issueAccountToken', { accountId, bootstrapToken: BOOT }).then((r) => r.token as string);
    const [tokBob, tokLou, tokDora, tokMallory] = await Promise.all([issue(bob.id), issue(lou.id), issue(dora.id), issue(mallory.id)]);

    /** Jonction d'un poste neuf sous le jeton d'un compte ; sélection du compte pour les appels. */
    const joinPoste = async (name: string, accountId: string, token: string) => {
      const x = app(name);
      const dir = join(root, 'espaces', name);
      const joined = await x.call('sync.join', { url, profile: 'poste', token, directory: dir });
      await x.call('access.selectAccount', { accountId });
      return { x, dir, joined: joined as { node: string; seq: number } };
    };

    // (1) Jonction de B (lecteur d'Alpha) : état initial **réduit**, demandé par `?reduced=1` (requête réelle).
    const b = await joinPoste('B', bob.id, tokBob);
    const dbB = b.x.requireSession().db;
    expect(seen).toContain('GET /v1/snapshot?reduced=1');
    expect(await b.x.call('sync.node')).toMatchObject({ state: 'registered', tokenAccountId: bob.id });
    expect(servedScope(b.x)).toEqual({ accountId: bob.id, projects: [alpha], reduced: true });
    expect(dbB.all<{ id: string }>('SELECT id FROM projects ORDER BY id').map((r) => r.id)).toEqual([alpha]);
    expect(dbB.all<{ id: string }>('SELECT id FROM items ORDER BY id').map((r) => r.id)).toEqual([itemA]);
    // Lien remis avec l'extrémité de remplacement de sa cible hors portée (lot L5-2, posée à la réduction).
    expect(dbB.all<{ id: string }>('SELECT id FROM links').map((r) => r.id)).toEqual([link.id]);
    const endB = dbB.get<{ link_id: string; item_id: string; project_id: string; title: string | null; deleted: number }>('SELECT * FROM link_ends')!;
    expect(endB).toMatchObject({ link_id: link.id, item_id: itemB, project_id: beta, title: 'Objet Beta', deleted: 0 });
    expect(dbB.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE project_id = ?', beta)!.n).toBe(0);
    expect(dbB.get<{ n: number }>('SELECT COUNT(*) AS n FROM events WHERE project_id = ?', beta)!.n).toBe(0);
    expect(dbB.all('PRAGMA foreign_key_check')).toEqual([]);

    // Jonctions de C (invitée : portée vide), D (rédactrice : Alpha), E (Mallory : rien).
    const c = await joinPoste('C', lou.id, tokLou);
    const d = await joinPoste('D', dora.id, tokDora);
    const e = await joinPoste('E', mallory.id, tokMallory);
    const dbC = c.x.requireSession().db;
    const dbD = d.x.requireSession().db;
    const dbE = e.x.requireSession().db;
    expect(servedScope(c.x)).toEqual({ accountId: lou.id, projects: [], reduced: true });
    expect(servedScope(d.x)).toEqual({ accountId: dora.id, projects: [alpha], reduced: true });
    expect(servedScope(e.x)).toEqual({ accountId: mallory.id, projects: [], reduced: true });
    expect(dbC.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects')!.n).toBe(0);
    expect(dbE.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects')!.n).toBe(0);

    /* ------------------------- (1) A planifie la réunion + pièce jointe, synchronise ------------------ */
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha, title: 'Copil de lancement', date: '2026-10-12' });
    const louP = await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
    const src = join(root, 'annexe.txt');
    writeFileSync(src, PIECE);
    const att = await a.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
    expect(att).toMatchObject({ meetingId: meeting.id, fileName: 'annexe.txt', size: PIECE_BYTES, sha256: SHA });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    // Le contenu est passé par la vraie route du point (PUT déposé avant l'envoi de l'opération).
    expect(seen).toContain(`PUT ${'/v1/contents/'}${SHA}?projectId=${encodeURIComponent(alpha)}`);
    expect(p.requireSession().db.get<{ project_id: string; sha256: string }>('SELECT project_id, sha256 FROM meeting_attachments WHERE id = ?', att.id)).toMatchObject({ project_id: alpha, sha256: SHA });

    /* ------------------------- (2) B reçoit la réunion et les octets ---------------------------------- */
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(dbB.get<{ project_id: string; sha256: string; relative_path: string }>('SELECT * FROM meeting_attachments WHERE id = ?', att.id)).toMatchObject({ project_id: alpha, sha256: SHA });
    expect(dbB.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_details WHERE meeting_id = ?', meeting.id)).toBeTruthy();
    // Octets reçus par le vrai GET `/v1/contents` (relevé au serveur) puis fichier matérialisé.
    expect(seen).toContain(`GET ${'/v1/contents/'}${SHA}?projectId=${encodeURIComponent(alpha)}`);
    const fileB = join(b.dir, ...dbB.get<{ relative_path: string }>('SELECT relative_path FROM meeting_attachments WHERE id = ?', att.id)!.relative_path.split('/'));
    expect(readFileSync(fileB, 'utf8')).toBe(PIECE);
    const detailB = await b.x.call('meetings.get', { meetingId: meeting.id });
    expect(detailB.attachments).toHaveLength(1);
    expect(detailB.attachments[0]).toMatchObject({ id: att.id, sha256: SHA, fileName: 'annexe.txt' });
    const bobAuth = { accountId: bob.id, accountName: 'Bob', active: true };
    expect((await authority!.content(bobAuth, 'GET', SHA, alpha, null)).status).toBe(200);

    /* ------------------------- (3) C : copie invitée, jamais le projet -------------------------------- */
    const syncedC = await c.x.call('sync.syncNow');
    expect(syncedC).toMatchObject({ ok: true, received: 0 }); // aucune opération du projet ne lui est servie
    expect(copyRows(c.x).map((x) => x.id)).toEqual([meeting.id]);
    const docC = guestMeetingDocumentSchema.parse(JSON.parse(copyRows(c.x)[0]!.document));
    expect(docC).toMatchObject({ meetingId: meeting.id, projectId: alpha, projectName: 'Alpha', title: 'Copil de lancement' });
    // La pièce jointe est lisible dans le document invité (métadonnées) ET au point (octets).
    expect(docC.attachments).toEqual([{ id: att.id, fileName: 'annexe.txt', size: PIECE_BYTES, sha256: SHA }]);
    expect((await c.x.call('meetings.listInvited', {})).map((x) => x.meetingId)).toEqual([meeting.id]);
    expect((await c.x.call('meetings.getGuestCopy', { meetingId: meeting.id })).title).toBe('Copil de lancement');
    const louAuth = { accountId: lou.id, accountName: 'Lou', active: true };
    expect((await authority!.content(louAuth, 'GET', SHA, alpha, null)).status).toBe(200);
    // Preuve par la route HTTP réelle, sous le jeton de Lou.
    const resLou = await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(resLou.status).toBe(200);
    expect(await resLou.text()).toBe(PIECE);
    expect((await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { method: 'HEAD', headers: { authorization: `Bearer ${tokLou}` } })).status).toBe(200);
    // Jamais le projet : aucune ligne, lecture de la réunion refusée, écriture refusée (copie en lecture seule).
    expect(dbC.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects')!.n).toBe(0);
    expect(dbC.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')!.n).toBe(0);
    expect(dbC.get<{ n: number }>('SELECT COUNT(*) AS n FROM meeting_details')!.n).toBe(0);
    await rejects(c.x.call('meetings.get', { meetingId: meeting.id }), 'FORBIDDEN');
    await rejects(c.x.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Écriture refusée' }), 'FORBIDDEN');
    await rejects(c.x.call('items.list', { projectId: alpha }), 'FORBIDDEN');

    /* ------------------------- (4) Mallory : rien servi, existence non révélée ------------------------ */
    expect(await e.x.call('sync.syncNow')).toMatchObject({ ok: true, received: 0 });
    for (const t of ['projects', 'items', 'links', 'meeting_details', 'meeting_participants', 'meeting_attachments', 'meeting_minutes_drafts', 'meeting_minutes']) {
      expect(dbE.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBe(0);
    }
    expect(copyRows(e.x)).toEqual([]);
    expect((await e.x.call('meetings.listInvited', {})).length).toBe(0);
    const malloryAuth = { accountId: mallory.id, accountName: 'Mallory', active: true };
    expect(((await authority!.pull(malloryAuth, 0, { v2: true, node: e.joined.node })) as PullResponseV2).copies).toEqual([]);
    const resM = await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { headers: { authorization: `Bearer ${tokMallory}` } });
    expect(resM.status).toBe(404);
    expect(resM.headers.get(POS_ERROR_HEADER)).toBe('unknown_content');
    const bodyM = await resM.text();
    expect(bodyM).not.toContain(alpha); // jamais d'identifiant ni de nom de projet (existence non révélée)
    expect(bodyM).not.toContain('Alpha');
    expect((await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { method: 'HEAD', headers: { authorization: `Bearer ${tokMallory}` } })).status).toBe(404);
    expect((await authority!.content(malloryAuth, 'GET', 'f'.repeat(64), alpha, null)).status).toBe(404);

    /* ------------------------- (5) Compte rendu : publication, fusion, conflit lisible ----------------- */
    const draft = await a.call('meetings.generateMinutes', { meetingId: meeting.id });
    expect(draft.sections.map((s: { key: string; body: string }) => s.key)).toEqual(expect.arrayContaining(['faits', 'en_attente']));
    const r2 = await a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Faits constatés par A' }] });
    expect(r2.rev).toBe(draft.rev + 1);
    const v1 = await a.call('meetings.publishMinutes', { meetingId: meeting.id });
    expect(v1.version).toBe(1);
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    // Le lecteur reçoit la version publiée ; l'invitée la voit dans sa copie remplacée.
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const detailB2 = await b.x.call('meetings.get', { meetingId: meeting.id });
    expect(detailB2.minutesVersions).toHaveLength(1);
    expect(detailB2.minutesVersions[0]).toMatchObject({ version: 1 });
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const docC2 = await c.x.call('meetings.getGuestCopy', { meetingId: meeting.id });
    expect(docC2.minutesVersions.map((v) => v.version)).toEqual([1]);
    expect((await c.x.call('meetings.listInvited', {}))[0]).toMatchObject({ minutesVersion: 1 });
    expect(await d.x.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(dbD.get<{ rev: number }>('SELECT rev FROM meeting_minutes_drafts WHERE meeting_id = ?', meeting.id)!.rev).toBe(r2.rev);

    // Fusion : Dora écrit « en_attente » sur la révision générée (obsolète : le brouillon est à rev r2) —
    // fusion à trois points au poste, opération transportant le texte retenu posée partout à l'identique.
    const merged = await d.x.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: 'en_attente', body: 'Attente notée par D' }] });
    expect(merged.rev).toBe(r2.rev + 1);
    expect(merged.sections.find((s: { key: string; body: string }) => s.key === 'faits')!.body).toBe('Faits constatés par A');
    expect(merged.sections.find((s: { key: string; body: string }) => s.key === 'en_attente')!.body).toBe('Attente notée par D');
    expect(await d.x.call('sync.syncNow')).toMatchObject({ ok: true, refused: 0 });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });
    const draftA = await a.call('meetings.get', { meetingId: meeting.id });
    expect(draftA.minutesDraft!.rev).toBe(merged.rev);
    expect(draftA.minutesDraft!.sections.find((s: { key: string; body: string }) => s.key === 'en_attente')!.body).toBe('Attente notée par D');
    // Rejeu déterministe : la ligne du brouillon est à l'octet identique chez le lecteur et au point.
    expect(rowsOf(b.x, 'meeting_minutes_drafts')).toEqual(rowsOf(p, 'meeting_minutes_drafts'));

    // Conflit : A écrit « faits » sur la révision fusionnée et pousse ; D écrit la même section sur cette même
    // révision en concurrence — son opération est refusée au point et l'opération d'A échoue au rejeu chez D :
    // `CONFLICT` lisible des deux côtés, rien d'écrasé ni de fusionné au point.
    const r4 = await a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: merged.rev, sections: [{ key: 'faits', body: 'Faits A2 (correction)' }] });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(p.requireSession().db.get<{ rev: number; sections: string }>('SELECT rev, sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meeting.id)!.rev).toBe(r4.rev);
    const dLocal = await d.x.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: merged.rev, sections: [{ key: 'faits', body: 'Faits D (en concurrence)' }] });
    expect(dLocal.rev).toBe(r4.rev); // posée localement, en conflit avec celle du point
    const syncD = await d.x.call('sync.syncNow');
    expect(syncD).toMatchObject({ refused: 1, receivedFailed: 1 });
    const journalD = await d.x.call('sync.journal');
    const refused = journalD.entries.find((x) => x.state === 'refused')!;
    expect(refused.method).toBe('meetings.saveMinutesDraft');
    expect(refused.error!.code).toBe('CONFLICT');
    // CH-80 / constat B-17 : `received.failed` est filtré sur le compte choisi — l'opération échouée
    // rédigée par le compte d'A appartient à un **autre** compte et n'est plus montrée sur le poste D
    // (avant : visible par tout compte choisi).
    expect(journalD.received.failed.find((x) => x.method === 'meetings.saveMinutesDraft')).toBeUndefined();
    // Lisible : le conflit est un résultat, pas un silence — D garde « Faits D » (rien d'écrasé localement) ;
    // B tire l'opération d'A et converge sur « Faits A2 », comme le point (rejeu déterministe à l'octet).
    expect(dbD.get<{ sections: string }>('SELECT sections FROM meeting_minutes_drafts WHERE meeting_id = ?', meeting.id)!.sections).toContain('Faits D');
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(rowsOf(b.x, 'meeting_minutes_drafts')).toEqual(rowsOf(p, 'meeting_minutes_drafts'));
    expect(JSON.stringify(rowsOf(p, 'meeting_minutes_drafts'))).toContain('Faits A2');

    /* ------------------------- (6) Retrait de l'invitée : copie retirée, contenu 404 ------------------ */
    await a.call('meetings.removeParticipant', { id: louP.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await c.x.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(c.x)).toEqual([]);
    expect((await c.x.call('meetings.listInvited', {})).length).toBe(0);
    await rejects(c.x.call('meetings.getGuestCopy', { meetingId: meeting.id }), 'NOT_FOUND');
    // Plus invitée : `404` sur le contenu — jamais `410` (le contenu reste référencé, l'existence masquée).
    const resLouGone = await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { headers: { authorization: `Bearer ${tokLou}` } });
    expect(resLouGone.status).toBe(404);
    expect(resLouGone.status).not.toBe(410);
    expect((await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { method: 'HEAD', headers: { authorization: `Bearer ${tokLou}` } })).status).toBe(404);
    expect((await authority!.content(louAuth, 'GET', SHA, alpha, null)).status).toBe(404);
    // Le lecteur reste servi, en HTTP comme à l'autorité.
    expect((await fetch(`${url}/v1/contents/${SHA}?projectId=${encodeURIComponent(alpha)}`, { headers: { authorization: `Bearer ${tokBob}` } })).status).toBe(200);
    expect((await authority!.content(bobAuth, 'GET', SHA, alpha, null)).status).toBe(200);

    /* ------------------------- (7) Portée réduite, extrémités au tirage, lecture seule ----------------- */
    // Opération hors portée (objet de Beta) + lien Alpha → cet objet : B ne reçoit que le lien, servi
    // avec l'extrémité de remplacement au tirage (`x-pos-caps: link-end`, mémoire `link_ends_served:<nœud>`).
    const itemB2 = (await a.call('items.create', { projectId: beta, typeKey: 'action', title: 'Objet Beta 2' })).id;
    const link2 = await a.call('links.create', { projectId: alpha, fromId: itemA, toId: itemB2, kind: 'depends_on' });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(await b.x.call('sync.syncNow')).toMatchObject({ ok: true, receivedFailed: 0 });
    expect(dbB.get('SELECT 1 AS x FROM items WHERE id = ?', itemB2)).toBeUndefined(); // hors portée : jamais remis
    expect(dbB.get<{ link_id: string; item_id: string; project_id: string; title: string | null }>('SELECT link_id, item_id, project_id, title FROM link_ends WHERE link_id = ?', link2.id)).toMatchObject({ link_id: link2.id, item_id: itemB2, project_id: beta, title: 'Objet Beta 2' });
    expect((await b.x.call('links.list', { projectId: alpha })).find((l: { id: string; toEnd?: unknown }) => l.id === link2.id)?.toEnd).toMatchObject({ itemId: itemB2, projectId: beta, title: 'Objet Beta 2' });
    // Copie en lecture seule (reçue, jamais éditable) : l'écriture est refusée sur le poste lecteur.
    await rejects(b.x.call('items.create', { projectId: alpha, typeKey: 'action', title: 'Tentative' }), 'FORBIDDEN');
    await rejects(b.x.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Tentative' }), 'FORBIDDEN');
    await rejects(b.x.call('items.list', { projectId: beta }), 'FORBIDDEN'); // projet hors portée masqué

    /* ------------------------- (8) Convergence finale : empreintes bornées ---------------------------- */
    const viewB: ScopeView = { accountId: bob.id, readableProjects: new Set([alpha]) };
    expect(differingTables(replicatedFingerprintsInScope(dbB, BACKEND_MODULES, viewB), replicatedFingerprintsInScope(p.requireSession().db, BACKEND_MODULES, viewB))).toEqual([]);
    // Le plein tableau diverge volontairement (Beta reste au point) — la concordance ne joue que sur la portée.
    expect(differingTables(replicatedFingerprints(dbB, BACKEND_MODULES), replicatedFingerprints(p.requireSession().db, BACKEND_MODULES)).length).toBeGreaterThan(0);
    const viewC: ScopeView = { accountId: lou.id, readableProjects: new Set() };
    expect(differingTables(replicatedFingerprintsInScope(dbC, BACKEND_MODULES, viewC), replicatedFingerprintsInScope(p.requireSession().db, BACKEND_MODULES, viewC))).toEqual([]);
    // Poste d'origine ↔ point : toutes les tables répliquées identiques hors horodatages d'écriture.
    const pdb = p.requireSession().db;
    const present = new Set(pdb.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
    for (const t of replicatedTablesOf(BACKEND_MODULES).filter((t) => present.has(t)).sort()) {
      expect(rowsSansClock(a, t), `table ${t}`).toEqual(rowsSansClock(p, t));
    }
    expect(dbB.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(dbC.all('PRAGMA foreign_key_check')).toEqual([]);
  });
});

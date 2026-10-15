/**
 * Lots L4.4 et L4.5 des réunions partagées (R-48 ; arbitrage REP-20261008-1945-K-L4-45), sur la chaîne
 * réelle « poste → point → poste » (deux applications, un `PointAuthority`, le serveur HTTP du point) :
 * - L4.4 : écritures `meetings.*` captées (réplication déclarée) et rejouées sous le compte auteur —
 *   identifiants imposés (`createdIds`), lignes `meeting_*` **identiques** entre le poste d'origine, le
 *   point et un second espace rejoué à la main ; copies de réunion servies au tirage v2 au compte invité
 *   qui **ne lit pas** le projet, mémoire de remise durable (`sync_state` du point), jamais deux fois la
 *   même copie inchangée, remplacée entière quand le document change ;
 * - retraits (`withdraw`) : participant délié (`withdrawnAccountId` à l'historique) ou retiré, et invité
 *   qui devient lecteur du projet ; invité déjà lecteur : jamais de copie (la réunion lui est distribuée) ;
 * - L4.5 : `meetings.listInvited` (bornes de date, ordre déterministe, limite) et `meetings.getGuestCopy`
 *   (`NOT_FOUND` sans copie) lisent `sync_copy_documents` — table propre au poste, lecture seule.
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { guestMeetingDocumentSchema } from '../../src/core/contracts/api/meetings';
import { PosError } from '../../src/core/contracts/errors';
import type { PullResponseV2 } from '../../src/core/sync';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
/** Horloge fixe de l'essai de rejeu : `session.now()` identique à l'origine et au rejeu → lignes comparables à l'octet. */
const AT = '2026-10-08T10:00:00.000Z';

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

/* ================================================================= Rejeu manuel (capture → rejeu à identiques) */

const contexts = new Map<string, ModuleContext>();

/** Modules réels dont on garde le contexte (port de rejeu du module `sync`), sans rien changer. */
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) =>
    m.createHandlers
      ? {
          ...m,
          createHandlers: (ctx: ModuleContext) => {
            contexts.set(m.id, ctx);
            return m.createHandlers!(ctx);
          },
        }
      : m,
  );
}

function fixedApp(name: string): BackendApp {
  contexts.clear();
  return env.makeApp({
    settingsDir: join(env.root, `reglages-${name}`),
    defaultWorkspacesDir: env.workspacesDir,
    defaultUserName: `Profil ${name}`,
    modules: withContexts(),
    clock: () => new Date(AT),
  });
}

function recorder(): { txs: CaptureTransaction[]; ends: CaptureCallEnd[]; hook: { onTransaction(t: CaptureTransaction): void; onCallEnd(e: CaptureCallEnd): void } } {
  const txs: CaptureTransaction[] = [];
  const ends: CaptureCallEnd[] = [];
  return { txs, ends, hook: { onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) } };
}

/** Toutes les lignes d'une table (relevé stable : `SELECT *` rend les colonnes dans l'ordre du schéma). */
const rowsOf = (app: BackendApp, table: string) => app.requireSession().db.all(`SELECT * FROM ${table}`);

/**
 * Lignes sans horodatage d'écriture : le point rejoue avec `at` du journal (horloge hybride du poste), qui
 * peut devancer d'un cran l'heure système employée par l'écriture d'origine (revue des heures, LK3) — la
 * comparaison poste/point porte donc sur le contenu, l'heure rejouée est vérifiée séparément.
 */
const rowsSansClock = (app: BackendApp, table: string) =>
  rowsOf(app, table).map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'created_at' && k !== 'updated_at')));

describe('rejeu des écritures de réunion (L4.4)', () => {
  it('ops meetings.* captées, rejouées sur un autre espace : mêmes identifiants imposés, lignes identiques', async () => {
    env = testEnv();
    const a = fixedApp('a');
    await a.call('workspace.create', { directory: join(env.workspacesDir, 'ws-a'), name: 'Équipe' });
    const r = recorder();
    contexts.get('sync')!.capture.setHook(r.hook);

    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });

    // Toute la surface d'écriture des réunions (création d'identifiants comprise : point d'ordre du jour,
    // participant, proposition → objet + lien, version de compte rendu).
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    const about = await a.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Recenser les besoins' });
    const p1 = await a.call('meetings.addAgendaPoint', { meetingId: meeting.id, itemId: about.id });
    const p2 = await a.call('meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Questions diverses' });
    const louP = await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
    const freeP = await a.call('meetings.addParticipant', { meetingId: meeting.id, name: 'Invitée extérieure' });
    await a.call('meetings.updateParticipant', { id: freeP.id, attendance: 'present', role: 'Experte' });
    await a.call('meetings.updateParticipant', { id: louP.id, accountId: null }); // déliaison (withdrawnAccountId)
    await a.call('meetings.updateParticipant', { id: louP.id, accountId: lou.id }); // reliée de nouveau
    await a.call('meetings.updateAgendaPoint', { id: p2.id, notes: 'À voir', uncertain: true });
    await a.call('meetings.moveAgendaPoint', { id: p2.id, direction: 'up' });
    await a.call('meetings.updateNotes', { meetingId: meeting.id, generalNotes: 'Séance cordiale.' });
    const propOk = await a.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'decision', title: 'Arbitrer la note', fields: { decideur: 'Camille' } });
    const accepted = await a.call('meetings.acceptProposal', { id: propOk.proposal.id });
    const propKo = await a.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action écartée' });
    await a.call('meetings.rejectProposal', { id: propKo.proposal.id, reason: 'Hors sujet.' });
    const draft = await a.call('meetings.generateMinutes', { meetingId: meeting.id });
    await a.call('meetings.saveMinutesDraft', { meetingId: meeting.id, rev: draft.rev, sections: [{ key: 'faits', body: 'Note reprise, A-1 citée.' }] });
    await a.call('meetings.publishMinutes', { meetingId: meeting.id });
    await a.call('meetings.removeParticipant', { id: freeP.id });
    await a.call('meetings.removeAgendaPoint', { id: p1.id });

    // Toutes les opérations de réunion sont capturables (module déclaré ; aucun paramètre de chemin) ;
    // `access.enableTeam` reste jamais capté (fait avant l'inscription, déclaré `uncaptured`).
    const meetingOps = r.ends.filter((e) => e.method.startsWith('meetings.'));
    expect(meetingOps.length).toBeGreaterThanOrEqual(15);
    expect(meetingOps.every((e) => e.uncaptured === null && e.ok)).toBe(true);
    expect(r.ends.find((e) => e.method === 'access.enableTeam')).toMatchObject({ uncaptured: 'declared' });

    // Rejeu sur un espace vierge, sous le compte auteur, à la même heure — les opérations capturables
    // (projet, compte invité, écritures de réunion) ; le compte auteur n'existe pas au cible (enableTeam
    // n'est pas rejoué) : le mode individuel permet tout, l'auteur des écritures reste « Camille ».
    const ops = r.ends
      .filter((e) => e.uncaptured === null)
      .map((e) => ({ id: e.operationId, method: e.method, params: e.params, createdIds: e.createdIds, accountId: camille.id, accountName: camille.name, at: AT }));
    const b = fixedApp('b');
    await b.call('workspace.create', { directory: join(env.workspacesDir, 'ws-b'), name: 'Équipe' });
    const rb = recorder();
    const syncB = contexts.get('sync')!;
    syncB.capture.setHook(rb.hook);
    for (const op of ops) expect(await syncB.capture.replay(op), op.method).toMatchObject({ ok: true });
    expect(rb.ends.every((e) => e.replayed && e.uncaptured === null)).toBe(true);

    // Identifiants imposés consommés dans le même ordre (ici : l'objet produit puis le lien `decided_in`).
    const acceptEnd = r.ends.find((e) => e.method === 'meetings.acceptProposal')!;
    const acceptTx = rb.txs.find((t) => t.method === 'meetings.acceptProposal')!;
    expect(acceptEnd.createdIds).toContain(accepted.item.id);
    expect(acceptTx.createdIds).toEqual(acceptEnd.createdIds);

    // Lignes identiques à l'origine : les sept tables du module, les objets, les liens et les propositions.
    for (const t of ['meeting_details', 'meeting_agenda', 'meeting_participants', 'meeting_attachments', 'meeting_proposals', 'meeting_minutes_drafts', 'meeting_minutes', 'items', 'links', 'proposals']) {
      expect(rowsOf(b, t), t).toEqual(rowsOf(a, t));
    }
    // Historique des objets touchés : mêmes événements, même heure d'opération, mêmes auteurs
    // (les identifiants des événements, propres à chaque poste, sont exclus de la comparaison).
    const eventsOf = (x: BackendApp, ids: readonly string[]) =>
      ids.flatMap((id) => x.requireSession().db.all(`SELECT action, entity_kind, entity_id, project_id, actor_id, actor_name, at, data FROM events WHERE entity_id = ? ORDER BY seq`, id));
    const touched = [meeting.id, about.id, accepted.item.id, propOk.proposal.id, propKo.proposal.id];
    expect(eventsOf(b, touched)).toEqual(eventsOf(a, touched));
    expect(eventsOf(a, [meeting.id]).length).toBeGreaterThan(5);
    expect((await b.call('items.get', { id: accepted.item.id })).title).toBe(accepted.item.title);
  });
});

/* ================================================================= Chaîne réelle : poste A → point → poste B */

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

const copyRows = (x: BackendApp) =>
  x.requireSession().db.all<{ id: string; seq: number; document: string; received_at: string }>(`SELECT id, seq, document, received_at FROM sync_copy_documents WHERE kind = 'meeting' ORDER BY id`);

describe('copies de réunion servies par le point (L4.4) et lues au poste invité (L4.5)', () => {
  it('invité non lecteur : copie remise puis remplacée, retirée au retrait d’invitation, jamais remise au lecteur ; lecture des copies reçues', async () => {
    env = testEnv();
    const root = env.root;
    // Poste A : espace d'équipe ; Camille administratrice, Lou invitée sans aucun droit, Bob lecteur d'Alpha.
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    const lecture = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: bob.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });

    // Point : état initial = archive de l'espace de A.
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    const pointDir = join(root, 'point');
    await openPointWorkspace(p, pointDir, archive);
    const authority = new PointAuthority(p, pointDir);
    const url = `http://127.0.0.1:${await listen(authority)}`;

    // A : jeton de Camille, inscription ; jeton de Lou émis pour le poste B.
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const tokLou = await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });

    // B rejoint par l'état du point (portée de Lou : vide — aucune réunion ni projet dans sa copie).
    const b = app('Lou-poste');
    const joined = await b.call('sync.join', { url, profile: 'poste', token: tokLou.token, directory: join(root, 'espaces', 'B') });
    const nodeB = joined.node;
    await b.call('access.selectAccount', { accountId: lou.id });
    const louAuthority = { accountId: lou.id, accountName: 'Lou', active: true };

    // Réunions planifiées sur A : deux dates ; Lou invitée aux deux, Bob invité à la première (lecteur d'Alpha).
    const { meeting: m1 } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil d’octobre', date: '2026-10-10' });
    const { meeting: m2 } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil de novembre', date: '2026-11-05' });
    const louP1 = await a.call('meetings.addParticipant', { meetingId: m1.id, accountId: lou.id, attendance: 'present' });
    await a.call('meetings.addParticipant', { meetingId: m1.id, accountId: bob.id });
    await a.call('meetings.addParticipant', { meetingId: m1.id, name: 'Invitée extérieure' });
    const louP2 = await a.call('meetings.addParticipant', { meetingId: m2.id, accountId: lou.id });
    await a.call('meetings.updateNotes', { meetingId: m1.id, generalNotes: 'Première séance.' });

    // A synchronise : le point rejoue sous le compte auteur — lignes meeting_* du point identiques à celles de A
    // (hors heures d'écriture, liées à l'horloge hybride de l'opération).
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    for (const t of ['meeting_details', 'meeting_agenda', 'meeting_participants', 'meeting_minutes_drafts']) {
      expect(rowsSansClock(p, t), t).toEqual(rowsSansClock(a, t));
    }

    // B synchronise : aucune opération ne lui est servie (Alpha hors de sa portée) mais les deux copies arrivent.
    const syncedB = await b.call('sync.syncNow');
    expect(syncedB).toMatchObject({ ok: true, received: 0 });
    const received = copyRows(b);
    expect(received.map((x) => x.id)).toEqual([m1.id, m2.id].sort());
    // Le document servi est le document invité validé par le contrat (point → poste, forme du protocole 2).
    const doc1 = guestMeetingDocumentSchema.parse(JSON.parse(received.find((x) => x.id === m1.id)!.document));
    expect(doc1).toMatchObject({ meetingId: m1.id, projectId: alpha.id, projectName: 'Alpha', title: 'Copil d’octobre', date: '2026-10-10', generalNotes: 'Première séance.' });
    expect(doc1.participants.map((x) => [x.name, x.member])).toEqual([
      ['Lou', true],
      ['Bob', true],
      ['Invitée extérieure', false],
    ]);

    // Mémoire de remise durable au point (état propre au serveur de synchronisation, `sync_state`).
    const memory = p.requireSession().db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, `meeting_copies:${nodeB}`)!;
    expect(Object.keys(JSON.parse(memory.value).meetings).sort()).toEqual([m1.id, m2.id].sort());

    // L4.5 : « Réunions où je suis invité » — résumés ordonnés par date, bornes et limite.
    const invited = await b.call('meetings.listInvited', {});
    expect(invited.map((x) => [x.meetingId, x.title])).toEqual([
      [m1.id, 'Copil d’octobre'],
      [m2.id, 'Copil de novembre'],
    ]);
    expect(invited[0]).toMatchObject({ projectId: alpha.id, projectName: 'Alpha', date: '2026-10-10', meetingTypeLabel: 'Réunion', minutesVersion: null });
    expect((await b.call('meetings.listInvited', { from: '2026-11-01' })).map((x) => x.meetingId)).toEqual([m2.id]);
    expect((await b.call('meetings.listInvited', { to: '2026-10-31' })).map((x) => x.meetingId)).toEqual([m1.id]);
    expect((await b.call('meetings.listInvited', { from: '2026-11-01', to: '2026-11-30' })).map((x) => x.meetingId)).toEqual([m2.id]);
    expect((await b.call('meetings.listInvited', { limit: 1 })).map((x) => x.meetingId)).toEqual([m1.id]);

    // Copie individuelle : le document reçu tel quel ; réunion inconnue : NOT_FOUND.
    const copy = await b.call('meetings.getGuestCopy', { meetingId: m1.id });
    expect(copy).toEqual(doc1);
    await rejects(b.call('meetings.getGuestCopy', { meetingId: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');

    // Attribution au compte (revue CTRL nº9, M109-1) : les copies sont remises au compte titulaire du jeton du
    // nœud (Lou) ; le poste qui choisit un autre compte ne les lui présente pas.
    await b.call('access.selectAccount', { accountId: bob.id });
    expect(await b.call('meetings.listInvited', {})).toEqual([]);
    await rejects(b.call('meetings.getGuestCopy', { meetingId: m1.id }), 'NOT_FOUND');
    await b.call('access.selectAccount', { accountId: lou.id });
    expect((await b.call('meetings.listInvited', {})).map((x) => x.meetingId)).toEqual([m1.id, m2.id].sort());
    // M109-1b : plus aucun compte choisi sur ce poste (auteur = profil du poste, comme juste après `sync.join`)
    // — les copies du titulaire restent listées ; elles ne sont masquées que pour un autre compte de l'espace.
    b.requireSession().db.run('DELETE FROM access_local_choices');
    expect((await b.call('meetings.listInvited', {})).map((x) => x.meetingId)).toEqual([m1.id, m2.id].sort());
    await b.call('access.selectAccount', { accountId: lou.id });

    // Revue du 2026-10-14 zone 2 m4 : une copie stockée illisible (document altéré, ou clé discordante) est signalée
    // dans la liste sans masquer les autres ; l'ouvrir rend INTERNAL avec le motif, les copies saines s'ouvrent.
    const bdb = b.requireSession().db;
    const corrompue = '01990000-0000-7000-8000-0000000000aa';
    bdb.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('meeting', ?, 1, '{ altéré', 't')`, corrompue);
    const discordante = '01990000-0000-7000-8000-0000000000ab';
    bdb.run(`INSERT INTO sync_copy_documents (kind, id, seq, document, received_at) VALUES ('meeting', ?, 1, ?, 't')`, discordante, JSON.stringify(doc1));
    const avecIllisibles = await b.call('meetings.listInvited', {});
    expect(avecIllisibles.filter((x) => !x.unreadable).map((x) => x.meetingId)).toEqual([m1.id, m2.id]);
    expect(avecIllisibles.filter((x) => x.unreadable).map((x) => [x.meetingId, x.title]).sort()).toEqual([
      [corrompue, 'Copie de réunion illisible sur ce poste'],
      [discordante, 'Copie de réunion illisible sur ce poste'],
    ]);
    await rejects(b.call('meetings.getGuestCopy', { meetingId: corrompue }), 'INTERNAL');
    await rejects(b.call('meetings.getGuestCopy', { meetingId: discordante }), 'INTERNAL');
    expect(await b.call('meetings.getGuestCopy', { meetingId: m1.id })).toEqual(doc1);
    bdb.run(`DELETE FROM sync_copy_documents WHERE id IN (?, ?)`, corrompue, discordante);

    // La copie ne rend ni la réunion ni le projet accessibles au poste invité : lecture seule par construction.
    await rejects(b.call('meetings.get', { meetingId: m1.id }), 'FORBIDDEN');
    await rejects(b.call('meetings.updateNotes', { meetingId: m1.id, generalNotes: 'Écriture refusée' }), 'FORBIDDEN');
    await rejects(b.call('items.list', { projectId: alpha.id }), 'FORBIDDEN');

    // Tirage répété : la mémoire du point fait foi — le même document n'est jamais remis deux fois.
    const again = (await authority.pull(louAuthority, 0, { v2: true, node: nodeB })) as PullResponseV2;
    expect(again.copies).toEqual([]);
    const before = copyRows(b).map((x) => [x.id, x.received_at]);
    expect(await b.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(copyRows(b).map((x) => [x.id, x.received_at])).toEqual(before);

    // Le document change : la copie est remplacée entière à la prochaine remise.
    await a.call('meetings.updateNotes', { meetingId: m1.id, generalNotes: 'Séance cordiale.' });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    const replaced = copyRows(b).find((x) => x.id === m1.id)!;
    expect(replaced.received_at).not.toBe(before.find(([id]) => id === m1.id)![1]);
    expect((await b.call('meetings.getGuestCopy', { meetingId: m1.id })).generalNotes).toBe('Séance cordiale.');
    expect(copyRows(b)).toHaveLength(2);

    // Invité qui lit déjà le projet : aucune copie — la réunion lui est distribuée comme objet du projet.
    // (Bob, invité à m1 et lecteur d'Alpha : tirage direct du point pour son propre nœud.)
    const bobAuthority = { accountId: bob.id, accountName: 'Bob', active: true };
    const nodeBob = (await authority.register(bobAuthority, {})).node;
    const pullBob = (await authority.pull(bobAuthority, 0, { v2: true, node: nodeBob })) as PullResponseV2;
    expect(pullBob.copies.filter((c) => c.kind === 'meeting')).toEqual([]);
    expect(pullBob.ops.length).toBeGreaterThan(0); // les opérations du projet, elles, lui sont servies

    // Déliaison (withdrawnAccountId à l'historique) : la copie servie est retirée au prochain tirage.
    await a.call('meetings.updateParticipant', { id: louP1.id, accountId: null });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    expect(copyRows(b).map((x) => x.id)).toEqual([m2.id]);
    await rejects(b.call('meetings.getGuestCopy', { meetingId: m1.id }), 'NOT_FOUND');
    expect((await b.call('meetings.listInvited', {})).map((x) => x.meetingId)).toEqual([m2.id]);
    // Le retrait n'est pas répété : tirage suivant, ni copie ni retrait pour cette réunion.
    expect(((await authority.pull(louAuthority, 0, { v2: true, node: nodeB })) as PullResponseV2).copies).toEqual([]);

    // Retrait du participant : même retrait ; la ré-invitation remet la copie.
    await a.call('meetings.updateParticipant', { id: louP1.id, accountId: lou.id });
    await a.call('meetings.removeParticipant', { id: louP2.id });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    expect(copyRows(b).map((x) => x.id)).toEqual([m1.id]);
    expect((await b.call('meetings.getGuestCopy', { meetingId: m1.id })).participants.map((x) => x.name)).toEqual(['Lou', 'Bob', 'Invitée extérieure']);

    // Transition invitée → lectrice : Lou reçoit la lecture d'Alpha — le point retire la copie servie
    // (retrait appliqué par le tirage du poste) et la réunion est ensuite distribuée comme objet du projet.
    expect(((await authority.pull(louAuthority, 0, { v2: true, node: nodeB })) as PullResponseV2).copies).toEqual([]);
    await a.call('access.assign', { accountId: lou.id, roleId: lecture.id, scope: { kind: 'project', projectId: alpha.id } });
    await a.call('sync.syncNow');
    const resync = await b.call('sync.syncNow');
    expect(resync).toMatchObject({ ok: true, realigned: true });
    expect(copyRows(b)).toEqual([]);
    expect(await b.call('meetings.listInvited', {})).toEqual([]);
    // Le projet est maintenant distribué : la réunion est lue comme objet du projet (plus de copie).
    expect((await b.call('meetings.list', { projectId: alpha.id })).map((x) => x.item.id).sort()).toEqual([m1.id, m2.id].sort());
    expect((await b.call('meetings.get', { meetingId: m1.id })).meeting.id).toBe(m1.id);

    // Détachement du nœud au point (sortie du poste) : la mémoire de remise de son nœud est effacée.
    await authority.leave(louAuthority, { node: nodeB });
    expect(p.requireSession().db.get(`SELECT 1 AS x FROM sync_state WHERE key = ?`, `meeting_copies:${nodeB}`)).toBeUndefined();
  });
});

describe('éléments produits remis à un invité (décision 10A du 2026-10-15, revue zone 2 m9)', () => {
  it('invité qui lit une partie du projet sous une règle : seuls les éléments que sa règle laisse lire, compte rendu retenu ; invité sans droit : tous (Q-14)', async () => {
    env = testEnv();
    const root = env.root;
    const a = app('Camille');
    await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await a.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const bob = await a.call('access.createAccount', { name: 'Bob' });
    // Bob lit les seules actions d'Alpha (portée « partielle ») ; Lou n'a aucun droit (invitée seulement).
    const actions = await a.call('access.createRole', {
      name: 'Actions d’Alpha',
      permissions: [
        { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
        { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } },
      ],
    });
    await a.call('access.assign', { accountId: bob.id, roleId: actions.id, scope: { kind: 'workspace' } });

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

    // Réunion d'Alpha : Lou et Bob invités ; elle produit une décision et une action (propositions acceptées).
    const { meeting } = await a.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: lou.id });
    await a.call('meetings.addParticipant', { meetingId: meeting.id, accountId: bob.id });
    const decision = await a.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'decision', title: 'Décision confidentielle', fields: { decideur: 'Camille' } });
    await a.call('meetings.acceptProposal', { id: decision.proposal.id });
    const action = await a.call('meetings.createProposal', { meetingId: meeting.id, targetTypeKey: 'action', title: 'Action partagée' });
    await a.call('meetings.acceptProposal', { id: action.proposal.id });
    // Compte rendu généré puis publié : sa section « validées » nomme la décision (revue indépendante du 2026-10-15).
    const draft = await a.call('meetings.generateMinutes', { meetingId: meeting.id });
    expect(JSON.stringify(draft)).toContain('Décision confidentielle');
    await a.call('meetings.publishMinutes', { meetingId: meeting.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });

    const guestCopy = async (acc: { id: string; name: string }) => {
      const who = { accountId: acc.id, accountName: acc.name, active: true };
      const node = (await authority.register(who, {})).node;
      const res = (await authority.pull(who, 0, { v2: true, node, caps: [] })) as PullResponseV2;
      const copy = res.copies.find((c) => c.kind === 'meeting' && c.id === meeting.id) as { document: unknown } | undefined;
      expect(copy, `copie de réunion remise à ${acc.name}`).toBeDefined();
      return guestMeetingDocumentSchema.parse(copy!.document);
    };
    // Bob : sa règle ne laisse lire que les actions — la décision ne lui est remise ni comme élément produit ni par
    // le compte rendu (brouillon et versions retenus : ils la nomment).
    const forBob = await guestCopy(bob);
    expect(forBob.produced.map((x) => x.title).sort()).toEqual(['Action partagée']);
    expect(forBob.minutesDraft).toBeNull();
    expect(forBob.minutesVersions).toEqual([]);
    expect(JSON.stringify(forBob)).not.toContain('Décision confidentielle');
    // Lou : aucun droit, aucune règle à appliquer — décisions, actions et compte rendu de la réunion (Q-14, Q-21 (b)).
    const forLou = await guestCopy(lou);
    expect(forLou.produced.map((x) => x.title).sort()).toEqual(['Action partagée', 'Décision confidentielle']);
    expect(forLou.minutesDraft).not.toBeNull();
    expect(forLou.minutesVersions).toHaveLength(1);
    expect(JSON.stringify(forLou.minutesVersions)).toContain('Décision confidentielle');

    // Contre-revue du 2026-10-15 : l'élément masqué sort de `produced` (lien `produced_by` supprimé, puis élément
    // supprimé) — le compte rendu publié, figé, le nomme toujours : il reste retenu pour Bob.
    const decisionItem = (await a.call('items.list', { projectId: alpha.id })).find((i) => i.title === 'Décision confidentielle')!;
    for (const link of await a.call('links.list', { projectId: alpha.id, itemId: decisionItem.id, kind: 'produced_by' })) await a.call('links.delete', { id: link.id });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    const unlinked = await guestCopy(bob);
    expect(unlinked.produced.map((x) => x.title)).toEqual(['Action partagée']);
    expect(unlinked.minutesDraft).toBeNull();
    expect(unlinked.minutesVersions).toEqual([]);
    expect(JSON.stringify(unlinked)).not.toContain('Décision confidentielle');
    await a.call('items.delete', { id: decisionItem.id, rev: decisionItem.rev });
    expect(await a.call('sync.syncNow')).toMatchObject({ ok: true });
    expect(JSON.stringify(await guestCopy(bob))).not.toContain('Décision confidentielle');
    // Lou (sans droit) garde le compte rendu publié.
    expect((await guestCopy(lou)).minutesVersions).toHaveLength(1);
  });
});

/**
 * Relance LK3 de K (revue `2026-09-29-levee-relance-mission3-K.md`, LIV-20260929-1615-K) : données propres au poste
 * retirées de l'état initial du point et après `sync.join` (K-12, LK3-7), réception bornée en octets (LK3-1), horloge
 * en avance (LK3-2), concordance fondée sur les écritures répliquées (LK3-3, LK3-4), erreur interne du rejeu (LK3-8),
 * tests manquants (LK3-5 : L8, L11, L20, K9).
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { SYNC_LIMITS, transportMessage } from '../../src/backend/modules/sync/service';
import { preparationDirOf } from '../../src/backend/modules/sync/station';
import { openPointWorkspace, PointAuthority, type AuthorityAccount } from '../../src/backend/sync-server/authority';
import { TransportError } from '../../src/core/providers/transport';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { newId } from '../../src/core/domain/ids';
import { formatHlc } from '../../src/core/sync';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-SIMULEE-QXZW-0031';
let root: string;
let env: TestEnv;
const servers: Server[] = [];
let assistant: SimulatedAssistantServer;
beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => assistant.close());
/**
 * Recette Windows RW-K-2 : un fichier resté ouvert sous le dossier d'essai empêche son retrait sous Windows (`EPERM`).
 * Sous Linux, les descripteurs du processus encore ouverts sous ce dossier après le nettoyage sont relevés
 * (`/proc/self/fd`) : il ne doit en rester aucun.
 */
function openUnder(dir: string): string[] {
  if (process.platform !== 'linux' || !existsSync('/proc/self/fd')) return [];
  return readdirSync('/proc/self/fd')
    .map((fd) => {
      try {
        return readlinkSync(`/proc/self/fd/${fd}`);
      } catch {
        return '';
      }
    })
    .filter((target) => target.startsWith(`${dir}/`));
}

afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  // Essai sans dossier propre (aucun `setup`) : le dossier du précédent est déjà retiré, rien à relever.
  const resolved = existsSync(env.root) ? realpathSync(env.root) : null;
  env.cleanup();
  // Dossier résolu (revue MC56-K-3) : les cibles de `/proc/self/fd` sont des chemins réels, même si `TMPDIR` passe par
  // un lien.
  if (resolved) expect(openUnder(resolved), 'fichiers restés ouverts sous le dossier d’essai (retrait refusé sous Windows)').toEqual([]);
});

/**
 * Modules de l'essai : enregistrements déclarés propres au poste comme le prévoit la réponse K-12 (option (a)) ; la
 * déclaration réelle appartient à M. Tables propres au poste : toutes celles du module ; audio : `files/recordings`.
 */
const RECORDING_TABLES = ['recording_settings', 'recording_consents', 'recordings', 'recording_transcripts', 'recording_extractions', 'recording_retention_runs', 'recording_captures'];
const MODULES: BackendModule[] = BACKEND_MODULES.map((m) =>
  m.id === 'recordings' ? { ...m, replication: { stationTables: RECORDING_TABLES, stationFileDirs: ['recordings'], uncapturedMethods: ['recordings.*'] } } : m,
);

let clockOffset = 0;
function app(name: string, opts: { modules?: BackendModule[]; clock?: boolean } = {}): BackendApp {
  // Revue MC12-K-7 : application créée par `env.makeApp` (recette Windows).
  return env.makeApp({
    settingsDir: join(root, `reglages-${name}`),
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    ...(opts.modules ? { modules: opts.modules } : {}),
    ...(opts.clock ? { clock: () => new Date(Date.now() + clockOffset) } : {}),
  });
}

async function listen(authority: PointAuthority): Promise<string> {
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  // Connexions gardées plus longtemps que la réutilisation par le poste (tests sous charge, revue LK4-5).
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

interface Setup {
  a: BackendApp;
  b: BackendApp;
  p: BackendApp;
  url: string;
  alphaId: string;
  camilleId: string;
  louId: string;
  louToken: string;
  authority: PointAuthority;
  dirA: string;
}

/** A (Camille) crée l'espace d'équipe ; archive ; point ; A inscrit ; B rejoint sous Lou (lecture et écriture). */
async function setup(opts: { beforeArchive?: (a: BackendApp, alphaId: string) => Promise<void>; pullTargetBytes?: number; modules?: BackendModule[]; clockB?: boolean; withB?: boolean; registerA?: boolean } = {}): Promise<Setup> {
  env = testEnv();
    root = env.root;
  const modules = opts.modules;
  const a = app('Camille', modules ? { modules } : {});
  const dirA = join(root, 'espaces', 'A');
  await a.call('workspace.create', { directory: dirA, name: 'Équipe' });
  const alphaId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  if (opts.beforeArchive) await opts.beforeArchive(a, alphaId);
  const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', {
    name: 'Lecture et écriture',
    permissions: [
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
    ],
  });
  await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alphaId } });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', modules ? { modules } : {});
  await openPointWorkspace(p, join(root, 'point'), archive);
  const authority = new PointAuthority(p, join(root, 'point'), opts.pullTargetBytes);
  const url = await listen(authority);
  await a.call('sync.configure', { url, profile: 'poste' });
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token });
  if (opts.registerA !== false) await a.call('sync.register');
  const louToken = (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token;
  const b = app('Poste-de-Lou', { ...(modules ? { modules } : {}), clock: !!opts.clockB });
  if (opts.withB !== false) {
    await b.call('sync.join', { url, profile: 'poste', token: louToken, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });
  }
  return { a, b, p, url, alphaId, camilleId, louId: lou.id, louToken, authority, dirA };
}

const count = (x: BackendApp, table: string) => x.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)!.n;

describe('données propres au poste (K-12, EC-52, LK3-7)', () => {
  it('archive avec audio et transcription : rien au point, rien sur le poste qui rejoint ; le poste d’origine garde tout', async () => {
    let recordingId = '';
    const s = await setup({
      modules: MODULES,
      beforeArchive: async (a, projectId) => {
        const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
        mkdirSync(join(root, 'sources'));
        const audio = join(root, 'sources', 'comite.wav');
        writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
        await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
        await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
        const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
        recordingId = rec.id;
        let c = await a.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
        c = await a.call('providers.setKey', { id: c.id, key: KEY });
        await a.call('providers.test', { id: c.id });
        c = await a.call('providers.get', { id: c.id });
        await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
        const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: c.id });
        await a.call('recordings.transcribe', { recordingId: rec.id, configId: c.id, fingerprint: pv.fingerprint, consent: true });
      },
    });
    // Poste d'origine : audio et transcription gardés.
    expect(count(s.a, 'recordings')).toBe(1);
    expect(count(s.a, 'recording_transcripts')).toBe(1);
    expect(readdirSync(join(s.dirA, 'files', 'recordings')).length).toBeGreaterThan(0);
    // Point et poste qui rejoint : aucune ligne des tables propres au poste, aucun dossier audio.
    for (const [who, x] of [['point', s.p], ['poste B', s.b]] as const) {
      for (const t of RECORDING_TABLES) expect(count(x, t), `${who} ${t}`).toBe(0);
      expect(existsSync(join(x.requireSession().info.directory, 'files', 'recordings')), who).toBe(false);
      expect(x.requireSession().db.get('SELECT 1 AS x FROM recordings WHERE id = ?', recordingId), who).toBeUndefined();
      // Autres données propres au poste, de tous les modules : journal, écarts.
      for (const t of ['sync_ops', 'sync_divergences']) expect(count(x, t), `${who} ${t}`).toBe(0);
    }
    // Choix du compte : celui de Camille sur A n'est pas repris ; seuls les choix faits sur place (B : Lou ; point : son
    // compte d'administration) existent.
    const choices = (x: BackendApp) => x.requireSession().db.all<{ account_id: string }>('SELECT account_id FROM access_local_choices').map((r) => r.account_id);
    expect(choices(s.b)).toEqual([s.louId]);
    expect(choices(s.p)).toEqual([s.camilleId]);
    // Contenu répliqué bien présent (la réunion est un objet du noyau).
    expect(count(s.b, 'items')).toBe(count(s.a, 'items'));
  });

  it('LK3-7 : écarts de références d’un poste jamais transmis par l’état du point au poste qui rejoint', async () => {
    const s = await setup({
      beforeArchive: async (a) => {
        // Écarts et journal présents dans l'archive (point recréé depuis un poste qui avait des écarts, E25).
        a.requireSession().db.run(`INSERT INTO sync_divergences (op_id, entity_id, local_ref, point_ref, detected_at) VALUES ('op', 'objet', 'A-1', 'A-2', '2026-09-29T00:00:00.000Z')`);
      },
    });
    expect(count(s.a, 'sync_divergences')).toBe(1);
    expect(count(s.p, 'sync_divergences')).toBe(0);
    expect((await s.b.call('sync.journal')).divergences).toEqual([]);
  });
});

describe('réception bornée (LK3-1)', () => {
  it('E21 : 90 opérations volumineuses (plus de 16 Mio au total) : A reçoit tout, par réponses bornées', async () => {
    const s = await setup();
    const big = 'é'.repeat(99_000);
    for (let i = 0; i < 90; i++) await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Grosse ${i}`, fields: { description: big } });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 90 });
    const run = await s.a.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, received: 90, receivedFailed: 0 });
    expect(s.a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items WHERE title LIKE 'Grosse %'`)!.n).toBe(90);
  }, 120_000);

  it('borne réglée petite : une opération plus grande que la borne passe seule ; le poste redemande tant que le numéro avance', async () => {
    const s = await setup({ pullTargetBytes: 2048 });
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Seule', fields: { description: 'x'.repeat(10_000) } });
    for (let i = 0; i < 6; i++) await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Petite ${i}` });
    await s.b.call('sync.syncNow');
    const r = await fetch(`${s.url}/v1/ops?after=0`, { headers: { authorization: `Bearer ${s.louToken}` } });
    const first = (await r.json()) as { ops: unknown[]; last: number };
    expect(first.ops).toHaveLength(1);
    expect(first.last).toBe(7);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 7, lastSeq: 7 });
  });
});

describe('horloge du poste en avance (LK3-2)', () => {
  it('opération gardée « à envoyer », sans trace au point, décalage présenté ; horloge corrigée puis renvoi : appliquée', async () => {
    clockOffset = 0;
    const s = await setup({ clockB: true });
    clockOffset = 10 * 60_000;
    const first = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'En avance' });
    const second = await s.b.call('items.update', { id: first.id, rev: first.rev, title: 'En avance, modifiée' });
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, refused: 0, waiting: 2 });
    expect(run.message).toMatch(/2 gardées à envoyer : horloge de ce poste en avance de 10 min sur le point/);
    const st = await s.b.call('sync.status');
    expect(st.clockOffsetMs).toBeGreaterThan(9 * 60_000);
    const j = await s.b.call('sync.journal');
    expect(j.counts).toMatchObject({ pending: 2, refused: 0 });
    expect(j.entries.find((e) => e.state === 'pending')!.error?.message).toMatch(/en avance/);
    expect(count(s.p, 'sync_authority_log')).toBe(0);
    // Horloge corrigée : les opérations prennent l'heure actuelle du poste et sont appliquées, dans l'ordre.
    clockOffset = 0;
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2, waiting: 0 });
    expect(Math.abs((await s.b.call('sync.status')).clockOffsetMs!)).toBeLessThan(60_000);
    await s.a.call('sync.syncNow');
    expect((await s.a.call('items.get', { id: first.id })).title).toBe('En avance, modifiée');
    expect(second.rev).toBeGreaterThan(first.rev);
  });
});

describe('erreur interne du rejeu (LK3-8)', () => {
  it('panne passagère au point : rien d’enregistré, 500, opération gardée à envoyer ; nouvel essai appliqué', async () => {
    const s = await setup();
    const item = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Panne passagère' });
    const db = s.p.requireSession().db;
    db.exec(`CREATE TRIGGER panne BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT, 'panne simulée'); END`);
    const run = await s.b.call('sync.syncNow');
    expect(run.ok).toBe(false);
    expect(run.message).toMatch(/nouvel essai possible/);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_authority_log')!.n).toBe(0);
    expect((await s.b.call('sync.journal')).counts).toMatchObject({ pending: 1, refused: 0 });
    // LK4-9 (M16) : réponse 500 du point (jamais 400), pour un envoi direct aussi.
    const nodeB = (await s.b.call('sync.node')).node!;
    const direct = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.louToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        node: nodeB,
        ops: [{ id: newId(), method: 'items.create', params: { projectId: s.alphaId, typeKey: 'action', title: 'Direct' }, createdIds: [newId()], baseRevs: {}, accountId: s.louId, accountName: 'Lou', hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeB }), at: new Date().toISOString(), node: nodeB }],
      }),
    });
    expect(direct.status).toBe(500);
    expect(((await direct.json()) as { message: string }).message).toMatch(/nouvel essai possible/);
    db.exec('DROP TRIGGER panne');
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    await s.a.call('sync.syncNow');
    expect((await s.a.call('items.get', { id: item.id })).title).toBe('Panne passagère');
  });
});

describe('concordance du poste d’origine (LK3-3, LK3-4)', () => {
  it('E24 : un export des données après l’archive ne fait pas refuser l’inscription', async () => {
    const s = await setup({ registerA: false, withB: false });
    mkdirSync(join(root, 'sorties'));
    await s.a.call('backup.exportData', { destination: join(root, 'sorties', 'export.json'), password: 'mot-de-passe-de-test' });
    expect((await s.a.call('sync.register')).node).toMatchObject({ state: 'registered' });
  });

  it('E19 : écritures après l’archive : inscription refusée (tables nommées dans les détails, message en mots, W3-5) ; nouvelle archive, nouveau point : écritures closes, non renvoyables', async () => {
    const s = await setup({ registerA: false, withB: false });
    await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Après l’archive' });
    // W3-5 : le message est dit en mots (aucun nom de table ni de méthode), le geste à l'écran est nommé ; les tables restent dans les détails.
    const refus = await s.a.call('sync.register').catch((e: unknown) => e as { code: string; message: string; details?: { differingTables?: string[] } });
    expect(refus).toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/1 écriture faite sur ce poste après l’état initial du point n’est pas au point/) });
    // W4-2 : le point de cet essai n'est pas lancé sur ce poste : le geste est « faire refaire l'état initial » (le geste « Oublier ce point » est couvert par w4-2-equipe-refus).
    expect((refus as { message: string }).message).toContain('faites refaire l’état initial du point');
    expect((refus as { message: string }).message).not.toMatch(/items|[a-z]+_[a-z]+|\w+\.\w+_\w+/);
    expect((refus as { details?: { differingTables?: string[] } }).details?.differingTables).toEqual(expect.arrayContaining([expect.stringMatching(/items/)]));
    // Sortie conseillée : nouvelle archive, nouveau point.
    const archive2 = join(root, 'etat-initial-2.zip');
    await s.a.call('backup.create', { destination: archive2 });
    const p2 = app('Point-2');
    await openPointWorkspace(p2, join(root, 'point-2'), archive2);
    const url2 = await listen(new PointAuthority(p2, join(root, 'point-2')));
    await s.a.call('sync.configure', { url: url2, profile: 'poste' });
    await s.a.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: s.camilleId, bootstrapToken: BOOT })).token });
    expect((await s.a.call('sync.register')).node).toMatchObject({ state: 'registered' });
    const j = await s.a.call('sync.journal');
    expect(j.entries).toEqual([expect.objectContaining({ state: 'local', reason: 'in-point-state', resendable: false })]);
    expect(p2.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items WHERE title = 'Après l’archive'`)!.n).toBe(1);
  });
});

describe('tests manquants (LK3-5)', () => {
  it('L8 : un écart de référence est aussi détecté à la réception (objet de l’autre poste)', async () => {
    const s = await setup();
    const onA = await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Créée sur A' });
    const onB = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Créée sur B' });
    await s.a.call('sync.syncNow');
    await s.b.call('sync.syncNow');
    const jB = await s.b.call('sync.journal');
    // B : sa propre création (envoi) et celle de A, rejouée ici avec une autre référence (réception).
    expect(jB.divergences.map((d) => d.entityId).sort()).toEqual([onA.id, onB.id].sort());
  });

  it('L11 : la réception est écrite dans la transaction du rejeu : sans trace de réception, pas d’objet', async () => {
    const s = await setup();
    const item = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Reçue atomiquement' });
    await s.b.call('sync.syncNow');
    const db = s.a.requireSession().db;
    db.exec(`CREATE TRIGGER panne_reception BEFORE INSERT ON sync_received WHEN NEW.outcome = 'applied' BEGIN SELECT RAISE(ABORT, 'panne simulée'); END`);
    await s.a.call('sync.syncNow');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE id = ?', item.id)!.n).toBe(0);
    db.exec('DROP TRIGGER panne_reception');
  });

  it('L20 : plus de 200 opérations : envoyées par lots de 200 au plus (le point refuse un lot plus grand)', async () => {
    const s = await setup();
    for (let i = 0; i < 205; i++) await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Lot ${i}` });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 205 });
    const tooMany = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.louToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ node: 'n', ops: Array.from({ length: 201 }, () => ({})) }),
    });
    expect(tooMany.status).toBe(400);
    // 205 créations réelles (une validation disque chacune) puis leur envoi : 3 s sous Linux, 62 s sous Windows 10
    // (recette de nuit du 2026-10-13).
  }, 180_000);

  it('K9 : l’autorité refuse elle-même l’inscription d’un compte désactivé (sans la garde du serveur)', async () => {
    const s = await setup({ withB: false });
    const row = (await s.a.call('access.accounts')).find((x) => x.id === s.louId)!;
    await s.a.call('access.updateAccount', { id: s.louId, rev: row.rev, active: false });
    await s.a.call('sync.syncNow');
    await expect(s.authority.register({ accountId: s.louId, accountName: 'Lou', active: true })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/Compte désactivé/) });
  });
});

/* ------------------------------------------------------------------ Relance LK4 (LIV-20260929-2345-K) */

/** Enregistrement audio importé et transcrit sur A (moteur simulé), avant l'archive d'état initial. */
async function recordAudio(a: BackendApp, projectId: string): Promise<void> {
  const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(root, 'sources'), { recursive: true });
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  let c = await a.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: c.id });
  await a.call('recordings.transcribe', { recordingId: rec.id, configId: c.id, fingerprint: pv.fingerprint, consent: true });
}

/** Octets de l'audio de l'essai (motif 4096 × 7) présents dans un dossier, base comprise. */
function audioBytesIn(dir: string): boolean {
  const needle = Buffer.alloc(4096, 7);
  const walk = (d: string): boolean =>
    readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.isFile() && readFileSync(join(d, e.name)).includes(needle)));
  return walk(dir);
}

describe('retrait atomique avec la restauration (LK4-1, LK4-4, LK4-9 M6)', () => {
  it('arrêt entre la restauration et le retrait : au démarrage suivant, le point recommence et ne sert aucun audio', async () => {
    const s = await setup({ modules: MODULES, withB: false, beforeArchive: (a, projectId) => recordAudio(a, projectId) });
    const archive = join(root, 'etat-initial.zip');
    // Arrêt simulé : une restauration laissée dans le dossier de préparation (audio compris), `espace` absent.
    const pointDir = join(root, 'point-arret');
    const p = app('Point-arret', { modules: MODULES });
    await p.call('backup.restore', { path: archive, directory: preparationDirOf(join(pointDir, 'espace')) });
    expect(audioBytesIn(preparationDirOf(join(pointDir, 'espace')))).toBe(true);
    await openPointWorkspace(p, pointDir, archive);
    expect(existsSync(preparationDirOf(join(pointDir, 'espace')))).toBe(false);
    for (const t of RECORDING_TABLES) expect(count(p, t), t).toBe(0);
    await p.call('workspace.close');
    expect(audioBytesIn(pointDir)).toBe(false);
    expect(count(s.a, 'recordings')).toBe(1);
  });

  it('échec du retrait (clé étrangère, M6) : aucun espace au point, rien de servi ; démarrage suivant réussi', async () => {
    await setup({ modules: MODULES, withB: false, beforeArchive: (a, projectId) => recordAudio(a, projectId) });
    const archive = join(root, 'etat-initial.zip');
    const pointDir = join(root, 'point-echec');
    // Déclaration fautive : `projects` propre au poste alors que des objets le référencent.
    const faulty = MODULES.map((m) => (m.id === 'core' ? { ...m, replication: { ...m.replication, stationTables: ['actors', 'projects'] } } : m));
    const bad = app('Point-fautif', { modules: faulty });
    await expect(openPointWorkspace(bad, pointDir, archive)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/liées à des données de l’espace \(.*→ projects/) });
    expect(existsSync(join(pointDir, 'espace'))).toBe(false);
    expect(existsSync(preparationDirOf(join(pointDir, 'espace')))).toBe(false);
    const good = app('Point-corrige', { modules: MODULES });
    await openPointWorkspace(good, pointDir, archive);
    for (const t of RECORDING_TABLES) expect(count(good, t), t).toBe(0);
    await good.call('workspace.close');
    expect(audioBytesIn(pointDir)).toBe(false);
  });

  it('LK4-4 : dossier propre au poste d’une autre casse (`files/Recordings`) retiré aussi', async () => {
    const s = await setup({
      modules: MODULES,
      beforeArchive: async (a) => {
        const dir = join(a.requireSession().info.directory, 'files', 'Recordings', 'sous');
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'voix.wav'), Buffer.alloc(4096, 7));
      },
    });
    for (const x of [s.p, s.b]) {
      const files = join(x.requireSession().info.directory, 'files');
      expect(readdirSync(files).filter((n) => n.toLowerCase() === 'recordings')).toEqual([]);
    }
    expect(existsSync(join(s.dirA, 'files', 'Recordings', 'sous', 'voix.wav'))).toBe(true);
  });
});

describe('inscription (LK4-3, LK4-8)', () => {
  it('LK4-3 : rejoindre de nouveau le même espace réussit (inscription confirmée par `sync.join`)', async () => {
    const s = await setup();
    const again = await s.b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: join(root, 'espaces', 'B2') });
    expect(again.node).not.toBe('');
    expect(await s.b.call('sync.node')).toMatchObject({ state: 'registered', node: again.node });
  });

  it('LK4-8 : compte choisi autre que le titulaire du jeton : refus avant toute attribution de nœud', async () => {
    const s = await setup();
    const nodes = () => (JSON.parse(readFileSync(join(root, 'point', 'jetons-des-comptes.json'), 'utf8')) as { nodes: unknown[] }).nodes.length;
    const before = nodes();
    await s.b.call('access.selectAccount', { accountId: s.camilleId });
    for (let i = 0; i < 2; i++) {
      await expect(s.b.call('sync.register', { confirm: true })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringMatching(/appartient au compte « Lou » ; le compte choisi sur ce poste est « Camille »/) });
    }
    expect(nodes()).toBe(before);
  });
});

describe('robustesse de la réception (LK4-5, LK4-6)', () => {
  it('LK4-5 : connexion fermée par le point au moment de la réutilisation : une reprise de la lecture, réussie', async () => {
    const s = await setup();
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Après coupure' });
    await s.b.call('sync.syncNow');
    // Relais devant le point : la première lecture des opérations voit sa connexion coupée net.
    const target = new URL(s.url);
    let cut = 0;
    const relay = createServer((req, res) => {
      if (req.method === 'GET' && req.url?.startsWith('/v1/ops') && cut === 0) {
        cut += 1;
        req.socket.destroy();
        return;
      }
      const up = httpRequest({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode ?? 500, r.headers);
        r.pipe(res);
      });
      req.pipe(up);
    });
    servers.push(relay);
    await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
    await s.a.call('sync.configure', { url: `http://127.0.0.1:${(relay.address() as AddressInfo).port}`, profile: 'poste' });
    await s.a.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: s.camilleId, bootstrapToken: BOOT })).token });
    // Adresse changée : le nœud lié à l'ancienne adresse n'est plus lisible ; réinscription (point inchangé derrière).
    await s.a.call('sync.register', { confirm: true });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    expect(cut).toBe(1);
  });

  it('LK4-6 : point défectueux (`last` toujours devant) : réception interrompue par la borne, « à reprendre »', async () => {
    const s = await setup();
    const saved = { ...SYNC_LIMITS };
    SYNC_LIMITS.pullRounds = 15;
    const real = s.authority.pull.bind(s.authority);
    s.authority.pull = async (_account: AuthorityAccount, after: number) => {
      const r = await real(_account, after);
      const nodeX = 'noeud-defectueux';
      // Forme du protocole 2 (le poste annonce « /2 » à chaque demande) : `copies` et `scopes` requis ; portée
      // « workspace » pour que l'opération factice soit admise par le garde-fou de la copie.
      return {
        ops: [{ id: newId(), method: 'items.create', params: { projectId: 'inconnu', typeKey: 'action', title: 'x' }, createdIds: [newId()], baseRevs: {}, accountId: s.louId, accountName: 'Lou', hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeX }), at: new Date().toISOString(), node: nodeX, seq: after + 1, scopes: [{ kind: 'workspace' as const }] }],
        copies: [],
        last: r.last + after + 1000,
      };
    };
    try {
      const run = await s.a.call('sync.syncNow');
      expect(run.ok).toBe(false);
      expect(run.message).toMatch(/Réception interrompue après 15 réponses du point : à reprendre/);
      expect(run.lastSeq).toBe(15);
    } finally {
      Object.assign(SYNC_LIMITS, saved);
    }
  });
});

describe('heure ramenée (LK4-7) et lots gardés (LK4-9 : M11, M14)', () => {
  it('LK4-7 : heure d’origine gardée après application ; heure ramenée au plus à celle de l’opération suivante', async () => {
    clockOffset = 0;
    const s = await setup({ clockB: true });
    clockOffset = 10 * 60_000;
    const v1 = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'V1' });
    clockOffset = 0;
    const v2 = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'V2' });
    const db = s.b.requireSession().db;
    const origin = db.get<{ at: string }>(`SELECT at FROM sync_ops WHERE created_ids LIKE ?`, `%${v1.id}%`)!.at;
    await new Promise((r) => setTimeout(r, 20));
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 2 });
    const pointAt = (id: string) => JSON.parse(s.p.requireSession().db.get<{ op: string }>(`SELECT op FROM sync_authority_log WHERE op LIKE ?`, `%${id}%`)!.op).at as string;
    expect(pointAt(v1.id) <= pointAt(v2.id)).toBe(true);
    const entry = (await s.b.call('sync.journal')).entries.find((e) => e.originAt !== null)!;
    expect(entry).toMatchObject({ state: 'applied', originAt: origin });
  });

  it('M11 (E10) : lot direct « +10 min puis à l’heure » : les deux gardées, rien au point', async () => {
    const s = await setup();
    const nodeB = (await s.b.call('sync.node')).node!;
    const op = (at: number) => ({ id: newId(), method: 'items.create', params: { projectId: s.alphaId, typeKey: 'action', title: 'E10' }, createdIds: [newId()], baseRevs: {}, accountId: s.louId, accountName: 'Lou', hlc: formatHlc({ wall: Date.now(), counter: 0, node: nodeB }), at: new Date(at).toISOString(), node: nodeB });
    const r = await fetch(`${s.url}/v1/ops`, {
      method: 'POST',
      headers: { authorization: `Bearer ${s.louToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ node: nodeB, ops: [op(Date.now() + 600_000), op(Date.now())] }),
    });
    const out = (await r.json()) as { results: { status: string }[] };
    expect(out.results.map((x) => x.status)).toEqual(['retry', 'retry']);
    expect(count(s.p, 'sync_authority_log')).toBe(0);
  });

  it('M14 : plus de 200 opérations, une gardée dans le premier lot : les lots suivants attendent aussi', async () => {
    clockOffset = 0;
    const s = await setup({ clockB: true });
    clockOffset = 10 * 60_000;
    for (let i = 0; i < 205; i++) await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `Garde ${i}` });
    // Seule la première reste en avance sur le point ; les autres sont ramenées à l'heure du point.
    const db = s.b.requireSession().db;
    const first = db.get<{ n: number }>('SELECT MIN(local_seq) AS n FROM sync_ops')!.n;
    db.run('UPDATE sync_ops SET at = ? WHERE local_seq > ?', new Date().toISOString(), first);
    const run = await s.b.call('sync.syncNow');
    expect(run).toMatchObject({ ok: true, sent: 0, waiting: 205 });
    expect(count(s.p, 'sync_authority_log')).toBe(0);
    clockOffset = 0;
  }, 60_000);
});

describe('messages de transport (LK4-9 : M23)', () => {
  it('message exact selon la cause, jeton masqué', () => {
    expect(transportMessage(new TransportError('too_large', 'Réponse trop volumineuse (plus de 48 Mo).'), [])).toBe('Réponse du point trop volumineuse pour ce poste : Réponse trop volumineuse (plus de 48 Mo).');
    expect(transportMessage(new TransportError('timeout', 'Aucune réponse complète dans le délai de 30 s.'), [])).toMatch(/^Le point n’a pas répondu à temps/);
    expect(transportMessage(new TransportError('network', 'Serveur injoignable jeton-secret-0123456789.'), ['jeton-secret-0123456789'])).not.toContain('jeton-secret-0123456789');
    expect(transportMessage(new Error('autre'), [])).toBe('Point injoignable : erreur de connexion.');
  });
});

/* ------------------------------------------------------------------ Relance LK5 (LIV-20260930-1040-K) */

/**
 * Relais devant le point : compte les appels par route et coupe net la connexion selon `cut` : `before` (le point ne
 * reçoit rien) ou `after` (le point traite la requête, la réponse ne revient jamais).
 */
async function relay(pointUrl: string, cut: (method: string, path: string, n: number) => 'before' | 'after' | null) {
  const target = new URL(pointUrl);
  const calls: Record<string, number> = {};
  const srv = createServer((req, res) => {
    const key = `${req.method} ${(req.url ?? '').split('?')[0]}`;
    calls[key] = (calls[key] ?? 0) + 1;
    const mode = cut(req.method ?? '', (req.url ?? '').split('?')[0]!, calls[key]!);
    if (mode === 'before') return void req.socket.destroy();
    const up = httpRequest({ host: target.hostname, port: target.port, path: req.url, method: req.method, headers: req.headers }, (r) => {
      if (mode === 'after') {
        r.resume();
        r.on('end', () => req.socket.destroy());
        return;
      }
      res.writeHead(r.statusCode ?? 500, r.headers);
      r.pipe(res);
    });
    req.pipe(up);
  });
  servers.push(srv);
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  return { port: (srv.address() as AddressInfo).port, calls };
}

/** A passe par le relais (adresse `host`), jeton de Camille lié à cette adresse, réinscription confirmée. */
async function viaRelay(s: Setup, port: number, host = '127.0.0.1', register = true) {
  await s.a.call('sync.configure', { url: `http://${host}:${port}`, profile: 'poste' });
  await s.a.call('sync.setToken', { token: (await s.a.call('sync.issueAccountToken', { accountId: s.camilleId, bootstrapToken: BOOT })).token });
  if (register) await s.a.call('sync.register', { confirm: true });
}

const nodesOf = () => (JSON.parse(readFileSync(join(root, 'point', 'jetons-des-comptes.json'), 'utf8')) as { nodes: unknown[] }).nodes.length;

describe('reprise unique des requêtes idempotentes (LK5-3 : E5a à E5e ; Q10, Q11, Q12b)', () => {
  it('E5a : envoi traité par le point puis coupé : une reprise, aucun doublon appliqué', async () => {
    const s = await setup({ withB: false });
    const r = await relay(s.url, (m, p, n) => (m === 'POST' && p === '/v1/ops' && n === 1 ? 'after' : null));
    await viaRelay(s, r.port);
    for (let i = 0; i < 3; i++) await s.a.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: `E5a ${i}` });
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, sent: 3 });
    expect(r.calls['POST /v1/ops']).toBe(2);
    expect(s.p.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM items WHERE title LIKE 'E5a %'`)!.n).toBe(3);
    expect(count(s.p, 'sync_authority_log')).toBe(3);
  });

  it('E5b : inscription coupée après traitement : jamais reprise (un seul nœud attribué), message exact', async () => {
    const s = await setup({ withB: false });
    const r = await relay(s.url, (m, p) => (m === 'POST' && p === '/v1/register' ? 'after' : null));
    await viaRelay(s, r.port, '127.0.0.1', false);
    const before = nodesOf();
    await expect(s.a.call('sync.register', { confirm: true })).rejects.toMatchObject({ message: expect.stringMatching(/^Point injoignable/) });
    expect(r.calls['POST /v1/register']).toBe(1);
    expect(nodesOf()).toBe(before + 1);
  });

  it('E5c : émission d’un jeton coupée : jamais reprise', async () => {
    const s = await setup({ withB: false });
    const r = await relay(s.url, (m, p) => (m === 'POST' && p === '/v1/tokens' ? 'before' : null));
    await s.a.call('sync.configure', { url: `http://127.0.0.1:${r.port}`, profile: 'poste' });
    await expect(s.a.call('sync.issueAccountToken', { accountId: s.louId, bootstrapToken: BOOT })).rejects.toMatchObject({ message: expect.stringMatching(/^Point injoignable/) });
    expect(r.calls['POST /v1/tokens']).toBe(1);
  });

  it('E5d : lecture coupée deux fois : exactement deux appels, puis message ; la synchronisation suivante reçoit tout', async () => {
    const s = await setup();
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'E5d' });
    await s.b.call('sync.syncNow');
    const r = await relay(s.url, (m, p, n) => (m === 'GET' && p === '/v1/ops' && n <= 2 ? 'before' : null));
    await viaRelay(s, r.port);
    const run = await s.a.call('sync.syncNow');
    expect(run.ok).toBe(false);
    expect(run.message).toMatch(/^Point injoignable/);
    expect(r.calls['GET /v1/ops']).toBe(2);
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
  });

  it('E5e : adresse `localhost` (transport `node:http`, `ECONNRESET`) : une reprise, reçue', async () => {
    const s = await setup();
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'E5e' });
    await s.b.call('sync.syncNow');
    const r = await relay(s.url, (m, p, n) => (m === 'GET' && p === '/v1/ops' && n === 1 ? 'before' : null));
    await viaRelay(s, r.port, 'localhost');
    expect(await s.a.call('sync.syncNow')).toMatchObject({ ok: true, received: 1 });
    expect(r.calls['GET /v1/ops']).toBe(2); // coupée, puis reprise (réception complète en une réponse)
  });
});

describe('deux copies du même espace sur un poste (LK5-1, LK6-1 : E9, E9f)', () => {
  it('E9 : chaque copie garde son nœud ; l’opération de B part sous son propre nœud après le `sync.join` de B2', async () => {
    const s = await setup();
    const dirB = s.b.requireSession().info.directory;
    const nodeB1 = (await s.b.call('sync.node')).node!;
    const pending = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Sous N1' });
    const b2 = await s.b.call('sync.join', { url: s.url, profile: 'poste', token: s.louToken, directory: join(root, 'espaces', 'B2') });
    expect(b2.node).not.toBe(nodeB1);
    await s.b.call('workspace.close');
    await s.b.call('workspace.open', { directory: dirB });
    await s.b.call('access.selectAccount', { accountId: s.louId });
    expect((await s.b.call('sync.node')).node).toBe(nodeB1);
    // Synchronisation sans lecture préalable du journal (LK6-2, N1).
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1 });
    expect(s.p.requireSession().db.get<{ node: string }>('SELECT node FROM sync_authority_log WHERE op LIKE ?', `%${pending.id}%`)!.node).toBe(nodeB1);
  });

  it('E9f : seconde copie rejointe avec le jeton d’un autre compte : la première garde son jeton et son compte ; `forget` ne touche que sa copie', async () => {
    const s = await setup();
    const dirB = s.b.requireSession().info.directory;
    const pending = await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'De Lou sur B' });
    const tokCamille = (await s.a.call('sync.issueAccountToken', { accountId: s.camilleId, bootstrapToken: BOOT })).token;
    await s.b.call('sync.join', { url: s.url, profile: 'poste', token: tokCamille, directory: join(root, 'espaces', 'B2') });
    await s.b.call('access.selectAccount', { accountId: s.camilleId });
    await s.b.call('sync.forget');
    await s.b.call('workspace.close');
    await s.b.call('workspace.open', { directory: dirB });
    await s.b.call('access.selectAccount', { accountId: s.louId });
    expect(await s.b.call('sync.status')).toMatchObject({ token: 'ok', node: { state: 'registered' } });
    expect(await s.b.call('sync.syncNow')).toMatchObject({ ok: true, sent: 1, refused: 0 });
    const ev = s.p.requireSession().db.get<{ actor_name: string }>('SELECT actor_name FROM events WHERE entity_id = ? ORDER BY seq LIMIT 1', pending.id)!;
    expect(ev.actor_name).toBe('Lou');
  });

  it('copie d’un espace inscrit dans un autre dossier (copie de fichiers) : ni jeton ni nœud repris ; opérations « ancien nœud »', async () => {
    const s = await setup();
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Avant la copie' });
    const dirB = s.b.requireSession().info.directory;
    await s.b.call('workspace.close');
    const copy = join(root, 'espaces', 'B-copie');
    cpSync(dirB, copy, { recursive: true });
    await s.b.call('workspace.open', { directory: copy });
    await s.b.call('access.selectAccount', { accountId: s.louId });
    expect(await s.b.call('sync.status')).toMatchObject({ token: 'absent', node: { state: 'not-registered' } });
    const j = await s.b.call('sync.journal');
    expect(j.entries.find((e) => e.reason === 'old-node')).toMatchObject({ resendable: true });
  });
});

describe('contrat seul de la vague 7 (C4, C6 (d), C7 (d))', () => {
  it('`sync.conflicts` publié ; empreinte de certificat refusée pour une adresse sans HTTPS (épinglage livré, O-3) ; identité du point stable', async () => {
    const s = await setup({ withB: false });
    expect(await s.a.call('sync.conflicts')).toEqual([]);
    await expect(s.a.call('sync.configure', { url: s.url, profile: 'poste', certificateSha256: 'a'.repeat(64) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/l’épinglage ne vaut que pour une adresse https/) });
    const health = (await (await fetch(`${s.url}/v1/health`, { headers: { authorization: `Bearer ${BOOT}` } })).json()) as { pointId: string };
    expect(health.pointId).toMatch(/^[0-9a-f-]{36}$/);
    // Autorité ouverte hors serveur : fermée ici (RW-K-2 : son magasin des contenus, une base SQLite, restait ouvert et
    // empêchait le retrait du dossier d'essai sous Windows).
    const again = new PointAuthority(s.p, join(root, 'point'));
    try {
      expect(again.pointId).toBe(health.pointId);
    } finally {
      again.close();
    }
  });
});

describe('messages annoncés (revue MC10-K, mineurs : LK6-b2, LK6-4)', () => {
  it('LK6-b2 : une synchronisation qui passe des opérations « autre nœud » le dit, avec le libellé exact', async () => {
    const s = await setup();
    await s.b.call('items.create', { projectId: s.alphaId, typeKey: 'action', title: 'Sous un autre nœud' });
    s.b.requireSession().db.run(`UPDATE sync_ops SET node = 'noeud-d-une-autre-copie' WHERE state = 'pending'`);
    const run = await s.b.call('sync.syncNow');
    expect(run.message).toMatch(/1 saisie sous un autre nœud, gardée ici \(à renvoyer depuis le journal\)/);
    expect((await s.b.call('sync.journal')).entries.find((e) => e.reason === 'old-node')!.reasonLabel).toBe(
      'saisie sous un autre nœud (poste réinscrit, ou copie de cet espace dans un autre dossier) : jamais renvoyée en silence',
    );
  });

  it('LK6-4 : inscription impossible à la fin de `sync.join` : l’espace rejoint est ouvert et le message le dit', async () => {
    const s = await setup({ withB: false });
    const r = await relay(s.url, (m, p) => (m === 'POST' && p === '/v1/register' ? 'before' : null));
    const dir = join(root, 'espaces', 'B-relais');
    await expect(s.b.call('sync.join', { url: `http://127.0.0.1:${r.port}`, profile: 'poste', token: s.louToken, directory: dir })).rejects.toMatchObject({
      message: expect.stringMatching(/L’espace rejoint a été créé et ouvert \(.*\) mais ce poste n’est pas inscrit : inscrivez-le depuis « Point de synchronisation »\./),
    });
    expect(s.b.requireSession().info.directory).toBe(dir);
  });
});

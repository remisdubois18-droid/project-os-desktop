/**
 * Code générique K-14, données propres au poste (`docs/CONTRACTS.md` §9.1 points 3, 8 et 9 ; §9.3 point 2), avec un
 * module de test (`temoin`) qui déclare `stationEventKinds` et `managedFiles` :
 * - historique des genres propres au poste retiré de la **copie** seulement (état initial du point, espace rejoint),
 *   déclencheur d'ajout seul recréé, nombre et plages gardés sans contenu (`sync_station_event_ranges`, cumulative) ;
 *   historique du poste d'origine jamais modifié ; inscription de l'origine toujours concordante ;
 * - `CONTENTS_DIR` refusé comme dossier propre au poste (sans la casse, alias de Windows) ;
 * - préparation de l'état initial : retrait de la copie de tout contenu du magasin non désigné par `managedFiles`.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KIND = 'temoin_poste';
let env: TestEnv;
let server: Server | null = null;
const authorities: PointAuthority[] = [];
const relays: Server[] = [];
afterEach(async () => {
  for (const s of relays.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env.cleanup();
});

/**
 * Relais « point ancien » : retire `?reduced=1` des requêtes — un point d'avant le lot L1 ignore le paramètre et sert
 * l'état complet (le retrait des données propres au poste est alors fait à la jonction, contexte `join`).
 */
async function oldPointRelay(url: string): Promise<string> {
  const up = new URL(url);
  const relay = createServer((req, res) => {
    const u = httpRequest({ host: up.hostname, port: up.port, path: (req.url ?? '').replace('?reduced=1', ''), method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 500, r.headers);
      r.pipe(res);
    });
    req.pipe(u);
  });
  relays.push(relay);
  await new Promise<void>((r) => relay.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(relay.address() as AddressInfo).port}`;
}

/**
 * Recette Windows RW2-K-1 : crée les dossiers un à un sous `dir` et rend, pour chaque entrée réellement créée, le nom
 * demandé qui l'a créée. Un système qui distingue tous les noms (Linux) rend chaque nom tel quel ; un système
 * insensible à la casse (NTFS) fond certains noms dans une entrée déjà créée : ils sont rendus dans `merged`, avec
 * l'entrée qu'ils désignent réellement (même identité de fichier). Le point final (`enregistrés.`) peut être gardé
 * ou retiré selon le chemin de création (préfixe `\\?\` de Node sous Windows, revue MC66-KW-1) : les deux issues sont
 * admises, la prochaine recette dira laquelle a lieu.
 */
function createEntries(dir: string, names: string[], withFile = false) {
  const creator = new Map<string, string>();
  const merged: { name: string; entry: string }[] = [];
  for (const name of names) {
    const before = new Set(readdirSync(dir));
    mkdirSync(join(dir, name), { recursive: true });
    if (withFile) writeFileSync(join(dir, name, 'x.txt'), 'x');
    const added = readdirSync(dir).filter((n) => !before.has(n));
    expect(added.length, name).toBeLessThanOrEqual(1);
    if (added.length === 1) creator.set(added[0]!, name);
    else {
      // Identité en `bigint` (revue MC66-KW-2) : sous Windows, l'identifiant de fichier 64 bits dépasse 2^53.
      const id = (path: string) => statSync(path, { bigint: true });
      const target = id(join(dir, name));
      const entry = [...before].find((n) => {
        const st = id(join(dir, n));
        return st.ino === target.ino && st.dev === target.dev;
      });
      expect(entry, name).toBeDefined();
      merged.push({ name, entry: entry! });
    }
  }
  const distinct = merged.length === 0 && [...creator].every(([entry, name]) => entry === name);
  return { creator, merged, distinct };
}

/** Sonde de la casse du dossier d'essai : vrai si `dir` confond deux noms qui ne diffèrent que par la casse. */
function caseInsensitive(dir: string): boolean {
  const name = `sonde-casse-${randomUUID()}`;
  mkdirSync(join(dir, name));
  try {
    return existsSync(join(dir, name.toUpperCase()));
  } finally {
    rmdirSync(join(dir, name));
  }
}

/**
 * Attente du retrait étroit. Là où le dossier d'essai distingue tous les noms, attente stricte et littérale. Sinon
 * (NTFS), ce que le produit garantit sur l'entrée réelle : chaque entrée est jugée par le nom demandé qui l'a créée,
 * retirée une seule fois, aucune perte de dossier gardé, aucun nom fondu dans une entrée de l'autre catégorie.
 */
function expectNarrowRemoval(dir: string, created: ReturnType<typeof createEntries>, removedNames: string[], keptNames: string[], fileDirs: string[]) {
  const left = () => readdirSync(dir).filter((n) => n !== '.contents').sort();
  if (created.distinct) {
    expect(fileDirs.sort()).toEqual([...removedNames].sort());
    expect(left()).toEqual([...keptNames].sort());
    return;
  }
  // Fusion constatée : seulement admise si le dossier d'essai est réellement insensible à la casse (jamais sous Linux).
  expect(caseInsensitive(dir)).toBe(true);
  const entries = [...created.creator];
  const expectedRemoved = entries.filter(([, name]) => removedNames.includes(name)).map(([entry]) => entry).sort();
  const expectedKept = entries.filter(([, name]) => keptNames.includes(name)).map(([entry]) => entry).sort();
  // Comparaison étroite conservée : chaque nom fondu le serait aussi par elle (retiré avec un retiré, gardé avec un gardé),
  // sauf un nom à point final, si le système le retire à la création (`enregistrés.` → `enregistrés`, issue possible et
  // non affirmée, revue MC66-KW-1) : le système ne peut alors pas garder ce dossier à part ; l'entrée réelle est jugée
  // par son nom réel.
  for (const { name, entry } of created.merged) {
    const by = created.creator.get(entry)!;
    if (name.replace(/\.+$/, '') === name) expect(removedNames.includes(name), `${name} → ${entry}`).toBe(removedNames.includes(by));
  }
  expect(new Set(fileDirs).size, 'aucun double retrait').toBe(fileDirs.length);
  expect([...fileDirs].sort()).toEqual(expectedRemoved);
  expect(left()).toEqual(expectedKept);
}

function temoin(stationFileDirs: string[] = []): BackendModule {
  return {
    id: 'temoin',
    migrations: [{ id: 'temoin.0001_fichiers', description: 'fichiers gérés de test', up: (db) => db.exec('CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL)') }],
    replication: {
      replicatedTables: ['temoin_fichiers'],
      stationEventKinds: [KIND],
      stationFileDirs,
      managedFiles: [{ table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
    },
  };
}

function app(name: string, mod: BackendModule = temoin()): BackendApp {
  return env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore(), modules: [...BACKEND_MODULES, mod] });
}

/** Ligne d'historique écrite directement (comme un module l'écrirait) : genre donné, aucun texte. */
function event(x: BackendApp, kind: string): number {
  const db = x.requireSession().db;
  db.run(`INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes) VALUES (?, ?, NULL, NULL, NULL, ?, ?, ?, '[]')`, randomUUID(), new Date().toISOString(), kind, randomUUID(), `${kind}.essai`);
  return db.get<{ seq: number }>('SELECT MAX(seq) AS seq FROM events')!.seq;
}

const kinds = (x: BackendApp) => x.requireSession().db.all<{ seq: number }>('SELECT seq FROM events WHERE entity_kind = ? ORDER BY seq', KIND).map((r) => r.seq);

async function origin() {
  env = testEnv();
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
  const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  return { a, alpha, camille };
}

async function point(a: BackendApp, mod?: BackendModule) {
  const archive = join(env.root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = app('Point', mod);
  await openPointWorkspace(p, join(env.root, 'point'), archive);
  return p;
}

describe('K-14 : historique propre au poste retiré de la copie, plages gardées sans contenu', () => {
  it('état initial du point : genres retirés par plages, déclencheur recréé, origine intacte, inscription concordante ; jonction : relevé cumulé', async () => {
    const o = await origin();
    const s1 = event(o.a, KIND);
    const s2 = event(o.a, KIND);
    await o.a.call('items.create', { projectId: o.alpha, typeKey: 'action', title: 'Contenu entre deux plages' });
    const s3 = event(o.a, KIND);
    const before = kinds(o.a);
    expect(before).toEqual([s1, s2, s3]);
    const p = await point(o.a);

    // Copie du point : plus aucune ligne de ces genres ; deux plages (une ligne gardée les sépare), sans contenu.
    expect(kinds(p)).toEqual([]);
    const ranges = retiredStationEventRanges(p.requireSession().db);
    expect(ranges.map((r) => [r.first, r.last, r.count, r.context])).toEqual([
      [s1, s2, 2, 'initial-state'],
      [s3, s3, 1, 'initial-state'],
    ]);
    // Déclencheur d'ajout seul recréé à l'identique : l'historique de la copie reste en ajout seul.
    expect(() => p.requireSession().db.run('DELETE FROM events WHERE seq = (SELECT MIN(seq) FROM events)')).toThrow(/IMMUTABLE/);
    // Origine jamais modifiée.
    expect(kinds(o.a)).toEqual(before);
    // MC36-KS-2 : déclencheurs d'`events` de la copie identiques à ceux de l'origine (SQL comparé).
    const triggers = (x: BackendApp) => x.requireSession().db.all<{ name: string; sql: string }>("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'events' ORDER BY name");
    expect(triggers(p)).toEqual(triggers(o.a));
    expect(triggers(p).map((t) => t.name)).toEqual(expect.arrayContaining(['events_no_delete', 'events_no_update']));

    // Inscription de l'origine : concordante, même avec une ligne de ce genre écrite après l'archive.
    const authority = new PointAuthority(p, join(env.root, 'point'));
    authorities.push(authority);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    event(o.a, KIND);
    await o.a.call('sync.configure', { url, profile: 'poste' });
    const token = (await o.a.call('sync.issueAccountToken', { accountId: o.camille.id, bootstrapToken: BOOT })).token;
    await o.a.call('sync.setToken', { token });
    await o.a.call('sync.register');
    expect(await o.a.call('sync.node')).toMatchObject({ state: 'registered' });

    // Une ligne de ce genre au point (écrite directement) : retirée de l'espace rejoint ; relevé cumulé (table
    // reproduite). Jonction par un « point ancien » (relais sans `?reduced=1`) : l'état complet sert la ligne et le
    // retrait est fait à la jonction — contexte `join` (un état réduit l'aurait déjà retirée, contexte
    // `initial-state` relevé par le point).
    const sp = event(p, KIND);
    const b = app('Second-poste');
    await b.call('sync.join', { url: await oldPointRelay(url), profile: 'poste', token, directory: join(env.root, 'espaces', 'B') });
    expect(kinds(b)).toEqual([]);
    expect(retiredStationEventRanges(b.requireSession().db).map((r) => [r.first, r.last, r.count, r.context])).toEqual([
      [s1, s2, 2, 'initial-state'],
      [s3, s3, 1, 'initial-state'],
      [sp, sp, 1, 'join'],
    ]);
    // Le point garde sa propre ligne (seule la copie est modifiée).
    expect(kinds(p)).toEqual([sp]);
  });

  it('inscription refusée (contenu changé après l’archive) : les lignes de ces genres ne sont ni comptées ni prises pour le dernier événement du point', async () => {
    const o = await origin();
    const p = await point(o.a);
    // Dernière ligne du point : un genre propre au poste (écrite directement) ; jamais prise pour le dernier événement.
    event(p, KIND);
    const authority = new PointAuthority(p, join(env.root, 'point'));
    authorities.push(authority);
    server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
    await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
    // Après l'archive, sur l'origine : une écriture de contenu et deux lignes propres au poste.
    const lastBefore = o.a.requireSession().db.get<{ seq: number }>('SELECT MAX(seq) AS seq FROM events')!.seq;
    event(o.a, KIND);
    await o.a.call('items.create', { projectId: o.alpha, typeKey: 'action', title: 'Écrite après l’archive' });
    event(o.a, KIND);
    const content = o.a.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE seq > ? AND entity_kind <> ? AND action NOT LIKE 'sync.%' AND action NOT LIKE 'backup.%'`, lastBefore, KIND)!.n;
    expect(content).toBeGreaterThan(0);
    await o.a.call('sync.configure', { url, profile: 'poste' });
    await o.a.call('sync.setToken', { token: (await o.a.call('sync.issueAccountToken', { accountId: o.camille.id, bootstrapToken: BOOT })).token });
    const err = await o.a.call('sync.register').then(
      () => null,
      (e: unknown) => e as { message: string; details?: { writesAfterPointState?: number } },
    );
    expect(err?.message).not.toMatch(/introuvable/);
    expect(err?.details?.writesAfterPointState).toBe(content);
    expect(err?.message).not.toContain(`${KIND}.essai`);
  });

  it('MC36-KS-2 : erreur entre la levée et la recréation du déclencheur : tout est annulé, la copie reste protégée', async () => {
    const o = await origin();
    event(o.a, KIND);
    event(o.a, KIND);
    const archive = join(env.root, 'etat-initial.zip');
    await o.a.call('backup.create', { destination: archive });
    const copy = join(env.root, 'copie');
    await o.a.call('backup.restore', { path: archive, directory: copy });
    const file = join(copy, 'workspace.sqlite');
    const { DatabaseSync } = await import('node:sqlite');
    const { removeStationData } = await import('../../src/backend/modules/sync/station');
    const trap = new DatabaseSync(file);
    trap.exec(`CREATE TRIGGER piege BEFORE DELETE ON events WHEN OLD.entity_kind = '${KIND}' BEGIN SELECT RAISE(ABORT, 'piège du test'); END`);
    trap.close();
    await expect(removeStationData(copy, [...BACKEND_MODULES, temoin()])).rejects.toThrow(/piège du test/);
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      expect((db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name = 'events_no_delete'").all() as unknown[]).length).toBe(1);
      expect((db.prepare('SELECT COUNT(*) AS n FROM events WHERE entity_kind = ?').get(KIND) as { n: number }).n).toBe(2);
      expect((db.prepare('SELECT COUNT(*) AS n FROM sync_station_event_ranges').get() as { n: number }).n).toBe(0);
    } finally {
      db.close();
    }
  });

  it('MC50-C-1, C-2, MC49-C-5 : dossiers propres au poste retirés de la copie par comparaison étroite ; nom court refusé à la déclaration', async () => {
    const o = await origin();
    const archive = join(env.root, 'etat-initial.zip');
    await o.a.call('backup.create', { destination: archive });
    const copy = join(env.root, 'copie');
    await o.a.call('backup.restore', { path: archive, directory: copy });
    const { removeStationData, stationDataOf } = await import('../../src/backend/modules/sync/station');
    // MC50-C-1 : retrait étroit (NFC puis casse) : `Recordings`, `recordingſ`, `recordıngs` retirés ; les dossiers que
    // l'utilisateur a pu créer et qu'aucun système de fichiers ne confond avec `recordings` restent.
    const removedNames = ['Recordings', 'recordingſ', 'recordıngs'];
    const kept = ['ｒｅｃｏｒｄｉｎｇｓ', 'ℝecordings', 'rec\u00adordings', 'recordings\ufe0f', ' recordings', 'gardé'];
    const created = createEntries(join(copy, 'files'), [...removedNames, ...kept], true);
    const removed = await removeStationData(copy, [...BACKEND_MODULES, temoin(['recordings'])]);
    expectNarrowRemoval(join(copy, 'files'), created, removedNames, kept, removed.fileDirs);
    // MC50-C-2 : déclaration non ASCII : même comparaison étroite.
    const copy2 = join(env.root, 'copie-2');
    await o.a.call('backup.restore', { path: archive, directory: copy2 });
    const removedNames2 = ['Enregistrés', 'ENREGISTRÉS', 'Enregistre\u0301s'];
    const kept2 = ['enregistrés.', 'ｅｎｒｅｇｉｓｔｒéｓ'];
    const created2 = createEntries(join(copy2, 'files'), [...removedNames2, ...kept2]);
    // MC51-C-1 : déclaration en majuscules et forme décomposée (NFD) : son propre repli est exercé.
    const removed2 = await removeStationData(copy2, [...BACKEND_MODULES, temoin(['ENREGISTRE\u0301S'])]);
    expectNarrowRemoval(join(copy2, 'files'), created2, removedNames2, kept2, removed2.fileDirs);
    expect(() => stationDataOf([temoin(['RECORD~1'])])).toThrow(/nom court de Windows \(forme 8\.3, `~N`\) refusé au premier niveau de files\//);
  });

  it('aucune ligne de ces genres : aucune plage écrite', async () => {
    const o = await origin();
    const p = await point(o.a);
    expect(retiredStationEventRanges(p.requireSession().db)).toEqual([]);
  });
});

describe('MC32-M-7 : historique d’un enregistrement (déclaration réelle de M) absent de l’état initial', () => {
  it('`recording/imported` (titre, heure) et consentement : retirés de la copie du point, gardés à l’origine', async () => {
    env = testEnv();
    const real = (name: string) => env.makeApp({ settingsDir: join(env.root, `reglages-${name}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: name, secrets: new MemorySecretStore() });
    const a = real('Camille');
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'A'), name: 'Équipe' });
    const alpha = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const meetingId = (await a.call('meetings.schedule', { projectId: alpha, title: 'Comité', date: '2026-10-01' })).meeting.id;
    mkdirSync(join(env.root, 'sources'));
    const audio = join(env.root, 'sources', 'comite.wav');
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
    await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
    await a.call('access.enableTeam', { confirm: true });
    const stationKinds = ['recording', 'recording_consent', 'recording_transcript', 'recording_retention', 'recording_capture'];
    const recEvents = (x: BackendApp) => x.requireSession().db.all<{ action: string }>(`SELECT action FROM events WHERE entity_kind IN (${stationKinds.map(() => '?').join(', ')}) ORDER BY seq`, ...stationKinds);
    const atOrigin = recEvents(a);
    expect(atOrigin.map((e) => e.action)).toContain('imported');
    const archive = join(env.root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = real('Point');
    await openPointWorkspace(p, join(env.root, 'point'), archive);
    expect(recEvents(p)).toEqual([]);
    expect(p.requireSession().db.get('SELECT 1 AS x FROM events WHERE entity_id = ?', rec.id)).toBeUndefined();
    expect(retiredStationEventRanges(p.requireSession().db).reduce((n, r) => n + r.count, 0)).toBe(atOrigin.length);
    expect(recEvents(a)).toEqual(atOrigin);
  });
});

describe('K-14 : magasin des contenus (`CONTENTS_DIR`)', () => {
  it('déclaré comme dossier propre au poste (casse, alias de Windows) : refusé, état initial non chargé', async () => {
    for (const name of ['.contents', '.Contents', '.contents. ', '.contents::$DATA']) {
      const o = await origin();
      const archive = join(env.root, 'etat-initial.zip');
      await o.a.call('backup.create', { destination: archive });
      const p = app('Point', temoin([name]));
      await expect(openPointWorkspace(p, join(env.root, 'point'), archive), name).rejects.toMatchObject({ message: expect.stringMatching(/désigne le magasin des contenus/) });
      expect(existsSync(join(env.root, 'point', 'espace')), name).toBe(false);
      env.cleanup();
    }
    env = testEnv();
  });

  it('préparation de l’état initial : seuls les contenus désignés par un fichier géré restent dans la copie ; origine intacte', async () => {
    const o = await origin();
    const store = join(env.root, 'espaces', 'A', 'files', '.contents');
    mkdirSync(join(store, 'sous-dossier'), { recursive: true });
    const kept = createHash('sha256').update('gardé').digest('hex');
    const dropped = createHash('sha256').update('retiré').digest('hex');
    writeFileSync(join(store, kept), 'gardé');
    writeFileSync(join(store, dropped), 'retiré');
    writeFileSync(join(store, 'note.txt'), 'nom qui n’est pas une empreinte');
    writeFileSync(join(store, 'sous-dossier', kept), 'gardé');
    o.a.requireSession().db.run('INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES (?, ?, ?, ?, ?)', 'f1', o.alpha, 'files/docs/a.txt', kept, 5);
    const p = await point(o.a);
    expect(readdirSync(join(env.root, 'point', 'espace', 'files', '.contents'))).toEqual([kept]);
    expect(readdirSync(store).sort()).toEqual([kept, dropped, 'note.txt', 'sous-dossier'].sort());
    expect(p.requireSession()).toBeTruthy();
  });
});

/**
 * Essais U1 à U7 de la revue indépendante de la mission 2 du chantier K
 * (`docs/chantiers/controle/revues/essais-2026-09-28-mission2-K.test.ts.txt`), repris par K en relance 1 de la mission 2
 * avec les résultats attendus après correction : M2-K-1 (U1, U2 refusés), M2-K-2 (U3 : HTTPS toujours exigé hors de la
 * boucle locale, plus d'accord « liaison non chiffrée »), M2-K-5 (U6 : compteur distant refusé).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { FileSecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { ZipReader } from '../../src/backend/util/zip';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { compareHlc, formatHlc, initialHlc, receive, tick, type Hlc } from '../../src/core/sync';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { p as para, writeDocx } from '../fixtures/documents/docx-builder';

let env: TestEnv;
let apps: BackendApp[] = [];
afterEach(() => {
  for (const a of apps) a.dispose();
  apps = [];
  env?.cleanup();
});

const WS = { kind: 'workspace' } as const;
const cap = (method: string): AccessPermission => ({ grant: { kind: 'capability', method }, scope: WS });
const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: WS };
const WRITES: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
const ADMIN: AccessPermission = { grant: { kind: 'nature', nature: 'admin' }, scope: WS };
const TOKEN = 'jeton-revue-m2-K-0123456789-abcdefghij';

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as PosError).code;
  }
}
async function message(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return `${(e as PosError).code} ${(e as PosError).message}`;
  }
}

async function setup(secrets?: (settingsDir: string) => SecretStore) {
  env = testEnv();
  // Revue MC13-K-5 : application créée par `env.makeApp` (recette Windows).
  const app = env.makeApp({ modules: BACKEND_MODULES, ...(secrets ? { secrets: secrets(env.settingsDir) } : {}) });
  apps.push(app);
  const dir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: dir, name: 'Équipe' });
  await app.call('methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_documents' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'exemple.simple_documents' });
  const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
  /** Compte avec plusieurs rôles, chacun attribué sur sa portée ; devient le compte courant. */
  const account = async (name: string, grants: { permissions: AccessPermission[]; scope: { kind: 'workspace' } | { kind: 'project'; projectId: string } }[]) => {
    await app.call('access.selectAccount', { accountId: owner.id });
    const acc = await app.call('access.createAccount', { name });
    for (const [i, g] of grants.entries()) {
      const role = await app.call('access.createRole', { name: `Rôle ${i + 1} de ${name}`, permissions: g.permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: g.scope });
    }
    await app.call('access.selectAccount', { accountId: acc.id });
    return acc;
  };
  const asOwner = () => app.call('access.selectAccount', { accountId: owner.id });
  return { app, dir, alpha, beta, owner, account, asOwner };
}

describe('revue M2 K — R3-K-3 : fichier source couvert par « une lecture quelconque »', () => {
  it('U1 : Mia (lecture et écriture sur Alpha ; seulement « Lire une réunion » sur Bêta) copie un document de Bêta qu’elle ne peut pas lire', async () => {
    const { app, alpha, beta, account } = await setup();
    const outDocx = writeDocx(join(env.root, 'externe.docx'), para('Externe'));
    const secretDocx = writeDocx(join(env.root, 'secret.docx'), para('Contenu secret de Bêta'));
    const bDoc = await app.call('documents.importFile', { projectId: beta.id, typeKey: 'document', sourcePath: secretDocx, title: 'Secret B' });
    const bVersion = bDoc.versions[0]!.absolutePath;
    const aDoc = await app.call('documents.importFile', { projectId: alpha.id, typeKey: 'document', sourcePath: outDocx, title: 'Doc A' });
    const m = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    await account('Mia', [
      { permissions: [READS, WRITES], scope: { kind: 'project', projectId: alpha.id } },
      { permissions: [cap('meetings.get')], scope: { kind: 'project', projectId: beta.id } },
    ]);
    const get = await code(app.call('documents.get', { documentId: bDoc.item.id }));
    const pathToOpen = await code(app.call('documents.pathToOpen', { documentId: bDoc.item.id }));
    const openPath = await code(app.call('shell.openPath', { path: bVersion }));
    const importVersion = await message(app.call('documents.importVersion', { documentId: aDoc.item.id, sourcePath: bVersion }));
    const attach = await message(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: bVersion }));
    let copied = 'non lu';
    if (importVersion === 'OK') {
      const now = await app.call('documents.get', { documentId: aDoc.item.id });
      const last = now.versions[now.versions.length - 1]!;
      copied = readFileSync(last.absolutePath).equals(readFileSync(bVersion)) ? 'copie identique au document de Bêta, lisible par Mia dans Alpha' : 'copie différente';
    }
    console.log(
      `REVUE-M2-U1 Mia documents.get(Bêta)=${get} ; pathToOpen(Bêta)=${pathToOpen} ; shell.openPath(fichier de Bêta)=${openPath}\n` +
        `REVUE-M2-U1 importVersion(Alpha ← fichier de Bêta)=${importVersion} → ${copied}\nREVUE-M2-U1 addAttachment(réunion d’Alpha ← fichier de Bêta)=${attach}`,
    );
    expect([get, pathToOpen, openPath]).toEqual(['FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN']);
    // M2-K-1 : « Lire une réunion » sur Bêta ne couvre pas un document de Bêta.
    expect(importVersion).toMatch(/^FORBIDDEN Opération refusée : le fichier source \(sourcePath\)/);
    expect(attach).toMatch(/^FORBIDDEN /);
  });

  it('U2 : Noé (lecture et écriture sur Alpha ; « Lister les projets » sur l’espace) joint la base de l’espace à une réunion d’Alpha', async () => {
    const { app, dir, alpha, account } = await setup();
    const m = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-10' });
    await account('Noé', [
      { permissions: [READS, WRITES], scope: { kind: 'project', projectId: alpha.id } },
      { permissions: [cap('projects.list')], scope: WS },
    ]);
    const db = join(dir, 'workspace.sqlite');
    const openDb = await code(app.call('shell.openPath', { path: db }));
    const attachDb = await message(app.call('meetings.addAttachment', { meetingId: m.meeting.id, sourcePath: db }));
    let copy = 'aucune';
    if (attachDb === 'OK') {
      const mdir = join(dir, 'files', 'meetings', m.meeting.id);
      const f = readdirSync(mdir)[0]!;
      copy = `${f} (${readFileSync(join(mdir, f)).subarray(0, 15).toString('latin1')})`;
    }
    console.log(`REVUE-M2-U2 Noé shell.openPath(workspace.sqlite)=${openDb} ; addAttachment(workspace.sqlite)=${attachDb} ; copie : ${copy}`);
    expect(openDb).toBe('FORBIDDEN');
    // M2-K-1 : « Lister les projets » ne couvre pas la base de l'espace.
    expect(attachDb).toMatch(/^FORBIDDEN /);
    expect(copy).toBe('aucune');
  });
});

describe('revue M2 K — point de synchronisation', () => {
  it('U3 : « liaison non chiffrée acceptée » : le jeton part en clair vers une adresse hors de la boucle locale', async () => {
    const ip = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    console.log('REVUE-M2-U3 adresse hors boucle locale du conteneur :', ip ?? 'aucune');
    if (!ip) return;
    const seen: string[] = [];
    const srv = createServer((req, res) => {
      seen.push(`${req.method} ${req.url} ${String(req.headers.authorization)}`);
      const body = JSON.stringify({ protocol: 'project-os-sync/0', state: 'designed', time: Date.now() });
      res.writeHead(200, { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) });
      res.end(body);
    });
    await new Promise<void>((r) => srv.listen(0, ip, () => r()));
    const port = (srv.address() as AddressInfo).port;
    try {
      const { app } = await setup();
      const url = `http://${ip}:${port}`;
      const refused = await message(app.call('sync.configure', { url, profile: 'serveur-local' }));
      // M2-K-2 : l'accord « liaison non chiffrée » n'existe plus (paramètre refusé par le contrat).
      const withFlag = await message(app.call('sync.configure', { url, profile: 'serveur-local', allowInsecure: true } as never));
      const status = await app.call('sync.status');
      console.log(`REVUE-M2-U3 http hors boucle locale : ${refused}\nREVUE-M2-U3 avec l'ancien accord : ${withFlag}\nREVUE-M2-U3 reçu par le serveur http : ${JSON.stringify(seen)}`);
      expect(refused.startsWith('VALIDATION')).toBe(true);
      expect(withFlag.startsWith('VALIDATION')).toBe(true);
      expect(status.point).toBeNull();
      expect(seen).toEqual([]);
    } finally {
      srv.close();
    }
  });

  it('U4 : jeton absent de l’espace, de la sauvegarde, de l’export et de l’historique (coffre fichier, chiffrement factice identité)', async () => {
    const cipher = { available: () => true, encrypt: (s: string) => Buffer.from(s, 'utf8'), decrypt: (b: Buffer) => b.toString('utf8') };
    const { app, dir } = await setup((settings) => new FileSecretStore(join(settings, 'secrets-revue.json'), cipher));
    await app.call('sync.configure', { url: 'http://127.0.0.1:9', profile: 'poste' });
    await app.call('sync.setToken', { token: TOKEN });
    const needles = [Buffer.from(TOKEN, 'utf8'), Buffer.from(Buffer.from(TOKEN, 'utf8').toString('base64'), 'utf8'), Buffer.from(TOKEN, 'utf16le')];
    const scan = (root: string): string[] => {
      const hits: string[] = [];
      const walk = (p: string) => {
        const s = statSync(p);
        if (s.isDirectory()) for (const e of readdirSync(p)) walk(join(p, e));
        else if (needles.some((n) => readFileSync(p).includes(n))) hits.push(p.slice(env.root.length));
      };
      walk(root);
      return hits;
    };
    const out = join(env.root, 'sorties');
    mkdirSync(out);
    await app.call('backup.create', { destination: join(out, 'espace.posbackup'), password: 'mot-de-passe-de-test' });
    await app.call('backup.exportData', { destination: join(out, 'export.json'), password: 'mot-de-passe-de-test' });
    const unz = join(env.root, 'sauvegarde-ouverte');
    // Sauvegarde chiffrée (SEC-01) : le contenu ZIP en clair est reconstitué en mémoire pour le scan.
    const clearZip = join(env.root, 'sauvegarde-claire.zip');
    writeFileSync(clearZip, (await decryptPayload(join(out, 'espace.posbackup'), { password: 'mot-de-passe-de-test' })).plain);
    if (process.platform === 'win32') {
      // Windows : `unzip` n'est pas fourni (Git pour Windows ne l'embarque pas) ; même extraction par le lecteur ZIP du produit.
      const reader = ZipReader.open(clearZip);
      try {
        for (const entry of reader.entries) {
          if (entry.name.endsWith('/')) { mkdirSync(join(unz, entry.name), { recursive: true }); continue; }
          mkdirSync(dirname(join(unz, entry.name)), { recursive: true });
          writeFileSync(join(unz, entry.name), reader.read(entry));
        }
      } finally { reader.close(); }
    } else {
      execFileSync('unzip', ['-q', '-o', clearZip, '-d', unz]);
    }
    const history = JSON.stringify(await app.call('history.list', { limit: 1000 }));
    app.currentSession!.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    // Le coffre garde la forme liée (`bindSecret`) chiffrée puis en base64 : décodée ici pour prouver que l'essai détecte le jeton là où il est.
    const vault = JSON.parse(readFileSync(join(env.settingsDir, 'secrets-revue.json'), 'utf8')) as { secrets: Record<string, string> };
    const inSettings = Object.entries(vault.secrets)
      .filter(([, v]) => Buffer.from(v, 'base64').toString('utf8').includes(TOKEN))
      .map(([k]) => `secrets-revue.json:${k}`);
    const inWorkspace = scan(dir);
    const inOut = scan(out);
    const inBackup = scan(unz);
    const backupFiles = readdirSync(unz, { recursive: true }).length;
    console.log(`REVUE-M2-U4 réglages (coffre) : ${JSON.stringify(inSettings)} ; espace : ${JSON.stringify(inWorkspace)} ; sauvegarde et export : ${JSON.stringify(inOut)} ; sauvegarde décompressée (${backupFiles} entrées) : ${JSON.stringify(inBackup)} ; historique : ${history.includes(TOKEN)}`);
    expect(inSettings.length).toBe(1);
    expect([inWorkspace, inOut, inBackup, history.includes(TOKEN)]).toEqual([[], [], [], false]);
  });

  it('U5 : précisions `connectors.*` sur les API réelles : portée du projet de la connexion ; réglages en administration', async () => {
    const { app, alpha, beta, account, asOwner } = await setup();
    const CONFIG = { typeKey: 'action', idColumn: 'Référence', fields: [{ target: 'title', column: 'Titre', master: 'project' }] };
    const mk = (projectId: string, label: string) =>
      app.call('connectors.create', { projectId, kind: 'spreadsheet', label, remote: { kind: 'webdav', url: `https://serveur.exemple/dav/${label}.csv`, auth: 'bearer' }, spreadsheet: CONFIG } as never);
    const cA = (await mk(alpha.id, 'a')) as { id: string; rev: number };
    const cB = (await mk(beta.id, 'b')) as { id: string; rev: number };
    const calls = (c: { id: string; rev: number }) => ({
      get: app.call('connectors.get', { id: c.id }),
      setSecret: app.call('connectors.setSecret', { id: c.id, secret: 'xxxx' }),
      clearSecret: app.call('connectors.clearSecret', { id: c.id }),
      setPolicy: app.call('connectors.setPolicy', { id: c.id, rev: c.rev, policy: { mode: 'confirm' } } as never),
      catalog: app.call('connectors.catalog'),
    });
    const run = async (c: { id: string; rev: number }) => {
      const out: Record<string, string> = {};
      for (const [k, p] of Object.entries(calls(c))) out[k] = await code(p);
      return out;
    };
    await account('Rui', [{ permissions: [READS, WRITES], scope: { kind: 'project', projectId: alpha.id } }]);
    const ruiA = await run(cA);
    await asOwner();
    await account('Ada', [{ permissions: [READS, WRITES, ADMIN], scope: { kind: 'project', projectId: alpha.id } }]);
    const adaA = await run(cA);
    const adaB = await run(cB);
    console.log(`REVUE-M2-U5 Rui (lecture, écriture sur Alpha) connexion d’Alpha ${JSON.stringify(ruiA)}\nREVUE-M2-U5 Ada (+ administration sur Alpha) connexion d’Alpha ${JSON.stringify(adaA)} ; connexion de Bêta ${JSON.stringify(adaB)}`);
    expect([ruiA.get, ruiA.setSecret, ruiA.clearSecret, ruiA.setPolicy, ruiA.catalog]).toEqual(['OK', 'FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN', 'OK']);
    expect([adaA.setSecret, adaA.clearSecret]).not.toContain('FORBIDDEN');
    expect([adaB.get, adaB.setSecret, adaB.clearSecret, adaB.setPolicy]).toEqual(['FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN', 'FORBIDDEN']);
  });
});

describe('revue M2 K — horodatage logique hybride', () => {
  it('U6 : propriétés sur 30 000 événements aléatoires (3 nœuds, horloges décalées qui reculent) ; entrées distantes non validées', () => {
    let seed = 20260928;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    const nodes = ['a', 'B', 'c_1'];
    const clocks: Record<string, Hlc> = Object.fromEntries(nodes.map((n) => [n, initialHlc(n)]));
    const phys: Record<string, number> = { a: 1_000_000, B: 1_002_000, c_1: 997_000 };
    const emitted: Hlc[] = [];
    let localViolations = 0;
    let causalViolations = 0;
    let driftRefusals = 0;
    for (let i = 0; i < 30_000; i++) {
      const n = nodes[Math.floor(rnd() * nodes.length)]!;
      phys[n] = phys[n]! + Math.floor(rnd() * 3) - 1 + (rnd() < 0.01 ? -100 : 0) + (rnd() < 0.01 ? 100 : 0);
      const prev = clocks[n]!;
      let next: Hlc;
      if (emitted.length > 0 && rnd() < 0.5) {
        const remote = emitted[Math.floor(rnd() * emitted.length)]!;
        try {
          next = receive(prev, remote, phys[n]!);
        } catch {
          driftRefusals++;
          continue;
        }
        if (compareHlc(remote, next) >= 0) causalViolations++;
      } else next = tick(prev, phys[n]!);
      if (compareHlc(prev, next) >= 0) localViolations++;
      clocks[n] = next;
      emitted.push(next);
    }
    const texts = emitted.map(formatHlc);
    const unique = new Set(texts).size;
    const textOrder = [...texts].sort();
    const compareOrder = [...emitted].sort(compareHlc).map(formatHlc);
    // Égalité départagée par le nœud.
    const tie = [
      { wall: 5, counter: 1, node: 'b' },
      { wall: 5, counter: 1, node: 'B' },
      { wall: 5, counter: 1, node: 'a' },
    ].sort(compareHlc).map((h) => h.node);
    // Dérive : exactement la limite acceptée, une milliseconde de plus refusée.
    const atLimit = receive({ wall: 0, counter: 0, node: 'a' }, { wall: 1000 + 300_000, counter: 0, node: 'b' }, 1000);
    const over = (() => {
      try {
        receive({ wall: 0, counter: 0, node: 'a' }, { wall: 1001 + 300_000, counter: 0, node: 'b' }, 1000);
        return 'accepté';
      } catch (e) {
        return (e as Error).name;
      }
    })();
    // M2-K-5 : compteur distant NaN, négatif ou fractionnaire refusé par `receive` (et compteur local par `tick`).
    const refusal = (f: () => unknown) => {
      try {
        return JSON.stringify(f());
      } catch (e) {
        return `${(e as Error).name}: ${(e as Error).message}`;
      }
    };
    const nan = refusal(() => receive({ wall: 1000, counter: 0, node: 'a' }, { wall: 1000, counter: Number.NaN, node: 'b' }, 1000));
    const neg = refusal(() => receive({ wall: 0, counter: 0, node: 'a' }, { wall: 1000, counter: -7, node: 'b' }, 500));
    const frac = refusal(() => receive({ wall: 0, counter: 0, node: 'a' }, { wall: 1000, counter: 1.5, node: 'b' }, 500));
    const afterNan = 'sans objet';
    const formatNan = refusal(() => tick({ wall: 1000, counter: Number.NaN, node: 'a' }, 1000));
    void formatHlc;
    console.log(
      `REVUE-M2-U6 événements ${emitted.length} ; violations locales ${localViolations} ; causales ${causalViolations} ; refus de dérive ${driftRefusals} ; uniques ${unique} ; ordre texte = ordre compareHlc : ${JSON.stringify(textOrder) === JSON.stringify(compareOrder)}\n` +
        `REVUE-M2-U6 égalité (5,1) triée par nœud : ${tie.join(' < ')} ; dérive à la limite : ${JSON.stringify(atLimit)} ; +1 ms : ${over}\n` +
        `REVUE-M2-U6 receive compteur NaN → ${JSON.stringify(nan)} (puis tick → ${JSON.stringify(afterNan)}, formatHlc → ${formatNan}) ; négatif → ${JSON.stringify(neg)} ; fractionnaire → ${JSON.stringify(frac)}`,
    );
    expect([localViolations, causalViolations, unique]).toEqual([0, 0, emitted.length]);
    expect(textOrder).toEqual(compareOrder);
    expect(tie).toEqual(['B', 'a', 'b']);
    expect(over).toBe('HlcError');
    expect([nan, neg, frac, formatNan]).toEqual(['HlcError: Compteur invalide : NaN.', 'HlcError: Compteur invalide : -7.', 'HlcError: Compteur invalide : 1.5.', 'HlcError: Compteur invalide : NaN.']);
  });
});

describe('revue M2 K — point en HTTPS', () => {
  it('U7 : chemin TLS du squelette (non couvert par les tests de K) : hors de la boucle locale avec certificat, jeton exigé', async () => {
    const ip = Object.values(networkInterfaces())
      .flat()
      .find((i) => i && i.family === 'IPv4' && !i.internal)?.address;
    if (!ip) return;
    env = testEnv();
    const key = join(env.root, 'cle.pem');
    const cert = join(env.root, 'cert.pem');
    mkdirSync(env.root, { recursive: true });
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=point-revue'], { stdio: 'ignore' });
    const clear = (() => {
      try {
        createSyncServer({ token: TOKEN, host: ip });
        return 'créé';
      } catch (e) {
        return (e as Error).message;
      }
    })();
    const srv = createSyncServer({ token: TOKEN, host: ip, tls: { cert: readFileSync(cert, 'utf8'), key: readFileSync(key, 'utf8') } });
    await new Promise<void>((r) => srv.listen(0, ip, () => r()));
    const port = (srv.address() as AddressInfo).port;
    const get = (auth?: string) =>
      new Promise<string>((done, fail) => {
        const req = httpsRequest({ host: ip, port, path: '/v1/health', method: 'GET', rejectUnauthorized: false, headers: auth ? { authorization: auth } : {} }, (res) => {
          let body = '';
          res.on('data', (d: Buffer) => (body += String(d)));
          res.on('end', () => done(`${res.statusCode} ${body}`));
        });
        req.on('error', fail);
        req.end();
      });
    try {
      const none = await get();
      const ok = await get(`Bearer ${TOKEN}`);
      console.log(`REVUE-M2-U7 sans TLS sur ${ip} : ${clear}\nREVUE-M2-U7 HTTPS sans jeton : ${none}\nREVUE-M2-U7 HTTPS avec jeton : ${ok}`);
      expect(clear).toMatch(/sans HTTPS refusée/);
      expect(none.startsWith('401')).toBe(true);
      expect(ok.startsWith('200')).toBe(true);
    } finally {
      srv.close();
    }
  });
});

/**
 * Mandat D-288, tranche s36a1 (S36-a ; UC-03, UC-22, UC-27, UC-37 ; D-302, D-303) — export du dossier complet d'un projet par
 * l'appel public `backup.exportProjectDossier`, sur une application backend réelle, espace et dossier partagé temporaires.
 *
 * Jeu « Déménagement » de F1A (`seedDemenagement`, `seedExtras`) : document à deux versions, pièce de carte, brouillon qui
 * reprend du texte parlé, ancienne citation d'enregistrement, enregistrement et transcription (tables du poste), messagerie du
 * projet, lien vers un autre projet. En plus : version rédigée (copie de travail enregistrée), circuit de visa avec un visa reçu,
 * pièces du dossier partagé de l'entreprise retirées, modifiées, remplacées par un lien.
 *
 * Lecture par un **lecteur indépendant de Project OS** : Python `zipfile` (`python3 -I`), présent sur le poste d'essai. S'il
 * manque, l'essai échoue en le disant : il est alors « non joué », jamais « préexistant ».
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { decryptPayload, peekPosencHeader } from '../../src/backend/modules/backup/crypto';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { DOSSIER_PHASES } from '../../src/core/backup/dossier';
import { formatDateFr } from '../../src/core/domain/dates';
import { visaLine } from '../../src/core/doc-reviews';
import { escapeXml } from '../../src/core/documents/xml';
import { OLD_CITATION, SPOKEN_TEXT, MAIL_SUBJECT, poste, seedDemenagement, seedExtras, sql, testEnv, type TestEnv } from './f1a-montage';

let env: TestEnv;
afterEach(() => env?.cleanup());

const PASSWORD = 'Claire-dossier-2026';
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

/** Lecteur indépendant : Python `zipfile`. Rend les entrées, leur empreinte SHA-256, et `testzip()` (CRC de chaque entrée). */
function readZip(path: string): { bad: string | null; entries: Record<string, { size: number; sha256: string }>; text: Record<string, string> } {
  const script = [
    'import hashlib, json, sys, zipfile',
    'z = zipfile.ZipFile(sys.argv[1])',
    'out = {"bad": z.testzip(), "entries": {}, "text": {}}',
    'for i in z.infolist():',
    '    data = z.read(i.filename)',
    '    out["entries"][i.filename] = {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()}',
    '    if not i.filename.startswith("documents/"): out["text"][i.filename] = data.decode("utf-8")',
    'print(json.dumps(out))',
  ].join('\n');
  let raw: string;
  try {
    raw = execFileSync('python3', ['-I', '-c', script, path], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  } catch (e) {
    throw new Error(`Lecteur indépendant (python3 zipfile) indisponible ou en échec : essai NON JOUÉ. ${(e as Error).message}`);
  }
  return JSON.parse(raw);
}

/** Lignes de `journal.csv` relues par le module `csv` de Python (cellules multilignes comprises), en-tête exclu. */
function csvRows(path: string): string[][] {
  const script = 'import csv, io, json, sys, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nt = z.read("journal.csv").decode("utf-8-sig")\nprint(json.dumps(list(csv.reader(io.StringIO(t, newline=""), delimiter=";"))))';
  return (JSON.parse(execFileSync('python3', ['-I', '-c', script, path], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })) as string[][]).slice(1);
}

const failure = async (p: Promise<unknown>): Promise<{ code: string; message: string }> => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('L’appel aurait dû être refusé.');
};

const projectHead = (app: BackendApp, projectId: string) => sql<{ n: number; last: number | null }>(app, 'SELECT count(*) AS n, max(seq) AS last FROM events WHERE project_id = ?', projectId)[0];

describe('s36a1 : exporter le dossier complet d’un projet', () => {
  it('chiffré puis en clair : lu par un lecteur tiers, toutes les versions et leurs empreintes, visas, journal, ce qui n’est pas repris, pièces en panne', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
    // Dossier partagé de l'entreprise réglé avant les documents : leurs pièces y sont rangées.
    const share = join(env.root, 'Documents partages');
    mkdirSync(share, { recursive: true });
    await call('documents.setFolder', { folderPath: share });
    const seed = await seedDemenagement(app, env);
    const extras = await seedExtras(app, seed);
    // Événement ancien du projet qui cite l'extrait d'enregistrement en clair : présent dans la base brute (le CSV brut du Journal
    // le reproduirait), neutralisé par la collecte.
    const session = app.requireSession();
    session.tx(() => session.record({ projectId: seed.projectId, entityKind: 'proposal', entityId: extras.citedProposalId, action: 'updated', data: { sourceExcerpt: `Assistant « Assistant de réunion » — « ${OLD_CITATION} »` } }));
    expect(sql<{ n: number }>(app, 'SELECT count(*) AS n FROM events WHERE project_id = ? AND data LIKE ?', seed.projectId, `%${OLD_CITATION}%`)[0]!.n).toBeGreaterThan(0);
    const src = join(env.root, 'sources-dossier');
    mkdirSync(src, { recursive: true });

    // Version rédigée : la copie de travail du plan est modifiée hors de Project OS puis enregistrée.
    const plan = await call('documents.get', { documentId: seed.items.document });
    writeFileSync(plan.workingPath, 'Plan version trois, modifiée hors de Project OS\n');
    await call('documents.syncExternal', { documentId: seed.items.document });
    const planNow = await call('documents.get', { documentId: plan.item.id });
    expect(planNow.versions.map((v: { source: string }) => v.source)).toEqual(['imported', 'imported', 'external']);

    // Titre hostile et pièces en panne (dossier partagé) : retirée, autre contenu de même taille, autre taille, lien.
    const mkDoc = async (title: string, text: string) => {
      const f = join(src, `${sha(title).slice(0, 8)}.txt`);
      writeFileSync(f, text);
      const d = await call('documents.importFile', { projectId: seed.projectId, typeKey: 'document', sourcePath: f, title });
      return (await call('documents.get', { documentId: d.item.id })) as { item: { id: string; ref: string }; versions: { absolutePath: string; sha256: string; size: number }[] };
    };
    const hostile = await mkDoc('<script>alert("x")</script> & « Bail »', 'Bail signé\n');
    const removed = await mkDoc('Procès-verbal retiré', 'PV de recette\n');
    const sameSize = await mkDoc('Devis modifié', 'Devis 1200 euros\n');
    const otherSize = await mkDoc('Inventaire allongé', 'Inventaire\n');
    const linked = await mkDoc('Pièce remplacée par un lien', 'Original\n');
    for (const d of [hostile, removed, sameSize, otherSize, linked]) expect(d.versions[0]!.absolutePath.startsWith(share)).toBe(true);

    // Circuit de visa sur la version 2 du plan, un visa reçu inscrit avec sa source.
    const opened = await call('docReview.open', { documentId: plan.item.id, versionId: planNow.versions[1].id, version: 2, reviewers: [{ accountId: null, name: 'Marie Martin' }, { accountId: null, name: 'Lucie' }] });
    await call('docReview.inscribeVisa', { reviewerId: opened.circuits[0].reviewers[0].id, verdict: 'favorable', source: 'courriel du 3 décembre' });
    // Second circuit (cadrage § 3.7 : deux circuits) : le premier est clos, un autre est ouvert sur la version 3 (rédigée).
    await call('docReview.close', { circuitId: opened.circuits[0].id });
    const second = await call('docReview.open', { documentId: plan.item.id, versionId: planNow.versions[2].id, version: 3, reviewers: [{ accountId: null, name: 'Paul Durand' }] });
    const secondCircuit = second.circuits.find((c: { state: string }) => c.state === 'open');
    await call('docReview.inscribeVisa', { reviewerId: secondCircuit.reviewers[0].id, verdict: 'unfavorable', reason: 'Article 4 à revoir', source: 'réunion du 8 décembre' });

    // --- 1. Forme chiffrée (POSENC genre `dossier`), avant toute panne.
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const before = projectHead(app, seed.projectId);
    const enc = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.posdossier'), password: PASSWORD });
    expect(enc).toMatchObject({ encrypted: true, replaced: false, project: { id: seed.projectId, name: 'Déménagement' } });
    expect(enc.counts).toMatchObject({ documents: 6, versions: 8, pieces: 8, missing: 0, altered: 0, unverified: 0, circuits: 2, visas: 2 });
    expect(peekPosencHeader(enc.path)).toMatchObject({ format: 'project-os/encrypted', kind: 'dossier' });
    const raw = readFileSync(enc.path);
    expect(raw.includes(Buffer.from('dossier.json'))).toBe(false);
    expect(raw.includes(Buffer.from('Plan version'))).toBe(false);
    const { plain } = await decryptPayload(enc.path, { password: PASSWORD });
    const decrypted = join(env.root, 'dechiffre.zip');
    writeFileSync(decrypted, plain);
    const z1 = readZip(decrypted);
    expect(z1.bad).toBeNull();
    expect(Object.keys(z1.entries)).toEqual(expect.arrayContaining(['LISEZMOI.txt', 'index.html', 'dossier.json', 'journal.csv']));
    // Mauvais mot de passe : illisible.
    await expect(decryptPayload(enc.path, { password: 'pas-le-bon-mot' })).rejects.toBeTruthy();

    // Rien n'est écrit dans l'historique du projet ; l'événement d'espace dit la forme et le chemin (chiffré).
    expect(projectHead(app, seed.projectId)).toEqual(before);
    const traces = () => sql<{ project_id: string | null; data: string }>(app, "SELECT project_id, data FROM events WHERE action = 'dossier.exported' ORDER BY seq");
    expect(traces()).toHaveLength(1);
    expect(traces()[0]!.project_id).toBeNull();
    expect(JSON.parse(traces()[0]!.data)).toMatchObject({ projectId: seed.projectId, encrypted: true, path: enc.path, fileName: 'demenagement.posdossier' });

    // --- 2. Pannes du dossier partagé, puis forme en clair (archive ZIP standard).
    rmSync(removed.versions[0]!.absolutePath, { force: true });
    const ss = sameSize.versions[0]!;
    writeFileSync(ss.absolutePath, 'Devis 9900 euros\n');
    writeFileSync(otherSize.versions[0]!.absolutePath, 'Inventaire complété avec trois lignes\n');
    const target = join(env.root, 'hors-dossier-secret.txt');
    writeFileSync(target, 'SECRET-HORS-DOSSIER\n');
    const lk = linked.versions[0]!.absolutePath;
    rmSync(lk, { force: true });
    symlinkSync(target, lk);

    const clear = await call('backup.exportProjectDossier', { projectId: seed.projectId, destination: join(out, 'demenagement.zip'), plain: true });
    expect(clear.encrypted).toBe(false);
    expect(clear.counts).toMatchObject({ documents: 6, versions: 8, pieces: 5, missing: 1, altered: 2, unverified: 1 });
    const z = readZip(clear.path);
    expect(z.bad).toBeNull();
    const data = JSON.parse(z.text['dossier.json']!);
    expect(data).toMatchObject({ format: 'project-os/project-dossier', formatVersion: 1, encrypted: false, project: { id: seed.projectId, name: 'Déménagement' } });

    // Toutes les versions de chaque document, chaque pièce copiée avec l'empreinte enregistrée (ou marquée).
    const versionsInDb = sql<{ id: string; sha256: string }>(app, 'SELECT id, sha256 FROM document_versions WHERE project_id = ? ORDER BY id', seed.projectId);
    expect(data.pieces.map((p: { versionId: string }) => p.versionId).sort()).toEqual(versionsInDb.map((v) => v.id));
    const states = new Map<string, string>(data.pieces.map((p: { versionId: string; state: string }) => [p.versionId, p.state]));
    for (const p of data.pieces as { entry: string | null; sha256: string; state: string; versionId: string }[]) {
      if (p.state === 'copied') expect(z.entries[p.entry!]?.sha256, p.entry!).toBe(p.sha256);
      else if (p.state === 'altered-copied') expect(z.entries[p.entry!]?.sha256).not.toBe(p.sha256);
      else expect(p.entry).toBeNull();
    }
    const stateOf = (d: { item: { id: string } }) => data.pieces.find((p: { documentId: string }) => p.documentId === d.item.id).state;
    expect([stateOf(removed), stateOf(sameSize), stateOf(otherSize), stateOf(linked)]).toEqual(['missing', 'altered-copied', 'altered', 'unverified']);
    expect([...states.values()].filter((s) => s === 'copied')).toHaveLength(4);
    // Le lien n'est jamais suivi : le contenu visé n'est nulle part dans l'archive.
    expect(readFileSync(clear.path).includes(Buffer.from('SECRET-HORS-DOSSIER'))).toBe(false);
    expect(Object.values(z.entries).some((e) => e.sha256 === sha('SECRET-HORS-DOSSIER\n'))).toBe(false);

    // Tables : la règle du fichier du projet ; aucune table propre au poste ; texte parlé absent, citation neutralisée.
    const tableNames: string[] = data.tables.map((t: { name: string }) => t.name);
    for (const t of stationDataOf(app.modules).tables) expect(tableNames, t).not.toContain(t);
    expect(tableNames).not.toContain('recordings');
    expect(tableNames).not.toContain('recording_transcripts');
    for (const name of ['dossier.json', 'journal.csv', 'index.html', 'LISEZMOI.txt']) {
      expect(z.text[name], name).not.toContain(SPOKEN_TEXT);
      expect(z.text[name], name).not.toContain(OLD_CITATION);
      expect(z.text[name], name).not.toContain(MAIL_SUBJECT);
    }
    expect(data.notCarried).toMatchObject({ meeting_minutes_drafts: 1, 'station:recordings': 1, 'station:recording_transcripts': 1, card_files: 1, links: 1 });

    // Événements : ceux du projet seulement ; journal.csv en a autant de lignes, mêmes libellés que l'écran.
    const evTable = data.tables.find((t: { name: string }) => t.name === 'events');
    const pi = evTable.columns.indexOf('project_id');
    expect(evTable.rows.every((r: unknown[]) => r[pi] === seed.projectId)).toBe(true);
    expect(z.text['journal.csv']!.startsWith('﻿')).toBe(true);
    const rows = csvRows(clear.path);
    expect(rows).toHaveLength(evTable.rows.length);
    expect(rows).toHaveLength(clear.counts.events);
    const otherIds = new Set(sql<{ id: string }>(app, 'SELECT id FROM items WHERE project_id = ?', seed.otherId).map((r) => r.id));
    expect(rows.some((r) => otherIds.has(r[8]!))).toBe(false);
    expect(rows.map((r) => r[5])).toContain('Création');
    expect(rows.map((r) => r[4])).toContain(`${hostile.item.ref} <script>alert("x")</script> & « Bail »`);

    // Index : textes échappés, aucun script, liens vers les entrées seulement ; visa = `visaLine` ; pièces en panne dites.
    const html = z.text['index.html']!;
    expect(html).not.toMatch(/<script/i);
    expect(html).toContain(escapeXml('<script>alert("x")</script> & « Bail »'));
    for (const href of [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!)) expect(Object.keys(z.entries), href).toContain(href.replace(/&amp;/g, '&'));
    const list = await call('docReview.list', { documentId: plan.item.id });
    const marie = list.circuits.find((c: { version: number }) => c.version === 2).reviewers[0];
    // Texte attendu calculé par `visaLine` (jamais écrit en dur : J4 peut changer la phrase) ; date du visa au jour UTC, dite comme telle.
    const expected = visaLine({ name: marie.name, verdict: marie.verdict, inscribed: marie.inscribed, source: marie.source, byName: marie.givenByName, date: `${formatDateFr(marie.givenAt.slice(0, 10))} (UTC)`, team: list.team });
    // Les faits viennent de la lecture de l'écran ; la phrase, de `visaLine` seule (D-298 : J4-b la changera).
    expect([marie.name, marie.verdict, marie.inscribed, marie.source, marie.givenByName]).toEqual(['Marie Martin', 'favorable', true, 'courriel du 3 décembre', 'Claire']);
    expect(html).toContain(escapeXml(expected));
    expect(html).toContain('Lucie : visa attendu');
    // Les deux circuits, chacun avec son état et la ligne de son visa calculée par `visaLine`.
    const paul = list.circuits.find((c: { version: number }) => c.version === 3).reviewers[0];
    expect(html).toContain(escapeXml(visaLine({ name: paul.name, verdict: paul.verdict, inscribed: paul.inscribed, source: paul.source, byName: paul.givenByName, date: `${formatDateFr(paul.givenAt.slice(0, 10))} (UTC)`, team: list.team })));
    expect(html).toContain('Version 2 — Circuit clos');
    expect(html).toContain('Version 3 — Circuit ouvert');
    expect(html).toContain('Ce qui n’est pas dans ce dossier');
    expect(html).toContain(`${escapeXml(removed.item.ref)} — Procès-verbal retiré, version 1, introuvable, non copiée`);
    expect(html).toContain('ne vaut pas preuve');
    for (const v of planNow.versions as { version: number; sha256: string }[]) expect(html).toContain(v.sha256);
    expect(html).toContain('Version 3');

    // Trace du dossier en clair : sans chemin.
    const clearTrace = JSON.parse(traces()[1]!.data);
    expect(clearTrace).toMatchObject({ encrypted: false, fileName: 'demenagement.zip' });
    expect(clearTrace.path).toBeUndefined();
    expect(projectHead(app, seed.projectId)).toEqual(before);
  }, 300_000);

  it('refus : forme absente ou double, nom chiffré en clair, destination dans l’espace, fichier existant ; remplacement confirmé', async () => {
    env = testEnv();
    const { app, directory } = await poste(env, 'Claire');
    const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
    const seed = await seedDemenagement(app, env);
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const base = { projectId: seed.projectId };
    expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(out, 'a.zip') }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(out, 'a.zip'), plain: true, password: PASSWORD }))).toMatchObject({ code: 'VALIDATION' });
    expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(out, 'chiffre.ZIP'), password: PASSWORD }))).toMatchObject({ code: 'VALIDATION' });
    for (const name of ['a.posdossier', 'a.POSEXPORT', 'a.posbackup']) {
      expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(out, name), plain: true })), name).toMatchObject({ code: 'VALIDATION' });
    }
    expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(directory, 'files', 'dossier.posdossier'), password: PASSWORD }))).toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(out)).toEqual([]);
    writeFileSync(join(out, 'existant.zip'), 'à garder');
    expect(await failure(call('backup.exportProjectDossier', { ...base, destination: join(out, 'existant.zip'), plain: true }))).toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(join(out, 'existant.zip'), 'utf8')).toBe('à garder');
    const r = await call('backup.exportProjectDossier', { ...base, destination: join(out, 'existant.zip'), plain: true, overwrite: true });
    expect(r.replaced).toBe(true);
    expect(readZip(r.path).bad).toBeNull();
    // Projet à la corbeille : refusé.
    const p = await call('projects.get', { id: seed.otherId });
    await call('projects.delete', { id: seed.otherId, rev: p.project.rev });
    expect((await call('projects.list', { deleted: 'only' })).map((x: { id: string }) => x.id)).toContain(seed.otherId);
    expect(await failure(call('backup.exportProjectDossier', { projectId: seed.otherId, destination: join(out, 'corbeille.zip'), plain: true }))).toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(out, 'corbeille.zip'))).toBe(false);
  }, 180_000);

  it('lien sur un dossier du chemin : non vérifiée, jamais suivi ; dossier partagé injoignable : tout « non vérifié », jamais « introuvable »', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
    const share = join(env.root, 'Partage');
    mkdirSync(share, { recursive: true });
    await call('documents.setFolder', { folderPath: share });
    const project = await call('projects.create', { name: 'Intranet', methodKey: 'exemple.demenagement' });
    const src = join(env.root, 'src');
    mkdirSync(src, { recursive: true });
    const mk = async (title: string, text: string) => {
      const f = join(src, `${sha(title).slice(0, 8)}.txt`);
      writeFileSync(f, text);
      const d = await call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: f, title });
      return (await call('documents.get', { documentId: d.item.id })) as { item: { id: string }; versions: { absolutePath: string }[] };
    };
    const linkedDir = await mk('Pièce derrière un dossier lié', 'Contenu lié\n');
    const normal = await mk('Pièce ordinaire', 'Contenu ordinaire\n');
    // Le dossier de la pièce est déplacé hors du partage et remplacé par un lien (jonction) vers lui.
    const pieceDir = join(linkedDir.versions[0]!.absolutePath, '..');
    const moved = join(env.root, 'ailleurs');
    renameSync(pieceDir, moved);
    symlinkSync(moved, pieceDir);
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const r1 = await call('backup.exportProjectDossier', { projectId: project.id, destination: join(out, 'lien.zip'), plain: true });
    const d1 = JSON.parse(readZip(r1.path).text['dossier.json']!);
    const st = (d: { pieces: { documentId: string; state: string }[] }, id: string) => d.pieces.find((p) => p.documentId === id)!.state;
    expect([st(d1, linkedDir.item.id), st(d1, normal.item.id)]).toEqual(['unverified', 'copied']);
    expect(readFileSync(r1.path).includes(Buffer.from('Contenu lié'))).toBe(false);
    // Dossier partagé injoignable (lecteur réseau coupé) : rien n'est prouvé absent.
    renameSync(share, `${share}-coupe`);
    const r2 = await call('backup.exportProjectDossier', { projectId: project.id, destination: join(out, 'coupe.zip'), plain: true });
    expect(r2.counts).toMatchObject({ versions: 2, pieces: 0, missing: 0, unverified: 2 });
    expect(readZip(r2.path).bad).toBeNull();
  }, 180_000);

  it('annulation entre deux pièces : rien à la destination, aucun temporaire, aucune trace', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
    const project = await call('projects.create', { name: 'Intranet', methodKey: 'exemple.demenagement' });
    const src = join(env.root, 'src');
    mkdirSync(src, { recursive: true });
    // Pièces volumineuses : plusieurs blocs de 256 Kio chacune, l'écriture rend la main entre deux blocs.
    for (const n of [1, 2, 3]) {
      const f = join(src, `gros-${n}.txt`);
      writeFileSync(f, Buffer.alloc(3 * 1024 * 1024, `bloc ${n} `));
      await call('documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: f, title: `Gros document ${n}` });
    }
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    const dest = join(out, 'intranet.posdossier');
    const running = call('backup.exportProjectDossier', { projectId: project.id, destination: dest, password: PASSWORD }).then(
      () => null,
      (e: { code: string }) => e,
    );
    for (let i = 0; i < 5000; i++) {
      const p = await call('backup.progress');
      if (p?.phase === DOSSIER_PHASES.pieces && p.doneBytes > 0) break;
      await new Promise((r) => setImmediate(r));
    }
    expect((await call('backup.cancel')).cancelled).toBe(true);
    expect(await running).toMatchObject({ code: 'CANCELLED' });
    expect(readdirSync(out)).toEqual([]);
    expect(sql(app, "SELECT 1 FROM events WHERE action = 'dossier.exported'")).toEqual([]);
  }, 180_000);

  it('espace d’équipe simulé : un compte sans le droit d’administration est refusé, rien n’est écrit', async () => {
    env = testEnv();
    const { app } = await poste(env, 'Claire');
    const call = app.call.bind(app) as (m: string, p?: unknown) => Promise<any>;
    const project = await call('projects.create', { name: 'Intranet', methodKey: 'exemple.demenagement' });
    const owner = await call('access.enableTeam', { confirm: true });
    const lecture = await call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: project.id } }] });
    const lecteur = await call('access.createAccount', { name: 'Marie Martin' });
    await call('access.assign', { accountId: lecteur.id, roleId: lecture.id, scope: { kind: 'project', projectId: project.id } });
    await call('access.selectAccount', { accountId: lecteur.id });
    const out = join(env.root, 'sorties');
    mkdirSync(out, { recursive: true });
    expect(await failure(call('backup.exportProjectDossier', { projectId: project.id, destination: join(out, 'refus.zip'), plain: true }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(readdirSync(out)).toEqual([]);
    await call('access.selectAccount', { accountId: owner.currentAccount.id });
    const r = await call('backup.exportProjectDossier', { projectId: project.id, destination: join(out, 'admin.zip'), plain: true });
    expect(readZip(r.path).bad).toBeNull();
  }, 180_000);
});

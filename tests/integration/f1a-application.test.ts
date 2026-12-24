/**
 * F1A étape 4 (UC-42 partiel, UC-03 partiel, UC-37, UC-14, UC-36) — application du fichier du projet dans un autre espace
 * individuel : mêmes lignes et mêmes identifiants, auteurs d'origine conservés, une seule trace de réception au nom du receveur,
 * rien d'écrasé, une transaction, l'espace du receveur se rouvre et se sauvegarde. Deux applications distinctes dans un même
 * processus (postes simulés).
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { applyProjectFile } from '../../src/backend/modules/projectfile/apply';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { makeJudge } from '../../src/backend/modules/projectfile/judge';
import { PosError } from '../../src/core/contracts/errors';
import { readProjectFile } from '../../src/backend/modules/projectfile/read';
import { collectProject } from '../../src/backend/modules/projectfile/select';
import { recognizes, signerOf, forge, forgeText, hostileKit, poste, setCell, spaceFingerprint, table, type Kit, type TestEnv } from './f1a-montage';
import { chantier } from '../fixtures/chantier-type';

const call = (x: BackendApp, m: string, p?: unknown): Promise<any> => (x.call as (m: string, p?: unknown) => Promise<any>).call(x, m, p);
let kit: Kit;
let env: TestEnv;
let a: BackendApp;
let b: BackendApp;
let projectId: string;

beforeAll(async () => {
  kit = await hostileKit();
  ({ env, a, b } = kit);
  projectId = kit.seed.projectId;
}, 180_000);
afterAll(() => env?.cleanup());

const inspectSha = async (path: string) => (await call(b, 'projectfile.inspect', { filePath: path })).bodySha256 as string;
const apply = async (x: BackendApp, path: string) => {
  const sha = (await call(x, 'projectfile.inspect', { filePath: path })).bodySha256;
  return call(x, 'projectfile.apply', { filePath: path, expected: { bodySha256: sha, signerFingerprint: await signerOf(x, path) } });
};
/** Lignes du projet telles que le fichier les reprend, par table. */
const rowsByTable = (x: BackendApp, id: string) => Object.fromEntries(collectProject(x.requireSession().db, x.modules, id).tables.map((t) => [t.name, t]));
/** Table rendue comparable : lignes triées sans les colonnes données. */
const comparable = (t: { columns: string[]; rows: unknown[][] }, drop: string[] = []) => {
  const keep = t.columns.map((c, i) => [c, i] as const).filter(([c]) => !drop.includes(c));
  return t.rows.map((r) => JSON.stringify(keep.map(([, i]) => r[i]))).sort();
};

describe('F1A — application dans un autre espace', () => {
  it('Paul → Marie : mêmes lignes, mêmes identifiants, mêmes auteurs, un seul événement de réception', async () => {
    const sha = await inspectSha(kit.goodPath);
    const r = await call(b, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: sha, signerFingerprint: await signerOf(b, kit.goodPath) } });
    expect(r).toMatchObject({ projectId, name: 'Déménagement', bodySha256: sha, createdBy: { name: 'Paul' }, origin: { workspaceName: 'Espace de Paul' }, methodAdded: false });
    const fromA = rowsByTable(a, projectId);
    const atB = rowsByTable(b, projectId);
    expect(Object.keys(atB).sort()).toEqual(Object.keys(fromA).sort());
    for (const name of Object.keys(fromA)) {
      if (name === 'events') continue;
      expect(comparable(atB[name]!, name === 'project_migrations' ? ['event_seq'] : []), name).toEqual(comparable(fromA[name]!, name === 'project_migrations' ? ['event_seq'] : []));
    }
    // Événements : ceux d'origine, dans l'ordre, avec leurs colonnes (sans seq) ; un seul de plus, celui de la réception.
    const eventsA = fromA['events']!;
    const eventsB = atB['events']!;
    const received = eventsB.rows.filter((row) => row[eventsB.columns.indexOf('entity_kind')] === 'project_file');
    expect(received).toHaveLength(1);
    const original = eventsB.rows.filter((row) => row[eventsB.columns.indexOf('entity_kind')] !== 'project_file');
    expect(JSON.stringify(original)).toBe(JSON.stringify(eventsA.rows));
    // Auteurs d'origine conservés ; la réception est au nom du receveur.
    const who = (row: unknown[], c: string) => row[eventsB.columns.indexOf(c)];
    expect(new Set(original.map((e) => who(e, 'actor_name')))).toEqual(new Set(['Paul']));
    expect(who(received[0]!, 'actor_name')).toBe('Marie');
    expect(who(received[0]!, 'action')).toBe('received');
    expect(who(received[0]!, 'entity_id')).toBe(projectId);
    // Numéros locaux nouveaux, croissants, dans l'ordre d'origine.
    const seqs = b.requireSession().db.all<{ seq: number; id: string }>('SELECT seq, id FROM events WHERE project_id = ? ORDER BY seq', projectId);
    expect(seqs.slice(0, original.length).map((e) => e.id)).toEqual(original.map((e) => who(e, 'id')));
  });

  it('l’événement de réception : texte fixe en français, nombres et identifiants seulement, ni nom d’espace ni nom de personne', async () => {
    const ev = b.requireSession().db.get<{ data: string; changes: string }>("SELECT data, changes FROM events WHERE entity_kind = 'project_file' AND project_id = ?", projectId)!;
    const data = JSON.parse(ev.data);
    expect(data.summary).toBe('Fichier du projet repris dans cet Espace de travail.');
    expect(data).toMatchObject({ originWorkspaceId: expect.stringMatching(/^[0-9a-f-]{36}$/), authorId: expect.any(String), events: expect.any(Number), head: { eventId: expect.any(String), at: expect.any(String) } });
    expect(ev.data).not.toMatch(/Paul|Marie|Espace de (?!travail)|Déménagement/);
    expect(ev.changes).toBe('[]');
    // Le Journal montre un libellé français, jamais le mot brut.
    const hist = (await call(b, 'history.list', { projectId, limit: 500 })).find((e: any) => e.entityKind === 'project_file');
    expect(hist).toMatchObject({ action: 'received', actorName: 'Marie' });
  });

  it('les références lisibles sont les mêmes : éléments, liens, réunion, document', async () => {
    const itemsA = await call(a, 'items.list', { projectId });
    const itemsB = await call(b, 'items.list', { projectId });
    expect(itemsB.map((i: any) => [i.id, i.ref, i.title])).toEqual(itemsA.map((i: any) => [i.id, i.ref, i.title]));
    // Le lien vers l'autre projet n'est pas repris : seul le lien interne voyage.
    expect((await call(b, 'links.list', { projectId })).map((l: any) => l.id)).toEqual([kit.seed.ids.link]);
    expect((await call(b, 'meetings.list', { projectId })).length).toBe((await call(a, 'meetings.list', { projectId })).length);
    expect((await call(b, 'projects.get', { id: projectId })).project).toMatchObject({ code: 'DEM', methodKey: 'exemple.demenagement' });
  });

  it('les auteurs sont inscrits parmi les personnes vues ; une ligne existante n’est jamais modifiée', async () => {
    const db = b.requireSession().db;
    const paul = db.get<{ id: string; name: string }>("SELECT id, name FROM actors WHERE name = 'Paul'");
    expect(paul).toBeTruthy();
    const marie = b.profile();
    expect(db.get<{ name: string }>('SELECT name FROM actors WHERE id = ?', marie.id)?.name).toBe('Marie');
  });

  it('second application du même fichier : déjà présent, rien n’est écrit', async () => {
    const before = spaceFingerprint(b.requireSession().db);
    const e = await call(b, 'projectfile.apply', { filePath: kit.goodPath, expected: { bodySha256: await inspectSha(kit.goodPath), signerFingerprint: await signerOf(b, kit.goodPath) } }).then(() => null, (x) => x);
    expect(e).toMatchObject({ code: 'CONFLICT', details: { reason: 'already_present' } });
    expect(spaceFingerprint(b.requireSession().db)).toBe(before);
  });

  it('l’espace se rouvre sans erreur d’intégrité et se sauvegarde après l’application', async () => {
    const dir = b.requireSession().info.directory;
    await call(b, 'workspace.close');
    await call(b, 'workspace.open', { directory: dir });
    expect((await call(b, 'projects.get', { id: projectId })).project.name).toBe('Déménagement');
    const backup = join(env.root, 'sauvegarde.posbackup');
    await call(b, 'backup.create', { destination: backup, password: 'un-mot-de-passe-long' });
    expect(readFileSync(backup).length).toBeGreaterThan(1000);
    // Réouverture après la sauvegarde, avec une migration vide : aucune erreur non plus.
    await call(b, 'workspace.close');
    await call(b, 'workspace.open', { directory: dir });
    expect((await call(b, 'items.list', { projectId })).length).toBeGreaterThan(5);
  });

  it('une carte supprimée reçue est restaurée par le receveur, au nom du receveur', async () => {
    const doomed = kit.seed.items.doomed;
    const item = await call(b, 'items.get', { id: doomed });
    expect(item.deletedAt).not.toBeNull();
    const restored = await call(b, 'items.restore', { id: doomed, rev: item.rev });
    expect(restored.deletedAt).toBeNull();
    const last = b.requireSession().db.get<{ actor_name: string; action: string }>('SELECT actor_name, action FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1', doomed)!;
    expect(last).toEqual({ actor_name: 'Marie', action: 'restored' });
  });
});

describe('F1A — retour arrière de la méthode (UC-14), méthode jointe, états du projet', () => {
  it('le projet à méthode migrée a le même retour arrière chez A et chez B, avant et après un événement postérieur', async () => {
    const id = kit.extras.migratedProjectId;
    const path = join(env.root, 'recus', 'migre.posprojet');
    await call(a, 'projectfile.build', { projectId: id, filePath: path, plain: true });
    await apply(b, path);
    const mig = async (x: BackendApp) => (await call(x, 'projects.migrations', { id })).map((m: any) => [m.fromVersion, m.toVersion, m.revertible]);
    expect(await mig(b)).toEqual(await mig(a));
  });

  it('un projet sans événement postérieur à la migration reste « annulable » chez B comme chez A', async () => {
    // Projet neuf chez A : migration, puis aucun autre événement.
    const p = await call(a, 'projects.create', { name: 'Migration seule', code: 'MSE', methodKey: 'builtin.simple', methodVersion: '1.3.0' });
    await call(a, 'projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.6.0' });
    const path = join(env.root, 'recus', 'mse.posprojet');
    await call(a, 'projectfile.build', { projectId: p.id, filePath: path, plain: true });
    await apply(b, path);
    const mig = async (x: BackendApp) => (await call(x, 'projects.migrations', { id: p.id })).map((m: any) => m.revertible);
    expect(await mig(a)).toEqual([true]);
    expect(await mig(b)).toEqual([true]);
    // Un événement postérieur chez B ne rend pas A annulable à tort, et inversement.
    const fresh = await call(b, 'projects.get', { id: p.id });
    await call(b, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Après réception' });
    expect(await mig(b)).toEqual([false]);
    expect(fresh.project.methodVersion).toBe('1.6.0');
  });

  it('reçu sans la version quittée : l’historique se lit, et le retour n’est pas proposé', async () => {
    for (const v of ['1.0.0', '1.1.0']) await call(a, 'methods.importDefinition', { definition: chantier(v) });
    const p = await call(a, 'projects.create', { name: 'Version quittée absente', code: 'VQA', methodKey: 'essai.chantier', methodVersion: '1.0.0' });
    await call(a, 'projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.1.0' });
    const path = join(env.root, 'recus', 'vqa.posprojet');
    await call(a, 'projectfile.build', { projectId: p.id, filePath: path, plain: true });
    await apply(b, path);
    const mig = async (x: BackendApp) => (await call(x, 'projects.migrations', { id: p.id })).map((m: any) => [m.fromVersion, m.toVersion, m.revertible]);
    expect(await mig(a)).toEqual([['1.0.0', '1.1.0', true]]);
    expect(await mig(b)).toEqual([['1.0.0', '1.1.0', false]]);
  });

  it('la méthode absente chez le receveur est jointe (publiée, d’origine « importée », immuable) ; déjà présente et identique, elle n’est pas touchée', async () => {
    const lea = (await poste(env, 'Léa')).app;
    await lea.call('workspace.close');
    // Espace sans la méthode d'exemple : on le crée à part.
    const bare = env.makeApp({ settingsDir: join(env.root, 'reglages-Zoe'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Zoé' });
    await bare.call('workspace.create', { directory: join(env.root, 'espaces', 'Zoe'), name: 'Espace de Zoé' });
    await recognizes(bare, kit.goodPath);
    const dbZ = bare.requireSession().db;
    expect(dbZ.get("SELECT 1 AS x FROM method_versions WHERE method_key = 'exemple.demenagement'")).toBeUndefined();
    const folder = join(env.root, 'partage-zoe');
    mkdirSync(folder, { recursive: true });
    await call(bare, 'documents.setFolder', { folderPath: folder });
    const r = await apply(bare, kit.goodPath);
    expect(r.methodAdded).toBe(true);
    const row = dbZ.get<{ status: string; origin: string }>("SELECT status, origin FROM method_versions WHERE method_key = 'exemple.demenagement'")!;
    expect(row).toEqual({ status: 'published', origin: 'imported' });
    expect(() => dbZ.run("UPDATE method_versions SET definition = '{}' WHERE method_key = 'exemple.demenagement'")).toThrow(/IMMUTABLE/);
    const methodEvents = dbZ.all("SELECT 1 FROM events WHERE entity_kind = 'method' AND project_id IS NULL AND entity_id LIKE 'exemple.demenagement%'");
    expect(methodEvents.length).toBe(1);
    expect(dbZ.all("SELECT 1 FROM events WHERE entity_kind = 'project_file'")).toHaveLength(1);
  });

  it('un projet clos et un projet archivé s’appliquent et se comportent normalement', async () => {
    const closed = await call(a, 'projects.create', { name: 'Clos', code: 'CLO', methodKey: 'builtin.simple' });
    const archived = await call(a, 'projects.create', { name: 'Archivé', code: 'ARC', methodKey: 'builtin.simple' });
    await call(a, 'projects.close', { id: closed.id, rev: closed.rev, kind: 'approved', comment: 'Terminé' });
    const toArchive = await call(a, 'projects.close', { id: archived.id, rev: archived.rev, kind: 'approved', comment: 'Terminé' });
    await call(a, 'projects.archive', { id: archived.id, rev: toArchive.rev });
    for (const [p, status] of [[closed, 'closed'], [archived, 'archived']] as const) {
      const path = join(env.root, 'recus', `${status}.posprojet`);
      await call(a, 'projectfile.build', { projectId: p.id, filePath: path, plain: true });
      await apply(b, path);
      expect((await call(b, 'projects.get', { id: p.id })).project.status).toBe(status);
    }
    const reopened = await call(b, 'projects.get', { id: closed.id });
    await call(b, 'projects.reopen', { id: closed.id, rev: reopened.project.rev, reason: 'Reprise du chantier' });
    expect((await call(b, 'projects.get', { id: closed.id })).project.status).toBe('active');
  });
});

describe('F1A — refus : rien n’est écrit', () => {
  const refusedApply = async (x: BackendApp, path: string, sha: string) => {
    const dbX = x.requireSession().db;
    const before = spaceFingerprint(dbX);
    const e = await call(x, 'projectfile.apply', { filePath: path, expected: { bodySha256: sha, signerFingerprint: await signerOf(x, path) } }).then(() => null, (y) => y);
    expect(e).not.toBeNull();
    expect(spaceFingerprint(dbX)).toBe(before);
    return e;
  };
  it('code de projet pris par un autre projet du receveur', async () => {
    const lea = (await poste(env, 'Léo')).app;
    await call(lea, 'projects.create', { name: 'Autre', code: 'DEM', methodKey: 'exemple.demenagement' });
    await call(lea, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const sha = (await call(lea, 'projectfile.inspect', { filePath: kit.goodPath })).bodySha256;
    const e = await refusedApply(lea, kit.goodPath, sha);
    expect(e).toMatchObject({ code: 'CONFLICT', details: { reason: 'code_taken' } });
  });
  it('sans Dossier des documents réglé : refusé si le projet a des versions de documents, accepté sinon', async () => {
    const mia = (await poste(env, 'Mia')).app;
    const sha = (await call(mia, 'projectfile.inspect', { filePath: kit.goodPath })).bodySha256;
    expect(await refusedApply(mia, kit.goodPath, sha)).toMatchObject({ code: 'CONFLICT', details: { reason: 'documents_folder_required' } });
    const path = join(env.root, 'recus', 'sansdoc.posprojet');
    await call(a, 'projectfile.build', { projectId: kit.extras.phasesProjectId, filePath: path, plain: true });
    const r = await apply(mia, path);
    expect(r.name).toBe('Projet par étapes');
    expect((await call(mia, 'projects.get', { id: kit.extras.phasesProjectId })).project.name).toBe('Projet par étapes');
  });
  it('code de contrôle attendu différent (fichier remplacé entre l’aperçu et l’application)', async () => {
    const nia = (await poste(env, 'Nia')).app;
    await call(nia, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const e = await refusedApply(nia, kit.goodPath, 'a'.repeat(64));
    expect(e).toMatchObject({ code: 'VALIDATION', details: { reason: 'altered' } });
    // Un fichier remplacé après l'aperçu : le code d'avant ne convient plus.
    const path = join(env.root, 'recus', 'remplace.posprojet');
    await call(a, 'projectfile.build', { projectId: kit.extras.phasesProjectId, filePath: path, plain: true });
    const sha = (await call(nia, 'projectfile.inspect', { filePath: path })).bodySha256;
    const other = join(env.root, 'recus', 'remplace2.posprojet');
    await call(a, 'projectfile.build', { projectId: kit.extras.migratedProjectId, filePath: other, plain: true });
    expect(await refusedApply(nia, other, sha)).toMatchObject({ details: { reason: 'altered' } });
  });
  it('méthode « pret.* » inconnue du receveur : refusé, rien n’est écrit', async () => {
    const olga = (await poste(env, 'Olga')).app;
    await call(olga, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const path = join(env.root, 'recus', 'pret.posprojet');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(path, forge(kit.good, (body, h) => { body.method.key = 'pret.inexistante'; h.project.methodKey = 'pret.inexistante'; setCell(table(body, 'projects'), 0, 'method_key', 'pret.inexistante'); }));
    const sha = (await call(olga, 'projectfile.inspect', { filePath: path })).bodySha256;
    expect(await refusedApply(olga, path, sha)).toMatchObject({ code: 'CONFLICT', details: { reason: 'method_unavailable' } });
  });
});

describe('F1A — modèles de documents : lien conservé s’il existe chez le receveur, vidé et signalé sinon', () => {
  const TEMPLATE = '01a00000-0000-7000-8000-0000000000e1';
  const TEMPLATE_VERSION = '01a00000-0000-7000-8000-0000000000e2';
  const linked = () =>
    forge(kit.good, (body) => {
      setCell(table(body, 'document_details'), 0, 'template_id', TEMPLATE);
      setCell(table(body, 'document_versions'), 0, 'template_version_id', TEMPLATE_VERSION);
    });

  it('modèle absent chez le receveur : la fabrication garde le lien, l’aperçu accepte, l’application vide les deux liens et le dit', async () => {
    const { writeFileSync } = await import('node:fs');
    const x = (await poste(env, 'Tess')).app;
    await call(x, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const path = join(env.root, 'recus', 'modele-absent.posprojet');
    writeFileSync(path, linked());
    const insp = await call(x, 'projectfile.inspect', { filePath: path });
    expect(insp.canApply).toBe(true);
    const r = await call(x, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(r.clearedTemplateLinks).toBe(2);
    expect(r.warnings.join(' ')).toMatch(/2 liens vers un modèle de document ont été vidés/);
    const d = x.requireSession().db;
    expect(d.get<{ n: number }>('SELECT count(*) AS n FROM document_details WHERE template_id IS NOT NULL')!.n).toBe(0);
    expect(d.get<{ n: number }>('SELECT count(*) AS n FROM document_versions WHERE template_version_id IS NOT NULL')!.n).toBe(0);
  });

  it('modèle présent chez le receveur : le lien est conservé', async () => {
    const { writeFileSync } = await import('node:fs');
    const x = (await poste(env, 'Tom')).app;
    await call(x, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const d = x.requireSession().db;
    d.run(`INSERT INTO document_templates (id, name, method_key, type_key, format, created_at, created_by, updated_at, updated_by) VALUES (?, 'Modèle', 'exemple.demenagement', 'document', 'docx', '2026-10-20T10:00:00.000Z', 'Tom', '2026-10-20T10:00:00.000Z', 'Tom')`, TEMPLATE);
    const path = join(env.root, 'recus', 'modele-present.posprojet');
    writeFileSync(path, linked());
    const insp = await call(x, 'projectfile.inspect', { filePath: path });
    const r = await call(x, 'projectfile.apply', { filePath: path, expected: { bodySha256: insp.bodySha256, signerFingerprint: insp.signature.fingerprint } });
    expect(r.clearedTemplateLinks).toBe(1); // la version de modèle manque, le modèle existe
    expect(d.get<{ template_id: string }>('SELECT template_id FROM document_details')!.template_id).toBe(TEMPLATE);
  });
});

describe('F1A — atomicité et receveur averti', () => {
  it('un échec à la dernière table ne laisse rien : ni ligne, ni méthode jointe, ni événement', async () => {
    const anaSecrets = new MemorySecretStore();
    const bare = env.makeApp({ settingsDir: join(env.root, 'reglages-Ana'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ana', secrets: anaSecrets });
    await bare.call('workspace.create', { directory: join(env.root, 'espaces', 'Ana'), name: 'Espace d’Ana' });
    await call(bare, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    await call(bare, 'projectfile.recognize', { filePath: kit.goodPath, name: 'Paul' }); // Ana a reconnu Paul (vrai geste)
    const s = bare.requireSession();
    const before = spaceFingerprint(s.db);
    const read = await readProjectFile(kit.goodPath, makeJudge(s, anaSecrets));
    const last = collectProject(kit.a.requireSession().db, kit.a.modules, projectId).tables.at(-1)!.name;
    await expect(
      applyProjectFile({ session: s, modules: bare.modules, profile: bare.profile(), path: kit.goodPath, read, expectedSha256: read.bodySha256, expectedSigner: read.signer.fingerprint! }, { afterTable: (name) => { if (name === last) throw new PosError('INTERNAL', 'échec simulé à la dernière table'); } }),
    ).rejects.toThrow(/échec simulé/);
    expect(spaceFingerprint(s.db)).toBe(before);
    expect(s.db.get("SELECT 1 AS x FROM method_versions WHERE method_key = 'exemple.demenagement'")).toBeUndefined();
    // Une erreur système imprévue devient une phrase générique, sans valeur du fichier, et ne laisse rien non plus.
    const generic = await applyProjectFile(
      { session: s, modules: bare.modules, profile: bare.profile(), path: kit.goodPath, read, expectedSha256: read.bodySha256, expectedSigner: read.signer.fingerprint! },
      { afterTable: (name) => { if (name === last) throw new Error('détail système avec une valeur TITRE-CANARI'); } },
    ).then(() => null, (e) => e);
    expect(generic).toMatchObject({ code: 'INTERNAL', message: 'Le projet n’a pas pu être repris : rien n’a été modifié.' });
    expect(spaceFingerprint(s.db)).toBe(before);
  });
  it('le receveur porte le même nom qu’un auteur du fichier sous un autre identifiant : le rapport le dit, sans refuser', async () => {
    const homonym = env.makeApp({ settingsDir: join(env.root, 'reglages-Paul2'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Paul' });
    await homonym.call('workspace.create', { directory: join(env.root, 'espaces', 'Paul2'), name: 'Autre espace de Paul' });
    await recognizes(homonym, kit.goodPath);
    await homonym.call('methods.importDefinition', { definition: (await import('./f1a-montage')).demenagementMethod() });
    await call(homonym, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const insp = await call(homonym, 'projectfile.inspect', { filePath: kit.goodPath });
    expect(insp.homonyms.join(' ')).toMatch(/même nom que le vôtre \(« Paul »\)/);
    expect(insp.canApply).toBe(true);
    await apply(homonym, kit.goodPath);
  });
  it('un auteur du fichier déjà connu du receveur sous un autre nom : l’application réussit sans modifier sa ligne', async () => {
    const known = env.makeApp({ settingsDir: join(env.root, 'reglages-Eve'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Eve' });
    await known.call('workspace.create', { directory: join(env.root, 'espaces', 'Eve'), name: 'Espace d’Eve' });
    await recognizes(known, kit.goodPath);
    await call(known, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const paulId = kit.a.profile().id;
    const db = known.requireSession().db;
    db.run("INSERT INTO actors (id, name, first_seen_at, last_seen_at) VALUES (?, 'Paul (ancien nom)', '2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')", paulId);
    await apply(known, kit.goodPath);
    expect(db.get('SELECT name, first_seen_at, last_seen_at FROM actors WHERE id = ?', paulId)).toEqual({ name: 'Paul (ancien nom)', first_seen_at: '2026-01-01T00:00:00.000Z', last_seen_at: '2026-01-02T00:00:00.000Z' });
  });
  it('deux projets du même auteur appliqués dans le même espace', async () => {
    const x = env.makeApp({ settingsDir: join(env.root, 'reglages-Ivo'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Ivo' });
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'Ivo'), name: 'Espace d’Ivo' });
    await recognizes(x, kit.goodPath);
    await call(x, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    await apply(x, kit.goodPath);
    const path = join(env.root, 'recus', 'phases-ivo.posprojet');
    await call(a, 'projectfile.build', { projectId: kit.extras.phasesProjectId, filePath: path, plain: true });
    await apply(x, path);
    expect((await call(x, 'projects.list', {})).map((p: any) => p.name).sort()).toEqual(['Déménagement', 'Projet par étapes']);
  });
  it('les autres projets du receveur ne changent pas (empreinte de leurs tables)', async () => {
    const x = env.makeApp({ settingsDir: join(env.root, 'reglages-Lou'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Lou' });
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'Lou'), name: 'Espace de Lou' });
    await recognizes(x, kit.goodPath);
    await x.call('methods.importDefinition', { definition: (await import('./f1a-montage')).demenagementMethod() });
    await call(x, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const mine = await call(x, 'projects.create', { name: 'Mon projet', code: 'MON', methodKey: 'exemple.demenagement' });
    await call(x, 'items.create', { projectId: mine.id, typeKey: 'action', title: 'Une action à moi' });
    const before = JSON.stringify(collectProject(x.requireSession().db, x.modules, mine.id).tables);
    const histBefore = await call(x, 'history.list', { projectId: mine.id, limit: 500, includeIncomingLinks: true });
    await apply(x, kit.goodPath);
    expect(JSON.stringify(collectProject(x.requireSession().db, x.modules, mine.id).tables)).toBe(before);
    expect(await call(x, 'history.list', { projectId: mine.id, limit: 500, includeIncomingLinks: true })).toEqual(histBefore);
  });
  it('le texte d’un fichier forgé ne peut pas faire écrire ailleurs : un chemin hors du dossier prévu est refusé avant toute écriture', async () => {
    const x = env.makeApp({ settingsDir: join(env.root, 'reglages-Rex'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Rex' });
    await x.call('workspace.create', { directory: join(env.root, 'espaces', 'Rex'), name: 'Espace de Rex' });
    await recognizes(x, kit.goodPath);
    await call(x, 'documents.setFolder', { folderPath: join(env.root, 'partage') });
    const { writeFileSync } = await import('node:fs');
    const path = join(env.root, 'recus', 'evasion.posprojet');
    writeFileSync(path, forge(kit.good, (body) => setCell(table(body, 'document_versions'), 0, 'relative_path', 'files/documents/../../../evasion.txt')));
    const before = spaceFingerprint(x.requireSession().db);
    const e = await call(x, 'projectfile.inspect', { filePath: path }).then(() => null, (y) => y);
    expect(e.details.reason).toBe('hostile');
    expect(spaceFingerprint(x.requireSession().db)).toBe(before);
    void forgeText;
  });
});

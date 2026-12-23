/**
 * Chantier A — sauvegarde, inspection, restauration, export (UC-03).
 * Backend réel sur SQLite temporaire ; la « nouvelle installation » est une application avec un autre
 * dossier de réglages (autre profil local).
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { readArchiveManifest } from '../../src/backend/modules/backup/archive';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { ZipReader, ZipWriter } from '../../src/backend/util/zip';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import type { WorkspaceOpening } from '../../src/core/contracts/entities';

/** Mot de passe des sauvegardes et exports chiffrés produits par les tests (SEC-01). */
const PW = 'mot-de-passe-de-test';
/** Document JSON en clair d'un export chiffré POSENC produit par le test. */
const decryptedJson = async (path: string) => JSON.parse((await decryptPayload(path, { password: PW })).plain.toString('utf8'));

const roots: string[] = [];
const apps: BackendApp[] = [];
/** Coffre par poste simulé : deux instances sur le même poste partagent la même voûte (comme le fichier de production). */
const vaults = new Map<string, SecretStore>();
const vault = (key: string) => {
  let v = vaults.get(key);
  if (!v) {
    v = new MemorySecretStore();
    vaults.set(key, v);
  }
  return v;
};
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
  vaults.clear();
});

function root(): string {
  const r = mkdtempSync(join(tmpdir(), 'pos-backup-'));
  roots.push(r);
  mkdirSync(join(r, 'sorties'), { recursive: true });
  return r;
}

function makeApp(r: string, installation: string, modules: BackendModule[] = BACKEND_MODULES, userName = 'Testeur'): BackendApp {
  const app = new BackendApp({
    settingsDir: join(r, `reglages-${installation}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(r, 'espaces'),
    defaultUserName: userName,
    modules,
    // SEC-01 : la clé des sauvegardes automatiques vit dans le coffre du poste — partagée entre instances d'un même poste.
    secrets: vault(`${r}:${installation}`),
  });
  apps.push(app);
  return app;
}

/** Un contenu en clair dans le magasin, d'avant D-500, que la base cite : sans citation, il ne part pas dans la sauvegarde. */
function rangerCite(app: BackendApp, store: string): string {
  const sha = createHash('sha256').update('contenu rangé').digest('hex');
  writeFileSync(join(store, sha), 'contenu rangé', { mode: 0o400 });
  const { db } = app.requireSession();
  db.run("INSERT INTO stored_contents (sha256, use, owner_id, size) VALUES (?, 'essai', 'x', ?)", sha, Buffer.byteLength('contenu rangé'));
  return sha;
}

/** Espace peuplé : projets, objets (champs, états, révisions, suppression), liens, propositions, brouillon, fichier. */
async function populate(app: BackendApp, dir: string) {
  await app.call('workspace.create', { directory: dir, name: 'Espace à sauvegarder' });
  const p1 = await app.call('projects.create', { name: 'Refonte intranet', code: 'INTRA', methodKey: 'builtin.simple', fields: { objectifs: 'Moderniser' } });
  const p2 = await app.call('projects.create', { name: 'Projet vierge', methodKey: 'builtin.blank' });
  const a1 = await app.call('items.create', { projectId: p1.id, typeKey: 'action', title: 'Recenser les besoins', fields: { responsable: 'Alex', echeance: '2026-11-02', priorite: 'haute' } });
  const a1b = await app.call('items.update', { id: a1.id, rev: a1.rev, title: 'Recenser les besoins métier' });
  await app.call('items.transition', { id: a1.id, rev: a1b.rev, to: 'en_cours' });
  const d1 = await app.call('items.create', { projectId: p1.id, typeKey: 'decision', title: 'Choisir la solution' });
  const gone = await app.call('items.create', { projectId: p1.id, typeKey: 'action', title: 'À supprimer' });
  await app.call('items.delete', { id: gone.id, rev: gone.rev });
  await app.call('links.create', { projectId: p1.id, fromId: a1.id, toId: d1.id, kind: 'relates' });
  const prop = await app.call('proposals.create', { projectId: p1.id, sourceKind: 'meeting', sourceExcerpt: 'Alex fera le point', targetTypeKey: 'action', payload: { title: 'Faire le point' } });
  await app.call('proposals.accept', { id: prop.id, note: 'OK' });
  await app.call('proposals.create', { projectId: p1.id, sourceKind: 'import', targetTypeKey: 'action', payload: { title: 'En attente' } });
  await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.0.0' } });
  mkdirSync(join(dir, 'files', 'demo', 'sous-dossier'), { recursive: true });
  writeFileSync(join(dir, 'files', 'demo', 'compte-rendu.txt'), 'Contenu du compte rendu — accentué ✓\n');
  writeFileSync(join(dir, 'files', 'demo', 'sous-dossier', 'image.bin'), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 7919) % 256)));
  return { p1, p2 };
}

/** État complet observable par l'API (base de comparaison après restauration). */
// CH-102 : `security.acl.*` est journalisé dans l'espace à la création et au rattrapage d'ouverture — événement de
// poste (jamais répliqué), hors périmètre des comparaisons de données/historique faites ici.
const dataHistory = (h: { action: string }[]) => h.filter((e) => !e.action.startsWith('security.acl.'));

async function snapshot(app: BackendApp) {
  const projects = (await app.call('projects.list')).sort((a, b) => a.id.localeCompare(b.id));
  const perProject = [];
  for (const p of projects) {
    perProject.push({
      items: await app.call('items.list', { projectId: p.id, includeDeleted: true }),
      links: await app.call('links.list', { projectId: p.id }),
      proposals: await app.call('proposals.list', { projectId: p.id }),
    });
  }
  const methods = [];
  for (const m of await app.call('methods.list', { includeDrafts: true })) methods.push(await app.call('methods.get', { key: m.key, version: m.version }));
  methods.sort((a, b) => `${a.key}@${a.version}`.localeCompare(`${b.key}@${b.version}`));
  const history = await app.call('history.list', { limit: 1000 });
  const ws = await app.call('workspace.current');
  return { projects, perProject, methods, history, workspace: { id: ws!.id, name: ws!.name, createdAt: ws!.createdAt, modules: ws!.modules } };
}

function filesOf(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (abs: string, rel: string) => {
    if (!existsSync(abs)) return;
    for (const n of readdirSync(abs, { withFileTypes: true })) {
      if (n.isDirectory()) walk(join(abs, n.name), `${rel}/${n.name}`);
      else out[`${rel}/${n.name}`] = readFileSync(join(abs, n.name)).toString('base64');
    }
  };
  walk(join(dir, 'files'), 'files');
  return out;
}

/** Réécrit une archive en transformant ses entrées (fabrication d'archives piégées ou modifiées). */
function rewriteArchive(src: string, dest: string, transform: (name: string, data: Buffer) => { name: string; data: Buffer } | null, extra: { name: string; data: Buffer }[] = []): void {
  const r = ZipReader.open(src);
  const w = new ZipWriter(dest);
  for (const e of r.entries) {
    const t = transform(e.name, r.read(e));
    if (t) w.add(t.name, t.data);
  }
  for (const x of extra) w.add(x.name, x.data);
  w.finish();
  r.close();
}

describe('sauvegarde et restauration sur une nouvelle installation (UC-03)', () => {
  it('restitue à l’identique projets, objets, liens, propositions, méthodes, historique et fichiers', async () => {
    const r = root();
    const source = join(r, 'espaces', 'source');
    const app1 = makeApp(r, 'poste1', BACKEND_MODULES, 'Camille');
    await populate(app1, source);
    const before = await snapshot(app1);
    const filesBefore = filesOf(source);

    const archive = join(r, 'sorties', 'sauvegarde.posbackup');
    const info = await app1.call('backup.create', { destination: archive, password: PW });
    expect(info.path).toBe(archive);
    expect(info.encrypted).toBe(true);
    expect(info.reason).toBe('manual');
    expect(info.createdBy?.name).toBe('Camille');
    expect(info.summary).toMatchObject({ projects: 2, items: 4, links: 1, proposals: 2, files: 2, events: before.history.length, lastEventSeq: before.history[0]!.seq });
    expect(info.migrations).toContain('core.0001_init');
    // Traçabilité : la sauvegarde est inscrite dans le journal de l'espace source.
    expect((await app1.call('history.list', { limit: 1 }))[0]).toMatchObject({ action: 'backup.created', entityKind: 'workspace' });
    // Aucun fichier temporaire ne subsiste à côté de l'archive ; verrou exclu.
    expect(readdirSync(join(r, 'sorties'))).toEqual(['sauvegarde.posbackup']);
    // Enveloppe POSENC : le ZIP n'apparaît pas en clair ; le manifeste se lit avec le mot de passe.
    expect(readFileSync(archive).subarray(0, 4)).not.toEqual(Buffer.from('PK\x03\x04'));
    const entries = (await readArchiveManifest(archive, { password: PW })).entries.map((e) => e.path).sort();
    // D-315 : fichier de clé de l'espace, et clé de la base dans cette sauvegarde chiffrée (restaurable ailleurs avec son seul mot de passe).
    expect(entries).toEqual(['files/demo/compte-rendu.txt', 'files/demo/sous-dossier/image.bin', 'project-os-dbkey.json', 'project-os-key.json', 'project-os-workspace.json', 'workspace.sqlite']);
    // Sans mot de passe : refus explicite « mot de passe requis » ; faux mot de passe : erreur normalisée.
    await expect(app1.call('backup.inspect', { path: archive })).rejects.toMatchObject({ code: 'VALIDATION', details: { passwordRequired: true } });
    app1.dispose();

    // Nouvelle installation : autres réglages, autre profil, aucun espace connu.
    const app2 = makeApp(r, 'poste2', BACKEND_MODULES, 'Dominique');
    expect(await app2.call('workspace.recent')).toEqual([]);
    await expect(app2.call('backup.inspect', { path: archive, password: 'mauvais mot de passe' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Mot de passe incorrect ou fichier modifié/endommagé.',
    });
    const inspection = await app2.call('backup.inspect', { path: archive, password: PW });
    expect(inspection).toMatchObject({ valid: true, encrypted: true, workspace: { name: 'Espace à sauvegarder' }, migrationsToApply: [] });
    expect(inspection.checks.length).toBeGreaterThanOrEqual(4);

    const target = join(r, 'restauration', 'Espace de travail restauré');
    const restored = await app2.call('backup.restore', { path: archive, directory: target, password: PW });
    expect(restored.directory).toBe(target);
    expect(restored.workspace.id).toBe(before.workspace.id);
    expect(existsSync(join(target, '.project-os.lock'))).toBe(false);
    expect(readdirSync(join(r, 'restauration'))).toEqual(['Espace de travail restauré']);
    expect(existsSync(join(target, 'project-os-backup.json'))).toBe(false);

    await app2.call('workspace.open', { directory: target });
    const after = await snapshot(app2);
    expect({ ...after, history: dataHistory(after.history) }).toEqual({ ...before, history: dataHistory(before.history) });
    expect(filesOf(target)).toEqual(filesBefore);
    // L'espace restauré est pleinement utilisable.
    const again = await app2.call('items.create', { projectId: before.projects[0]!.id, typeKey: 'action', title: 'Après restauration' });
    expect(again.createdBy).toBe('Dominique');
  });

  it('restaure comme copie : nouvel identifiant, nom distinct, données et historique conservés, copie tracée (R-14, EC-35)', async () => {
    const r = root();
    const source = join(r, 'espaces', 'source');
    const app = makeApp(r, 'poste1', BACKEND_MODULES, 'Camille');
    await populate(app, source);
    const before = await snapshot(app);
    const filesBefore = filesOf(source);
    const archive = join(r, 'sorties', 'sauvegarde.posbackup');
    const info = await app.call('backup.create', { destination: archive, password: PW });

    // L'original reste ouvert : deux copies de la même sauvegarde, nom par défaut puis nom choisi.
    const c1 = await app.call('backup.restore', { path: archive, directory: join(r, 'copies', 'c1'), copy: {}, password: PW });
    const c2 = await app.call('backup.restore', { path: archive, directory: join(r, 'copies', 'c2'), copy: { name: '  Espace de reprise  ' }, password: PW });
    expect(c1.copiedFrom).toEqual({ id: before.workspace.id, name: 'Espace à sauvegarder' });
    expect(c1.workspace.name).toBe('Espace à sauvegarder (copie)');
    expect(c2.workspace.name).toBe('Espace de reprise');
    expect(new Set([before.workspace.id, c1.workspace.id, c2.workspace.id]).size).toBe(3);
    expect(readdirSync(join(r, 'copies')).sort()).toEqual(['c1', 'c2']);
    expect(JSON.parse(readFileSync(join(r, 'copies', 'c1', 'project-os-workspace.json'), 'utf8')).id).toBe(c1.workspace.id);
    // La sauvegarde n'est pas modifiée : elle reste restaurable à l'identique.
    expect((await app.call('backup.inspect', { path: archive, password: PW })).workspace.id).toBe(before.workspace.id);
    const identical = await app.call('backup.restore', { path: archive, directory: join(r, 'copies', 'identique'), password: PW });
    expect(identical).toMatchObject({ workspace: { id: before.workspace.id, name: 'Espace à sauvegarder' }, copiedFrom: null });

    // Copie ouverte : mêmes données et fichiers, nouvelle identité, historique complet plus l'inscription de la copie.
    const opened = await app.call('workspace.open', { directory: c1.directory });
    expect(opened).toMatchObject({ id: c1.workspace.id, name: 'Espace à sauvegarder (copie)' });
    const after = await snapshot(app);
    expect({ ...after, history: undefined, workspace: undefined }).toEqual({ ...before, history: undefined, workspace: undefined });
    expect(after.workspace).toEqual({ ...before.workspace, id: c1.workspace.id, name: 'Espace à sauvegarder (copie)' });
    expect(dataHistory(after.history).slice(1)).toEqual(dataHistory(before.history));
    expect(dataHistory(after.history)[0]).toMatchObject({
      action: 'backup.restored_as_copy',
      entityKind: 'workspace',
      entityId: c1.workspace.id,
      actorName: 'Camille',
      projectId: null,
      changes: [
        { field: 'id', before: before.workspace.id, after: c1.workspace.id },
        { field: 'name', before: 'Espace à sauvegarder', after: 'Espace à sauvegarder (copie)' },
      ],
      data: { source: { id: before.workspace.id, name: 'Espace à sauvegarder' }, backup: { fileName: 'sauvegarde.posbackup', createdAt: info.createdAt, reason: 'manual' } },
    });
    expect(filesOf(c1.directory)).toEqual(filesBefore);
    expect(await app.call('backup.auditIntegrity')).toMatchObject({ ok: true, missing: 0 });
    // La copie est pleinement utilisable et se sauvegarde sous sa nouvelle identité.
    await app.call('items.create', { projectId: before.projects[0]!.id, typeKey: 'action', title: 'Dans la copie' });
    const copyBackup = await app.call('backup.create', { destination: join(r, 'sorties', 'copie.posbackup'), password: PW });
    expect(copyBackup.workspace).toMatchObject({ id: c1.workspace.id, name: 'Espace à sauvegarder (copie)' });

    // Seconde copie et original : chacun garde son identité, rien de la copie n'a touché l'original.
    expect(await app.call('workspace.open', { directory: c2.directory })).toMatchObject({ id: c2.workspace.id, name: 'Espace de reprise' });
    const original = await app.call('workspace.open', { directory: source });
    expect(original).toMatchObject({ id: before.workspace.id, name: 'Espace à sauvegarder' });
    const items = await app.call('items.list', { projectId: before.projects[0]!.id, includeDeleted: true });
    expect(items.some((i) => i.title === 'Dans la copie')).toBe(false);
    const recent = await app.call('workspace.recent');
    expect(recent.map((w) => w.name).sort()).toEqual(['Espace de reprise', 'Espace à sauvegarder', 'Espace à sauvegarder (copie)']);

    // Nom vide refusé par le contrat ; échec de copie : rien ne subsiste.
    await expect(app.call('backup.restore', { path: archive, directory: join(r, 'copies', 'c3'), copy: { name: '   ' }, password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(r, 'copies', 'c3'))).toBe(false);
  });

  it.skipIf(process.platform === 'win32')('restaure le magasin des contenus avec ses modes : dossier 700, contenus 400 (revue MC51-K-10)', async () => {
    const r = root();
    const app = makeApp(r, 'poste');
    const source = join(r, 'espaces', 'source');
    await app.call('workspace.create', { directory: source, name: 'Magasin' });
    const store = join(source, 'files', '.contents');
    mkdirSync(store, { recursive: true, mode: 0o700 });
    const sha = rangerCite(app, store);
    writeFileSync(join(source, 'files', 'note.txt'), 'note');
    const archive = join(r, 'sorties', 'magasin.posbackup');
    mkdirSync(join(r, 'sorties'), { recursive: true });
    await app.call('backup.create', { destination: archive, password: PW });
    await app.call('workspace.close', {});
    const target = join(r, 'restauration', 'magasin');
    await app.call('backup.restore', { path: archive, directory: target, password: PW });
    expect(statSync(join(target, 'files', '.contents')).mode & 0o777).toBe(0o700);
    expect(statSync(join(target, 'files', '.contents', sha)).mode & 0o777).toBe(0o400);
    expect(readFileSync(join(target, 'files', '.contents', sha), 'utf8')).toBe('contenu rangé');
    // Les autres fichiers suivent l'umask du poste : jamais en lecture seule.
    expect(statSync(join(target, 'files', 'note.txt')).mode & 0o200).toBe(0o200);
  });

  it.skipIf(process.platform === 'win32')('restaure `files/` en 0o755 sous un umask permissif, quel que soit l’ordre des entrées (revue MC52-CO-1)', async () => {
    // `files/-tot.txt` et `files/.DS_Store` précèdent `files/.contents/…` dans l'archive (ordre des codes) : sans création
    // préalable, `files/` naîtrait de la branche ordinaire, en 0o777 sous umask 000, et le magasin refuserait tout.
    const previous = process.umask(0o000);
    try {
      const r = root();
      const app = makeApp(r, 'poste');
      const avec = join(r, 'espaces', 'avec');
      await app.call('workspace.create', { directory: avec, name: 'Avec magasin' });
      mkdirSync(join(avec, 'files', '.contents'), { recursive: true, mode: 0o700 });
      rangerCite(app, join(avec, 'files', '.contents'));
      writeFileSync(join(avec, 'files', '-tot.txt'), 'avant le magasin');
      writeFileSync(join(avec, 'files', '.DS_Store'), 'Finder');
      mkdirSync(join(r, 'sorties'), { recursive: true });
      await app.call('backup.create', { destination: join(r, 'sorties', 'avec.posbackup'), password: PW });
      await app.call('workspace.close', {});
      const sans = join(r, 'espaces', 'sans');
      await app.call('workspace.create', { directory: sans, name: 'Sans magasin' });
      writeFileSync(join(sans, 'files', '-tot.txt'), 'aucun contenu rangé');
      await app.call('backup.create', { destination: join(r, 'sorties', 'sans.posbackup'), password: PW });
      await app.call('workspace.close', {});
      for (const name of ['avec', 'sans']) {
        const target = join(r, 'restauration', name);
        await app.call('backup.restore', { path: join(r, 'sorties', `${name}.posbackup`), directory: target, password: PW });
        expect(statSync(join(target, 'files')).mode & 0o777).toBe(0o755);
        // Les fichiers ordinaires suivent toujours l'umask du poste.
        expect(statSync(join(target, 'files', '-tot.txt')).mode & 0o777).toBe(0o666);
      }
      expect(statSync(join(r, 'restauration', 'avec', 'files', '.contents')).mode & 0o777).toBe(0o700);
    } finally {
      process.umask(previous);
    }
  });

  it('restaure dans un dossier vide existant ; refuse un dossier non vide, un fichier ou l’espace ouvert', async () => {
    const r = root();
    const source = join(r, 'espaces', 'source');
    const app = makeApp(r, 'poste1');
    await populate(app, source);
    const archive = join(r, 'sorties', 's.posbackup');
    await app.call('backup.create', { destination: archive, password: PW });

    const empty = join(r, 'vide');
    mkdirSync(empty);
    await app.call('backup.restore', { path: archive, directory: empty, password: PW });
    expect(existsSync(join(empty, 'workspace.sqlite'))).toBe(true);

    const occupied = join(r, 'occupe');
    mkdirSync(occupied);
    writeFileSync(join(occupied, 'note.txt'), 'à conserver');
    await expect(app.call('backup.restore', { path: archive, directory: occupied, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
    expect(readdirSync(occupied)).toEqual(['note.txt']);
    // Par-dessus un espace existant (l'espace restauré juste avant) : refus, rien n'est touché.
    await expect(app.call('backup.restore', { path: archive, directory: empty, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
    writeFileSync(join(r, 'fichier'), 'x');
    await expect(app.call('backup.restore', { path: archive, directory: join(r, 'fichier'), password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_EXISTS' });
    await expect(app.call('backup.restore', { path: archive, directory: join(source, 'files', 'dedans'), password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.create', { destination: join(source, 'files', 'x.posbackup') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.create', { destination: join(r, 'absent', 'x.posbackup') })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Chemin réel (écart EC-32) : un dossier nommé « ..x » dans l'espace, ou un lien vers l'espace, restent « dedans ».
    mkdirSync(join(source, '..x'));
    await expect(app.call('backup.create', { destination: join(source, '..x', 'b.posbackup') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(readdirSync(join(source, '..x'))).toEqual([]);
    symlinkSync(source, join(r, 'lien-espace'), 'dir');
    await expect(app.call('backup.create', { destination: join(r, 'lien-espace', 'c.posbackup') })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('backup.exportData', { destination: join(r, 'lien-espace', 'nouveau', 'export.json'), password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(source, 'c.posbackup'))).toBe(false);
    // Noms de fichiers en conflit de casse : refus explicite à la création (archive non restaurable sous Windows).
    writeFileSync(join(source, 'files', 'demo', 'COMPTE-RENDU.txt'), 'y');
    if (readdirSync(join(source, 'files', 'demo')).length === 3) {
      await expect(app.call('backup.create', { destination: join(r, 'sorties', 'casse.posbackup'), password: PW })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/casse/) });
      expect(existsSync(join(r, 'sorties', 'casse.posbackup'))).toBe(false);
    }
  });

  it('sauvegarde, inspecte et restaure hors Windows un fichier au nom réservé par Windows (NOUVEAU-C-1)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const app = makeApp(r, 'poste1');
    await app.call('workspace.create', { directory: dir, name: 'E' });
    // Espace créé sous macOS ou Linux, ou sauvegarde d'une version antérieure : jamais refusé en bloc.
    mkdirSync(join(dir, 'files', 'pieces', 'aux'), { recursive: true });
    writeFileSync(join(dir, 'files', 'pieces', 'nul.txt'), 'nom de périphérique réservé sous Windows');
    writeFileSync(join(dir, 'files', 'pieces', 'aux', 'note.txt'), 'dossier au nom réservé');
    mkdirSync(join(r, 'sorties'), { recursive: true });
    const dest = join(r, 'sorties', 'reserve.posbackup');
    await app.call('backup.create', { destination: dest, password: PW });
    await app.call('workspace.close');
    expect((await app.call('backup.inspect', { path: dest, password: PW })).checks.length).toBeGreaterThan(0);
    if (process.platform !== 'win32') {
      const target = join(r, 'restaure');
      await app.call('backup.restore', { path: dest, directory: target, password: PW });
      expect(readFileSync(join(target, 'files', 'pieces', 'nul.txt'), 'utf8')).toBe('nom de périphérique réservé sous Windows');
      expect(readFileSync(join(target, 'files', 'pieces', 'aux', 'note.txt'), 'utf8')).toBe('dossier au nom réservé');
    }
  });

  it('exige un espace ouvert pour sauvegarder ou exporter, mais pas pour vérifier ou restaurer', async () => {
    const r = root();
    const app = makeApp(r, 'poste1');
    await expect(app.call('backup.create', { destination: join(r, 'sorties', 'x.posbackup'), password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await expect(app.call('backup.exportData', { destination: join(r, 'sorties', 'x.json'), password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
    await expect(app.call('backup.inspect', { path: join(r, 'sorties', 'absent.posbackup') })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('archives invalides : refusées avant toute écriture, espace ouvert intact (UC-03)', () => {
  it('refuse archive tronquée, octet modifié, empreinte falsifiée, format inconnu, chemin dangereux, migration inconnue', async () => {
    const r = root();
    const source = join(r, 'espaces', 'source');
    const app = makeApp(r, 'poste1');
    const { p1 } = await populate(app, source);
    // Archive héritée en clair (nom « .zip » : « .posbackup » est réservé au chiffré, SEC-01) — le
    // casse-tête des anomalies fabriquées ci-dessous porte sur le format ZIP hérité, toujours accepté.
    const good = join(r, 'sorties', 'bonne.zip');
    await app.call('backup.create', { destination: good });
    const bytes = readFileSync(good);
    const reference = await snapshot(app);

    const cases: { name: string; make: (p: string) => void; code: string; message: RegExp }[] = [
      {
        name: 'tronquée',
        make: (p) => {
          writeFileSync(p, bytes);
          truncateSync(p, Math.floor(bytes.length / 2));
        },
        code: 'WORKSPACE_INVALID',
        message: /tronqu/,
      },
      {
        name: 'octet modifié',
        make: (p) => {
          const b = Buffer.from(bytes);
          const offset = ZipReader.open(good).entries.find((e) => e.name === 'workspace.sqlite')!.dataOffset + 100;
          b[offset] = b[offset]! ^ 0xff;
          writeFileSync(p, b);
        },
        code: 'WORKSPACE_INVALID',
        message: /endommagée/,
      },
      {
        name: 'contenu remplacé (CRC recalculé, empreinte du manifeste fausse)',
        make: (p) => rewriteArchive(good, p, (name, data) => ({ name, data: name === 'files/demo/compte-rendu.txt' ? Buffer.from('falsifié') : data })),
        code: 'WORKSPACE_INVALID',
        message: /Taille incorrecte|Empreinte incorrecte/,
      },
      {
        name: 'fichier ajouté non déclaré',
        make: (p) => rewriteArchive(good, p, (name, data) => ({ name, data }), [{ name: 'files/intrus.txt', data: Buffer.from('x') }]),
        code: 'WORKSPACE_INVALID',
        message: /non déclarée/,
      },
      {
        name: 'chemin dangereux',
        make: (p) => rewriteArchive(good, p, (name, data) => ({ name, data }), [{ name: '../../evasion.txt', data: Buffer.from('x') }]),
        code: 'WORKSPACE_INVALID',
        message: /chemin non autorisé/,
      },
      {
        name: 'entrée en double (casse différente)',
        make: (p) => rewriteArchive(good, p, (name, data) => ({ name, data }), [{ name: 'files/DEMO/compte-rendu.txt', data: Buffer.from('x') }]),
        code: 'WORKSPACE_INVALID',
        message: /deux fois|non déclarée/,
      },
      {
        name: 'format inconnu (manifeste étranger)',
        make: (p) =>
          rewriteArchive(good, p, (name, data) => ({ name, data: name === 'project-os-backup.json' ? Buffer.from(JSON.stringify({ format: 'autre/chose', formatVersion: 1 })) : data })),
        code: 'WORKSPACE_INVALID',
        message: /format inconnu/,
      },
      {
        name: 'format de sauvegarde plus récent',
        make: (p) =>
          rewriteArchive(good, p, (name, data) => ({
            name,
            data: name === 'project-os-backup.json' ? Buffer.from(JSON.stringify({ ...JSON.parse(data.toString('utf8')), formatVersion: 99 })) : data,
          })),
        code: 'WORKSPACE_TOO_NEW',
        message: /plus récent/,
      },
      { name: 'fichier texte', make: (p) => writeFileSync(p, 'ceci n’est pas une archive'), code: 'WORKSPACE_INVALID', message: /n’est pas une sauvegarde/ },
      { name: 'fichier vide', make: (p) => writeFileSync(p, ''), code: 'WORKSPACE_INVALID', message: /n’est pas une sauvegarde/ },
    ];

    for (const c of cases) {
      const bad = join(r, 'sorties', `${c.name}.posbackup`);
      c.make(bad);
      await expect(app.call('backup.inspect', { path: bad }), c.name).rejects.toMatchObject({ code: c.code, message: expect.stringMatching(c.message) });
      const target = join(r, 'cibles', c.name, 'espace');
      await expect(app.call('backup.restore', { path: bad, directory: target }), c.name).rejects.toMatchObject({ code: c.code });
      expect(existsSync(join(r, 'cibles')), `${c.name} : aucun dossier ne doit subsister`).toBe(false);
    }
    expect(existsSync(join(r, 'evasion.txt'))).toBe(false);

    // Migration inconnue : sauvegarde produite par une version « plus récente » (module supplémentaire).
    app.dispose();
    const future: BackendModule = { id: 'futur', migrations: [{ id: 'futur.0001_table', description: 'x', up: (db) => db.exec('CREATE TABLE futur_x (id TEXT)') }] };
    const newer = makeApp(r, 'poste1', [...BACKEND_MODULES, future]);
    await newer.call('workspace.open', { directory: source });
    // Sauvegarde chiffrée (D-315) : elle porte la clé de la base, lisible sur un autre poste avec son seul mot de passe.
    const fromFuture = join(r, 'sorties', 'future.posbackup');
    await newer.call('backup.create', { destination: fromFuture, password: PW });
    newer.dispose();

    const current = makeApp(r, 'poste3');
    await current.call('workspace.create', { directory: join(r, 'espaces', 'courant'), name: 'Courant' });
    const pc = await current.call('projects.create', { name: 'P', methodKey: 'builtin.simple' });
    const eventsBefore = await current.call('history.list', { limit: 1000 });
    await expect(current.call('backup.inspect', { path: fromFuture, password: PW })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW', details: { unknownMigrations: ['futur.0001_table'] } });
    await expect(current.call('backup.restore', { path: fromFuture, password: PW, directory: join(r, 'cibles', 'futur') })).rejects.toMatchObject({ code: 'WORKSPACE_TOO_NEW' });
    expect(existsSync(join(r, 'cibles'))).toBe(false);
    // L'espace ouvert n'a pas été altéré par ces tentatives.
    expect(await current.call('history.list', { limit: 1000 })).toEqual(eventsBefore);
    expect((await current.call('workspace.current'))?.name).toBe('Courant');
    await current.call('items.create', { projectId: pc.id, typeKey: 'action', title: 'Toujours utilisable' });
    current.dispose();

    // L'espace source est toujours identique (hors l'événement de sauvegarde).
    const check = makeApp(r, 'poste1', [...BACKEND_MODULES, future]);
    await check.call('workspace.open', { directory: source });
    expect((await check.call('items.list', { projectId: p1.id, includeDeleted: true }))).toEqual(reference.perProject[reference.projects.findIndex((p) => p.id === p1.id)]!.items);
  });
});

describe('sauvegarde automatique avant migration (crochet beforeMigrate)', () => {
  const demo: BackendModule = {
    id: 'demo',
    migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
  };

  it('crée une sauvegarde restaurable avant une nouvelle migration de module, exclue des sauvegardes suivantes', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const v1 = makeApp(r, 'poste1');
    await populate(v1, dir);
    const eventsV1 = await v1.call('history.list', { limit: 1000 });
    expect(await v1.call('backup.listAutomatic')).toEqual([]);
    v1.dispose();

    const v2 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    const info = await v2.call('workspace.open', { directory: dir });
    expect(info.modules).toContain('demo');
    const autos = await v2.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]).toMatchObject({ valid: true, pendingMigrations: ['demo.0001_table'], appVersion: '0.0.0-test' });
    expect(autos[0]!.path.startsWith(join(dir, 'files', 'backup', 'auto'))).toBe(true);
    const inspected = await v2.call('backup.inspect', { path: autos[0]!.path });
    expect(inspected).toMatchObject({ reason: 'before-migration', migrationsToApply: ['demo.0001_table'], createdBy: null });
    expect(inspected.migrations).not.toContain('demo.0001_table');
    expect(inspected.summary.events).toBe(eventsV1.length);

    // La sauvegarde manuelle suivante n'embarque pas les sauvegardes automatiques.
    const manual = join(r, 'sorties', 'apres.posbackup');
    await v2.call('backup.create', { destination: manual, password: PW });
    expect((await readArchiveManifest(manual, { password: PW })).entries.some((e) => e.path.startsWith('files/backup/'))).toBe(false);

    // Réouverture sans nouvelle migration : pas de nouvelle sauvegarde automatique.
    v2.dispose();
    const v3 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    await v3.call('workspace.open', { directory: dir });
    expect(await v3.call('backup.listAutomatic')).toHaveLength(1);

    // La sauvegarde automatique se restaure avec la version d'avant la migration.
    const restored = join(r, 'retour-arriere');
    await v3.call('backup.restore', { path: autos[0]!.path, directory: restored });
    // Comme copie (EC-35) : la base d'avant la migration reçoit sa nouvelle identité, puis la migration s'applique
    // à l'ouverture de la copie.
    const copy = await v3.call('backup.restore', { path: autos[0]!.path, directory: join(r, 'copie-avant-migration'), copy: {} });
    const copyInfo = await v3.call('workspace.open', { directory: copy.directory });
    expect(copyInfo).toMatchObject({ id: copy.workspace.id, name: `${inspected.workspace.name} (copie)` });
    expect(copyInfo.id).not.toBe(inspected.workspace.id);
    expect(copyInfo.modules).toContain('demo');
    const copyEvents = dataHistory(await v3.call('history.list', { limit: 1000 }));
    expect(copyEvents[0]).toMatchObject({ action: 'backup.restored_as_copy', entityId: copy.workspace.id });
    expect(copyEvents.slice(1)).toEqual(dataHistory(eventsV1));
    v3.dispose();
    // Version d'avant sur le même poste (D-315 : la clé de l'espace, sans mot de passe, n'est gardée que sur ce poste).
    const old = makeApp(r, 'poste1');
    const reopened = await old.call('workspace.open', { directory: restored });
    expect(reopened.modules).not.toContain('demo');
    expect(dataHistory(await old.call('history.list', { limit: 1000 }))).toEqual(dataHistory(eventsV1));
  });

  it('progression annoncée pendant la sauvegarde ; annulation sans rien laisser, puis sauvegarde menée à terme (EC-25)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const v1 = makeApp(r, 'poste1');
    await populate(v1, dir);
    // 3 Mio non compressibles : une douzaine de blocs de 256 Kio, donc autant de pas de progression.
    writeFileSync(join(dir, 'files', 'demo', 'volumineux.bin'), randomBytes(3 * 1024 * 1024));
    v1.dispose();
    expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);

    const v2 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    const seen: WorkspaceOpening[] = [];
    v2.onWorkspaceOpening((s) => {
      if (!s) return;
      seen.push(s);
      if (s.detail === 'Copie et compression' && s.doneBytes > 0) v2.cancelOpening();
    });
    await expect(v2.call('workspace.open', { directory: dir })).rejects.toMatchObject({
      code: 'CANCELLED',
      message: expect.stringContaining('la sauvegarde de sécurité a été interrompue et supprimée'),
    });
    expect(seen.some((s) => s.phase === 'Sauvegarde de sécurité avant mise à jour' && s.totalBytes > 3 * 1024 * 1024)).toBe(true);
    expect(seen.at(-1)).toMatchObject({ cancelling: true });
    // Rien n'est resté : ni sauvegarde partielle, ni dossier créé, ni verrou ; l'espace n'est pas mis à jour.
    expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
    v2.dispose();

    const v3 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    const steps = new Set<string>();
    v3.onWorkspaceOpening((s) => {
      if (s) steps.add(`${s.phase} · ${s.detail ?? ''}`);
    });
    const info = await v3.call('workspace.open', { directory: dir });
    expect(info.modules).toContain('demo');
    expect([...steps]).toEqual(
      expect.arrayContaining([
        'Sauvegarde de sécurité avant mise à jour · Copie et compression',
        'Sauvegarde de sécurité avant mise à jour · Relecture de contrôle',
        'Mise à jour de l’Espace de travail · 1 évolution de la structure des données',
      ]),
    );
    const autos = await v3.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]).toMatchObject({ valid: true, pendingMigrations: ['demo.0001_table'] });
  });

  it('un échec de la sauvegarde automatique annule l’ouverture sans migrer', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const v1 = makeApp(r, 'poste1');
    await v1.call('workspace.create', { directory: dir, name: 'E' });
    v1.dispose();
    // Un fichier occupe l'emplacement du dossier des sauvegardes automatiques : écriture impossible.
    writeFileSync(join(dir, 'files', 'backup'), 'obstacle');

    const v2 = makeApp(r, 'poste1', [...BACKEND_MODULES, demo]);
    // Refus du système expliqué, jamais une erreur interne (revue MC78-CO-2).
    await expect(v2.call('workspace.open', { directory: dir })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/sauvegarde automatique.*ouverture annulée.*Le chemin indiqué contient un fichier là où un dossier est attendu\./),
    });
    expect(v2.currentSession).toBeNull();
    v2.dispose();
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
    const v3 = makeApp(r, 'poste1');
    const info = await v3.call('workspace.open', { directory: dir });
    expect(info.modules).not.toContain('demo');
  });
});

describe('export lisible des données (D-02)', () => {
  it('exporte méthodes (brouillons compris), projets, objets supprimés, liens, propositions, historique et fichiers', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const app = makeApp(r, 'poste1');
    await populate(app, dir);
    const events = await app.call('history.list', { limit: 1000 });
    const dest = join(r, 'sorties', 'export.json');
    const res = await app.call('backup.exportData', { destination: dest, password: PW });
    expect(res.counts).toMatchObject({ projects: 2, items: 4, links: 1, proposals: 2, events: events.length, files: 2 });
    expect(res.encrypted).toBe(true);
    const doc = await decryptedJson(dest);
    expect(doc).toMatchObject({ format: 'project-os/export', formatVersion: 1, workspace: { name: 'Espace à sauvegarder' } });
    expect(Object.keys(doc.documentation)).toEqual(expect.arrayContaining(['methods', 'projects', 'items', 'links', 'proposals', 'events', 'files']));
    expect(doc.methods.some((m: { status: string; definition: unknown }) => m.status === 'draft' && m.definition)).toBe(true);
    expect(doc.items.some((i: { deletedAt: string | null }) => i.deletedAt !== null)).toBe(true);
    expect(doc.events.map((e: { seq: number }) => e.seq)).toEqual(events.map((e) => e.seq).reverse());
    expect(doc.files.map((f: { path: string }) => f.path).sort()).toEqual(['files/demo/compte-rendu.txt', 'files/demo/sous-dossier/image.bin']);
    // Écart EC-28 : toutes les autres tables, ligne à ligne ; les sections structurées ne sont pas répétées.
    type Dump = { name: string; columns: string[]; rows: Record<string, unknown>[] };
    const tables = doc.tables as Dump[];
    const names = tables.map((t) => t.name);
    expect(res.counts.tables).toBe(tables.length);
    expect(names).toEqual([...names].sort());
    expect(names).toEqual(expect.arrayContaining(['_migrations', 'milestone_decisions', 'project_baselines', 'project_phases', 'ref_counters', 'workspace_meta']));
    for (const structured of ['method_versions', 'projects', 'items', 'links', 'proposals', 'events']) expect(names).not.toContain(structured);
    const migrations = tables.find((t) => t.name === '_migrations')!;
    expect(migrations.rows.length).toBeGreaterThan(5);
    expect(Object.keys(migrations.rows[0]!)).toEqual(migrations.columns);
    expect(tables.find((t) => t.name === 'ref_counters')!.rows.length).toBeGreaterThan(0);
    expect(Object.keys(doc.documentation)).toContain('tables');
    expect(readdirSync(join(r, 'sorties'))).toEqual(['export.json']);
    expect((await app.call('history.list', { limit: 1 }))[0]).toMatchObject({ action: 'data.exported' });
    await expect(app.call('backup.exportData', { destination: join(dir, 'export.json'), password: PW })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('remplace un fichier existant seulement si la personne l’a confirmé (R-41, EC-51)', async () => {
    const r = root();
    const dir = join(r, 'espaces', 'e');
    const app = makeApp(r, 'poste1');
    await populate(app, dir);
    const dest = join(r, 'sorties', 'export.json');
    // Création : `replaced` faux.
    const first = await app.call('backup.exportData', { destination: dest, password: PW });
    expect(first).toMatchObject({ path: dest, replaced: false });
    // Fichier existant sans confirmation : CONFLICT, fichier intact, aucun temporaire laissé.
    for (const overwrite of [undefined, false]) {
      await expect(app.call('backup.exportData', { destination: dest, password: PW, ...(overwrite === undefined ? {} : { overwrite }) })).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(await decryptedJson(dest)).toMatchObject({ format: 'project-os/export' });
    }
    // Remplacement confirmé : atomique, `replaced` rendu et tracé dans l'historique.
    const second = await app.call('backup.exportData', { destination: dest, password: PW, overwrite: true });
    expect(second).toMatchObject({ path: dest, replaced: true });
    expect(second.size).toBe(statSync(dest).size);
    const lastExport = (await app.call('history.list', { limit: 1 }))[0]!;
    expect(lastExport).toMatchObject({ action: 'data.exported', data: { replaced: true } });
    // Destination dans l'espace : refusée, même confirmée ; dossier absent : refus lisible.
    await expect(app.call('backup.exportData', { destination: join(dir, 'dedans.json'), password: PW, overwrite: true })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(dir, 'dedans.json'))).toBe(false);
    await expect(app.call('backup.exportData', { destination: join(r, 'absent', 'export.json'), password: PW })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(readdirSync(join(r, 'sorties')).filter((n) => n.includes('project-os-tmp'))).toEqual([]);
  });
});

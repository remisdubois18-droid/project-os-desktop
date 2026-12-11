/**
 * Mandat D-288, tranche x-b4 (EXT-B4, partie sans Q9) — rejouer le diagnostic des pièces depuis l'espace ouvert, après la
 * restauration du partage par la DSI, et lire la date de la sauvegarde du partage à demander. Backend réel.
 *
 * Geste : Claire restaure l'espace « Interventions réseau » sur un poste neuf avec le dossier partagé ; ensuite le partage
 * devient injoignable (dossier renommé), puis la DSI le rétablit, d'abord incomplet (une pièce manque, une autre a un autre
 * contenu), enfin complet. À chaque étape, `backup.diagnoseDocuments` dit ce qu'il voit, sans rien écrire.
 * Panne : partage encore injoignable (état distinct, rien d'autre). Espace d'équipe simulé : un compte sans droit de
 * sauvegarde n'obtient rien. Même PC : une sauvegarde sans liste exclue, restaurée sur le poste qui a réglé le dossier, le dit.
 */
import { copyFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';

const hooks = vi.hoisted(() => ({ hashed: [] as string[], onHash: null as null | ((path: string) => Promise<void>) }));
vi.mock('../../src/backend/util/hash', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/util/hash')>();
  return {
    ...real,
    sha256File: async (path: string) => {
      hooks.hashed.push(path);
      if (hooks.onHash) await hooks.onHash(path);
      return real.sha256File(path);
    },
  };
});

const PASSWORD = 'mot-de-passe-de-claire-2026';
let env: TestEnv;
let app: BackendApp;
let shared: string;
let archive: string;
let workspaceId: string;
/** Pièce de chaque document généré : chemin absolu dans le dossier partagé et date de création de sa version, par titre. */
let files: Map<string, { path: string; createdAt: string }>;

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { code?: string; message: string };
  }
};

async function origin(titles: string[], opts: { sharedFolder?: boolean } = {}) {
  app = env.makeApp();
  const dir = join(env.workspacesDir, 'ws');
  workspaceId = (await app.call('workspace.create', { directory: dir, name: 'Interventions réseau' })).id;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  const projectId = (await app.call('projects.create', { name: 'École des Tilleuls', code: 'ECT', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  if (opts.sharedFolder !== false) await app.call('documents.setFolder', { folderPath: shared });
  files = new Map();
  for (const title of titles) {
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title });
    const v = (await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!;
    files.set(title, { path: v.absolutePath, createdAt: v.createdAt });
  }
  archive = join(env.root, 'Interventions réseau 2026-12-04.posbackup');
  await app.call('backup.create', { destination: archive, password: PASSWORD });
}

/** Poste neuf : restauration à l'identique avec le dossier partagé, puis ouverture de l'espace restauré. */
async function restoredOnNewStation(): Promise<BackendApp> {
  await app.call('workspace.close', {});
  const station = env.makeApp({ settingsDir: join(env.root, 'reglages-poste-neuf') });
  const target = join(env.root, 'restauree');
  await station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared });
  await station.call('workspace.open', { directory: target });
  return station;
}

/**
 * Contenu du dossier partagé : chemin, taille, date de modification. Le fichier témoin passager du contrôle du dossier lancé à
 * l'ouverture de l'espace (`checkFolderAtOpen`, module documents, non attendu) est écarté : il n'est pas écrit par le rejeu.
 */
function snapshot(dir: string): string[] {
  // La racine aussi : un fichier créé puis retiré à la racine (témoin d'écriture) en change la date de modification.
  const rootStat = statSync(dir);
  const out: string[] = [`${dir}|${rootStat.mtimeMs}`];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      if (name.startsWith('.projectos-controle-')) continue;
      const p = join(d, name);
      const st = statSync(p);
      out.push(`${p}|${st.size}|${st.mtimeMs}`);
      if (st.isDirectory()) walk(p);
    }
  };
  walk(dir);
  return out;
}

/**
 * Relevé pris une fois le partage au repos (deux relevés égaux à 300 ms d'écart, 10 s au plus) : le contrôle du dossier lancé à
 * l'ouverture et non attendu touche encore la racine juste après les gestes de la DSI. Le relevé après le rejeu, lui, est immédiat.
 */
async function settledSnapshot(dir: string): Promise<string[]> {
  let last = snapshot(dir);
  for (let i = 0; i < 33; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const next = snapshot(dir);
    if (JSON.stringify(next) === JSON.stringify(last)) return next;
    last = next;
  }
  throw new Error('le dossier partagé ne se stabilise pas');
}

const eventCount = (a: BackendApp) => a.currentSession!.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

beforeEach(() => {
  env = testEnv();
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  hooks.hashed = [];
  hooks.onHash = null;
});
afterEach(() => env.cleanup());

describe('x-b4 — rejouer le diagnostic des pièces depuis l’espace ouvert', () => {
  it('partage injoignable, puis rétabli incomplet, puis complet : chaque rejeu dit ce qu’il voit et la date à demander', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    const pv = files.get('PV de recette')!;
    const plan = files.get('Plan de câblage')!;
    const keep = join(env.root, 'copies-dsi');
    mkdirSync(keep);
    copyFileSync(pv.path, join(keep, 'pv'));
    copyFileSync(plan.path, join(keep, 'plan'));
    const station = await restoredOnNewStation();

    // Panne : le partage devient injoignable.
    const away = join(env.root, 'partage-coupe');
    renameSync(shared, away);
    hooks.hashed = [];
    const cut = await station.call('backup.diagnoseDocuments');
    expect(cut.folder).toBe('unreachable');
    expect(cut.documents).toBeNull();
    expect(hooks.hashed).toEqual([]);

    // La DSI rétablit le partage, mais d'une sauvegarde incomplète : le PV manque, le plan a un autre contenu.
    renameSync(away, shared);
    rmSync(pv.path);
    writeFileSync(plan.path, 'plan de câblage remplacé');
    const before = await settledSnapshot(shared);
    const events = eventCount(station);
    const partial = await station.call('backup.diagnoseDocuments');
    expect(partial.folder).toBe('reachable');
    expect(partial.documents).toMatchObject({ restored: 0, present: 1, problems: 2, missing: 1, altered: 1, unverified: 0 });
    // Tri par référence (ordre de création des documents).
    expect(partial.documents!.list.map((p) => [p.title, p.state])).toEqual([
      ['PV de recette', 'missing'],
      ['Plan de câblage', 'altered'],
    ]);
    const latest = [pv.createdAt, plan.createdAt].sort().at(-1);
    expect(partial.documents!.requestFrom).toBe(latest);
    expect(Date.parse(partial.checkedAt)).not.toBeNaN();
    expect(JSON.stringify(partial)).not.toMatch(/files\/documents|partage/);
    // Lecture seule : rien n'est écrit dans le partage ni dans la base.
    expect(snapshot(shared)).toEqual(before);
    expect(eventCount(station)).toBe(events);

    // La DSI restaure les deux pièces : plus rien ne manque, plus de date.
    copyFileSync(join(keep, 'pv'), pv.path);
    copyFileSync(join(keep, 'plan'), plan.path);
    const whole = await station.call('backup.diagnoseDocuments');
    expect(whole.documents).toMatchObject({ present: 3, problems: 0 });
    expect(whole.documents!.requestFrom).toBeUndefined();
  }, 120_000);

  it('sans espace ouvert : refusé, rien n’est lu', async () => {
    await origin(['PV de recette']);
    await app.call('workspace.close', {});
    hooks.hashed = [];
    const e = await failure(app.call('backup.diagnoseDocuments'));
    expect(e?.code).toBe('WORKSPACE_NOT_OPEN');
    expect(hooks.hashed).toEqual([]);
  });

  it('suivi et annulation : opération de vérification, annulable, rien ne reste', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    let seen: unknown = null;
    hooks.onHash = async () => {
      if (seen === null) {
        seen = await app.call('backup.progress');
        await app.call('backup.cancel');
      }
    };
    const e = await failure(app.call('backup.diagnoseDocuments'));
    expect(seen).toMatchObject({ operation: 'inspect', phase: 'Contrôle des pièces du dossier partagé' });
    expect(e?.code).toBe('CANCELLED');
    expect(await app.call('backup.progress')).toBeNull();
    hooks.onHash = null;
    expect((await app.call('backup.diagnoseDocuments')).documents).toMatchObject({ present: 3 });
  });

  it('espace fermé pendant le rejeu : aucun diagnostic rendu pour un espace qui n’est plus ouvert', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    let closed = false;
    hooks.onHash = async () => {
      if (!closed) {
        closed = true;
        await app.call('workspace.close', {});
      }
    };
    const e = await failure(app.call('backup.diagnoseDocuments'));
    expect(closed).toBe(true);
    expect(e?.code).toBe('CONFLICT');
    expect(e?.message).toMatch(/fermé pendant le contrôle des pièces/);
  });

  it('espace d’équipe simulé : un compte sans droit de sauvegarde n’obtient rien et rien n’est lu', async () => {
    await origin(['PV de recette']);
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const bob = await app.call('access.createAccount', { name: 'Bob' });
    const role = await app.call('access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await app.call('access.assign', { accountId: bob.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: bob.id });
    hooks.hashed = [];
    const e = await failure(app.call('backup.diagnoseDocuments'));
    expect(e?.code).toBe('FORBIDDEN');
    expect(hooks.hashed).toEqual([]);
    // Même accordée nommément, la méthode exige encore le droit de sauvegarder l'espace (contrôle du gestionnaire).
    await app.call('access.selectAccount', { accountId: owner.id });
    const eve = await app.call('access.createAccount', { name: 'Ève' });
    const only = await app.call('access.createRole', {
      name: 'Rejeu seul',
      permissions: [{ grant: { kind: 'capability', method: 'backup.diagnoseDocuments' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: eve.id, roleId: only.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: eve.id });
    const e2 = await failure(app.call('backup.diagnoseDocuments'));
    expect(e2?.code).toBe('FORBIDDEN');
    expect(hooks.hashed).toEqual([]);
    // Droit de sauvegarde donné par le groupe « backup » (catalogue, relance 1) : le rejeu est permis, sans la méthode nommée.
    await app.call('access.selectAccount', { accountId: owner.id });
    const paul = await app.call('access.createAccount', { name: 'Paul' });
    const saver = await app.call('access.createRole', {
      name: 'Sauvegardes',
      permissions: [{ grant: { kind: 'group', group: 'backup' }, scope: { kind: 'workspace' } }],
    });
    await app.call('access.assign', { accountId: paul.id, roleId: saver.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: paul.id });
    expect((await app.call('backup.diagnoseDocuments')).folder).toBe('reachable');
    await app.call('access.selectAccount', { accountId: owner.id });
    expect((await app.call('backup.diagnoseDocuments')).folder).toBe('reachable');
  });

  it('même PC : sauvegarde sans liste exclue restaurée là où le dossier est réglé ; l’écran le dit, le rejeu lit le partage', async () => {
    await origin(['PV de recette'], { sharedFolder: false });
    await app.call('documents.setFolder', { folderPath: shared });
    await app.call('workspace.close', {});
    expect(app.settings.get().documentsFolders[workspaceId]).toBeDefined();
    const target = join(env.root, 'restauree-meme-pc');
    const r = await app.call('backup.restore', { path: archive, password: PASSWORD, directory: target });
    expect(r.documents).toMatchObject({ restored: 2, present: 0, problems: 0, stationFolder: true });
    await app.call('workspace.open', { directory: target });
    const replay = await app.call('backup.diagnoseDocuments');
    expect(replay.folder).toBe('reachable');
    // Les pièces que `documents.setFolder` a rangées dans le partage y sont lues, intactes.
    expect(replay.documents).toMatchObject({ restored: 0, present: 2, problems: 0 });
  }, 120_000);

  it('poste neuf (dossier indiqué) : l’écran de restauration ne signale pas « même PC »', async () => {
    await origin(['PV de recette']);
    await app.call('workspace.close', {});
    const station = env.makeApp({ settingsDir: join(env.root, 'reglages-poste-neuf') });
    const r = await station.call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'r2'), documentsFolderPath: shared });
    expect(r.documents!.stationFolder).toBeUndefined();
  });
});

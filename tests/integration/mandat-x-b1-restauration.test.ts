/**
 * Mandat D-288, tranche x-b1 (EXT-B1) — diagnostic des pièces du « Dossier des documents » partagé rendu par
 * `backup.restore`. Backend réel : espace dont les documents sont dans un dossier partagé, sauvegarde chiffrée, puis
 * restauration à l'identique sur un « poste neuf » (autres réglages) avec `documentsFolderPath`. Cas nominal, pièce retirée,
 * pièce réécrite, pièce illisible (la restauration réussit), borne de 50, sans dossier partagé, copie et partage injoignable
 * toujours refusés, annulation pendant le diagnostic (rien ne reste), ancien appel avec le dossier déjà réglé.
 *
 * Root lit tout fichier malgré ses droits : la lecture impossible est provoquée par l'empreinte (`sha256File`) qui lève
 * `EIO` pour un fichier marqué, comme un partage qui rend une erreur d'entrée-sortie.
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { overwriteFile } from '../helpers/remplacer-fichier';

const hooks = vi.hoisted(() => ({
  unreadable: new Set<string>(),
  onHash: null as null | ((path: string) => Promise<void>),
  hashed: [] as string[],
  onLstat: null as null | ((path: string) => void),
}));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const lstatSync = ((path: string, ...rest: unknown[]) => {
    hooks.onLstat?.(String(path));
    return (real.lstatSync as (...a: unknown[]) => unknown)(path, ...rest);
  }) as typeof real.lstatSync;
  return { ...real, default: { ...real, lstatSync }, lstatSync };
});
vi.mock('../../src/backend/util/hash', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/util/hash')>();
  return {
    ...real,
    sha256File: async (path: string) => {
      hooks.hashed.push(path);
      if (hooks.onHash) await hooks.onHash(path);
      if (hooks.unreadable.has(path)) throw Object.assign(new Error(`EIO: i/o error, read '${path}'`), { code: 'EIO' });
      return real.sha256File(path);
    },
  };
});

const PASSWORD = 'mot-de-passe-de-claire-2026';
let env: TestEnv;
let app: BackendApp;
let dir: string;
let shared: string;
let projectId: string;
let templateId: string;
let workspaceId: string;
let archive: string;
/** Pièces des documents générés : chemin absolu dans le dossier partagé, par titre. */
let files: Map<string, string>;

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { code?: string; message: string };
  }
};
const newStation = () => env.makeApp({ settingsDir: join(env.root, 'reglages-poste-neuf') });

/** Espace « Interventions réseau », projet « École des Tilleuls », `titles` documents générés dans le dossier partagé, sauvegarde chiffrée. */
async function origin(titles: string[], opts: { sharedFolder?: boolean } = {}) {
  app = env.makeApp();
  dir = join(env.workspacesDir, 'ws');
  workspaceId = (await app.call('workspace.create', { directory: dir, name: 'Interventions réseau' })).id;
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'École des Tilleuls', code: 'ECT', methodKey: NOTE_METHOD_KEY })).id;
  const t = await app.call('documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'texte', 'note.odt'), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  templateId = t.id;
  if (opts.sharedFolder !== false) await app.call('documents.setFolder', { folderPath: shared });
  files = new Map();
  for (const title of titles) {
    const g = await app.call('documents.generate', { projectId, templateId, title });
    const v = (await app.call('documents.get', { documentId: g.document.item.id })).versions[0]!;
    files.set(title, v.absolutePath);
  }
  archive = join(env.root, 'Interventions réseau 2026-12-04.posbackup');
  await app.call('backup.create', { destination: archive, password: PASSWORD });
  await app.call('workspace.close', {});
}

beforeEach(() => {
  env = testEnv();
  shared = join(env.root, 'partage');
  mkdirSync(shared, { recursive: true });
  hooks.unreadable.clear();
  hooks.onHash = null;
  hooks.hashed = [];
  hooks.onLstat = null;
});
afterEach(() => env.cleanup());

describe('x-b1 — diagnostic des pièces à la restauration', () => {
  it('cas nominal : toutes les pièces présentes dans le dossier partagé, avec la même empreinte', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    const station = newStation();
    const r = await station.call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree'), documentsFolderPath: shared });
    expect(r.documents).toBeDefined();
    // Pièces : version du modèle + deux versions de documents, toutes dans le dossier partagé.
    expect(r.documents).toMatchObject({ restored: 0, present: 3, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 });
  });

  it('panne 1 : une pièce retirée du partage est « introuvable », la restauration réussit', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    rmSync(files.get('PV de recette')!);
    const station = newStation();
    const target = join(env.root, 'restauree');
    const r = await station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ present: 2, problems: 1, missing: 1, total: 1 });
    expect(r.documents!.list).toEqual([{ kind: 'document', project: 'École des Tilleuls', reference: expect.any(String), title: 'PV de recette', version: 1, state: 'missing' }]);
    expect(JSON.stringify(r.documents)).not.toMatch(/files\/documents|partage/);
    expect(existsSync(join(target, 'project-os-workspace.json'))).toBe(true);
  });

  it('panne 2 : une pièce réécrite est « autre contenu »', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    overwriteFile(files.get('Plan de câblage')!, 'contenu remplacé');
    const r = await newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree'), documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ present: 2, problems: 1, altered: 1 });
    expect(r.documents!.list[0]).toMatchObject({ title: 'Plan de câblage', state: 'altered' });
  });

  it('la taille d’abord : une pièce d’une autre taille est « autre contenu » sans être lue', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    const plan = files.get('Plan de câblage')!;
    overwriteFile(plan, 'contenu remplacé, plus court');
    const r = await newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree'), documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ present: 2, altered: 1 });
    expect(hooks.hashed).not.toContain(plan);
    expect(hooks.hashed).toContain(files.get('PV de recette')!);
  });

  it('pièces introuvables et non vérifiées ensemble : les deux comptes sont rendus (deux conduites à l’écran)', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    rmSync(files.get('PV de recette')!);
    hooks.unreadable.add(files.get('Plan de câblage')!);
    const r = await newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree'), documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ present: 1, problems: 2, missing: 1, unverified: 1 });
  });

  it('la boucle rend la main : une annulation demandée pendant le contrôle de pièces introuvables arrête la boucle avant sa fin', async () => {
    const titles = Array.from({ length: 60 }, (_, i) => `Fiche ${String(i + 1).padStart(2, '0')}`);
    await origin(titles);
    for (const t of titles) rmSync(files.get(t)!);
    const station = newStation();
    const target = join(env.root, 'restauree');
    const pieces = new Set([...files.values()]);
    let asked = false;
    let afterAsk = 0;
    hooks.onLstat = (path) => {
      if (!pieces.has(path)) return;
      if (asked) {
        afterAsk++;
        return;
      }
      asked = true;
      // Demande d'annulation confiée à la boucle d'événements : elle n'arrive que si le contrôle des pièces rend la main.
      setImmediate(() => void station.call('backup.cancel', {}));
    };
    const e = await failure(station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared }));
    expect(e?.code).toBe('CANCELLED');
    expect(asked).toBe(true);
    expect(afterAsk).toBeLessThan(titles.length - 1);
    expect(existsSync(target)).toBe(false);
  }, 120_000);

  it('panne 3 : une pièce illisible est « non vérifiée » et la restauration réussit quand même', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    hooks.unreadable.add(files.get('PV de recette')!);
    const station = newStation();
    const target = join(env.root, 'restauree');
    const r = await station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ present: 2, problems: 1, unverified: 1 });
    expect(r.documents!.list[0]).toMatchObject({ title: 'PV de recette', state: 'unverified' });
    await station.call('workspace.open', { directory: target });
    expect((await station.call('workspace.current', {}))?.id).toBe(workspaceId);
  });

  it('borne : plus de 50 pièces manquantes, 50 lignes et le total', async () => {
    const titles = Array.from({ length: 52 }, (_, i) => `Fiche ${String(i + 1).padStart(2, '0')}`);
    await origin(titles);
    for (const t of titles) rmSync(files.get(t)!);
    const r = await newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree'), documentsFolderPath: shared });
    expect(r.documents).toMatchObject({ problems: 52, missing: 52, total: 52 });
    expect(r.documents!.list).toHaveLength(50);
    expect(r.documents!.list[0]!.title).toBe('Fiche 01');
    expect(r.documents!.list[49]!.title).toBe('Fiche 50');
  }, 120_000);

  it('sans dossier partagé : toutes les pièces viennent de la sauvegarde (classe 1 seule)', async () => {
    await origin(['PV de recette'], { sharedFolder: false });
    const r = await newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree') });
    expect(r.documents).toEqual({ restored: 2, present: 0, problems: 0, missing: 0, altered: 0, unverified: 0, list: [], total: 0 });
  });

  it('copie : toujours refusée, rien de créé', async () => {
    await origin(['PV de recette']);
    const target = join(env.root, 'copie');
    const e = await failure(newStation().call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared, copy: { name: 'Copie' } }));
    expect(e?.message).toMatch(/une copie \(nouvel Espace de travail\) ne peut pas les retrouver/);
    expect(existsSync(target)).toBe(false);
  });

  it('partage injoignable : toujours refusé, rien de créé (non-régression EXT-B2)', async () => {
    await origin(['PV de recette']);
    const target = join(env.root, 'restauree');
    const station = newStation();
    const e = await failure(station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: join(env.root, 'partage-absent') }));
    expect(e?.code).toBe('VALIDATION');
    expect(e?.message).toMatch(/Rien n’a été créé/);
    expect(existsSync(target)).toBe(false);
    expect(station.settings.get().documentsFolders).toEqual({});
  });

  it('annulation pendant le diagnostic : aucun espace créé, aucun dossier laissé', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    const station = newStation();
    const parent = join(env.root, 'nouveau', 'sous-dossier');
    const target = join(parent, 'restauree');
    const sharedFiles = new Set(files.values());
    let phases: string[] = [];
    hooks.onHash = async (path) => {
      if (!sharedFiles.has(path)) return;
      hooks.onHash = null;
      phases.push((await station.call('backup.progress', {}))?.phase ?? '');
      await station.call('backup.cancel', {});
    };
    const e = await failure(station.call('backup.restore', { path: archive, password: PASSWORD, directory: target, documentsFolderPath: shared }));
    expect(e?.code).toBe('CANCELLED');
    expect(phases).toEqual(['Contrôle des pièces du dossier partagé']);
    expect(existsSync(target)).toBe(false);
    expect(existsSync(join(env.root, 'nouveau'))).toBe(false);
    expect(readdirSync(env.root).filter((n) => n.includes('restauration'))).toEqual([]);
    expect(station.settings.get().documentsFolders).toEqual({});
    phases = [];
  });

  it('dossier déjà réglé sur le poste mais injoignable : la restauration se fait, ses pièces sont « non vérifiées »', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    const { renameSync } = await import('node:fs');
    renameSync(shared, `${shared}-coupe`);
    try {
      const r = await app.call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree-coupee') });
      expect(r.documents).toMatchObject({ present: 0, problems: 3, missing: 0, unverified: 3 });
    } finally {
      renameSync(`${shared}-coupe`, shared);
    }
  });

  it('ancien appel sans dossier proposé, dossier déjà réglé sur le poste : même diagnostic', async () => {
    await origin(['PV de recette', 'Plan de câblage']);
    rmSync(files.get('PV de recette')!);
    // Même poste (réglage du dossier déjà écrit sous l'identifiant de l'espace), autre dossier de restauration.
    const r = await app.call('backup.restore', { path: archive, password: PASSWORD, directory: join(env.root, 'restauree-meme-poste') });
    expect(r.documents).toMatchObject({ present: 2, problems: 1, missing: 1 });
    expect(r.documents!.list[0]).toMatchObject({ title: 'PV de recette', state: 'missing' });
    expect(dirname(files.get('Plan de câblage')!).startsWith(shared)).toBe(true);
  });
});

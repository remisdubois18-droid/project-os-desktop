/**
 * D231-MODELES-SANS-LIEN (UC-23, UC-24) — décision du propriétaire du 2026-11-15, point 8 de D-226, option (a), m7 de la revue
 * de D229-COPIES-SANS-LIEN : rien du dossier d'un modèle (`files/documents/modeles/<id>`) n'est écrit ni protégé à travers
 * un lien.
 *
 * Défaut reproduit (revue d'ORCH, Linux) : le dossier d'un modèle remplacé par un lien vers un dossier hors de l'espace
 * recevait la nouvelle version importée (`documents.importTemplateVersion`) ; un lien posé à la place du fichier d'une
 * version brouillon recevait `chmod 0o444` à la publication (`documents.publishTemplateVersion`) : le fichier visé, hors
 * de l'espace, changeait de mode.
 *
 * Après le correctif : chaque dossier du chemin sous la racine des documents est relevé par `lstat` et vérifié à sa place
 * (`copyLink`, `atItsPlace`) avant toute écriture ; un lien (même sans cible) à la place du fichier d'une version refuse
 * la publication avant toute inscription ; le mode est posé sur un descripteur ouvert sans suivre de lien.
 *
 * Chaque essai est joué deux fois : avec le drapeau `O_NOFOLLOW` de ce poste, puis en Windows simulé (`NO_FOLLOW_OPEN.flag =
 * 0`), sans variable d'environnement. Jonction : `COPY_PLACE` (chemin réel et plate-forme injectés). Non éprouvé sous Windows.
 */
import { chmodSync, constants, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { adapterFor } from '../../src/backend/modules/documents/adapters';
import { COPY_PLACE, DocumentService } from '../../src/backend/modules/documents/service';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeV2, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

const hook = vi.hoisted(() => ({ afterWrite: null as ((target: string) => void) | null }));
vi.mock('../../src/backend/util/files', async (importOriginal) => {
  const orig = await importOriginal<typeof import('../../src/backend/util/files')>();
  return {
    ...orig,
    writeFileAtomic: (target: string, ...rest: unknown[]) => {
      (orig.writeFileAtomic as (...a: unknown[]) => void)(target, ...rest);
      hook.afterWrite?.(target);
    },
  };
});

const REAL_FLAG = (constants.O_NOFOLLOW as number | undefined) ?? 0;
const REAL_PLACE = { realpath: COPY_PLACE.realpath, platform: COPY_PLACE.platform };
const PLATFORMS: [string, number][] = [
  [REAL_FLAG !== 0 ? 'avec O_NOFOLLOW (Linux, macOS)' : 'drapeau de ce poste (Windows : O_NOFOLLOW absent)', REAL_FLAG],
  ['Windows simulé (NO_FOLLOW_OPEN.flag = 0)', 0],
];

const linkRefusal = ((): string | null => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-lien-sonde-'));
  try {
    writeFileSync(join(dir, 'cible'), '');
    symlinkSync(join(dir, 'cible'), join(dir, 'lien'));
    return null;
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') return code;
    throw e;
  } finally {
    removeTreeSync(dir);
  }
})();
const IGNORE = linkRefusal ? ` — ignoré : ce poste refuse de créer un lien symbolique (${linkRefusal})` : '';

let env: TestEnv;
let app: BackendApp;
let workspace: string;
let outside: string;
const contexts = new Map<string, ModuleContext>();
function withContexts(): BackendModule[] {
  return BACKEND_MODULES.map((m) => (m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => { contexts.set(m.id, ctx); return m.createHandlers!(ctx); } } : m));
}

const modelDir = (id: string) => join(workspace, 'files', 'documents', 'modeles', id);
const versionRel = (id: string) => app.requireSession().db.all<{ relative_path: string }>('SELECT relative_path FROM document_template_versions WHERE template_id = ? ORDER BY version', id).map((r) => r.relative_path);
const files = (dir: string): string[] => (existsSync(dir) ? (readdirSync(dir, { recursive: true }) as string[]).sort() : []);
const rejected = (p: Promise<unknown>): Promise<unknown> => p.then(() => null, (e: unknown) => e);

async function draftTemplate(name = 'Note'): Promise<{ id: string; versionId: string }> {
  const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${name}.docx`)), name, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  return { id: t.id, versionId: t.versions[0]!.id };
}
async function publish(versionId: string): Promise<void> {
  await app.call('documents.setBindings', { versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
  await app.call('documents.publishTemplateVersion', { versionId });
}
async function publishedTemplate(): Promise<string> {
  const t = await draftTemplate();
  await publish(t.versionId);
  return t.id;
}
/** Déplace le dossier du modèle hors de l'espace et pose un lien à sa place ; rend le dossier visé. */
function linkDir(path: string, moved: string): string {
  renameSync(path, moved);
  symlinkSync(moved, path, 'dir');
  return moved;
}

describe.each(PLATFORMS)('modèles sans lien — %s', (_label, flag) => {
  beforeEach(async () => {
    NO_FOLLOW_OPEN.flag = flag;
    env = testEnv();
    contexts.clear();
    app = env.makeApp({ modules: withContexts() });
    workspace = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: workspace, name: 'WS' });
    await app.call('methods.importDefinition', { definition: methodeV2() });
    outside = join(env.root, 'ailleurs');
    mkdirSync(outside);
  });
  afterEach(() => {
    hook.afterWrite = null;
    vi.restoreAllMocks();
    NO_FOLLOW_OPEN.flag = REAL_FLAG;
    COPY_PLACE.realpath = REAL_PLACE.realpath;
    COPY_PLACE.platform = REAL_PLACE.platform;
    env.cleanup();
  });

  it('cas sains : import, publication (0o444), nouvelle version importée et publiée', async () => {
    const id = await publishedTemplate();
    expect(statSync(join(workspace, ...versionRel(id)[0]!.split('/'))).mode & 0o777).toBe(0o444);
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') });
    expect(t.versions).toHaveLength(2);
    expect(files(modelDir(id)).filter((f) => f.endsWith('.anon'))).toEqual([]);
    await publish(t.versions[1]!.id);
    expect(statSync(join(workspace, ...versionRel(id)[1]!.split('/'))).mode & 0o777).toBe(0o444);
  });

  it.skipIf(linkRefusal !== null)(`dossier du modèle remplacé par un lien : import d'une version refusé, rien écrit dans le dossier visé${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(modelDir(id), join(outside, 'deplace'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée dont le dossier « modeles » est un lien : refus, rien écrit${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
  });

  it.skipIf(linkRefusal !== null)(`bibliothèque : dossier « modeles » remplacé par un lien : refus, rien écrit${IGNORE}`, async () => {
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    expect(lib.length).toBeGreaterThan(0);
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    mkdirSync(modeles, { recursive: true });
    const moved = linkDir(modeles, join(outside, 'modeles'));
    const e = await rejected(app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual([]);
  });

  it('jonction simulée (COPY_PLACE) : même refus, rien écrit', async () => {
    const id = await publishedTemplate();
    const dir = modelDir(id);
    const avant = files(dir);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(dir)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
  });

  /** Parcours sain complet (import, publication, nouvelle version, bibliothèque, copie) : jamais un faux refus. */
  async function parcoursSain(): Promise<void> {
    const id = await publishedTemplate();
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx'), undefined, 'Deuxième') });
    expect(t.versions).toHaveLength(2);
    await publish(t.versions[1]!.id);
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    await app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key });
    await app.call('documents.copyTemplate', { templateId: id, name: 'Copie' });
  }

  it('macOS : « Dossier des documents » accentué dont les sous-dossiers sont rendus en forme décomposée (NFD) : jamais un faux refus', async () => {
    const racine = join(env.root, 'Modèles été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    const racineReelle = REAL_PLACE.realpath(racine);
    COPY_PLACE.platform = 'darwin';
    COPY_PLACE.realpath = (p) => (p === racineReelle ? p : REAL_PLACE.realpath(p).normalize('NFD'));
    await parcoursSain();
    expect(readdirSync(racine).length).toBeGreaterThan(0);
  });

  it('Windows : chemin réel rendu dans une autre casse : jamais un faux refus', async () => {
    const racine = join(env.root, 'Partage Été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => REAL_PLACE.realpath(p).toUpperCase();
    await parcoursSain();
  });

  it.skipIf(linkRefusal !== null)(`« Dossier des documents » réglé par un chemin qui est un lien : jamais un faux refus${IGNORE}`, async () => {
    const reel = join(env.root, 'Partage Été');
    mkdirSync(reel);
    const viaLien = join(env.root, 'partage-lien');
    symlinkSync(reel, viaLien, 'dir');
    await app.call('documents.setFolder', { folderPath: viaLien });
    await parcoursSain();
  });

  it('chemin réel qui ne se relève pas : jamais un faux refus', async () => {
    const id = await publishedTemplate();
    COPY_PLACE.realpath = () => {
      throw new Error('EACCES');
    };
    const again = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v3.docx'), undefined, 'Trois') });
    expect(again.versions).toHaveLength(2);
  });

  it.skipIf(linkRefusal !== null)(`fichier de la version remplacé par un lien vers un fichier hors de l'espace : publication refusée, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const file = join(workspace, ...versionRel(t.id)[0]!.split('/'));
    const target = writeDocx(join(outside, 'visé.docx'), undefined, 'Hors de l’espace');
    chmodSync(target, 0o644);
    const modeBefore = statSync(target).mode & 0o777; // portable : sous Windows, Node rend 0o666 (ou 0o444 en lecture seule)
    const sha = sha256(readFileSync(target));
    unlinkSync(file);
    symlinkSync(target, file);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(target).mode & 0o777).toBe(modeBefore);
    expect(statSync(target).mode & 0o200).not.toBe(0);
    expect(sha256(readFileSync(target))).toBe(sha);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.status).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`lien sans cible à la place du fichier de la version : refus, rien créé${IGNORE}`, async () => {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const file = join(workspace, ...versionRel(t.id)[0]!.split('/'));
    const ghost = join(outside, 'fantome.docx');
    unlinkSync(file);
    symlinkSync(ghost, file);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(ghost)).toBe(false);
    expect(files(outside)).toEqual([]);
  });

  /* ---------- Relance 1 : publication, abandon, course, rejeu reçu ---------- */

  type Probe = { assertTemplatePathInPlace: (...a: unknown[]) => void; versionRow: (id: string) => unknown; applyTemplateVersionRecord: (...a: unknown[]) => unknown };
  const proto = DocumentService.prototype as unknown as Probe;

  /** Brouillon prêt à publier + un fichier visé hors de l'espace (mode connu, empreinte). */
  async function draftWithTarget(): Promise<{ id: string; versionId: string; file: string; target: string; modeBefore: number; sha: string }> {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const target = writeDocx(join(outside, 'cible.docx'), undefined, 'Hors de l’espace');
    chmodSync(target, 0o644);
    return { ...t, file: join(workspace, ...versionRel(t.id)[0]!.split('/')), target, modeBefore: statSync(target).mode & 0o777, sha: sha256(readFileSync(target)) };
  }
  const intact = (target: string, modeBefore: number, sha: string): void => {
    expect(statSync(target).mode & 0o777).toBe(modeBefore);
    expect(statSync(target).mode & 0o200).not.toBe(0);
    expect(sha256(readFileSync(target))).toBe(sha);
  };
  const status = (versionId: string): string | undefined => app.requireSession().db.get<{ status: string }>('SELECT status FROM document_template_versions WHERE id = ?', versionId)?.status;
  const summaries = (templateId: string): string[] =>
    app.requireSession().db.all<{ data: string }>('SELECT data FROM events WHERE entity_id = ? ORDER BY rowid', templateId).map((r) => String((JSON.parse(r.data) as { summary?: string }).summary ?? ''));
  const receive = async (method: string, params: Record<string, unknown>, source: 'received' | 'point' = 'received') => {
    const actor = app.requireSession().actor;
    return contexts.get('sync')!.capture.replay({ id: `op-${method}-${Math.random()}`, method, params, createdIds: [], accountId: actor.id, accountName: actor.name, at: new Date().toISOString(), source });
  };

  it.skipIf(linkRefusal !== null)(`publication : dossier du modèle remplacé par un lien vers un dossier hors de l'espace : refus, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const sha = sha256(readFileSync(vise));
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    intact(vise, mode, sha);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`publication : dossier « modeles » remplacé par un lien : refus, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const vise = join(moved, t.id, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(status(t.versionId)).toBe('draft');
  });

  it('publication : jonction simulée (COPY_PLACE) à la place du dossier du modèle : refus, version en brouillon', async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(status(t.versionId)).toBe('draft');
    expect(statSync(t.file).mode & 0o200).not.toBe(0);
  });

  it.skipIf(linkRefusal !== null)(`course : lien posé entre le relevé et l'ouverture : publication refusée (ELOOP), le fichier visé garde son mode, rien inscrit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.assertTemplatePathInPlace;
    vi.spyOn(proto, 'assertTemplatePathInPlace').mockImplementation(function (this: unknown, ...args: unknown[]) {
      original.apply(this, args); // le relevé voit un fichier ordinaire …
      unlinkSync(t.file); // … puis un lien est posé à sa place, avant l'ouverture
      symlinkSync(t.target, t.file);
    });
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    intact(t.target, t.modeBefore, t.sha);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`course : lien posé après l'ouverture : la publication réussit, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.versionRow;
    let calls = 0;
    vi.spyOn(proto, 'versionRow').mockImplementation(function (this: unknown, id: string) {
      const row = original.call(this, id);
      if (++calls === 2) {
        unlinkSync(t.file);
        symlinkSync(t.target, t.file);
      }
      return row;
    });
    await app.call('documents.publishTemplateVersion', { versionId: t.versionId });
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : fichier de la version remplacé par un lien : publié quand même (le point fait foi), rien protégé à travers le lien, l'historique le dit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
    expect(lstatSync(t.file).isSymbolicLink()).toBe(true);
    expect(summaries(t.id).some((m) => m.includes('publiée') && m.includes('lien') && m.includes('rien protégé'))).toBe(true);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : dossier du modèle remplacé par un lien : publié quand même, fichier visé intact${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o644);
    const mode = statSync(vise).mode & 0o777;
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(vise).mode & 0o777).toBe(mode);
  });

  it('rejeu reçu, cas sain : publié et protégé (lecture seule) comme avant', async () => {
    const t = await draftWithTarget();
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    expect(statSync(t.file).mode & 0o200).toBe(0);
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : dossier du modèle remplacé par un lien : refus, rien retiré ni rendu inscriptible${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o444);
    const mode = statSync(vise).mode & 0o777;
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(existsSync(vise)).toBe(true);
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : dossier « modeles » remplacé par un lien : refus, rien retiré${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(join(moved, t.id, basename(t.file)))).toBe(true);
    expect(status(t.versionId)).toBe('draft');
  });

  it("abandon d'un brouillon : jonction simulée (COPY_PLACE) à la place du dossier du modèle : refus, fichier gardé", async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => (p === dir ? join(outside, 'ailleurs-du-volume') : REAL_PLACE.realpath(p));
    const e = await rejected(app.call('documents.discardTemplateDraft', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(t.file)).toBe(true);
    expect(status(t.versionId)).toBe('draft');
  });

  it.skipIf(linkRefusal !== null)(`abandon d'un brouillon : lien à la place du fichier lui-même : le lien est retiré, jamais la cible${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(lstatSync(t.file, { throwIfNoEntry: false })).toBeUndefined();
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : abandon avec un dossier du modèle remplacé par un lien : ligne retirée, fichier visé ni retiré ni rendu inscriptible, l'historique le dit${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const moved = linkDir(modelDir(t.id), join(outside, 'deplace'));
    const vise = join(moved, basename(t.file));
    chmodSync(vise, 0o444);
    const mode = statSync(vise).mode & 0o777;
    const r = await receive('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBeUndefined();
    expect(existsSync(vise)).toBe(true);
    expect(statSync(vise).mode & 0o777).toBe(mode);
    expect(summaries(t.id).some((m) => m.includes('abandonné') && m.includes('lien') && m.includes('rien retiré'))).toBe(true);
  });

  it('rejeu reçu : abandon, cas sain : fichier retiré comme avant', async () => {
    const t = await draftWithTarget();
    const r = await receive('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(r.ok).toBe(true);
    expect(existsSync(t.file)).toBe(false);
  });

  it.skipIf(linkRefusal !== null)(`échec de l'inscription d'une version : dossier remplacé par un lien pendant l'opération : rien retiré à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const dir = modelDir(id);
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    // Le fichier que l'import va écrire sous « v2-… » existe aussi, sous le même nom, dans le dossier visé.
    const nom = 'v2-v2.docx';
    const fichier = writeDocx(join(victime, nom), undefined, 'Victime');
    chmodSync(fichier, 0o444);
    const mode = statSync(fichier).mode & 0o777;
    vi.spyOn(proto, 'applyTemplateVersionRecord').mockImplementation(() => {
      renameSync(dir, join(outside, 'deplace'));
      symlinkSync(victime, dir, 'dir');
      throw new Error('échec simulé de l’inscription');
    });
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toBeTruthy();
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o777).toBe(mode);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée : temporaire « .anon » remplacé par un lien après l'écriture : refus, jamais lu à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const adapter = adapterFor('x.docx');
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const original = adapter.anonymizedCopy.bind(adapter);
    vi.spyOn(adapter, 'anonymizedCopy').mockImplementation((source: string, out: string) => {
      const removed = original(source, out);
      unlinkSync(out);
      symlinkSync(secret, out);
      return removed;
    });
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    const fichiers = () => files(modeles).filter((f) => f.includes('.')); // le dossier vide du nouveau modèle reste (comme avant)
    const avant = fichiers();
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(files(modeles).filter((f) => f.endsWith('.anon'))).toEqual([]);
    expect(fichiers()).toEqual(avant);
    expect(existsSync(secret)).toBe(true);
  });

  /* ---------- Relance 2 : dossier de travail privé, empreinte des octets écrits, preuves manquantes ---------- */

  const insideWorkspace = (p: string): boolean => p.startsWith(workspace);
  const versionShas = (): string[] => app.requireSession().db.all<{ sha256: string }>('SELECT sha256 FROM document_template_versions').map((r) => r.sha256);
  /** Aucune version qui porte ces octets : ni la ligne, ni un fichier sous « modeles ». */
  const carriesNothingOf = (secret: string): void => {
    const sha = sha256(readFileSync(secret));
    expect(versionShas()).not.toContain(sha);
    const modeles = join(workspace, 'files', 'documents', 'modeles');
    for (const f of files(modeles)) {
      const full = join(modeles, f);
      if (lstatSync(full).isFile()) expect(sha256(readFileSync(full))).not.toBe(sha);
    }
  };

  it.skipIf(linkRefusal !== null)(`bibliothèque : paquet construit hors de l'espace ; remplacé par un lien avant sa relecture : CONFLICT, aucune version qui porte les octets visés${IGNORE}`, async () => {
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const adapter = adapterFor('x.docx');
    const original = adapter.inspect.bind(adapter);
    const seen: string[] = [];
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      seen.push(path);
      if (seen.length === 1) {
        unlinkSync(path);
        symlinkSync(secret, path);
      }
      return original(path);
    });
    const lib = (await app.call('documents.library', {})) as { key: string }[];
    const e = await rejected(app.call('documents.addFromLibrary', { libraryKey: lib[0]!.key }));
    expect(seen.length).toBeGreaterThan(0);
    expect(insideWorkspace(seen[0]!)).toBe(false); // le paquet n'est jamais construit dans le dossier des documents
    expect(e).toMatchObject({ code: 'CONFLICT' });
    carriesNothingOf(secret);
    expect(versionShas()).toEqual([]);
  });

  it.skipIf(linkRefusal !== null)(`copie anonymisée : copie de travail hors de l'espace ; remplacée par un lien avant sa relecture : CONFLICT, aucune version qui porte les octets visés${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const adapter = adapterFor('x.docx');
    const original = adapter.inspect.bind(adapter);
    const seen: string[] = [];
    vi.spyOn(adapter, 'inspect').mockImplementation((path: string) => {
      seen.push(path);
      if (!insideWorkspace(path) && seen.filter((x) => !insideWorkspace(x)).length === 1) {
        unlinkSync(path);
        symlinkSync(secret, path);
      }
      return original(path);
    });
    const avant = versionShas();
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(seen.some((p) => !insideWorkspace(p))).toBe(true); // la copie anonymisée n'est jamais produite dans le dossier des documents
    expect(e).toMatchObject({ code: 'CONFLICT' });
    carriesNothingOf(secret);
    expect(versionShas()).toEqual(avant);
  });

  it.skipIf(linkRefusal !== null)(`fichier de la version remplacé par un lien juste après son écriture : la ligne ne porte jamais l'empreinte du fichier visé${IGNORE}`, async () => {
    const secret = writeDocx(join(outside, 'secret.docx'), undefined, 'Secret hors de l’espace');
    const secretSha = sha256(readFileSync(secret));
    let swapped = false;
    hook.afterWrite = (target) => {
      if (!swapped && /modeles[\\/][^\\/]+[\\/]v1-/.test(target)) {
        swapped = true;
        unlinkSync(target);
        symlinkSync(secret, target);
      }
    };
    const t = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, 'Note.docx')), name: 'Note', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'keep' });
    expect(swapped).toBe(true); // le lien a bien été posé
    const row = app.requireSession().db.get<{ sha256: string }>('SELECT sha256 FROM document_template_versions WHERE template_id = ?', t.id)!;
    expect(row.sha256).not.toBe(secretSha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu reçu : lien posé après l'inscription, avant l'ouverture : la publication réussit (jamais refusée), cible intacte${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const original = proto.versionRow;
    let calls = 0;
    vi.spyOn(proto, 'versionRow').mockImplementation(function (this: unknown, id: string) {
      const row = original.call(this, id);
      if (++calls === 3) {
        unlinkSync(t.file);
        symlinkSync(t.target, t.file);
      }
      return row;
    });
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId });
    expect(calls).toBeGreaterThanOrEqual(3);
    expect(r.ok).toBe(true);
    expect(status(t.versionId)).toBe('published');
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`rejeu de source « point » : traité comme un geste local, refusé si le fichier est un lien (choix écrit : seule la réception du point fait foi)${IGNORE}`, async () => {
    const t = await draftWithTarget();
    unlinkSync(t.file);
    symlinkSync(t.target, t.file);
    const r = await receive('documents.publishTemplateVersion', { versionId: t.versionId }, 'point');
    expect(r.ok).toBe(false);
    expect(status(t.versionId)).toBe('draft');
    intact(t.target, t.modeBefore, t.sha);
  });

  it.skipIf(linkRefusal !== null)(`échec de l'inscription d'un nouveau modèle : dossier remplacé par un lien pendant l'opération : rien retiré à travers le lien${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    let fichier = '';
    vi.spyOn(proto as unknown as { applyTemplateRecord: (...a: unknown[]) => unknown }, 'applyTemplateRecord').mockImplementation((...a: unknown[]) => {
      const p = a[0] as { templateId: string };
      const dir = modelDir(p.templateId);
      fichier = writeDocx(join(victime, readdirSync(dir)[0]!), undefined, 'Victime');
      chmodSync(fichier, 0o444);
      renameSync(dir, join(outside, 'deplace'));
      symlinkSync(victime, dir, 'dir');
      throw new Error('échec simulé de l’inscription');
    });
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie' }));
    expect(e).toBeTruthy();
    expect(fichier).not.toBe('');
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o200).toBe(0); // jamais rendu inscriptible
  });

  it.skipIf(linkRefusal !== null)(`abandon local : dossier remplacé par un lien après l'inscription : second relevé, rien retiré à travers le lien${IGNORE}`, async () => {
    const t = await draftWithTarget();
    const dir = modelDir(t.id);
    const victime = join(outside, 'victime');
    mkdirSync(victime);
    const fichier = writeDocx(join(victime, basename(t.file)), undefined, 'Victime');
    chmodSync(fichier, 0o444);
    const record = (DocumentService.prototype as unknown as { record: (...a: unknown[]) => unknown }).record;
    vi.spyOn(proto as unknown as { record: (...a: unknown[]) => unknown }, 'record').mockImplementation(function (this: unknown, ...a: unknown[]) {
      const out = record.apply(this, a);
      if (a[3] === 'template_draft_discarded') {
        renameSync(dir, join(outside, 'deplace'));
        symlinkSync(victime, dir, 'dir');
      }
      return out;
    });
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(existsSync(fichier)).toBe(true);
    expect(statSync(fichier).mode & 0o200).toBe(0);
  });

  it("abandon dans le parcours sain : brouillon d'une version, modèle neuf et copie abandonnés, jamais un faux refus (NFD darwin, casse win32, chemin réel illisible)", async () => {
    let n = 0;
    const sain = async (): Promise<void> => {
      n++;
      const id = await publishedTemplate();
      const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, `v2-${n}.docx`), undefined, 'Deuxième') });
      await app.call('documents.discardTemplateDraft', { versionId: t.versions[1]!.id });
      expect(versionRel(id)).toHaveLength(1);
      const neuf = await draftTemplate(`Neuf${n}`);
      await app.call('documents.discardTemplateDraft', { versionId: neuf.versionId });
      expect(status(neuf.versionId)).toBeUndefined();
      const c = await app.call('documents.copyTemplate', { templateId: id, name: `Copie${n}`, anonymize: true });
      await app.call('documents.discardTemplateDraft', { versionId: c.versions[0]!.id });
      expect(status(c.versions[0]!.id)).toBeUndefined();
    };
    const racine = join(env.root, 'Modèles été');
    mkdirSync(racine);
    await app.call('documents.setFolder', { folderPath: racine });
    const racineReelle = REAL_PLACE.realpath(racine);
    COPY_PLACE.platform = 'darwin';
    COPY_PLACE.realpath = (p) => (p === racineReelle ? p : REAL_PLACE.realpath(p).normalize('NFD'));
    await sain();
    COPY_PLACE.platform = 'win32';
    COPY_PLACE.realpath = (p) => REAL_PLACE.realpath(p).toUpperCase();
    await sain();
    COPY_PLACE.realpath = () => {
      throw new Error('EACCES');
    };
    await sain();
  });

  it.skipIf(linkRefusal !== null)(`abandon dans le parcours sain : « Dossier des documents » réglé par un lien${IGNORE}`, async () => {
    const reel = join(env.root, 'Partage Été');
    mkdirSync(reel);
    const viaLien = join(env.root, 'partage-lien');
    symlinkSync(reel, viaLien, 'dir');
    await app.call('documents.setFolder', { folderPath: viaLien });
    const t = await draftTemplate();
    await app.call('documents.discardTemplateDraft', { versionId: t.versionId });
    expect(status(t.versionId)).toBeUndefined();
  });

  it.each([['я'.repeat(96)], ['模'.repeat(62)]])("import d'un modèle au nom long non latin (%s) par documents.importTemplate : réussi, copie anonymisée comprise", async (nom) => {
    const sourcePath = writeDocx(join(env.root, `${nom}.docx`));
    const t = await app.call('documents.importTemplate', { sourcePath, name: 'Long', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    expect(t.versions).toHaveLength(1);
    expect(files(modelDir(t.id)).filter((f) => f.includes('.anon'))).toEqual([]);
    await app.call('documents.discardTemplateDraft', { versionId: t.versions[0]!.id });
    const again = await app.call('documents.importTemplate', { sourcePath: writeDocx(join(env.root, `${nom}-2.docx`)), name: 'Long 2', methodKey: NOTE_METHOD_KEY, typeKey: 'note', metadata: 'remove' });
    expect(again.versions).toHaveLength(1);
  });
});

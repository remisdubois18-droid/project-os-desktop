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
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Binding } from '../../src/core/contracts/api/documents';
import { COPY_PLACE } from '../../src/backend/modules/documents/service';
import { NO_FOLLOW_OPEN } from '../../src/backend/util/bounded-file';
import { removeTreeSync } from '../../src/backend/util/files';
import { sha256 } from '../../src/backend/util/hash';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { methodeV2, NOTE_METHOD_KEY } from '../helpers/sm19-modeles';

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
    app = env.makeApp();
    workspace = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: workspace, name: 'WS' });
    await app.call('methods.importDefinition', { definition: methodeV2() });
    outside = join(env.root, 'ailleurs');
    mkdirSync(outside);
  });
  afterEach(() => {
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

  it(`dossier du modèle remplacé par un lien : import d'une version refusé, rien écrit dans le dossier visé${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(modelDir(id), join(outside, 'deplace'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v2.docx')) }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
    expect(versionRel(id)).toHaveLength(1);
  });

  it(`copie anonymisée dont le dossier « modeles » est un lien : refus, rien écrit${IGNORE}`, async () => {
    const id = await publishedTemplate();
    const moved = linkDir(join(workspace, 'files', 'documents', 'modeles'), join(outside, 'modeles'));
    const avant = files(moved);
    const e = await rejected(app.call('documents.copyTemplate', { templateId: id, name: 'Copie', library: true }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('remplacé par un lien') });
    expect(files(moved)).toEqual(avant);
  });

  it(`bibliothèque : dossier « modeles » remplacé par un lien : refus, rien écrit${IGNORE}`, async () => {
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

  it('nom accentué sous darwin (NFD) et chemin réel qui ne se relève pas : jamais un faux refus', async () => {
    const id = await publishedTemplate();
    COPY_PLACE.platform = 'darwin';
    COPY_PLACE.realpath = (p) => REAL_PLACE.realpath(p).normalize('NFD');
    const t = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'Modèle été.docx'), undefined, 'Accents') });
    expect(t.versions).toHaveLength(2);
    await app.call('documents.discardTemplateDraft', { versionId: t.versions[1]!.id });
    COPY_PLACE.realpath = () => {
      throw new Error('EACCES');
    };
    const again = await app.call('documents.importTemplateVersion', { templateId: id, sourcePath: writeDocx(join(env.root, 'v3.docx'), undefined, 'Trois') });
    expect(again.versions).toHaveLength(2);
  });

  it(`fichier de la version remplacé par un lien vers un fichier hors de l'espace : publication refusée, le fichier visé garde son mode${IGNORE}`, async () => {
    const t = await draftTemplate();
    await app.call('documents.setBindings', { versionId: t.versionId, bindings: NOTE_BINDINGS as unknown as Binding[] });
    const file = join(workspace, ...versionRel(t.id)[0]!.split('/'));
    const target = writeDocx(join(outside, 'visé.docx'), undefined, 'Hors de l’espace');
    chmodSync(target, 0o644);
    const sha = sha256(readFileSync(target));
    unlinkSync(file);
    symlinkSync(target, file);
    const e = await rejected(app.call('documents.publishTemplateVersion', { versionId: t.versionId }));
    expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('lien') });
    expect(statSync(target).mode & 0o777).toBe(0o644);
    expect(sha256(readFileSync(target))).toBe(sha);
    expect(lstatSync(file).isSymbolicLink()).toBe(true);
    expect((await app.call('documents.getTemplate', { templateId: t.id })).versions[0]!.status).toBe('draft');
  });

  it(`lien sans cible à la place du fichier de la version : refus, rien créé${IGNORE}`, async () => {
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
});

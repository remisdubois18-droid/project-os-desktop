/**
 * Export XLSB par l'API (`documents.exportOfficeFile`, UC-23) : avertissement d'un dossier de travail resté après la
 * conversion. Suite de la relecture du correctif cleanup-readonly (0887b14f) : quand le retrait du dossier de travail
 * échoue (`runInWorkDirectory`, xlsb.ts), l'avertissement voyage dans `result.warnings` ; office-export.ts l'abandonnait
 * dès qu'un contrôle d'après la conversion refusait la publication (source modifiée pendant l'export, destination apparue
 * entre-temps, écriture impossible…). Le dossier, avec une copie du classeur, restait alors sans avertissement ni trace.
 *
 * Garanties éprouvées :
 * - publication réussie : l'avertissement accompagne le résultat (comportement déjà établi, gardé) ;
 * - refus après la conversion : code, message et détails d'origine gardés, message suivi de l'avertissement ; une erreur
 *   imprévue devient `INTERNAL` avec l'avertissement et son code système, comme `runInWorkDirectory` ;
 * - espace, compte ou droits changés pendant la conversion (`FORBIDDEN`) : rien de la conversion n'est transmis — ni son
 *   refus (règle déjà établie), ni l'emplacement de la copie restée, que le compte qui reçoit le refus n'a peut-être pas
 *   le droit de lire ; l'avertissement est consigné au journal du poste.
 *
 * Panne injectée à la frontière du système de fichiers, comme tests/unit/documents-xlsb-cleanup.test.ts : `remaining`
 * (refus EPERM sur `rm`, toutes les reprises de `removeWorkDirectory` épuisées) ; imitation permanente du `rmSync` du
 * processus principal sous Windows (`libcxx`), dont aucun parcours ne doit dépendre. Le premier essai n'injecte rien
 * d'autre : les fichiers du dossier de travail sont réellement écrits en 0o400 ; rejoué sous Windows avec le Node
 * d'Electron, il vérifie le retrait réel (non exécuté sous Windows ici). Composant SheetJS préparé par
 * scripts/sheetjs/prepare.mjs, comme tests/integration/documents-xlsb.test.ts.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fault = vi.hoisted(() => ({ remaining: 0, calls: 0, libcxx: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnlyInside = (path: string): boolean => {
    try { return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.statSync(`${path}/${name}`).mode & 0o200) === 0); }
    catch { return false; }
  };
  // Imitation permanente du `rmSync` du processus principal sous Windows (Node d'Electron, libc++) : EPERM tant que le
  // dossier contient un fichier sans droit d'écriture. Aucun de ces parcours ne doit en dépendre.
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (/project-os-xlsb-/.test(text) && readOnlyInside(text)) { fault.libcxx++; throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' }); }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (/project-os-xlsb-/.test(text) && fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`EPERM: operation not permitted, unlink '${text}'`), { code: 'EPERM', syscall: 'unlink' }); }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import { simpleSheet, xlsbFixture } from '../../scripts/sheetjs/fixtures';
import type { BackendApp } from '../../src/backend/app/backend-app';
import * as xlsb from '../../src/backend/modules/documents/xlsb';
import { exportXlsbValues, XLSB_WARNINGS, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import * as exportTarget from '../../src/backend/util/export-target';
import { removeTreeSync } from '../../src/backend/util/files';
import { runExternal } from '../../src/backend/util/external-process';
import { PosError } from '../../src/core/contracts/errors';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const root = mkdtempSync(join(tmpdir(), 'xlsb-export-leftover-')), component = join(root, 'component');
const port: XlsbPort = { componentDirectory: component, executable: process.execPath, run: runExternal, tempRoot: root };
const leftovers = () => readdirSync(root).filter((name) => name.startsWith('project-os-xlsb-'));
const LEFTOVER = 'Le dossier de travail temporaire n’a pas pu être supprimé : il contient une copie du classeur, supprimez-le (';
beforeAll(() => { execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', component]); });
// Retraits sans `rmSync` (fichiers en 0o400) : rejouable avec le Node d'Electron.
afterAll(() => { removeTreeSync(root); });

describe('export XLSB par l’API : avertissement d’un dossier de travail resté', () => {
  let env: TestEnv, app: BackendApp, projectId: string, journal: MockInstance<typeof console.error>;
  let pause: (() => Promise<void>) | undefined;
  const convert = exportXlsbValues;
  /** Lignes du journal du poste (`console.error`) qui portent l'avertissement. */
  const journalNotices = () => journal.mock.calls.map((args) => args.map((a: unknown) => (a instanceof Error ? a.message : String(a))).join(' ')).filter((line) => line.includes(LEFTOVER));
  beforeEach(async () => {
    Object.assign(fault, { remaining: 0, calls: 0, libcxx: 0 });
    for (const name of leftovers()) removeTreeSync(join(root, name));
    env = testEnv(); app = env.makeApp(); pause = undefined;
    // Seuls l'emplacement du composant et le moment sont injectés ; la conversion et son dossier de travail sont réels.
    vi.spyOn(xlsb, 'exportXlsbValues').mockImplementation(async (input) => {
      try { return await convert(input, port); }
      finally { if (pause) await pause(); }
    });
    journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'workspace'), name: 'Export XLSB fictif' });
    await app.call('methods.importDefinition', { definition: noteMethod() });
    projectId = (await app.call('projects.create', { name: 'Projet XLSB fictif', code: 'XB', methodKey: NOTE_METHOD_KEY })).id;
  });
  afterEach(() => { vi.restoreAllMocks(); env.cleanup(); });
  const importDocument = async (bytes = xlsbFixture()) => {
    const sourcePath = join(env.root, 'source.xlsx'); writeFileSync(sourcePath, bytes);
    return app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath, title: 'Classeur fictif' });
  };
  const params = (documentId: string, name = 'result.xlsb') => ({ documentId, format: 'xlsb' as const, acknowledgeLosses: true, targetPath: join(env.root, name) });
  /** Export suspendu juste après la conversion, le temps de `change`. */
  async function heldExport(documentId: string, change: () => Promise<void>, options: { targetPath?: string; overwrite?: boolean } = {}) {
    let ready: (() => void) | undefined, resume: (() => void) | undefined;
    const started = new Promise<void>((resolve) => { ready = resolve; });
    const gate = new Promise<void>((resolve) => { resume = resolve; });
    pause = async () => { ready!(); await gate; };
    const p = { ...params(documentId), ...options };
    const pending = app.call('documents.exportOfficeFile', p).then((value) => ({ value, error: undefined }), (error: unknown) => ({ value: undefined, error: error as PosError }));
    await started;
    try { await change(); } finally { resume!(); }
    return { ...(await pending), path: p.targetPath };
  }
  /** Refus d'origine gardé tel quel, suivi de l'avertissement qui nomme le dossier resté. */
  const expectNoticeAfter = (error: PosError | undefined, code: string, original: string) => {
    expect(error).toMatchObject({ code });
    expect(error!.message.startsWith(`${original} ${LEFTOVER}`)).toBe(true);
    expect(leftovers()).toHaveLength(1);
    expect(error!.message).toContain(leftovers()[0]);
  };

  it('sans panne (fichiers du dossier de travail réellement en 0o400) : export publié, sans avertissement de dossier, rien ne reste', async () => {
    const document = await importDocument();
    const exported = await app.call('documents.exportOfficeFile', params(document.item.id));
    expect(exported.warnings).toEqual([...XLSB_WARNINGS]);
    expect(leftovers()).toEqual([]);
    expect(journalNotices()).toEqual([]);
    expect(fault.libcxx).toBe(0); // aucun `rmSync` tenté sur ce dossier
  });

  it('retrait impossible, export publié : l’avertissement accompagne le résultat', async () => {
    const document = await importDocument();
    fault.remaining = 1000;
    const exported = await app.call('documents.exportOfficeFile', params(document.item.id));
    expect(existsSync(exported.path)).toBe(true);
    expect(exported.warnings).toHaveLength(XLSB_WARNINGS.length + 1);
    expect(exported.warnings!.at(-1)).toContain(LEFTOVER);
    expect(leftovers()).toHaveLength(1);
  });

  it('retrait impossible, version altérée sur le disque pendant l’export : refus d’intégrité d’origine suivi de l’avertissement, destination intacte', async () => {
    const document = await importDocument(), destination = join(env.root, 'existing.xlsb'); writeFileSync(destination, 'keep');
    fault.remaining = 1000;
    const { error } = await heldExport(document.item.id, async () => {
      chmodSync(document.versions[0]!.absolutePath, 0o600);
      writeFileSync(document.versions[0]!.absolutePath, 'modified source');
    }, { targetPath: destination, overwrite: true });
    expectNoticeAfter(error, 'WORKSPACE_INVALID', 'Le fichier de la version 1 a été altéré sur le disque : il ne correspond plus à son empreinte.');
    expect(readFileSync(destination, 'utf8')).toBe('keep');
  });

  it('retrait impossible, nouvelle version enregistrée pendant l’export : CONFLICT d’origine suivi de l’avertissement', async () => {
    const document = await importDocument();
    const next = join(env.root, 'version-2.xlsx'); writeFileSync(next, xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><v>2</v></c>') }));
    fault.remaining = 1000;
    const { error, path } = await heldExport(document.item.id, async () => { await app.call('documents.importVersion', { documentId: document.item.id, sourcePath: next }); });
    expectNoticeAfter(error, 'CONFLICT', 'La version source a changé pendant l’export XLSB. Rien n’a été écrit.');
    expect(existsSync(path)).toBe(false);
  });

  it('retrait impossible, destination apparue pendant l’export : CONFLICT d’origine suivi de l’avertissement', async () => {
    const document = await importDocument();
    fault.remaining = 1000;
    const { error, path } = await heldExport(document.item.id, async () => { writeFileSync(join(env.root, 'result.xlsb'), 'late file'); });
    expectNoticeAfter(error, 'CONFLICT', 'Le fichier « result.xlsb » existe déjà : rien n’a été remplacé. Confirmez le remplacement ou choisissez un autre nom.');
    expect(readFileSync(path, 'utf8')).toBe('late file');
  });

  it('retrait impossible, écriture de la destination refusée : refus d’origine (code, détails) suivi de l’avertissement', async () => {
    const document = await importDocument();
    fault.remaining = 1000;
    vi.spyOn(exportTarget, 'writeExportFile').mockImplementation(() => { throw new PosError('INTERNAL', 'Le classeur XLSB n’a pas pu être écrit à cet emplacement.', { message: 'ENOSPC' }); });
    const error = await app.call('documents.exportOfficeFile', params(document.item.id)).then(() => undefined, (e: unknown) => e as PosError);
    expectNoticeAfter(error, 'INTERNAL', 'Le classeur XLSB n’a pas pu être écrit à cet emplacement.');
    expect(error!.details).toEqual({ message: 'ENOSPC' });
  });

  it('retrait impossible, erreur imprévue après la conversion : INTERNAL avec l’avertissement et le code système', async () => {
    const document = await importDocument();
    fault.remaining = 1000;
    vi.spyOn(exportTarget, 'writeExportFile').mockImplementation(() => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); });
    const error = await app.call('documents.exportOfficeFile', params(document.item.id)).then(() => undefined, (e: unknown) => e as PosError);
    expectNoticeAfter(error, 'INTERNAL', 'Erreur interne inattendue.');
    expect(error!.details).toEqual({ systemCode: 'ENOSPC' });
  });

  it('retrait impossible, compte changé pendant l’export : FORBIDDEN inchangé, sans l’emplacement de la copie ; avertissement au journal du poste', async () => {
    const document = await importDocument(); await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Autre compte' });
    fault.remaining = 1000;
    const { error, path } = await heldExport(document.item.id, async () => { await app.call('access.selectAccount', { accountId: other.id }); });
    expect(error).toMatchObject({ code: 'FORBIDDEN', message: 'L’espace ou le compte a changé pendant l’export XLSB. Rien n’a été écrit.' });
    expect(existsSync(path)).toBe(false);
    expect(leftovers()).toHaveLength(1);
    expect(journalNotices()).toHaveLength(1);
    expect(journalNotices()[0]).toContain(leftovers()[0]);
  });

  it('retrait impossible, droits retirés pendant l’export : refus des droits inchangé ; avertissement au journal du poste', async () => {
    const document = await importDocument();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lecture révoquée' });
    const role = await app.call('access.createRole', { name: 'Lecture temporaire', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    const assignment = await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: reader.id });
    fault.remaining = 1000;
    const { error } = await heldExport(document.item.id, async () => {
      await app.call('access.selectAccount', { accountId: owner.id });
      await app.call('access.unassign', { id: assignment.id });
      await app.call('access.selectAccount', { accountId: reader.id });
    });
    expect(error).toMatchObject({ code: 'FORBIDDEN' });
    expect(error!.message).not.toContain(LEFTOVER);
    expect(error!.message).not.toContain(root);
    expect(journalNotices()).toHaveLength(1);
  });

  it('retrait impossible, conversion refusée après la copie puis compte changé : FORBIDDEN seul, ni refus ni avertissement transmis ; journal du poste', async () => {
    // Accepté à l'inspection, refusé par le moteur APRÈS la copie privée (même source que documents-xlsb-cleanup).
    const document = await importDocument(xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><v>9007199254740991</v></c>') }));
    await app.call('access.enableTeam', { confirm: true });
    const other = await app.call('access.createAccount', { name: 'Sans accès au diagnostic' });
    fault.remaining = 1000;
    const { error, value } = await heldExport(document.item.id, async () => { await app.call('access.selectAccount', { accountId: other.id }); });
    expect(value).toBeUndefined();
    expect(error).toMatchObject({ code: 'FORBIDDEN', message: 'L’espace ou le compte a changé pendant l’export XLSB. Rien n’a été écrit.' });
    expect(leftovers()).toHaveLength(1);
    expect(journalNotices()).toHaveLength(1);
    expect(journalNotices()[0]).toContain(leftovers()[0]);
  });

  it('retrait impossible, espace fermé pendant l’export : FORBIDDEN inchangé ; avertissement au journal du poste', async () => {
    const document = await importDocument();
    fault.remaining = 1000;
    const { error } = await heldExport(document.item.id, async () => { await app.call('workspace.close', {}); });
    expect(error).toMatchObject({ code: 'FORBIDDEN', message: 'L’espace ou le compte a changé pendant l’export XLSB. Rien n’a été écrit.' });
    expect(journalNotices()).toHaveLength(1);
  });
});

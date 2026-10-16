/**
 * Retrait du dossier de travail de l'export XLSB (constat Windows du 2026-10-15, windows-2022 : fenêtre d'export
 * « toujours visible après 40 s », tests/e2e/documents-xlsb.spec.ts).
 *
 * Établi par lecture des sources, non exécuté sous Windows : dans le processus principal (Node 24.21.0 d'Electron 44.7.0,
 * lié à libc++), `rmSync` passe par `std::filesystem::remove_all`, qui ne lève pas l'attribut lecture seule ; or le
 * dossier de travail ne contient que des fichiers écrits en 0o400 (attribut lecture seule sous Windows). L'erreur du
 * `finally` remplaçait alors le résultat vérifié (« Erreur interne inattendue ») et `running` restait armé (tout export
 * suivant refusé). `node` (STL de Microsoft) supprime ces fichiers : les essais lancés sous `node` ne le voyaient pas.
 *
 * Ces essais injectent la panne à la frontière du système de fichiers (aucun NTFS sous Linux) :
 * - `libcxx` imite ce `rmSync` : refus EPERM tant que le dossier contient un fichier sans droit d'écriture ;
 * - `remaining` rend des refus passagers (antivirus, indexation : EBUSY/EPERM), sur `rmSync` comme sur `rm` ;
 * - `code` choisit le code du refus.
 * Garanties éprouvées : une conversion réussie et vérifiée n'est jamais perdue par le retrait, un refus d'origine n'est
 * jamais masqué, aucun dossier n'est laissé sans avertissement, et le verrou `running` est toujours rendu.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleSheet, xlsbFixture } from '../../scripts/sheetjs/fixtures';

const fault = vi.hoisted(() => ({ remaining: 0, calls: 0, libcxx: 0, code: 'EPERM' }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const readOnlyInside = (path: string): boolean => {
    try { return (real.readdirSync(path, { recursive: true }) as string[]).some((name) => (real.statSync(`${path}/${name}`).mode & 0o200) === 0); }
    catch { return false; }
  };
  const rmSync: typeof real.rmSync = (path, options) => {
    const text = String(path);
    if (/project-os-xlsb-/.test(text)) {
      if (fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`${fault.code}, Permission denied: ${text}`), { code: fault.code, syscall: 'rm' }); }
      if (fault.libcxx && readOnlyInside(text)) { fault.libcxx++; throw Object.assign(new Error(`EPERM, Permission denied: ${text}`), { code: 'EPERM', syscall: 'rm' }); }
    }
    return real.rmSync(path, options);
  };
  return { ...real, default: { ...real, rmSync }, rmSync };
});
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const rm: typeof real.rm = async (path, options) => {
    const text = String(path);
    if (/project-os-xlsb-/.test(text) && fault.remaining > 0) { fault.remaining--; fault.calls++; throw Object.assign(new Error(`${fault.code}: operation not permitted, unlink '${text}'`), { code: fault.code, syscall: 'unlink' }); }
    return real.rm(path, options);
  };
  return { ...real, default: { ...real, rm }, rm };
});

import { PosError } from '../../src/core/contracts/errors';
import { exportXlsbValues, XLSB_WARNINGS, type XlsbPort } from '../../src/backend/modules/documents/xlsb';
import { removeWorkDirectory, runInWorkDirectory, WORK_DIRECTORY_REMOVAL_ATTEMPTS } from '../../src/backend/util/files';
import { runExternal } from '../../src/backend/util/external-process';

const root = mkdtempSync(join(tmpdir(), 'xlsb-cleanup-')), component = join(root, 'component');
const port: XlsbPort = { componentDirectory: component, executable: process.execPath, run: runExternal, tempRoot: root };
const input = () => ({ source: xlsbFixture(), fileName: 'fictif.xlsx' });
const leftovers = () => readdirSync(root).filter((name) => name.startsWith('project-os-xlsb-'));
const LEFTOVER = /Le dossier de travail temporaire n’a pas pu être supprimé : il contient une copie du classeur, supprimez-le \(.*project-os-xlsb-/;
/** Dossier de travail fictif comme ceux de l'export : fichiers privés en lecture seule. */
function workDirectory(): string {
  const directory = mkdtempSync(join(root, 'project-os-xlsb-essai-'));
  mkdirSync(join(directory, 'sous-dossier'));
  for (const name of ['source.xlsx', join('sous-dossier', 'result.json')]) writeFileSync(join(directory, name), 'fictif', { mode: 0o400, flag: 'wx' });
  return directory;
}
beforeAll(() => { execFileSync(process.execPath, ['scripts/sheetjs/prepare.mjs', component]); });
beforeEach(async () => {
  Object.assign(fault, { remaining: 0, calls: 0, libcxx: 0, code: 'EPERM' });
  const { rmSync } = await vi.importActual<typeof import('node:fs')>('node:fs');
  for (const name of leftovers()) rmSync(join(root, name), { recursive: true, force: true });
});
afterAll(async () => { const { rmSync } = await vi.importActual<typeof import('node:fs')>('node:fs'); rmSync(root, { recursive: true, force: true }); });

describe('export XLSB : retrait du dossier de travail', () => {
  it('rmSync du processus principal sous Windows imité (lecture seule refusée) : export réussi, rien ne reste, export suivant possible', async () => {
    fault.libcxx = 1;
    const result = await exportXlsbValues(input(), port);
    expect(result.engine).toBe('SheetJS CE 0.20.3');
    expect(result.warnings).toEqual([...XLSB_WARNINGS]);
    expect(leftovers()).toEqual([]);
    await expect(exportXlsbValues(input(), port)).resolves.toMatchObject({ engine: 'SheetJS CE 0.20.3', warnings: [...XLSB_WARNINGS] });
    expect(leftovers()).toEqual([]);
  });

  it('verrou passager (deux refus EPERM) : repris, export réussi sans avertissement, dossier retiré', async () => {
    fault.remaining = 2;
    const result = await exportXlsbValues(input(), port);
    expect(result.warnings).toEqual([...XLSB_WARNINGS]);
    expect(fault.calls).toBe(2);
    expect(leftovers()).toEqual([]);
  });

  it('retrait impossible : le résultat vérifié est rendu avec un avertissement qui nomme le dossier, et le verrou est rendu', async () => {
    fault.remaining = 1000;
    const result = await exportXlsbValues(input(), port);
    expect(result.bytes.length).toBeGreaterThan(0);
    expect(result.warnings.slice(0, XLSB_WARNINGS.length)).toEqual([...XLSB_WARNINGS]);
    expect(result.warnings).toHaveLength(XLSB_WARNINGS.length + 1);
    expect(result.warnings.at(-1)).toMatch(LEFTOVER);
    const left = leftovers();
    expect(left).toHaveLength(1);
    expect(result.warnings.at(-1)).toContain(left[0]);
    expect(fault.calls).toBe(WORK_DIRECTORY_REMOVAL_ATTEMPTS);
    fault.remaining = 0;
    await expect(exportXlsbValues(input(), port)).resolves.toMatchObject({ engine: 'SheetJS CE 0.20.3', warnings: [...XLSB_WARNINGS] });
  });

  it('refus après création du dossier (délai dépassé) et retrait impossible : refus d’origine conservé, suivi de l’avertissement ; verrou rendu', async () => {
    fault.remaining = 1000;
    const timedOut: XlsbPort = { ...port, run: async () => ({ code: null, stdout: '', stderr: '', timedOut: true, outputExceeded: false }) };
    const refusal = await exportXlsbValues(input(), timedOut).then(() => null, (error: unknown) => error);
    expect(PosError.is(refusal)).toBe(true);
    expect(refusal).toMatchObject({ code: 'UNSUPPORTED' });
    expect((refusal as PosError).message.startsWith('Export XLSB refusé : délai de 30 secondes dépassé. Aucun fichier de destination n’a été écrit. ')).toBe(true);
    expect((refusal as PosError).message).toMatch(LEFTOVER);
    expect(leftovers()).toHaveLength(1);
    fault.remaining = 0;
    await expect(exportXlsbValues(input(), port)).resolves.toMatchObject({ engine: 'SheetJS CE 0.20.3' });
  });

  it('refus réel du moteur (valeur numérique altérée) et verrou passager : refus inchangé, sans avertissement, dossier retiré', async () => {
    fault.remaining = 2;
    const source = xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><v>9007199254740991</v></c>') });
    const refusal = await exportXlsbValues({ source, fileName: 'nombres.xlsx' }, port).then(() => null, (error: unknown) => error);
    expect(refusal).toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/^Export XLSB refusé : .*(valeur|numérique).*Aucun fichier de destination n’a été écrit\.$/) });
    expect(fault.calls).toBe(2);
    expect(leftovers()).toEqual([]);
  });

  it('refus avant toute copie (formules) : aucun dossier créé, aucun retrait tenté, aucun avertissement', async () => {
    fault.remaining = 1000;
    const source = xlsbFixture({ sheets: 1, sheet: simpleSheet('<c r="A1"><f>1+1</f><v>2</v></c>') });
    await expect(exportXlsbValues({ source, fileName: 'formules.xlsx' }, port)).rejects.toThrow(/^Export XLSB refusé : les formules.*écrit\.$/);
    expect(fault.calls).toBe(0);
    expect(leftovers()).toEqual([]);
  });
});

describe('dossier de travail privé (util/files)', () => {
  it('retire un dossier qui ne contient que des fichiers en lecture seule (0o400), sous-dossiers compris', async () => {
    const directory = workDirectory();
    await expect(removeWorkDirectory(directory)).resolves.toEqual({ removed: true });
    expect(leftovers()).toEqual([]);
    await expect(removeWorkDirectory(directory)).resolves.toEqual({ removed: true }); // déjà absent
  });

  it('reprises bornées sur un refus passager ; un autre refus n’est pas repris', async () => {
    let directory = workDirectory();
    fault.remaining = 1000;
    await expect(removeWorkDirectory(directory)).resolves.toEqual({ removed: false, code: 'EPERM' });
    expect(fault.calls).toBe(WORK_DIRECTORY_REMOVAL_ATTEMPTS);
    Object.assign(fault, { remaining: 1000, calls: 0, code: 'EIO' });
    directory = workDirectory();
    await expect(removeWorkDirectory(directory)).resolves.toEqual({ removed: false, code: 'EIO' });
    expect(fault.calls).toBe(1);
  });

  it('erreur quelconque de la tâche et retrait impossible : INTERNAL avec l’avertissement, cause et code système conservés', async () => {
    const directory = workDirectory();
    fault.remaining = 1000;
    const cause = Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
    const error = await runInWorkDirectory(directory, async () => { throw cause; }, (path) => `Dossier resté : ${path}.`).then(() => null, (e: unknown) => e);
    expect(PosError.is(error)).toBe(true);
    expect(error).toMatchObject({ code: 'INTERNAL', message: `Erreur interne inattendue. Dossier resté : ${directory}.`, details: { systemCode: 'ENOSPC' }, cause });
  });

  it('retrait réussi : l’erreur d’origine est relancée telle quelle, et la valeur rendue sans avertissement', async () => {
    const cause = new Error('quelconque');
    await expect(runInWorkDirectory(workDirectory(), async () => { throw cause; }, () => 'jamais')).rejects.toBe(cause);
    await expect(runInWorkDirectory(workDirectory(), async (directory) => directory.length, () => 'jamais')).resolves.toEqual({ value: expect.any(Number), leftover: undefined });
    expect(leftovers()).toEqual([]);
  });
});

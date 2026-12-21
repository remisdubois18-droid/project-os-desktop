/**
 * SAP-09 et EFC-08 (audit du 21/12/2026) — composants chargés hors de l'archive contrôlés avant chargement dans
 * l'application installée : module SQLite (il reçoit la clé de l'espace) et script du moteur de transcription locale.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { nativeModuleProblem } from '../../src/main/trust';
import { workerIntegrityProblem } from '../../src/backend/modules/providers/localEngine';

const dir = mkdtempSync(join(tmpdir(), 'pos-sap09-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const sha = (b: string) => createHash('sha256').update(b).digest('hex');

describe('module SQLite livré (processus principal)', () => {
  const path = join(dir, 'linux-x64.node');
  writeFileSync(path, 'module-natif-essai');
  it('empreinte attendue : chargé', () => {
    expect(nativeModuleProblem(path, { 'linux-x64.node': sha('module-natif-essai') })).toBeNull();
  });
  it('module modifié, illisible ou sans empreinte de référence : refusé avec un motif clair', () => {
    expect(nativeModuleProblem(path, { 'linux-x64.node': sha('autre') })).toContain('a été modifié depuis l’installation');
    expect(nativeModuleProblem(join(dir, 'win32-x64.node'), { 'win32-x64.node': sha('x') })).toContain('illisible ou absent');
    expect(nativeModuleProblem(path, { 'linux-x64.node': null })).toContain('n’a pas d’empreinte de référence');
    expect(nativeModuleProblem(path, undefined)).toContain('n’a pas d’empreinte de référence');
  });
});

describe('script du moteur de transcription (partie locale)', () => {
  const path = join(dir, 'stt-worker.js');
  writeFileSync(path, 'console.log(1)');
  it('application installée : empreinte attendue exigée', () => {
    expect(workerIntegrityProblem(path, sha('console.log(1)'), true)).toBeNull();
    expect(workerIntegrityProblem(path, sha('autre'), true)).toContain('modifié');
    expect(workerIntegrityProblem(path, null, true)).toContain('empreinte attendue');
    expect(workerIntegrityProblem(join(dir, 'absent.js'), sha('x'), true)).toContain('illisible');
  });
  it('hors de l’application installée (essais, moteur factice) : rien n’est contrôlé', () => {
    expect(workerIntegrityProblem(path, sha('autre'), false)).toBeNull();
  });
});

describe('empreintes fixées à la construction', () => {
  it('scripts/build.mjs fixe les empreintes des modules SQLite livrés et du script du moteur, construit avant la partie locale', () => {
    const build = readFileSync(join(__dirname, '../../scripts/build.mjs'), 'utf8');
    expect(build).toContain('__POS_SQLITE_SHA256__: JSON.stringify(sqlitePins)');
    expect(build).toContain('__POS_STT_WORKER_SHA256__: JSON.stringify(sttWorkerPin)');
    expect(build.indexOf("outfile: 'dist/stt-worker.js'")).toBeLessThan(build.indexOf("outfile: 'dist/main/backend.js'"));
    for (const n of ['win32-x64.node', 'linux-x64.node']) expect(build).toContain(`'${n}'`);
    const builder = readFileSync(join(__dirname, '../../electron-builder.yml'), 'utf8');
    for (const n of ['win32-x64.node', 'linux-x64.node']) expect(builder).toContain(`node_modules/better-sqlite3-multiple-ciphers/prebuilds/${n}`);
    expect(builder).toMatch(/from: dist\/stt-worker\.js\s+to: engine\/stt-worker\.js/);
  });
});

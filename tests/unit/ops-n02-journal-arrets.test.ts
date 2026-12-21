/**
 * OPS-N02 (audit du 2026-12-16, chantier F4 du 17/12) : le journal technique sert au dépannage. Démarrage avec version et
 * construction, arrêt inattendu d'un processus (cause, code de sortie), erreur non rattrapée (code système seulement),
 * toujours dans la liste fermée de champs : ni message d'erreur, ni chemin, ni nom ne passent.
 */
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { configureTechLog, sanitizeTechEvent, TECH_LOG_FIELDS, watchUncaught } from '../../src/backend/app/tech-log';
import { KNOWN_SERVICES, startMainTechLog, type CrashLogApp } from '../../src/main/crash-log';

const dirs: string[] = [];
afterEach(() => {
  configureTechLog(null);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const lines = (dir: string) => readFileSync(join(dir, 'tech-log.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Record<string, unknown>);

describe('journal technique utile au dépannage (OPS-N02)', () => {
  it('champs nouveaux filtrés par leur forme : version, construction, processus, cause, code de sortie', () => {
    const at = new Date('2026-12-17T10:00:00Z');
    expect(sanitizeTechEvent({ code: 'APP_STARTED', version: '0.9.1', build: 'aae33901', process: 'main' }, at)).toEqual({ at: at.toISOString(), code: 'APP_STARTED', version: '0.9.1', build: 'aae33901', process: 'main' });
    expect(sanitizeTechEvent({ code: 'PROCESS_GONE', process: 'Utility', reason: 'crashed', exitCode: -1073741819 }, at)).toMatchObject({ reason: 'crashed', exitCode: -1073741819 });
    // Rien d'autre ne passe : un chemin, un nom, un message ou une valeur mal formée est ignoré.
    const row = sanitizeTechEvent({ code: 'APP_STARTED', version: 'C:\\Users\\Jeanne', build: 'inconnu', process: 'Jeanne <j@x.fr>', reason: 'Crashed: /home/jeanne', exitCode: 1.5 }, at);
    expect(row).toEqual({ at: at.toISOString(), code: 'APP_STARTED' });
    for (const k of ['version', 'build', 'process', 'reason', 'exitCode']) expect(TECH_LOG_FIELDS).toContain(k);
  });

  it('erreur non rattrapée : observée sans être avalée, code système seulement, jamais le message', () => {
    const proc = new EventEmitter();
    const seen: unknown[] = [];
    const stop = watchUncaught((e) => seen.push(e), proc as never);
    proc.emit('uncaughtExceptionMonitor', Object.assign(new Error('C:\\Users\\Jeanne\\secret.pos introuvable'), { code: 'ENOENT' }), 'uncaughtException');
    proc.emit('uncaughtExceptionMonitor', new Error('refus'), 'unhandledRejection');
    // Depuis RCD-05 (audit du 21/12/2026) : la classe et les endroits du code s'ajoutent, toujours sans le message.
    expect(seen).toMatchObject([{ code: 'UNCAUGHT_EXCEPTION', systemCode: 'ENOENT', errorName: 'Error' }, { code: 'UNHANDLED_REJECTION', systemCode: undefined, errorName: 'Error' }]);
    expect(JSON.stringify(seen)).not.toMatch(/Jeanne|secret|refus/);
    // Écoute de surveillance seulement : aucun écouteur « uncaughtException » qui changerait l'arrêt du processus.
    expect(proc.listenerCount('uncaughtException')).toBe(0);
    stop();
    expect(proc.listenerCount('uncaughtExceptionMonitor')).toBe(0);
  });

  it('processus principal : démarrage, arrêts inattendus (fenêtre, partie locale) écrits ; sortie propre ignorée', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ops-n02-'));
    dirs.push(dir);
    const app = new EventEmitter();
    const proc = new EventEmitter();
    configureTechLog(dir);
    startMainTechLog(app as unknown as CrashLogApp, { version: '0.9.1', build: 'aae33901', proc: proc as never });
    app.emit('render-process-gone', {}, {}, { reason: 'oom', exitCode: -536870904 });
    app.emit('child-process-gone', {}, { type: 'Utility', name: 'Project OS — partie locale', reason: 'crashed', exitCode: 3 });
    app.emit('child-process-gone', {}, { type: 'Utility', name: 'Lecture des PDF', reason: 'killed', exitCode: 1 });
    app.emit('child-process-gone', {}, { type: 'Utility', name: 'C:\\Users\\Jeanne', reason: 'crashed', exitCode: 2 });
    app.emit('child-process-gone', {}, { type: 'Utility', reason: 'clean-exit', exitCode: 0 });
    proc.emit('uncaughtExceptionMonitor', Object.assign(new Error('x'), { code: 'EPERM' }), 'uncaughtException');
    const rows = lines(dir).map(({ at: _at, errorName: _n, frames: _f, ...r }) => r);
    expect(rows).toEqual([
      { code: 'APP_STARTED', process: 'main', version: '0.9.1', build: 'aae33901' },
      { code: 'PROCESS_GONE', process: 'renderer', reason: 'oom', exitCode: -536870904 },
      { code: 'PROCESS_GONE', process: 'backend', reason: 'crashed', exitCode: 3 },
      { code: 'PROCESS_GONE', process: 'pdf', reason: 'killed', exitCode: 1 },
      { code: 'PROCESS_GONE', process: 'Utility', reason: 'crashed', exitCode: 2 },
      { code: 'UNCAUGHT_EXCEPTION', systemCode: 'EPERM' },
    ]);
  });

  it('la partie locale écrit son démarrage et surveille ses erreurs non rattrapées', () => {
    const service = readFileSync('src/backend/process/service.ts', 'utf8');
    expect(service).toMatch(/configureTechLog\(init\.techLogDir\);\n\s+\/\/ OPS-N02[^\n]*\n\s+logTech\(\{ code: 'APP_STARTED', process: 'backend', version: init\.appVersion, build: init\.appBuild\?\.commit \}\);\n\s+watchUncaught\(logTech\);/);
    // Processus principal : journal branché puis démarrage écrit, une seule ligne de démarrage.
    expect(readFileSync('src/main/main.ts', 'utf8')).toMatch(/configureTechLog\(join\(app\.getPath\('userData'\), 'logs'\)\);\n(?:\s*\/\/[^\n]*\n)*\s+startMainTechLog\(app, \{/);
    expect(readFileSync('src/main/main.ts', 'utf8')).not.toContain('STATION_START');
  });

  it('noms de services connus : ceux que l’application donne réellement à ses processus', () => {
    expect(readFileSync('src/main/backend-host.ts', 'utf8')).toContain(`BACKEND_SERVICE_NAME = '${Object.keys(KNOWN_SERVICES)[0]}'`);
    const sources = ['src/backend/modules/providers/localEngine.ts', 'src/backend/modules/documents/xlsb.ts', 'src/backend/util/pdf-text.ts', 'src/backend/util/one-wasm-host.ts'].map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const name of Object.keys(KNOWN_SERVICES).slice(1)) expect(sources).toContain(`serviceName: '${name}'`);
    for (const code of Object.values(KNOWN_SERVICES)) expect(sanitizeTechEvent({ code: 'X_Y', process: code })?.process).toBe(code);
  });
});

/**
 * Audit du 21/12/2026, chantier « Qualité du code, tranche 1 » :
 * - RCD-05 : une erreur INTERNAL garde au journal technique sa classe et les endroits du code (`fichier:ligne`), jamais son
 *   message, un dossier ou un paramètre de l'appel ;
 * - FSE-13 : marque d'arrêt propre (`APP_STOPPED`) ; l'arrêt précédent sans elle est signalé (`PREVIOUS_STOP_ABNORMAL`) ;
 * - RCI-02 : la barrière d'erreur de l'écran note l'erreur par `techlog.note` (même filtre) et elle est posée aux trois niveaux
 *   (sa remise à zéro : `tests/unit-web/audit2112-barriere-erreur.test.ts`).
 */
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { configureTechLog, sanitizeTechEvent } from '../../src/backend/app/tech-log';
import { errorNameOf, stackFramesOf } from '../../src/core/domain/error-trace';
import { recordCleanStop, RUNNING_MARK, startMainTechLog, type CrashLogApp } from '../../src/main/crash-log';
import { testEnv, type TestEnv } from '../helpers/backend';

const SENSIBLE = ['Jeanne', 'Dupont', 'secret', 'Users', '/home/', 'portail'];
const expectNoSensitive = (text: string) => {
  for (const piece of SENSIBLE) expect(text).not.toContain(piece);
};

let env: TestEnv | undefined;
const dirs: string[] = [];
afterEach(() => {
  configureTechLog(null);
  env?.cleanup();
  env = undefined;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  vi.restoreAllMocks();
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'audit2112-journal-'));
  dirs.push(d);
  return d;
};
const lines = (dir: string): Record<string, unknown>[] => {
  const f = join(dir, 'tech-log.jsonl');
  return existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>) : [];
};

describe('RCD-05 — classe et endroits du code, sans message', () => {
  it('pile réduite à « fichier:ligne » : ni dossier, ni fonction, ni message (même imitant une ligne de pile)', () => {
    const e = new TypeError('Panne pour Jeanne Dupont\n    at C:\\Users\\Jeanne\\secret.js:3:1');
    e.stack = [
      'TypeError: Panne pour Jeanne Dupont',
      '    at C:\\Users\\Jeanne\\secret.js:3:1',
      '    at Object.lire (C:\\Users\\Jeanne\\AppData\\Local\\Programs\\Project OS\\resources\\app.asar\\dist\\main\\backend.js:1234:56)',
      '    at file:///C:/Users/Jeanne/Project%20OS/dist/renderer/assets/index-Bx3k.js:88:7',
      '    at async Promise.all (index 0)',
      '    at /home/jeanne/app/dist/main/main.js:9:1',
      '    at node:internal/process/task_queues:95:5',
      '    at f (a.js:1:1)',
      '    at g (b.js:2:1)',
      '    at h (c.js:3:1)',
    ].join('\n');
    const frames = stackFramesOf(e)!;
    expect(frames).toEqual(['backend.js:1234:56', 'index-Bx3k.js:88:7', 'main.js:9:1', 'a.js:1:1', 'b.js:2:1']);
    expectNoSensitive(JSON.stringify(frames));
    expect(errorNameOf(e)).toBe('TypeError');
    expect(errorNameOf(Object.assign(new Error('x'), { name: 'Jeanne Dupont <j@x.fr>' }))).toBe('Error');
    expect(errorNameOf('panne')).toBeUndefined();
    // Objet de données lancé ou rejeté : son `name` peut être celui d'une personne ; jamais lu (relecture, point 1).
    expect(errorNameOf({ id: 1, name: 'Durand' })).toBeUndefined();
    expect(errorNameOf(Object.assign(new Error('x'), { name: 'Durand' }))).toBe('Error');
    expect(errorNameOf(new RangeError('x'))).toBe('RangeError');
    // Message changé après la création (la pile garde l'ancien) : la pile n'est pas lue du tout (relecture, point 2).
    const changed = new Error('Panne\n    at Jeanne.js:1:1');
    void changed.stack; // V8 compose le texte de la pile à la première lecture : ici, avec l'ancien message.
    changed.message = 'Autre texte';
    expect(stackFramesOf(changed)).toBeUndefined();
    expect(stackFramesOf({ stack: 'Error: x\n    at a.js:1:1', message: 'x', name: 'Error' })).toBeUndefined();
    expect(stackFramesOf({ stack: 42 })).toBeUndefined();
  });

  it('filtre du journal : forme de la classe et des endroits contrôlée, cinq au plus', () => {
    const row = sanitizeTechEvent({
      code: 'INTERNAL',
      errorName: 'Jeanne Dupont',
      frames: ['C:\\Users\\Jeanne\\x.js:1', 'secret.docx:3', 'main.js:12', 'main.js', 'a.js:1', 'b.js:2', 'c.js:3', 'd.js:4', 'e.js:5'],
    });
    expect(row).not.toHaveProperty('errorName');
    expect(row?.frames).toEqual(['main.js:12', 'a.js:1', 'b.js:2', 'c.js:3', 'd.js:4']);
    expect(sanitizeTechEvent({ code: 'INTERNAL', errorName: 'TypeError', frames: [] })).toMatchObject({ errorName: 'TypeError' });
    expect(sanitizeTechEvent({ code: 'INTERNAL', frames: [] })).not.toHaveProperty('frames');
  });

  it('un gestionnaire qui plante : la ligne INTERNAL porte la classe et l’endroit, jamais le message ni les paramètres', async () => {
    env = testEnv();
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const app = env.makeApp();
    app.registerHandlers(
      {
        'shell.openPath': () => {
          const items = { find: 'Jeanne Dupont' } as unknown as unknown[];
          return items.find(() => true); // TypeError réel : « items.find is not a function »
        },
      },
      { override: true },
    );
    const printed: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => void printed.push(args.map(String).join(' ')));
    const r = await app.invoke('shell.openPath', { path: '/home/jeanne/portail/secret.docx' });
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    const rows = lines(logDir);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ code: 'INTERNAL', method: 'shell.openPath', errorName: 'TypeError' });
    expect((rows[0]!.frames as string[])[0]).toMatch(/^audit2112-journal-erreurs\.test\.ts:\d+:\d+$/);
    const text = readFileSync(join(logDir, 'tech-log.jsonl'), 'utf8');
    expectNoSensitive(text);
    expect(text).not.toContain('not a function');
    // Sortie d'erreur : même contenu, une ligne.
    const line = printed.find((l) => l.startsWith('[api] shell.openPath'));
    expect(line).toMatch(/^\[api\] shell\.openPath : INTERNAL TypeError à audit2112-journal-erreurs\.test\.ts:\d+:\d+$/);
  });
});

describe('FSE-13 — marque d’arrêt propre', () => {
  const start = (dir: string) => startMainTechLog(new EventEmitter() as unknown as CrashLogApp, { version: '0.9.1', proc: new EventEmitter() as never, markDir: dir });
  const codes = (dir: string) => lines(dir).map((r) => r.code);

  it('fermeture normale : APP_STOPPED et marque retirée ; arrêt brutal : signalé au démarrage suivant', () => {
    const dir = tmp();
    configureTechLog(dir);
    start(dir);
    expect(existsSync(join(dir, RUNNING_MARK))).toBe(true);
    recordCleanStop();
    recordCleanStop(); // une seule ligne
    expect(existsSync(join(dir, RUNNING_MARK))).toBe(false);
    start(dir); // après un arrêt propre : rien à signaler
    // … puis arrêt brutal (aucun recordCleanStop), et démarrage suivant :
    start(dir);
    recordCleanStop('session-end');
    expect(codes(dir)).toEqual(['APP_STARTED', 'APP_STOPPED', 'APP_STARTED', 'PREVIOUS_STOP_ABNORMAL', 'APP_STARTED', 'APP_STOPPED']);
    expect(lines(dir).at(-1)).toMatchObject({ code: 'APP_STOPPED', process: 'main', reason: 'session-end' });
    expect(readFileSync(join(dir, RUNNING_MARK, '..', 'tech-log.jsonl'), 'utf8')).not.toContain(dir);
  });

  it('main.ts : marque posée dans le dossier du journal, arrêt propre écrit à la fermeture et à la fin de session', () => {
    const main = readFileSync('src/main/main.ts', 'utf8');
    expect(main).toMatch(/startMainTechLog\(app, \{[^\n]*markDir: join\(app\.getPath\('userData'\), 'logs'\) \}\);/);
    expect(main).toMatch(/app\.on\('quit', \(\) => \{\n\s+recordCleanStop\(\);/);
    expect(main).toMatch(/mainWindow\.on\('session-end', \(e\) => \{[^}]*backend\?\.dispose\(\);\n\s+backend = null;\n\s+recordCleanStop\('session-end'\);/);
  });
});

describe('RCI-02 — barrière d’erreur de l’écran', () => {
  it('techlog.note : une ligne RENDER_ERROR filtrée ; un champ de plus est refusé', async () => {
    env = testEnv();
    const logDir = join(env.root, 'logs');
    configureTechLog(logDir);
    const app = env.makeApp();
    const ok = await app.invoke('techlog.note', { where: 'screen', errorName: 'TypeError', frames: ['index-Bx3k.js:88', 'C:\\Users\\Jeanne\\x.js:1'] });
    expect(ok).toEqual({ ok: true, data: null });
    const refused = await app.invoke('techlog.note', { where: 'screen', message: 'Panne pour Jeanne' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    const rows = lines(logDir).map(({ at: _at, ...r }) => r);
    expect(rows).toEqual([{ code: 'RENDER_ERROR', process: 'renderer', reason: 'screen', errorName: 'TypeError', frames: ['index-Bx3k.js:88'] }]);
  });

  it('posée aux trois niveaux : toute la fenêtre, le contenu de chaque écran, le corps d’une fenêtre de dialogue', () => {
    expect(readFileSync('src/renderer/main.tsx', 'utf8')).toMatch(/<ErrorBoundary level="window">\s*<App \/>\s*<\/ErrorBoundary>/);
    expect(readFileSync('src/renderer/shell/WorkspaceLayout.tsx', 'utf8')).toMatch(/<ErrorBoundary level="screen" resetKey=\{JSON\.stringify\(route\)\}>[\s\S]*current\.render\(\)\}\s*<\/ErrorBoundary>\s*<\/main>/);
    expect(readFileSync('src/renderer/components/ui.tsx', 'utf8')).toMatch(/<div className="modal-body"[^>]*>\s*<ErrorBoundary level="dialog">\{children\}<\/ErrorBoundary>/);
  });
});

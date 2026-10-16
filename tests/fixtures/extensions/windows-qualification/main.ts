/** Entry point for the disposable Windows recipe. Never imported by the application. */
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { release } from 'node:os';
import { app } from 'electron';
import { z } from 'zod';
import { runCases } from './cases';
import { caseSchema, missingCase, nativeNotTested, qualificationVerdict, reportSchema, REQUIRED_CASES, type CaseResult } from './report';

const configSchema = z.object({ schemaVersion: z.literal(1), sourceSha: z.string().regex(/^[a-f0-9]{40}$/),
  lockSha256: z.string().regex(/^[a-f0-9]{64}$/), electron: z.string().regex(/^\d+\.\d+\.\d+$/) }).strict();
// Dernier argument : des options de Chromium (--enable-logging…) peuvent précéder le fichier d'entrée (run 38865515024).
const configPath = resolve(process.argv[process.argv.length - 1] ?? '');
const input = dirname(configPath); const root = dirname(input); const work = join(root, 'work');
// Diagnostic borné (2026-10-15) : suivi d'avancement écrit dans work/progress.txt, relu par le script de recette. Seuls
// des codes fermés y figurent : jamais un chemin, un jeton, une donnée ni le texte libre d'une exception.
function safeError(error: unknown): string {
  if (error instanceof z.ZodError) return 'ZOD:' + error.issues.slice(0, 5).map((i) => `${i.path.join('.')}/${i.code}`).join(',').replace(/[^A-Za-z0-9_./,-]/g, '_').slice(0, 120);
  const e = (error ?? {}) as { name?: unknown; code?: unknown; message?: unknown; syscall?: unknown; x4Step?: unknown; details?: unknown };
  const word = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null);
  // Clés seulement des détails d'une PosError (jamais leurs valeurs), et étape fermée posée par cases.ts.
  const detailKeys = e.details && typeof e.details === 'object' ? Object.keys(e.details).filter((k) => /^[A-Za-z]{1,30}$/.test(k)).slice(0, 6).join('+') : '';
  return [word(e.name, /^[A-Za-z]{1,40}$/), word(e.code, /^[A-Z][A-Z0-9_]{1,40}$/), word(e.syscall, /^[a-z_]{1,20}$/), word(e.message, /^[A-Z][A-Z0-9_]{2,63}$/),
    word(e.x4Step, /^[A-Z][A-Z0-9_]{1,40}$/) && `@${String(e.x4Step)}`, detailKeys && `details:${detailKeys}`]
    .filter((v): v is string => typeof v === 'string' && v.length > 0).join('/') || 'UNKNOWN';
}
function trace(line: string): void {
  try { appendFileSync(join(work, 'progress.txt'), line.slice(0, 160) + '\n'); } catch { /* le suivi ne doit jamais changer le résultat */ }
}
trace('MAIN_START');
process.on('uncaughtException', (error) => { trace('UNCAUGHT:' + safeError(error)); process.exit(4); });
process.on('unhandledRejection', (error) => { trace('UNHANDLED:' + safeError(error)); process.exit(5); });
assert.equal(process.platform, 'win32'); assert.equal(process.arch, 'x64');
assert.equal(configPath, join(dirname(configPath), 'config.json'));
const configBytes = readFileSync(configPath); assert(configBytes.byteLength <= 4096);
const config = configSchema.parse(JSON.parse(configBytes.toString('utf8')));
assert.equal(process.versions.electron, config.electron);
trace('CONFIG_OK');
const allowedEnvironment = new Set(['SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'COMSPEC', 'PATH', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'USERNAME', 'USERDOMAIN', 'PATHEXT']);
// No environment value is printed, including on failure. Only the NAMES of unexpected variables are traced (bounded,
// sanitized) so that the recipe can tell which launcher added them (run 38866256747).
const unexpected = Object.keys(process.env).filter((name) => !allowedEnvironment.has(name.toUpperCase()));
if (unexpected.length > 0) trace('ENV_UNEXPECTED:' + unexpected.slice(0, 12).map((name) => name.replace(/[^A-Za-z0-9_()]/g, '?').slice(0, 40)).join(','));
assert(unexpected.length === 0, 'ENVIRONMENT_NOT_CLOSED');
mkdirSync(join(work, 'userData'), { recursive: true });
mkdirSync(join(work, 'logs'), { recursive: true });
app.setPath('userData', join(work, 'userData'));
app.setPath('logs', join(work, 'logs'));
app.on('window-all-closed', () => undefined);
const cases = new Map<string, CaseResult>();
for (const c of nativeNotTested()) cases.set(c.id, c);
// Preuves d'un cas non réussi recopiées au suivi : le schéma n'y admet que des nombres et des booléens sous des clés fermées.
const record = (c: CaseResult) => {
  const parsed = caseSchema.parse(c); cases.set(c.id, parsed);
  trace(`CASE:${c.id}:${c.outcome}:${c.code}`);
  if (parsed.outcome === 'PASS') return;
  // Une ligne de suivi est bornée à 160 caractères : preuves découpées en lignes `EVID:` (clé=valeur, valeurs fermées).
  let line = '';
  for (const [key, value] of Object.entries(parsed.evidence)) {
    const item = `${key}=${typeof value === 'boolean' ? (value ? 1 : 0) : value}`;
    if (line && `EVID:${c.id}:${line},${item}`.length > 150) { trace(`EVID:${c.id}:${line}`); line = ''; }
    line = line ? `${line},${item}` : item;
  }
  if (line) trace(`EVID:${c.id}:${line}`);
};
app.whenReady().then(async () => {
  trace('READY');
  try { await runCases(root, input, record); }
  catch (error) {
    trace('RUNCASES_FAILED:' + safeError(error));
    if (!cases.has('runtime_probe')) record({ ...missingCase('runtime_probe', 'HARNESS_SETUP_FAILED'), outcome: 'INFRA_ERROR' });
    // No stack, path, token or data is emitted; remaining unvisited cases stay NOT_TESTED.
  }
  finally {
    const report = reportSchema.parse({ schemaVersion: 1, qualificationOnly: true, platform: 'win32', arch: 'x64',
      sourceSha: config.sourceSha, lockSha256: config.lockSha256,
      runtime: { electron: process.versions.electron!, chrome: process.versions.chrome!, node: process.versions.node, os: release() },
      cases: REQUIRED_CASES.map((id) => cases.get(id) ?? missingCase(id)) });
    trace('REPORT_WRITE');
    writeFileSync(join(work, 'report.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
    // This restricted implementation necessarily exits nonzero: native renderer operations remain NOT_TESTED.
    app.exit(qualificationVerdict(report).qualified ? 0 : 2);
  }
}).catch((error) => { trace('READY_FAILED:' + safeError(error)); app.exit(3); });

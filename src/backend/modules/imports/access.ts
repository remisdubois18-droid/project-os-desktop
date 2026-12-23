/** Optional Java Access reader. The common runner owns process lifetime; this module owns private copies. */
import { accessSync, constants, existsSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve } from 'node:path';
import { z } from 'zod';
import type { AccessComponentIdentity, AccessReaderStatus, ImportSettings } from '../../../core/contracts/api/imports';
import { IMPORT_MAX_BYTES } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { ACCESS_MAX_OUTPUT_BYTES, parseAccessResult, type AccessResult } from '../../../core/imports/access';
import { appIsPackaged } from '../../app/packaged';
import { sha256 } from '../../util/hash';
import { runExternal } from '../../util/external-process';
import { readBoundedFile } from '../../util/bounded-file';
import { runInWorkDirectory } from '../../util/files';
import { trustedJava, type TrustedJava } from '../../util/java-runtime';

const ENGINE_HASH = 'e2b74b2b5bec1a0bef7673161660a6d85ed52f2815fbc51a80ed1a66ec06b6af';
const identitySchema = z.object({ protocol: z.literal(1), engineVersion: z.literal('5.0.3'), engineSha256: z.literal(ENGINE_HASH), bridgeSha256: z.string().regex(/^[a-f0-9]{64}$/), javaMin: z.literal(21) });
const failureSchema = z.strictObject({ protocol: z.literal(1), error: z.strictObject({ code: z.string().min(1).max(80), message: z.string().min(1).max(2000) }) });
const probeSchema = z.strictObject({ protocol: z.literal(1), engineVersion: z.literal('5.0.3'), javaMajor: z.number().int().min(21), probe: z.literal(true) });
interface Component { identity: AccessComponentIdentity; engine: Buffer; bridge: Buffer; }
const fail = (message: string): never => { throw new PosError('UNSUPPORTED', message); };
function componentDirectory(): string {
  const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (appIsPackaged()) return resources ? join(resources, 'access') : fail('Ressources Access introuvables : installation incomplète.');
  return process.env.PROJECT_OS_ACCESS_DIR ? resolve(process.env.PROJECT_OS_ACCESS_DIR) : join(process.cwd(), 'build', 'access');
}
/** Export historique Access ; le lecteur de fichier borné est partagé. */
export function boundedAccessFile(path: string, max: number): Buffer {
  return readBoundedFile(path, max, 'Le fichier Access');
}
function loadComponent(): Component {
  const root = componentDirectory();
  if (!existsSync(join(root, 'component.json'))) return fail('Le lecteur Access facultatif n’est pas préparé sur ce poste. Installez le composant Access et Java 21 minimum.');
  let manifest: z.infer<typeof identitySchema>;
  try { manifest = identitySchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedAccessFile(join(root, 'component.json'), 16_384)))); }
  catch { return fail('Le manifeste du lecteur Access est illisible ou incompatible (protocole 1, Java 21, Jackcess 5.0.3 requis).'); }
  const engine = boundedAccessFile(join(root, 'jackcess-5.0.3.jar'), 4 * 1024 * 1024);
  const bridge = boundedAccessFile(join(root, 'project-os-access.jar'), 4 * 1024 * 1024);
  if (sha256(engine) !== manifest.engineSha256 || sha256(bridge) !== manifest.bridgeSha256) return fail('L’empreinte du composant Access ne correspond pas à son manifeste. Réinstallez le composant.');
  const { javaMin: _javaMin, ...identity } = manifest;
  return { identity, engine, bridge };
}
async function javaExecutable(): Promise<TrustedJava> {
  const override = appIsPackaged() ? undefined : process.env.PROJECT_OS_ACCESS_JAVA;
  if (override?.toLowerCase() === 'none') return { path: null, problem: null };
  if (!override) return trustedJava(); // runtime livré d'abord (contrôlé), puis Java du poste (D-341)
  try { if (isAbsolute(override) && statSync(override).isFile()) { accessSync(override, process.platform === 'win32' ? constants.F_OK : constants.X_OK); return { path: override, problem: null }; } } catch { /* essai : Java désigné inutilisable */ }
  return { path: null, problem: null };
}
function javaEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !['CLASSPATH', 'JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS'].includes(key.toUpperCase())));
}
function privateComponent(c: Component, directory: string): string {
  const engine = join(directory, 'jackcess-5.0.3.jar'), bridge = join(directory, 'project-os-access.jar');
  writeFileSync(engine, c.engine, { flag: 'wx', mode: 0o400 }); writeFileSync(bridge, c.bridge, { flag: 'wx', mode: 0o400 });
  return [bridge, engine].join(delimiter);
}
async function command(java: string, classpath: string, directory: string, args: string[], result: string): Promise<unknown> {
  const run = await runExternal({ executable: java, args: ['-Xmx128m', '-Dcom.healthmarketscience.jackcess.enableExpressionEvaluation=false', '-cp', classpath, 'ProjectOsAccess', ...args], cwd: directory, env: javaEnvironment(), timeoutMs: 30_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
  if (run.timedOut || run.outputExceeded) return fail(`Le lecteur Access a dépassé ${run.timedOut ? 'le délai de 30 secondes' : 'la limite de diagnostic'}. Aucune donnée n’est importée.`);
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedAccessFile(result, ACCESS_MAX_OUTPUT_BYTES))); }
  catch { return fail('Le lecteur Access n’a pas fourni de résultat complet (mémoire insuffisante, composant incomplet ou protocole invalide).'); }
  const error = failureSchema.safeParse(value);
  if (error.success) throw new PosError('VALIDATION', `${error.data.error.message} (${error.data.error.code})`);
  if (run.code !== 0) return fail('Le lecteur Access s’est arrêté avec une erreur. Aucune donnée n’est importée.');
  return value;
}
let cache: { key: string; status: AccessReaderStatus } | undefined;
/** Dossiers de travail privés : témoin (copies du composant, bases témoins fictives) et lecture d'une base. */
const PROBE_PREFIX = 'project-os-access-probe-', READ_PREFIX = 'project-os-access-';
const probeLeftover = (directory: string): string => `Le dossier de travail temporaire du témoin Access n’a pas pu être supprimé (copies du composant et bases témoins fictives, aucune donnée de l’Espace de travail) : supprimez-le (${directory}).`;
/**
 * Code du diagnostic « dossier de travail resté » : un avertissement à montrer, jamais une caractéristique de la base.
 * `ImportService` le retire des diagnostics de contenu, donc de l'empreinte de l'aperçu et de l'historique de l'espace
 * (relecture du correctif cleanup-readonly : un retrait impossible à l'aperçu ou à l'exécution seulement faisait
 * refuser l'import pour une raison fausse, et le chemin temporaire du poste entrait dans l'historique).
 */
export const WORK_DIRECTORY_LEFT = 'WORK_DIRECTORY_LEFT';
/**
 * Sans le nom aléatoire du dossier : texte identique d'une lecture à l'autre (aperçu, exécution), qui couvre aussi les
 * dossiers laissés par les lectures précédentes.
 */
const readLeftover = (directory: string): string => `Le dossier de travail temporaire de la lecture Access n’a pas pu être supprimé : il contient une copie de la base. Supprimez les dossiers « ${READ_PREFIX}… » restés dans ${dirname(directory)}.`;
export async function accessStatus(refresh = false): Promise<AccessReaderStatus> {
  const { path: java, problem } = await javaExecutable();
  if (problem) return { state: 'incomplete', message: `${problem} D’ici là, les bases Access ne peuvent pas être importées.`, runtime: null, component: null };
  if (!java) return { state: 'missing', message: 'Java 21 minimum est nécessaire pour importer les tables MDB/ACCDB. Aucun runtime Java utilisable trouvé sur ce poste.', runtime: null, component: null };
  let c: Component;
  try { c = loadComponent(); }
  catch (e) {
    let manifestExists = false;
    try { manifestExists = existsSync(join(componentDirectory(), 'component.json')); } catch { /* missing packaged resources */ }
    return { state: manifestExists ? 'incomplete' : 'missing', message: e instanceof Error ? e.message : 'Composant Access absent.', runtime: null, component: null };
  }
  const key = JSON.stringify([java, statSync(java).mtimeMs, c.identity]);
  if (!refresh && cache?.key === key) return structuredClone(cache.status);
  // Dossier du témoin retiré avant de rendre la main (`runInWorkDirectory`, recette Windows du 2026-10-15) : un retrait
  // impossible n'efface pas l'état établi, il s'y ajoute en avertissement ; l'état mémorisé reste sans lui.
  const { value: status, leftover } = await runInWorkDirectory(mkdtempSync(join(tmpdir(), PROBE_PREFIX)), async (directory): Promise<AccessReaderStatus> => {
    let runtime: AccessReaderStatus['runtime'] = null;
    try {
      const version = await runExternal({ executable: java, args: ['-version'], cwd: directory, env: javaEnvironment(), timeoutMs: 5000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
      const match = /(?:openjdk|java) version "(\d+[^"\r\n]*)"/.exec(`${version.stdout}\n${version.stderr}`);
      if (version.code !== 0 || version.timedOut || version.outputExceeded || !match || Number(match[1]!.split('.')[0]) < 21) return { state: 'incomplete', message: 'Le lecteur Access nécessite Java 21 minimum ; ce runtime est incompatible ou illisible.', runtime: null, component: c.identity };
      runtime = { path: java, version: match[1]! };
      const output = join(directory, 'probe.json');
      const value = await command(java, privateComponent(c, directory), directory, ['probe', directory, output], output);
      if (!probeSchema.safeParse(value).success) return fail('Le témoin MDB/ACCDB du composant Access a échoué.');
      const status: AccessReaderStatus = { state: 'available', message: `Lecteur Access disponible : Jackcess 5.0.3, Java ${runtime.version} ; témoins MDB et ACCDB relus.`, runtime, component: c.identity };
      cache = { key, status }; return structuredClone(status);
    } catch (e) { return { state: 'incomplete', message: e instanceof Error ? e.message : 'Témoin Access illisible.', runtime, component: c.identity }; }
  }, probeLeftover);
  return leftover ? { ...status, message: `${status.message} ${leftover}` } : status;
}

export async function readAccess(content: Uint8Array, extension: string, settings: ImportSettings): Promise<{ result: AccessResult; identity: AccessComponentIdentity }> {
  if (content.byteLength > IMPORT_MAX_BYTES) return fail('La source Access dépasse 10 Mio.');
  const status = await accessStatus();
  if (status.state !== 'available' || !status.runtime || !status.component) return fail(status.message);
  const component = loadComponent();
  if (JSON.stringify(component.identity) !== JSON.stringify(status.component)) return fail('Le lecteur Access a changé pendant l’analyse. Relancez l’aperçu.');
  const java = status.runtime.path;
  // Copie privée de la base retirée avant de rendre la main (`runInWorkDirectory`) : retrait impossible, table lue
  // conservée avec un avertissement non bloquant, ou refus d'origine suivi de l'avertissement.
  const { value, leftover } = await runInWorkDirectory(mkdtempSync(join(tmpdir(), READ_PREFIX)), async (directory) => {
    const source = join(directory, extension === '.mdb' ? 'source.mdb' : 'source.accdb');
    writeFileSync(source, content, { mode: 0o400, flag: 'wx' });
    const classpath = privateComponent(component, directory);
    const listFile = join(directory, 'tables.json');
    const list = parseAccessResult(await command(java, classpath, directory, ['tables', source, listFile], listFile), 'tables');
    const table = settings.sheet ?? list.tables.find((t) => t.selectable)?.name;
    if (!table || !list.tables.some((t) => t.name === table && t.selectable)) throw new PosError('VALIDATION', 'Aucune table locale sélectionnable dans cette base Access ; les tables externes ne sont pas ouvertes.');
    const excluded = settings.mapping?.flatMap((target, i) => target === '' ? [i] : []) ?? [];
    const output = join(directory, 'result.json');
    const result = parseAccessResult(await command(java, classpath, directory, ['export-table', source, output, table, excluded.join(',')], output), 'export-table', excluded);
    if (result.table !== table || JSON.stringify(result.tables) !== JSON.stringify(list.tables) || result.fileFormat !== list.fileFormat) throw new PosError('VALIDATION', 'Le lecteur Access a changé de table ou de schéma pendant la lecture.', { reason: 'PROTOCOL_INVALID' });
    if (sha256(boundedAccessFile(source, IMPORT_MAX_BYTES)) !== sha256(content)) throw new PosError('VALIDATION', 'La copie de lecture Access a été modifiée ; aucune donnée n’est importée.');
    return { result, identity: component.identity };
  }, readLeftover);
  // Montré avec les autres avertissements de l'aperçu (ImportWizard), sans bloquer l'import ; hors empreinte (`ImportService`).
  if (leftover) value.result.diagnostics.push({ code: WORK_DIRECTORY_LEFT, severity: 'warning', table: value.result.table ?? '', message: leftover });
  return value;
}

/** Lecteur ONE facultatif : composant épinglé, octets stables et protocole commun fermé. */
import { chmodSync, existsSync, lstatSync, opendirSync, writeFileSync } from '../../util/fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import {
  MAX_ONE_INPUT_BYTES, ONE_LIMITS, ONE_LOSS_LABELS,
  oneCapabilitiesSchema, oneComponentManifestSchema, oneReadResultSchema, oneReadSuccessSchema,
  type OneComponentIdentity, type OneComponentManifest, type OneEngineErrorCode,
  type OnePreviewMetadata, type OneReaderStatus, type OneReadSuccess,
} from '../../../core/documents/one';
import { PosError } from '../../../core/contracts/errors';
import { appIsPackaged } from '../../app/packaged';
import { readBoundedFile } from '../../util/bounded-file';
import { runExternal } from '../../util/external-process';
import { sha256 } from '../../util/hash';
import { buildOneIsolationPlan, inspectOneSandbox, isSandboxExecFailure, isSandboxSetupFailure, locateOneSandbox, oneSandboxMissingMessage, type OneSandboxMode, type OneSandboxRuntime } from '../../util/one-isolation';
import type { PreparedPieceContent } from './service-support';
import { ONE_WASM_FILE, oneWasmModuleProblem, runOneWasm } from '../../util/one-wasm-host';
import { plural } from '../../../core/domain/text';
import { removeWorkDirectory } from '../../util/files';
import { temporaryFolder } from '../../util/private-dir';

/** Injecté au build depuis les composants préparés ; absent seulement dans les essais TypeScript directs. */
declare const __PROJECT_OS_ONE_MANIFEST_PINS__: Readonly<Record<string, string>> | undefined;

export interface OneSourceSnapshot { bytes: Buffer; sha256: string; sourceName: string }
export interface OneDocumentRead { content: PreparedPieceContent; paragraphs: string[]; one: OnePreviewMetadata }
/** Port interne des essais de panne, jamais paramètre de l'API ni variable d'environnement. */
export interface OneReaderVerification { expectedManifestSha256: string }
type UnavailableReason = Exclude<OneReaderStatus['reason'], 'AVAILABLE'>;
class ComponentFailure extends Error {
  constructor(readonly reason: UnavailableReason, message: string) { super(message); }
}
const componentFailure = (reason: UnavailableReason, message: string): never => { throw new ComponentFailure(reason, message); };
const ordinary = { noFollow: true, checkMtime: true };

/**
 * Plateforme d'un composant : `process` pour le produit ; un paramètre seulement pour les essais du chemin WebAssembly
 * (jamais une variable d'environnement). Linux x64 : binaire natif sous Bubblewrap (décision 11A, inchangée) ; Windows
 * x64 : module WebAssembly sans import (décision D-57), dans une page en bac à sable (SAP-06), activé dans le produit par D-341 (W3d :
 * livré dans l'installateur Windows pour que les sections OneNote s'ouvrent sans rien installer ; confinement et parité du
 * parseur inchangés, essais du même module sous Linux, recette sous Windows à faire par le propriétaire).
 */
export interface OneTarget { platform: NodeJS.Platform; arch: string }
const ACTIVE_TARGETS: readonly string[] = ['linux-x64', 'win32-x64'];
const targetKey = (target: OneTarget) => `${target.platform}-${target.arch}`;
const processTarget = (): OneTarget => ({ platform: process.platform, arch: process.arch });
type ComponentKind = 'native' | 'wasm';
const kindOf = (target: OneTarget): ComponentKind | null => {
  const key = targetKey(target);
  return key === 'linux-x64' ? 'native' : key === 'win32-x64' ? 'wasm' : null;
};
const TRIPLES: Record<ComponentKind, string> = { native: 'x86_64-unknown-linux-gnu', wasm: 'wasm32-unknown-unknown' };
const BINARY_NAMES: Record<ComponentKind, string> = { native: 'project-os-one', wasm: ONE_WASM_FILE };

/**
 * Note de version d'un `.one` au-delà de la capacité du lecteur : texte exact de la décision D-SD-14 A du propriétaire
 * (19 octobre 2026), « un fichier .one de plus de 16 Mio est accepté comme document, sans texte extrait, avec la mention
 * « texte non extrait : fichier trop gros pour le lecteur ». »
 */
export const ONE_TOO_LARGE_NOTE = 'texte non extrait : fichier trop gros pour le lecteur';

/**
 * Taille relevée d'un `.one` avant toute lecture, sans suivre les liens (T2c, D-SD-14 A) : vrai seulement pour un fichier
 * ordinaire de plus de 16 Mio (`MAX_ONE_INPUT_BYTES`), qui prend le chemin « trop gros pour le lecteur » (aucun texte,
 * lecteur jamais lancé). Tout autre cas (16 Mio au plus, absent, lien, autre chose qu'un fichier ordinaire) suit le
 * chemin du lecteur, qui le lit avec son texte vérifié ou le refuse avec sa cause, comme avant. Le service refait le
 * contrôle sur les octets copiés : un fichier qui rétrécit entre ce relevé et la copie reste refusé sans lecteur.
 */
export function oneBeyondReader(path: string): boolean {
  try {
    const st = lstatSync(path);
    return st.isFile() && st.size > MAX_ONE_INPUT_BYTES;
  } catch {
    return false;
  }
}

/** Le chemin n'est plus lu après cette capture, y compris si l'utilisateur le remplace pendant await. */
export function snapshotOne(path: string, expectedSha256?: string): OneSourceSnapshot {
  let bytes: Buffer;
  try { bytes = readBoundedFile(path, MAX_ONE_INPUT_BYTES, 'Le fichier OneNote (16 Mio maximum)', ordinary); }
  catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('VALIDATION', 'Le fichier OneNote est absent, illisible ou n’est pas un fichier ordinaire. Aucun document n’a été créé.');
  }
  const hash = sha256(bytes);
  if (expectedSha256 !== undefined && expectedSha256 !== hash) throw new PosError('WORKSPACE_INVALID', 'La version OneNote a été altérée : ses octets ne correspondent plus à l’empreinte conservée.');
  return { bytes, sha256: hash, sourceName: basename(path) };
}

function componentDirectory(wanted: OneTarget): string {
  const target = targetKey(wanted);
  if (appIsPackaged()) {
    const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (!resources) return componentFailure('COMPONENT_MISSING', 'Les ressources du lecteur OneNote sont absentes de cette installation.');
    return join(resources, 'one', target);
  }
  return process.env.PROJECT_OS_ONE_DIR ? resolve(process.env.PROJECT_OS_ONE_DIR) : join(process.cwd(), 'build', 'one', target);
}

interface Component {
  kind: ComponentKind;
  identity: OneComponentIdentity;
  manifest: OneComponentManifest;
  binary: Buffer;
  probe: Buffer;
  expected: OneReadSuccess;
}

/** Inventaire borné, sans lien ; les noms exécutés sont fixes, jamais tirés du document. */
function inventory(root: string, prefix = '', budget = { entries: 0 }): string[] {
  if (prefix.split('/').length > 12) throw new Error('Arborescence de composant excessive');
  const st = lstatSync(join(root, prefix));
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error('Répertoire de composant non ordinaire');
  const result: string[] = [];
  const directory = opendirSync(join(root, prefix));
  try {
    for (let entry = directory.readSync(); entry; entry = directory.readSync()) {
      if (++budget.entries > 2_000 || entry.isSymbolicLink()) throw new Error('Inventaire de composant invalide');
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) result.push(...inventory(root, relative, budget));
      else if (entry.isFile()) result.push(relative);
      else throw new Error('Fichier de composant non ordinaire');
    }
  } finally { directory.closeSync(); }
  return result.sort();
}

function expectedManifestSha256(target: OneTarget, verification?: OneReaderVerification): string {
  let hash: string | undefined;
  if (verification && !appIsPackaged()) hash = verification.expectedManifestSha256;
  else if (typeof __PROJECT_OS_ONE_MANIFEST_PINS__ !== 'undefined') hash = __PROJECT_OS_ONE_MANIFEST_PINS__?.[targetKey(target)];
  else if (!appIsPackaged()) {
    // Le répertoire choisi par PROJECT_OS_ONE_DIR ne constitue jamais sa propre ancre de confiance.
    const canonical = join(process.cwd(), 'build', 'one', targetKey(target), 'manifest.json');
    if (existsSync(canonical)) hash = sha256(readBoundedFile(canonical, 1024 * 1024, 'Le manifeste OneNote canonique', ordinary));
  }
  if (!hash || !/^[a-f0-9]{64}$/.test(hash)) return componentFailure('COMPONENT_INVALID', 'L’application ne possède pas d’empreinte de confiance pour ce lecteur OneNote. Préparez puis reconstruisez le composant et l’application.');
  return hash;
}

function loadComponent(target: OneTarget, activeOnly: boolean, verification?: OneReaderVerification): Component {
  const kind = kindOf(target);
  if (!kind || (activeOnly && !ACTIVE_TARGETS.includes(targetKey(target)))) return componentFailure('UNSUPPORTED_PLATFORM', 'Le lecteur OneNote n’est pas qualifié sur cette plateforme. L’original peut être ouvert avec son application habituelle.');
  const root = componentDirectory(target), manifestPath = join(root, 'manifest.json');
  if (!existsSync(manifestPath)) return componentFailure('COMPONENT_MISSING', 'Le lecteur OneNote facultatif est absent. Préparez le composant avec l’application ; aucun téléchargement n’est effectué à l’import.');
  try {
    const manifestBytes = readBoundedFile(manifestPath, 1024 * 1024, 'Le manifeste OneNote', ordinary);
    if (sha256(manifestBytes) !== expectedManifestSha256(target, verification)) throw new Error('Manifeste non épinglé');
    const manifest = oneComponentManifestSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes)));
    if (manifest.files.reduce((total, file) => total + file.bytes, 0) > 512 * 1024 * 1024) throw new Error('Composant trop volumineux');
    if (manifest.target.platform !== target.platform || manifest.target.arch !== target.arch || !manifest.target.qualified || manifest.target.triple !== TRIPLES[kind]) throw new Error('Cible non qualifiée');
    const files = inventory(root), declared = ['manifest.json', ...manifest.files.map((f) => f.path)].sort();
    if (JSON.stringify(files) !== JSON.stringify(declared)) throw new Error('Inventaire différent du manifeste');
    const fixed = { binary: BINARY_NAMES[kind], probe: 'probe.one', 'probe-expected': 'probe.expected.json' };
    const captured = new Map<string, Buffer>();
    for (const entry of manifest.files) {
      if (entry.role in fixed && entry.path !== fixed[entry.role as keyof typeof fixed]) throw new Error('Nom du composant inattendu');
      if (entry.role === 'license' && !entry.path.startsWith('licenses/')) throw new Error('Notice hors de son répertoire');
      if ((entry.role === 'source' || entry.role === 'patch') && !entry.path.startsWith('sources/')) throw new Error('Source hors de son répertoire');
      const limit = entry.role === 'probe' ? MAX_ONE_INPUT_BYTES : entry.role === 'probe-expected' ? ONE_LIMITS.outputBytes : 128 * 1024 * 1024;
      const data = readBoundedFile(join(root, entry.path), Math.min(limit, entry.bytes), 'Le composant OneNote', ordinary);
      if (data.length !== entry.bytes || sha256(data) !== entry.sha256) throw new Error('Empreinte du composant différente');
      if (entry.role in fixed) captured.set(entry.role, data);
    }
    const binary = captured.get('binary')!, probe = captured.get('probe')!;
    const expected = oneReadSuccessSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(captured.get('probe-expected')!)));
    if (expected.stats.inputBytes !== probe.length) throw new Error('Sonde de taille incohérente');
    // Module WebAssembly : aucun import, plafond de mémoire écrit dans le module, exports de lecture ; vérifié avant tout lancement.
    if (kind === 'wasm' && oneWasmModuleProblem(binary)) throw new Error('Module WebAssembly refusé');
    const identity: OneComponentIdentity = {
      protocol: manifest.protocol, engineVersion: manifest.engine.version, engineRevision: manifest.engine.revision,
      platform: manifest.target.platform, arch: manifest.target.arch, binarySha256: sha256(binary), componentSha256: sha256(manifestBytes),
    };
    return { kind, identity, manifest, binary, probe, expected };
  } catch (e) {
    if (e instanceof ComponentFailure) throw e;
    return componentFailure('COMPONENT_INVALID', 'Le composant OneNote est incomplet, altéré ou incompatible. Réinstallez le composant ; aucune lecture partielle n’est utilisée.');
  }
}

/**
 * Confinement du système exigé (revue du 2026-10-14, zone 4 ; décision 11A du propriétaire, 2026-10-15) : chaque appel
 * du lecteur passe par le profil Bubblewrap de `one-isolation.ts`, sans environnement utilisateur, sans fichier ni réseau.
 * Aucun repli sans confinement : sans Bubblewrap utilisable, le lecteur est indisponible, comme le lecteur ODB.
 */
function sandboxRuntime(): OneSandboxRuntime {
  const runtime = locateOneSandbox();
  if (runtime) return runtime;
  const found = inspectOneSandbox();
  return componentFailure('SANDBOX_UNAVAILABLE', oneSandboxMissingMessage('missing' in found ? found.missing : null));
}

type Runner = (mode: OneSandboxMode, bytes?: Buffer) => Promise<Awaited<ReturnType<typeof runExternal>>>;

/** Module WebAssembly : page en bac à sable dans l'application (SAP-06), processus séparé sous Node ; délai de 8 s, aucun repli (module invalide ou absent refusé au chargement). */
async function wasmCommand(component: Component, mode: OneSandboxMode, bytes?: Buffer) {
  try { return await runOneWasm({ module: component.binary, moduleSha256: component.identity.binarySha256, mode, ...(bytes ? { input: bytes } : {}) }); }
  catch { return componentFailure('COMPONENT_INVALID', 'Le lecteur OneNote ne peut pas démarrer sur ce poste. Aucun document n’a été créé.'); }
}

async function withComponent<T>(component: Component, fn: (run: Runner) => Promise<T>): Promise<T> {
  if (component.kind === 'wasm') return fn((mode, bytes) => wasmCommand(component, mode, bytes));
  const sandbox = sandboxRuntime();
  const directory = temporaryFolder('project-os-one-');
  try {
    chmodSync(directory, 0o700);
    const executable = join(directory, 'project-os-one');
    writeFileSync(executable, component.binary, { flag: 'wx', mode: 0o500 });
    if (sha256(readBoundedFile(executable, component.binary.length, 'Le lecteur OneNote privé', ordinary)) !== component.identity.binarySha256) return componentFailure('COMPONENT_INVALID', 'La copie privée du lecteur OneNote a changé. Relancez l’opération.');
    return await fn((mode, bytes) => command(sandbox, executable, directory, mode, bytes));
  } finally { await removeWorkDirectory(directory); }
}

async function command(sandbox: OneSandboxRuntime, executable: string, directory: string, mode: OneSandboxMode, bytes?: Buffer) {
  let plan: ReturnType<typeof buildOneIsolationPlan>;
  try {
    plan = buildOneIsolationPlan(sandbox, executable, mode, {
      timeoutMs: ONE_LIMITS.timeoutMs, maxStdoutBytes: ONE_LIMITS.outputBytes, maxStderrBytes: ONE_LIMITS.stderrBytes,
      ...(bytes ? { stdinBytes: bytes, maxStdinBytes: MAX_ONE_INPUT_BYTES } : {}),
    });
  } catch { return componentFailure('SANDBOX_UNAVAILABLE', 'Le profil de confinement du lecteur OneNote est incohérent sur ce poste. Aucun import n’est effectué.'); }
  let run: Awaited<ReturnType<typeof runExternal>>;
  try { run = await runExternal({ ...plan, cwd: directory }); }
  catch { return componentFailure('COMPONENT_INVALID', 'Le lecteur OneNote ne peut pas démarrer sur ce poste. Aucun document n’a été créé.'); }
  // Lecteur impossible à lancer dans le confinement (dossier temporaire monté `noexec`, par exemple) : pas un refus
  // des espaces de noms (revue indépendante du 2026-10-15).
  if (isSandboxExecFailure(run.code, run.stderr)) return componentFailure('COMPONENT_INVALID', `Le lecteur OneNote ne peut pas démarrer dans son confinement : sa copie privée, dans le dossier temporaire du système (${tmpdir()}), n’y est pas exécutable (dossier monté « noexec » ?). Aucun import n’est effectué.`);
  // Refus de Bubblewrap lui-même (espaces de noms utilisateur interdits par le système, version sans `--disable-userns`).
  if (isSandboxSetupFailure(run.code, run.stderr)) return componentFailure('SANDBOX_UNAVAILABLE', 'Le confinement du lecteur OneNote est refusé par ce système (espaces de noms utilisateur non autorisés, ou Bubblewrap antérieur à 0.8). Aucun import n’est effectué.');
  return run;
}

function json(stdout: string): unknown {
  try { return JSON.parse(stdout); }
  catch { return componentFailure('CAPABILITIES_INVALID', 'Le lecteur OneNote n’a pas fourni un résultat complet et valide.'); }
}

async function probe(component: Component, run: Runner): Promise<void> {
  const caps = await run('--capabilities');
  if (caps.code !== 0 || caps.timedOut || caps.outputExceeded) return componentFailure('LIMITS_UNAVAILABLE', 'Le lecteur OneNote n’a pas confirmé les limites nécessaires à son exécution.');
  const parsed = oneCapabilitiesSchema.safeParse(json(caps.stdout));
  if (!parsed.success || parsed.data.osLimits.kind !== (component.kind === 'wasm' ? 'wasm-memory' : 'posix-rlimit')) return componentFailure('CAPABILITIES_INVALID', 'Les capacités du lecteur OneNote sont incompatibles avec cette application.');
  const read = await run('--read-section', component.probe);
  if (read.code !== 0 || read.timedOut || read.outputExceeded || read.stdinFailed) return componentFailure('PROBE_FAILED', 'La sonde réelle du lecteur OneNote a échoué. Aucun import n’est effectué.');
  const value = oneReadSuccessSchema.safeParse(json(read.stdout));
  if (!value.success || JSON.stringify(value.data) !== JSON.stringify(component.expected)) return componentFailure('PROBE_FAILED', 'Le texte de la sonde OneNote ne correspond pas au résultat attendu.');
}

function unavailable(e: unknown): Extract<OneReaderStatus, { available: false }> {
  return { available: false, reason: e instanceof ComponentFailure ? e.reason : 'COMPONENT_INVALID', message: e instanceof ComponentFailure ? e.message : 'Le lecteur OneNote est indisponible sur ce poste.', component: null };
}

/** La disponibilité provient d'une vraie sonde ; pas de cache survivant à un changement du composant. */
export async function oneStatus(_refresh = false, verification?: OneReaderVerification): Promise<OneReaderStatus> {
  return statusFor(processTarget(), true, verification);
}

/** Port interne des essais : une plateforme donnée, sans la condition d'activation du produit (plateformes actives). */
export async function oneStatusForTarget(target: OneTarget, verification?: OneReaderVerification): Promise<OneReaderStatus> {
  return statusFor(target, false, verification);
}

async function statusFor(target: OneTarget, activeOnly: boolean, verification?: OneReaderVerification): Promise<OneReaderStatus> {
  try {
    const component = loadComponent(target, activeOnly, verification);
    await withComponent(component, (run) => probe(component, run));
    return { available: true, reason: 'AVAILABLE', message: 'Lecteur OneNote disponible : lecture du texte par page, avec pertes signalées ; sonde, limites et confinement vérifiés.', component: component.identity };
  } catch (e) { return unavailable(e); }
}

const engineMessages: Record<OneEngineErrorCode, string> = {
  LIMITS_UNAVAILABLE: 'Les limites nécessaires au lecteur ne sont pas disponibles.',
  INPUT_IO: 'Le lecteur n’a pas pu lire les octets du fichier.',
  INPUT_LIMIT: 'Le fichier OneNote dépasse 16 Mio.',
  UNREADABLE_OR_UNSUPPORTED_SECTION: 'Ce fichier OneNote est illisible ou utilise une section non prise en charge.',
  NO_READABLE_PAGES: 'Ce fichier OneNote ne contient aucune page lisible par ce lecteur.',
  PAGE_LIMIT: 'Le fichier dépasse la limite de pages de la lecture OneNote.',
  BLOCK_LIMIT: 'Le fichier dépasse la limite de paragraphes de la lecture OneNote.',
  TEXT_LIMIT: 'Le fichier dépasse la limite de texte de la lecture OneNote.',
  DEPTH_LIMIT: 'Le fichier contient une structure OneNote trop profonde.',
  NODE_LIMIT: 'Le fichier contient trop d’éléments OneNote.',
  OUTPUT_LIMIT: 'Le résultat de lecture OneNote dépasse la limite autorisée.',
  UNSUPPORTED_CONTENT: 'La section contient des éléments empêchant une lecture fiable du texte.',
};

function readingNote(result: OneReadSuccess): string {
  return [`Texte des pages OneNote lu : ${plural(result.pages.length, 'page', 'pages')}. Original entier conservé.`, ...result.losses.map((loss) => `${ONE_LOSS_LABELS[loss.kind]} : ${loss.count}${loss.pageIndex !== undefined ? ` (page ${loss.pageIndex + 1})` : ''}.`)].join('\n');
}

export async function readOne(source: OneSourceSnapshot, verification?: OneReaderVerification): Promise<OneDocumentRead> {
  return readFor(processTarget(), true, source, verification);
}

/** Port interne des essais : même chemin de lecture pour une plateforme donnée, sans la condition d'activation. */
export async function readOneForTarget(target: OneTarget, source: OneSourceSnapshot, verification?: OneReaderVerification): Promise<OneDocumentRead> {
  return readFor(target, false, source, verification);
}

async function readFor(target: OneTarget, activeOnly: boolean, source: OneSourceSnapshot, verification?: OneReaderVerification): Promise<OneDocumentRead> {
  if (source.bytes.length > MAX_ONE_INPUT_BYTES || sha256(source.bytes) !== source.sha256) throw new PosError('VALIDATION', 'La capture OneNote est trop grande ou a changé. Relancez l’import.');
  try {
    const component = loadComponent(target, activeOnly, verification);
    const result = await withComponent(component, async (reader) => {
      await probe(component, reader);
      const run = await reader('--read-section', source.bytes);
      if (run.timedOut) throw new PosError('UNSUPPORTED', 'Le délai de lecture OneNote est dépassé. Aucun document ni texte partiel n’a été conservé.', { one: { reason: 'TIMEOUT' } });
      if (run.outputExceeded) throw new PosError('UNSUPPORTED', 'Le lecteur OneNote a dépassé la limite de sortie. Aucun texte partiel n’a été conservé.', { one: { reason: 'OUTPUT_LIMIT' } });
      const parsed = oneReadResultSchema.safeParse(json(run.stdout));
      if (!parsed.success || (parsed.data.ok ? run.code !== 0 || run.stdinFailed : run.code !== 2)) throw new PosError('UNSUPPORTED', 'Le lecteur OneNote s’est arrêté ou a fourni un résultat incohérent. Aucun texte partiel n’a été conservé.', { one: { reason: 'PROTOCOL_INVALID' } });
      if (!parsed.data.ok) {
        const { error, losses } = parsed.data;
        const lossText = losses.map((loss) => `${ONE_LOSS_LABELS[loss.kind]} (${loss.count})`).join(' ; ');
        throw new PosError('UNSUPPORTED', `${engineMessages[error.code]}${lossText ? ` ${lossText}.` : ''} Aucune nouvelle version n’a été créée.`, { one: { reason: error.code, losses } });
      }
      if (parsed.data.stats.inputBytes !== source.bytes.length) throw new PosError('UNSUPPORTED', 'Le lecteur OneNote n’a pas lu la capture complète. Aucun texte n’a été conservé.');
      return parsed.data;
    });
    if (sha256(source.bytes) !== source.sha256) throw new PosError('CONFLICT', 'La capture OneNote a changé pendant sa lecture. Relancez l’opération.');
    const paragraphs: string[] = [], pages: OnePreviewMetadata['pages'] = [];
    for (const page of result.pages) {
      pages.push({ index: page.index, level: page.level, paragraphStart: paragraphs.length, paragraphCount: page.blocks.length });
      paragraphs.push(...page.blocks.map((block) => block.text));
    }
    const text = result.pages.map((page) => [`Page ${page.index + 1}`, ...page.blocks.map((block) => block.text)].join('\n')).join('\n\n');
    return { content: { ...source, text, note: readingNote(result) }, paragraphs, one: { fidelity: 'F1', pages, losses: result.losses } };
  } catch (e) {
    if (PosError.is(e)) throw e;
    const status = unavailable(e);
    throw new PosError('UNSUPPORTED', status.message, { one: { reason: status.reason } });
  }
}

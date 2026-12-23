/**
 * Lecteur `.mpp` facultatif (chantier IMP-MPP, UC-06) : MPXJ 16.11.0 **non modifié** (LGPL-2.1 ou ultérieure), lancé
 * dans un processus Java à part par une passerelle ; aucun accès réseau, aucun téléchargement à l'import.
 *
 * Même conduite que le lecteur Access (`access.ts`) : composant préparé (`npm run prepare:mpp`, JDK 21), cherché dans
 * `build/mpp` (sources) ou `resources/mpp` (application installée ; livré dans l'installateur Windows depuis D-341,
 * réponse du propriétaire à IMP-MPP-Q1 le 2026-12-15) ; installation sans ce dossier : refus « non fourni avec cette
 * installation » (`MPP_NOT_SHIPPED`). Manifeste et empreintes contrôlés,
 * copies privées des JAR et du planning dans un dossier de travail retiré avant de rendre la main ; processus borné
 * (durée, mémoire, sortie). Absent : refus clair avec la conduite (XML de projet), le reste de l'import n'est pas gêné.
 * Aucune variable d'environnement d'essai n'est lue : les essais passent `MppReaderOptions`.
 *
 * Remplacement de MPXJ (LGPL-2.1 § 6, D-341) : un `mpxj.jar` déposé par la personne dans
 * `<réglages du poste>/composants/mpp/` remplace le MPXJ livré (même interface attendue) ; son empreinte n'est pas
 * figée, elle est dite dans l'état du lecteur. Les autres bibliothèques et la passerelle restent contrôlées.
 */
import { existsSync, lstatSync, mkdtempSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { z } from 'zod';
import { IMPORT_MAX_BYTES } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { MPP_ENGINE_VERSION, MPP_MAX_OUTPUT_BYTES, parseMppResult, type MppResult } from '../../../core/imports/mpp';
import { appIsPackaged } from '../../app/packaged';
import { sha256 } from '../../util/hash';
import { runExternal } from '../../util/external-process';
import { readBoundedFile } from '../../util/bounded-file';
import { runInWorkDirectory } from '../../util/files';
import { trustedJava, type TrustedJava } from '../../util/java-runtime';

/** Bibliothèques attendues et leurs empreintes (mêmes valeurs que `scripts/prepare-mpp.mjs`) : un manifeste réécrit ne qualifie rien. */
export const MPP_LIBRARY_HASHES: Readonly<Record<string, string>> = {
  'mpxj-16.11.0.jar': '9939a6c4b8f4fd5e7c47e59ab474e86c71b9e559de42bbb41f805ad5da4a765f',
  'poi-5.5.1.jar': '6c52e876ca75775a11b56e4b36a7541f682827f56406725fcd87560b792ee3d8',
  'commons-io-2.21.0.jar': '7d643a2afea8b058b762aa6fb90e5b256f6c729739f8b3784c3370ddc609e88d',
  'commons-collections4-4.5.0.jar': '00f93263c267be201b8ae521b44a7137271b16688435340bf629db1bac0a5845',
  'commons-math3-3.6.1.jar': '1e56d7b058d28b65abd256b8458e3885b674c1d588fa43cd7d1cbb9c7ef2b308',
  'SparseBitSet-1.3.jar': 'f76b85adb0c00721ae267b7cfde4da7f71d3121cc2160c9fc00c0c89f8c53c8a',
  'log4j-api-2.24.3.jar': '5b4a0a0cd0e751ded431c162442bdbdd53328d1f8bb2bae5fc1bbeee0f66d80f',
  'commons-codec-1.20.0.jar': '6af66595f9f6a7bb58ce66518d6888d40b547c366d2262f06676eee19528ff66',
  'rtfparserkit-1.16.0.jar': 'aa13625c4a9fc0234caf5e13a6cc3f44ce0d34c5541bb4b1d8ecaf52cb031237',
};
const LIBRARIES = Object.keys(MPP_LIBRARY_HASHES);
const manifestSchema = z.strictObject({
  protocol: z.literal(1), engineVersion: z.literal(MPP_ENGINE_VERSION), javaMin: z.literal(21),
  libraries: z.array(z.strictObject({ file: z.string(), sha256: z.string() })).length(LIBRARIES.length),
  bridgeSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const probeSchema = z.strictObject({ protocol: z.literal(1), engineVersion: z.literal(MPP_ENGINE_VERSION), javaMajor: z.number().int().min(21), probe: z.literal(true) });

/** Conduite commune des refus « lecteur indisponible » : l'import des autres formats n'est jamais concerné. */
export const MPP_FALLBACK = 'En attendant, enregistrez le planning en XML de projet (ou en MPX) depuis l’outil de planification, puis importez ce fichier.';

export interface MppReaderOptions {
  /** Dossier du composant ; par défaut `resources/mpp` (installé) ou `build/mpp` (sources). */
  componentDirectory?: string;
  /** Java à employer ; `null` : aucun Java sur le poste. Par défaut : runtime livré, puis JAVA_HOME et le PATH en développement seulement (SEC-N12). */
  java?: string | null;
  /** Dossier où chercher un `mpxj.jar` de remplacement ; `null` : aucun. Par défaut : celui des réglages du poste. */
  replacementDirectory?: string | null;
}
export interface MppReaderStatus {
  state: 'available' | 'missing' | 'incomplete';
  message: string;
  javaVersion: string | null;
}
interface Component { libraries: { file: string; bytes: Buffer }[]; bridge: Buffer; replacement: string | null; }

/** Sous-dossier des réglages du poste où la personne peut déposer son propre MPXJ (`mpxj.jar`). */
export const MPP_REPLACEMENT_SUBDIR = join('composants', 'mpp');
export const MPP_REPLACEMENT_FILE = 'mpxj.jar';
const MPXJ_FILE = 'mpxj-16.11.0.jar';
let stationReplacement: string | null = null;
/** Dossier de remplacement du poste, fixé au démarrage par le module d'import (`<réglages du poste>/composants/mpp`). */
export function configureMppReplacement(settingsDir: string | null): void {
  stationReplacement = settingsDir ? join(settingsDir, MPP_REPLACEMENT_SUBDIR) : null;
}
/** Dossier de remplacement retenu pour cet appel (options, sinon celui du poste). */
const replacementDirectoryOf = (options: MppReaderOptions): string | null => (options.replacementDirectory === undefined ? stationReplacement : options.replacementDirectory);
/**
 * MPXJ de remplacement déposé par la personne, ou `null` s'il n'y en a pas. Lien symbolique, fichier illisible ou trop
 * gros : refus qui nomme le fichier et dit comment revenir au MPXJ livré (jamais un retour silencieux au MPXJ livré).
 */
function replacementLibrary(options: MppReaderOptions): Buffer | null {
  const directory = replacementDirectoryOf(options);
  if (!directory) return null;
  const path = join(directory, MPP_REPLACEMENT_FILE);
  const undo = `retirez ce fichier pour revenir au MPXJ livré.`;
  let info;
  try { info = lstatSync(path); }
  catch (e) {
    if (['ENOENT', 'ENOTDIR'].includes((e as NodeJS.ErrnoException).code ?? '')) return null;
    return unavailable(`Le MPXJ de remplacement (${path}) n’a pas pu être examiné : ${undo}`);
  }
  if (!info.isFile()) return unavailable(`Le MPXJ de remplacement (${path}) n’est pas un fichier ordinaire : ${undo}`);
  try { return readBoundedFile(path, 32 * 1024 * 1024, 'Le MPXJ de remplacement', { noFollow: true }); }
  catch { return unavailable(`Le MPXJ de remplacement (${path}) est illisible ou dépasse 32 Mio : ${undo}`); }
}

const unavailable = (message: string): never => { throw new PosError('UNSUPPORTED', `${message} ${MPP_FALLBACK}`); };

/**
 * Application installée sans `resources/mpp` (paquet Linux, ou installation incomplète ; relance 1, constat I5) : le
 * refus ne renvoie pas à une préparation de développeur.
 */
export const MPP_NOT_SHIPPED = 'Le lecteur des fichiers .mpp (Microsoft Project binaire) n’est pas fourni avec cette installation de Project OS : enregistrez le planning en XML de projet depuis Microsoft Project (Fichier > Enregistrer sous > XML), puis importez ce fichier.';
function notShipped(options: MppReaderOptions): boolean {
  if (!appIsPackaged()) return false;
  try { return !existsSync(join(componentDirectory(options), 'component.json')); } catch { return true; }
}

function componentDirectory(options: MppReaderOptions): string {
  if (options.componentDirectory) return options.componentDirectory;
  const resources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (appIsPackaged()) return resources ? join(resources, 'mpp') : unavailable('Ressources du lecteur .mpp introuvables : installation incomplète.');
  return join(process.cwd(), 'build', 'mpp');
}

function loadComponent(options: MppReaderOptions): Component {
  const root = componentDirectory(options);
  if (!existsSync(join(root, 'component.json'))) {
    if (appIsPackaged()) throw new PosError('UNSUPPORTED', MPP_NOT_SHIPPED);
    return unavailable('Le format .mpp (Microsoft Project binaire) n’est pas pris en charge sur ce poste : le lecteur facultatif (composant MPXJ et Java 21 minimum) n’est pas préparé.');
  }
  let manifest: z.infer<typeof manifestSchema>;
  try { manifest = manifestSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readBoundedFile(join(root, 'component.json'), 16_384, 'Le manifeste du lecteur .mpp')))); }
  catch { return unavailable('Le manifeste du lecteur .mpp est illisible ou incompatible (protocole 1, Java 21, MPXJ 16.11.0 requis).'); }
  if (manifest.libraries.some((l) => MPP_LIBRARY_HASHES[l.file] !== l.sha256)) return unavailable('Le manifeste du lecteur .mpp ne correspond pas aux bibliothèques attendues. Préparez de nouveau le composant.');
  try {
    const libraries = LIBRARIES.map((file) => ({ file, bytes: readBoundedFile(join(root, 'lib', file), 8 * 1024 * 1024, 'Une bibliothèque du lecteur .mpp') }));
    const bridge = readBoundedFile(join(root, 'project-os-mpp.jar'), 1024 * 1024, 'La passerelle du lecteur .mpp');
    if (libraries.some((l) => sha256(l.bytes) !== MPP_LIBRARY_HASHES[l.file]) || sha256(bridge) !== manifest.bridgeSha256) return unavailable('L’empreinte du lecteur .mpp ne correspond pas à son manifeste. Préparez de nouveau le composant.');
    // Le composant livré est d'abord vérifié en entier ; le remplacement ne touche ensuite que MPXJ.
    const replacement = replacementLibrary(options);
    if (!replacement) return { libraries, bridge, replacement: null };
    return { libraries: libraries.map((l) => (l.file === MPXJ_FILE ? { file: l.file, bytes: replacement } : l)), bridge, replacement: sha256(replacement) };
  } catch (e) {
    if (PosError.is(e) && e.code === 'UNSUPPORTED') throw e;
    return unavailable('Le lecteur .mpp est incomplet (bibliothèque ou passerelle absente). Préparez de nouveau le composant.');
  }
}

async function javaExecutable(options: MppReaderOptions): Promise<TrustedJava> {
  if (options.java !== undefined) return { path: options.java, problem: null };
  return trustedJava(); // runtime livré d'abord (contrôlé), puis Java du poste (D-341)
}
function javaEnvironment(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([key]) => !['CLASSPATH', 'JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS', '_JAVA_OPTIONS'].includes(key.toUpperCase())));
}
function privateComponent(c: Component, directory: string): string {
  const bridge = join(directory, 'project-os-mpp.jar');
  writeFileSync(bridge, c.bridge, { flag: 'wx', mode: 0o400 });
  const paths = c.libraries.map((l) => { const p = join(directory, l.file); writeFileSync(p, l.bytes, { flag: 'wx', mode: 0o400 }); return p; });
  return [bridge, ...paths].join(delimiter);
}
async function command(java: string, classpath: string, directory: string, args: string[], result: string): Promise<unknown> {
  const run = await runExternal({
    executable: java,
    args: ['-Xmx256m', '-Djava.awt.headless=true', '-Dlog4j2.StatusLogger.level=OFF', '-cp', classpath, 'ProjectOsMpp', ...args],
    cwd: directory, env: javaEnvironment(), timeoutMs: 60_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384,
  });
  if (run.timedOut || run.outputExceeded) return unavailable(`Le lecteur .mpp a dépassé ${run.timedOut ? 'le délai de 60 secondes' : 'la limite de diagnostic'}. Aucune donnée n’est importée.`);
  if (!existsSync(result)) return unavailable('Le lecteur .mpp n’a fourni aucun résultat (Java incompatible ou composant incomplet). Aucune donnée n’est importée.');
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readBoundedFile(result, MPP_MAX_OUTPUT_BYTES, 'Le résultat du lecteur .mpp'))); }
  catch (e) {
    // Borne en octets, la même que celle de la passerelle (MPP_MAX_OUTPUT_BYTES) : message exact selon la cause.
    if (PosError.is(e)) return unavailable(`Le résultat du lecteur .mpp dépasse ${MPP_MAX_OUTPUT_BYTES / 1024 / 1024} Mio ou n’est pas un fichier ordinaire. Aucune donnée n’est importée.`);
    return unavailable('Le lecteur .mpp a fourni un résultat illisible (lecteur interrompu, composant incomplet ou protocole invalide). Aucune donnée n’est importée.');
  }
  if (run.code !== 0) return unavailable('Le lecteur .mpp s’est arrêté avec une erreur. Aucune donnée n’est importée.');
  return value;
}

const PROBE_PREFIX = 'project-os-mpp-probe-', READ_PREFIX = 'project-os-mpp-';
let cache: { key: string; status: MppReaderStatus } | undefined;

async function javaVersion(java: string, directory: string): Promise<string | null> {
  const version = await runExternal({ executable: java, args: ['-version'], cwd: directory, env: javaEnvironment(), timeoutMs: 10_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384 });
  const match = /(?:openjdk|java) version "(\d+[^"\r\n]*)"/.exec(`${version.stdout}\n${version.stderr}`);
  if (version.code !== 0 || version.timedOut || version.outputExceeded || !match || Number(match[1]!.split('.')[0]) < 21) return null;
  return match[1]!;
}

/** État du lecteur : Java 21, composant intact et témoin réel (POI et lecteurs MPP chargés). Mémorisé par Java et composant. */
export async function mppStatus(options: MppReaderOptions = {}, refresh = false): Promise<MppReaderStatus> {
  return (await inspect(options, refresh)).status;
}

/** État et composant lu (JAR lus et hachés une seule fois par lecture, relance 1). */
async function inspect(options: MppReaderOptions, refresh: boolean): Promise<{ status: MppReaderStatus; component?: Component; java?: string }> {
  if (notShipped(options)) return { status: { state: 'missing', message: MPP_NOT_SHIPPED, javaVersion: null } };
  const { path: java, problem } = await javaExecutable(options);
  if (problem) return { status: { state: 'incomplete', message: `${problem} ${MPP_FALLBACK}`, javaVersion: null } };
  if (!java) return { status:  { state: 'missing', message: `Le format .mpp (Microsoft Project binaire) n’est pas pris en charge sur ce poste : Java 21 minimum est nécessaire et aucun runtime Java utilisable n’a été trouvé. ${MPP_FALLBACK}`, javaVersion: null } };
  let c: Component;
  try { c = loadComponent(options); }
  catch (e) {
    let present = false;
    try { present = existsSync(join(componentDirectory(options), 'component.json')); } catch { /* ressources absentes */ }
    return { status: { state: present ? 'incomplete' : 'missing', message: e instanceof Error ? e.message : 'Lecteur .mpp absent.', javaVersion: null } };
  }
  const key = JSON.stringify([java, statSync(java).mtimeMs, sha256(c.bridge), c.replacement]);
  if (!refresh && cache?.key === key) return { status: structuredClone(cache.status), component: c, java };
  const { value, leftover } = await runInWorkDirectory(mkdtempSync(join(tmpdir(), PROBE_PREFIX)), async (directory): Promise<MppReaderStatus> => {
    try {
      const version = await javaVersion(java, directory);
      if (!version) return { state: 'incomplete', message: `Le lecteur .mpp nécessite Java 21 minimum ; ce runtime est incompatible ou illisible. ${MPP_FALLBACK}`, javaVersion: null };
      const output = join(directory, 'probe.json');
      const probe = await command(java, privateComponent(c, directory), directory, ['probe', directory, output], output);
      if (!probeSchema.safeParse(probe).success) return unavailable('Le témoin du lecteur .mpp a échoué.');
      const engine = c.replacement ? `MPXJ remplacé sur ce poste (${MPP_REPLACEMENT_FILE}, empreinte ${c.replacement.slice(0, 12)}…)` : `MPXJ ${MPP_ENGINE_VERSION}`;
      const status: MppReaderStatus = { state: 'available', message: `Lecteur .mpp disponible : ${engine}, Java ${version}.`, javaVersion: version };
      cache = { key, status };
      return structuredClone(status);
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Témoin du lecteur .mpp illisible.';
      // Remplacement déposé par la personne : c'est lui qu'il faut nommer (retirer le fichier rend le MPXJ livré).
      if (c.replacement && !message.includes(MPP_REPLACEMENT_FILE)) return { state: 'incomplete', message: `Le lecteur .mpp ne fonctionne pas avec le MPXJ de remplacement (${join(replacementDirectoryOf(options) ?? '', MPP_REPLACEMENT_FILE)}) : retirez-le pour revenir au MPXJ livré. Détail : ${message}`, javaVersion: null };
      return { state: 'incomplete', message, javaVersion: null };
    }
  }, (d) => `Le dossier de travail temporaire du témoin .mpp n’a pas pu être supprimé (copies du composant, aucune donnée de l’Espace de travail) : supprimez-le (${d}).`);
  return { status: leftover ? { ...value, message: `${value.message} ${leftover}` } : value, component: c, java };
}

/**
 * Lecture d'un planning `.mpp` (contenu déjà lu et borné par l'appelant) : tâches et ressources, au plus `maxRows` de
 * chaque (au-delà, `more` le dit). Refus clairs : composant absent ou altéré, Java absent, fichier protégé, version
 * inconnue, fichier qui n'est pas un `.mpp`. `leftover` : dossier de travail resté (copie du planning), à signaler ;
 * `replacement` : empreinte du MPXJ de remplacement employé, `null` pour le MPXJ livré.
 */
export async function readMpp(content: Uint8Array, maxRows: number, options: MppReaderOptions = {}): Promise<{ result: MppResult; leftover: string | undefined; replacement: string | null }> {
  if (content.byteLength > IMPORT_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${IMPORT_MAX_BYTES / 1024 / 1024} Mo pour un import.`);
  const { status, component, java } = await inspect(options, false);
  if (status.state !== 'available' || !component || !java) throw new PosError('UNSUPPORTED', status.message);
  const { value, leftover } = await runInWorkDirectory(mkdtempSync(join(tmpdir(), READ_PREFIX)), async (directory) => {
    const source = join(directory, 'source.mpp');
    writeFileSync(source, content, { mode: 0o400, flag: 'wx' });
    const output = join(directory, 'result.json');
    const result = parseMppResult(await command(java, privateComponent(component, directory), directory, ['read', source, output, String(maxRows)], output));
    if (sha256(readBoundedFile(source, IMPORT_MAX_BYTES, 'La copie de lecture .mpp')) !== sha256(content)) throw new PosError('VALIDATION', 'La copie de lecture .mpp a été modifiée ; aucune donnée n’est importée.');
    if (result.tasks.length > maxRows || result.resources.length > maxRows) throw new PosError('VALIDATION', 'Le lecteur .mpp a fourni un résultat incohérent. Rien n’est importé.', { reason: 'PROTOCOL_INVALID' });
    return result;
  }, (d) => `Le dossier de travail temporaire de la lecture .mpp n’a pas pu être supprimé : il contient une copie du planning. Supprimez les dossiers « ${READ_PREFIX}… » restés dans ${dirname(d)}.`);
  return { result: value, leftover, replacement: component.replacement };
}

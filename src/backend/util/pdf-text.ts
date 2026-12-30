/**
 * Texte d'un PDF pour la recherche plein texte (audit du 2026-12-11, FUN-09 / US-038 : « extraction texte PDF avec pdf.js à
 * l'import »). La lecture se fait dans un **processus séparé** (`src/backend/pdf-text-worker.ts`) lancé par l'hôte des processus
 * Node (SEC-02 : `utilityProcess` dans l'application, `child_process` dans les essais), sur une **copie privée** du fichier,
 * avec un délai, une mémoire et une sortie bornés. Un échec ne refuse jamais le document : il est gardé sans texte cherchable et
 * la note de sa version le dit.
 */
import { copyFileSync, existsSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from './fs';
import { join } from 'node:path';
import { checkPdfTextResult } from '../../core/documents/pdf-text-extract';
import { checkPdfXmlResult, type PdfXmlResult } from '../../core/documents/pdf-xml-extract';
import { appIsPackaged } from '../app/packaged';
import { nodeProcessHost, runNodeModule, type NodeProcessHost } from './node-process';
import { temporaryFolder } from './private-dir';

/** Taille au-delà de laquelle un PDF n'est pas lu (même capacité que les autres lecteurs, `READ_TOOL_MAX_BYTES`). */
export const PDF_TEXT_MAX_BYTES = 50 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const MAX_STDOUT = 48 * 1024 * 1024;
/**
 * ATQ-04 (audit du 21/12/2026) : plafond de mémoire du lecteur dans l'application, surveillé par l'hôte (un processus
 * utilitaire ignore `--max-old-space-size`). 512 Mio de tas, comme sous Node, plus la mémoire propre du processus.
 */
export const PDF_TEXT_MAX_MEMORY_BYTES = 768 * 1024 * 1024;

export const PDF_TEXT_NOTES = {
  unreadable: 'Le texte de ce PDF n’a pas pu être lu : le document est gardé, mais son contenu n’est pas trouvé par la recherche.',
  password: 'Ce PDF est protégé par un mot de passe : le document est gardé, mais son contenu n’est pas trouvé par la recherche.',
  noText: 'Ce PDF est une image (page scannée) : son texte est reconnu à part, pour la recherche seulement, sur chaque ordinateur.',
  cut: 'Ce PDF est très long : seul son début est trouvé par la recherche.',
  tooLarge: 'Ce PDF dépasse la capacité de lecture (50 Mio) : le document est gardé, mais son contenu n’est pas trouvé par la recherche.',
} as const;

/** Note écrite avant D-1084 sur la version d'un PDF scanné, qui ne change plus : montrée avec les mots d'aujourd'hui. */
const OLD_NO_TEXT = 'Ce PDF ne contient pas de texte lisible (page scannée ou image) : son contenu n’est pas trouvé par la recherche.';
export const shownNote = (note: string | null): string | null => (note === OLD_NO_TEXT ? PDF_TEXT_NOTES.noText : note);

export interface PdfText {
  /** Texte lu, une ligne par ligne du PDF, pages séparées par une ligne vide ; `''` si rien n'est lu. */
  text: string;
  /** Note de version (pourquoi le texte manque ou est partiel), `null` si tout est lu. */
  note: string | null;
}

/** Processus de lecture : le fichier regroupé de l'application (`dist/pdf-text-worker.js`), sinon la source (essais, Node). */
function workerSource(): { path: string; built: boolean } {
  for (const dir of [join(__dirname, '..'), join(process.cwd(), 'dist')]) {
    const built = join(dir, 'pdf-text-worker.js');
    if (existsSync(built)) return { path: built, built: true };
  }
  return { path: join(process.cwd(), 'src', 'backend', 'pdf-text-worker.ts'), built: false };
}

/**
 * SAP-06 (audit du 21/12/2026) : lecteur en bac à sable du processus principal (fenêtre cachée sans réseau ni fichiers,
 * `src/main/pdf-text-host.ts`), installé par la partie locale au démarrage dans l'application. Il reçoit les **octets** du PDF,
 * jamais son chemin, et rend un résultat non sûr, revérifié ici. Absent (essais sous Node) : le processus séparé d'avant.
 */
export type PdfPageReader = (bytes: Uint8Array) => Promise<unknown>;
let pageReader: PdfPageReader | null = null;

/** Installé une fois par la partie locale (`backend/process/service.ts`) ; `null` le retire. */
export function registerPdfPageReader(reader: PdfPageReader | null): void {
  pageReader = reader;
}

let xmlReader: PdfPageReader | null = null;
/** Même page, pour les fichiers XML joints à un PDF (D-1330). */
export function registerPdfXmlReader(reader: PdfPageReader | null): void {
  xmlReader = reader;
}

/** Texte et note d'après un résultat de lecteur (non sûr : vérifié par `checkPdfTextResult`). */
function fromResult(value: unknown): PdfText {
  const parsed = checkPdfTextResult(value);
  if (parsed === null) return { text: '', note: PDF_TEXT_NOTES.unreadable };
  if (!parsed.ok) return { text: '', note: parsed.error === 'password' ? PDF_TEXT_NOTES.password : PDF_TEXT_NOTES.unreadable };
  const pages = parsed.pages.map((p) => p.join('\n')).filter((p) => p !== '');
  const text = pages.join('\n\n');
  if (text.trim() === '') return { text: '', note: PDF_TEXT_NOTES.noText };
  return { text, note: parsed.cut ? PDF_TEXT_NOTES.cut : null };
}

export async function readPdfText(file: string, host: NodeProcessHost = nodeProcessHost(), reader: PdfPageReader | null = pageReader): Promise<PdfText> {
  let size: number;
  try {
    size = statSync(file).size;
  } catch {
    return { text: '', note: PDF_TEXT_NOTES.unreadable };
  }
  if (size > PDF_TEXT_MAX_BYTES) return { text: '', note: PDF_TEXT_NOTES.tooLarge };
  if (reader) {
    // SAP-06 : les octets sont lus ici (fichier de l'appelant, taille bornée ci-dessus) et passés au lecteur en bac à sable.
    try {
      const bytes = readFileSync(file);
      if (bytes.length > PDF_TEXT_MAX_BYTES) return { text: '', note: PDF_TEXT_NOTES.tooLarge };
      return fromResult(await reader(new Uint8Array(bytes)));
    } catch {
      return { text: '', note: PDF_TEXT_NOTES.unreadable };
    }
  }
  // Application installée : jamais hors de la page en bac à sable (SAP-06).
  if (appIsPackaged()) return { text: '', note: PDF_TEXT_NOTES.unreadable };
  return fromResult(await runWorker((input) => copyFileSync(file, input), [], host));
}

/**
 * Fichiers XML joints au PDF `bytes` (D-1330), revérifiés ; même lecteur isolé que le texte. L'appelant a borné la taille (`PDF_TEXT_MAX_BYTES`).
 */
export async function readPdfXml(bytes: Uint8Array, host: NodeProcessHost = nodeProcessHost(), reader: PdfPageReader | null = xmlReader): Promise<PdfXmlResult> {
  const unreadable: PdfXmlResult = { ok: false, error: 'unreadable' };
  try {
    if (reader) return checkPdfXmlResult(await reader(new Uint8Array(bytes))) ?? unreadable;
    if (appIsPackaged()) return unreadable;
    const told = (await runWorker((input) => writeFileSync(input, bytes), ['xml'], host)) as { ok?: unknown; files?: unknown } | null;
    if (told?.ok !== true || !Array.isArray(told.files)) return checkPdfXmlResult(told) ?? unreadable;
    const files = (told.files as { name?: unknown; base64?: unknown }[]).map((f) => ({ name: f.name, bytes: new Uint8Array(Buffer.from(String(f.base64), 'base64')) }));
    return checkPdfXmlResult({ ok: true, files }) ?? unreadable;
  } catch {
    return unreadable;
  }
}

/** Processus séparé des essais et du développement : dernière ligne de sa sortie, ou `null` s'il n'a rien rendu d'utilisable. */
async function runWorker(place: (input: string) => void, args: readonly string[], host: NodeProcessHost): Promise<unknown> {
  const directory = temporaryFolder('project-os-pdf-text-');
  try {
    const real = realpathSync.native(directory);
    const input = join(real, 'input.pdf');
    place(input);
    const source = workerSource();
    // Le fichier regroupé est copié hors de l'archive de l'application (il y est chargé comme un fichier ordinaire) ; la source
    // des essais est lue en place (ses importations se résolvent depuis le dépôt).
    let modulePath = source.path;
    if (source.built) {
      modulePath = join(real, 'pdf-text-worker.cjs');
      copyFileSync(source.path, modulePath);
    }
    const env: NodeJS.ProcessEnv = { LANG: 'C.UTF-8', TZ: 'UTC' };
    if (process.platform === 'win32' && process.env.SystemRoot) env.SystemRoot = process.env.SystemRoot;
    const result = await runNodeModule({
      modulePath,
      args: [input, ...args],
      execArgv: ['--no-warnings', '--max-old-space-size=512'],
      cwd: real,
      env,
      serviceName: 'Lecture des PDF',
      maxMemoryBytes: PDF_TEXT_MAX_MEMORY_BYTES,
      timeoutMs: TIMEOUT_MS,
      maxStdoutBytes: MAX_STDOUT,
      maxStderrBytes: 64 * 1024,
    }, host);
    if (result.timedOut || result.outputExceeded) return null;
    const line = result.stdout.trim().split('\n').pop() ?? '';
    return JSON.parse(line) as unknown;
  } catch {
    return null;
  } finally {
    try {
      rmSync(directory, { recursive: true, force: true });
    } catch {
      // dossier privé encore tenu (antivirus, Windows) : le résultat reste valable, le dossier temporaire du système le reprendra
    }
  }
}

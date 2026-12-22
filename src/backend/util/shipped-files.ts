/**
 * Composants livrés hors de l'archive de l'application et lancés par elle : moteur de transcription (bibliothèques
 * sherpa-onnx) et Java (SAP-09, V-21 de l'audit du 21/12/2026). L'installation par compte les range dans un dossier que la
 * session peut modifier : dans l'application installée, leurs fichiers sont relus avant usage et comparés aux empreintes
 * relevées à la construction (`scripts/empreintes-composants.mjs`), elles-mêmes dans `app.asar`, protégé comme le code.
 *
 * Coût : lecture complète au premier usage de chaque lancement (environ 0,1 s pour les 158 fichiers de Java), puis seulement
 * la taille et les dates de chaque fichier ; un fichier qui a bougé est relu. Aucun témoin gardé d'un lancement à l'autre :
 * il serait modifiable comme les fichiers qu'il couvre.
 *
 * Ce que ce contrôle laisse passer : un programme déjà actif dans la session qui change un fichier entre le contrôle et le
 * lancement, ou qui modifie l'exécutable même de Project OS ou les bibliothèques d'Electron à côté de lui. Seules la signature et une installation pour tous
 * (`docs/exploitation/GUIDE_DSI.md`) y répondent.
 */
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync } from 'node:fs';
import { lstat, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { appIsPackaged } from '../app/packaged';

export type ShippedComponent = 'java' | 'engine';

export interface ShippedPins {
  /** Dossiers contrôlés en entier, relatifs au dossier du composant (`.` : tout le dossier). */
  folders: Record<ShippedComponent, string[]>;
  /** Par plateforme (`win32-x64`) : chemin relatif → empreinte SHA-256 ; `null` : composant non préparé à la construction. */
  targets: Record<string, Record<ShippedComponent, Record<string, string> | null>>;
}

/** Même nom que `PINS_FILE` de `scripts/empreintes-composants.mjs`, à côté du code construit (`dist/main/`). */
const PINS_FILE = 'empreintes-composants.json';

let pinsForTests: ShippedPins | null = null;
/** Essais seulement : relevé employé quand ils simulent l'application installée (jamais lu d'une variable d'environnement). */
export function pinShippedFilesForTests(pins: ShippedPins | null): void {
  pinsForTests = pins;
}

let read: ShippedPins | null | undefined;
function shippedPins(): ShippedPins | null {
  if (pinsForTests) return pinsForTests;
  if (read === undefined) {
    try {
      read = JSON.parse(readFileSync(join(__dirname, PINS_FILE), 'utf8')) as ShippedPins;
    } catch {
      read = null;
    }
  }
  return read;
}

const targetPins = (component: ShippedComponent): Record<string, string> | null => shippedPins()?.targets[`${process.platform}-${process.arch}`]?.[component] ?? null;

/** Vrai si cette construction livre le composant : son absence est alors un défaut de l'installation. */
export const isShipped = (component: ShippedComponent): boolean => targetPins(component) !== null;

export async function sha256OfFile(path: string): Promise<string> {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), async function* (chunks: AsyncIterable<Buffer>) {
    for await (const c of chunks) h.update(c);
  });
  return h.digest('hex');
}

/** Identité d'un fichier : tant qu'elle ne change pas, son empreinte n'est pas recalculée. */
export async function fileIdentity(path: string): Promise<string> {
  const s = await stat(path);
  return `${s.size}:${s.mtimeMs}:${s.ctimeMs}:${s.ino}`;
}

/** Fichiers conformes déjà relus pendant ce lancement : chemin → identité et empreinte. */
const verified = new Map<string, { identity: string; sha256: string }>();

/** Fichiers des dossiers contrôlés ; `foreign` : premier lien ou fichier spécial rencontré. */
async function listFiles(dir: string, folders: readonly string[]): Promise<{ files: string[]; foreign: string | null }> {
  const files: string[] = [];
  let foreign: string | null = null;
  const walk = async (at: string, rel: string): Promise<void> => {
    for (const e of await readdir(at, { withFileTypes: true })) {
      const name = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(join(at, e.name), name);
      else if (e.isFile()) files.push(name);
      else foreign ??= name;
    }
  };
  for (const folder of folders) {
    const at = folder === '.' ? dir : join(dir, folder);
    const rel = folder === '.' ? '' : folder;
    const s = await lstat(at).catch((e: NodeJS.ErrnoException) => {
      if (e.code === 'ENOENT') return null; // ses fichiers attendus seront dits absents
      throw e;
    });
    if (!s) continue;
    if (s.isDirectory()) await walk(at, rel);
    else foreign ??= folder;
  }
  return { files, foreign };
}

async function firstProblem(dir: string, folders: readonly string[], expected: Record<string, string>): Promise<string | null> {
  const { files, foreign } = await listFiles(dir, folders);
  if (foreign) return `« ${foreign} » n’est pas un fichier ordinaire`;
  const present = new Set(files);
  for (const f of Object.keys(expected)) if (!present.has(f)) return `le fichier « ${f} » manque`;
  for (const f of files) {
    if (!Object.hasOwn(expected, f)) return `le fichier « ${f} » a été ajouté depuis l’installation`;
    const path = join(dir, ...f.split('/'));
    const identity = await fileIdentity(path);
    const known = verified.get(path);
    if (known && known.identity === identity && known.sha256 === expected[f]) continue;
    verified.delete(path);
    if ((await sha256OfFile(path)) !== expected[f]) return `le fichier « ${f} » a été modifié depuis l’installation`;
    // Date changée pendant la lecture : contenu bon, mais à relire la prochaine fois.
    if ((await fileIdentity(path)) === identity) verified.set(path, { identity, sha256: expected[f]! });
  }
  return null;
}

/**
 * Contrôle d'un composant livré avant de le lancer. Rend le motif d'un refus (à placer dans une phrase), ou `null`. Hors de
 * l'application installée : rien n'est contrôlé (composants préparés ou factices des essais). Une lecture impossible
 * (antivirus, sauvegarde) est retentée une fois et ne passe jamais pour une modification.
 */
export async function shippedComponentProblem(component: ShippedComponent, dir: string): Promise<string | null> {
  if (!appIsPackaged()) return null;
  const expected = targetPins(component);
  const folders = shippedPins()?.folders[component];
  if (!expected || !folders) return 'ses empreintes de référence manquent dans cette construction';
  for (let attempt = 0; ; attempt++) {
    try {
      return await firstProblem(dir, folders, expected);
    } catch {
      if (attempt > 0) return 'un de ses fichiers est illisible (un autre programme l’utilise peut-être)';
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

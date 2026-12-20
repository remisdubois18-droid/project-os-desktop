/**
 * Confiance des origines du canal privilégié — page chargée, permissions du navigateur, IPC, gestionnaires de la
 * fenêtre (SEC-A-1, SEC-A-3, SEC-A-6, SEC-A-8 du chantier CH-78). Règles pures, sans Electron : testées hors du
 * processus principal. Les anciennes règles par préfixe (`startsWith('file://')`, `startsWith(DEV_URL)`) admiraient
 * tout fichier local et toute origine-suffixe ; elles sont remplacées par des origines exactes parsées et par un
 * `file:` confiné au dossier applicatif.
 */
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_STT_MAX_WAV_BYTES } from '../core/providers/localStt';
import { WEAKENING_SWITCHES } from './extension-host/probe';

/**
 * Vrai si `raw` désigne un serveur de développement local : protocole `http:`/`https:`, hôte de boucle
 * (`localhost`, `127.0.0.1`, littéral IPv6 `[::1]` — le parseur normalise aussi `0x7f.1` ou `127.1`) et **port
 * explicite**. Toute autre origine est refusée (SEC-A-1 : jamais de contenu distant ni de fichier arbitraire avec
 * le pont privilégié).
 */
export function devUrlOk(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.port === '') return false;
  const host = url.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

/** Contenu lexical de `target` dans `dir` (chemins résolus ; casse ignorée sous Windows, comme `isWithinDirectory`). */
function pathWithin(dir: string, target: string): boolean {
  const fold = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
  const rel = relative(fold(resolve(dir)), fold(resolve(target)));
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`));
}

/**
 * Vrai si `raw` est une URL `file:` dont le chemin est sous `appDir` (le dossier où vit `index.html` du renderer).
 * Tout autre fichier local est refusé (SEC-A-3 : un `file:///…` arbitraire n'est plus « de confiance »). Les
 * remontées `..` et `%2e%2e` sont normalisées par le parseur puis par `resolve` avant comparaison.
 */
export function isAppFileUrl(raw: string, appDir: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'file:') return false;
  let target: string;
  try {
    target = fileURLToPath(url);
  } catch {
    return false;
  }
  return pathWithin(appDir, target);
}

/**
 * Filtre des lectures de fichiers locaux des fenêtres (SEC-N01, D-396) : `true` pour une adresse `file:` sous `appDir` (le
 * dossier de l'interface), `false` pour toute autre adresse `file:` (refusée), `null` pour une adresse d'un autre schéma
 * (ni admise ni refusée ici). Même normalisation que `isAppFileUrl` (remontées `..`, `%2e%2e`, casse sous Windows).
 */
export function localFileRequestAllowed(raw: string, appDir: string): boolean | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    // Adresse illisible qui se dit `file:` : refusée ; sinon laissée aux autres règles.
    return /^\s*file:/i.test(raw) ? false : null;
  }
  if (url.protocol !== 'file:') return null;
  return isAppFileUrl(raw, appDir);
}

/** Contexte de confiance : origine exacte du serveur de développement (`null` en empaqueté) et dossier applicatif. */
export interface TrustContext {
  devOrigin: string | null;
  appDir: string;
}

/**
 * Vrai si `raw` peut porter le canal privilégié (navigation, permissions, IPC) : URL `file:` sous le dossier
 * applicatif, ou **origine exacte** (protocole + hôte + port) du serveur de développement — jamais par préfixe.
 */
export function isTrustedSender(raw: string, ctx: TrustContext): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol === 'file:') return isAppFileUrl(raw, ctx.appDir);
  if (ctx.devOrigin !== null && (url.protocol === 'http:' || url.protocol === 'https:')) return url.origin === ctx.devOrigin;
  return false;
}

/**
 * Plafond de la charge utile d'un appel IPC (SEC-A-6) : la plus grande entrée contractuelle est le paramètre
 * `decodedWav` de `recordings.transcribe`, bornée par `LOCAL_STT_MAX_WAV_BYTES` (~440 Mio pour 4 h de PCM 16 kHz) ;
 * marge d'enveloppe pour les autres paramètres de l'appel. Au-delà : refus avant distribution.
 */
export const IPC_PARAMS_MAX_BYTES = LOCAL_STT_MAX_WAV_BYTES + 8 * 1024 * 1024;

/** Profondeur au-delà de laquelle une charge est refusée (structures hostiles) : mesure `Infinity`. */
export const IPC_PARAMS_MAX_DEPTH = 64;

/**
 * Mesure indicative d'une charge utile IPC, en octets : texte en UTF-8, `ArrayBuffer` et vues par `byteLength`
 * (les pièces jointes transitent en binaire, invisibles pour `JSON.stringify`), petites constantes pour le reste.
 * `Infinity` au-delà de la profondeur bornée ; les objets déjà vus (cycles du clone structuré) ne sont comptés
 * qu'une fois. Le refus se lit par comparaison à `IPC_PARAMS_MAX_BYTES`.
 */
export function measureIpcBytes(value: unknown, depth = 0, seen = new Set<object>()): number {
  if (value === null || value === undefined) return 4;
  switch (typeof value) {
    case 'string':
      return Buffer.byteLength(value, 'utf8');
    case 'number':
    case 'boolean':
    case 'bigint':
      return 8;
    case 'object':
      break;
    default:
      return 0;
  }
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (seen.has(value)) return 1;
  if (depth >= IPC_PARAMS_MAX_DEPTH) return Infinity;
  seen.add(value);
  let total = 2;
  if (Array.isArray(value)) {
    for (const item of value) total += measureIpcBytes(item, depth + 1, seen);
  } else {
    for (const [key, v] of Object.entries(value)) total += Buffer.byteLength(key, 'utf8') + measureIpcBytes(v, depth + 1, seen);
  }
  return total;
}

/**
 * Options de mise au point (audit du 18/12/2026, chantier S3) : débogage à distance de Chromium et débogueur de Node.
 * Elles laissent un autre programme du poste piloter l'écran, donc le pont entier (espace protégé déverrouillé
 * compris) ; aucun fusible d'Electron ne ferme `--remote-debugging-port`. Refusées au lancement de la version
 * installée (voir `refusedDebugSwitches`).
 */
export const DEBUG_SWITCHES = [
  'remote-debugging-port',
  'remote-debugging-pipe',
  'inspect',
  'inspect-brk',
  'inspect-brk-node',
  'inspect-wait',
  'inspect-port',
  'inspect-publish-uid',
] as const;

/**
 * Options de lancement qui affaiblissent l'application (SEC-A-8) : celles du bac à sable (`WEAKENING_SWITCHES`,
 * même liste que l'hôte des extensions — jamais dupliquée) plus celles qui retirent des protections du contenu ou
 * ouvrent le débogage à distance.
 */
export const APP_WEAKENING_SWITCHES = [...WEAKENING_SWITCHES, 'disable-web-security', ...DEBUG_SWITCHES] as const;

/**
 * Options de mise au point à refuser au lancement (audit du 18/12/2026, chantier S3) : liste vide = lancement admis.
 * - Développement (`packaged` faux) : tout est admis (essais Playwright sur `dist/`).
 * - Version installée : toute option de `DEBUG_SWITCHES` est refusée, sauf si le débogueur de Node est réellement actif
 *   (`nodeInspectorActive`, lu par `inspector.url()`). Seul le paquet de recette (`POS_DIST_RECETTE=1`, jamais remis)
 *   le permet : son fusible EnableNodeCliInspectArguments reste actif pour Playwright, qui lance avec
 *   `--inspect=0 --remote-debugging-port=0` ; dans le paquet remis ce fusible est coupé (contrôlé par
 *   `scripts/check-package.mjs`, inspectFuses), `--inspect` y est ignoré et le débogueur ne peut pas être actif.
 *   L'exception est donc liée au fusible du paquet, pas à une variable ou un fichier qu'un autre programme poserait.
 */
export function refusedDebugSwitches(launch: { packaged: boolean; hasSwitch: (name: string) => boolean; nodeInspectorActive: boolean }): string[] {
  if (!launch.packaged || launch.nodeInspectorActive) return [];
  return DEBUG_SWITCHES.filter((s) => launch.hasSwitch(s));
}

/** Message montré quand la version installée refuse une option de mise au point (français simple, LEXIQUE). */
export function debugRefusalMessage(switches: readonly string[]): { title: string; content: string } {
  return {
    title: 'Project OS ne peut pas démarrer',
    content:
      "Project OS a été lancé avec une option de mise au point qui permettrait à un autre programme de le piloter. " +
      "Par sécurité, il s'arrête.\n\n" +
      'Relancez-le depuis son raccourci habituel. Si ce message revient, un programme de cet ordinateur essaie de le lancer ' +
      "ainsi : signalez-le à la personne qui s'occupe de votre ordinateur.\n\n" +
      `Option refusée : ${switches.map((s) => `--${s}`).join(', ')}`,
  };
}

/** Options affaiblissantes présentes à la ligne de commande (`hasSwitch` = `app.commandLine.hasSwitch`). */
export function weakeningSwitchesPresent(hasSwitch: (name: string) => boolean): string[] {
  return APP_WEAKENING_SWITCHES.filter((s) => hasSwitch(s));
}

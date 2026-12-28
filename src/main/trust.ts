/**
 * Confiance des origines du canal privilégié — page chargée, permissions du navigateur, IPC, gestionnaires de la
 * fenêtre (SEC-A-1, SEC-A-3, SEC-A-6, SEC-A-8 du chantier CH-78). Règles pures, sans Electron : testées hors du
 * processus principal. Les anciennes règles par préfixe (`startsWith('file://')`, `startsWith(DEV_URL)`) admiraient
 * tout fichier local et toute origine-suffixe ; elles sont remplacées par des origines exactes parsées. Depuis SAP-11 (audit
 * du 21/12/2026), l'interface a la sienne, `app://project-os` (`interface-protocol.ts`) : plus aucun `file:` n'est admis.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { LOCAL_STT_MAX_WAV_BYTES } from '../core/providers/localStt';
import { WEAKENING_SWITCHES } from './extension-host/probe';
import { isInterfaceUrl } from './interface-protocol';
import { sha256 } from '../backend/util/hash';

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

/**
 * Contrôle d'un module natif livré hors de l'archive avant son chargement (SAP-09, EFC-08 de l'audit du 21/12/2026) :
 * l'installation par compte le range dans un dossier que la session peut modifier, et le module SQLite reçoit la clé de
 * l'espace. Son empreinte SHA-256 doit être celle fixée à la construction (`pins`, par nom de fichier). Rend le motif d'un
 * refus (à montrer avant de quitter), ou `null`.
 */
export function nativeModuleProblem(path: string, pins: Readonly<Record<string, string | null>> | undefined, component = 'Le module de base de données', folder = 'sqlite'): string | null {
  const name = basename(path);
  const expected = pins?.[name];
  const what = `${component} livré avec Project OS (resources/${folder}/${name})`;
  if (!expected) return `${what} n’a pas d’empreinte de référence dans cette construction : il n’est pas chargé. Réinstallez Project OS.`;
  let actual: string;
  try {
    actual = sha256(readFileSync(path));
  } catch {
    return `${what} est illisible ou absent. Réinstallez Project OS.`;
  }
  return actual === expected ? null : `${what} a été modifié depuis l’installation : il n’est pas chargé. Réinstallez Project OS pour le remettre en état.`;
}

/** Schémas que la fenêtre principale peut demander hors de l'interface : outils de développement, contenus en mémoire. */
const PAGE_LOCAL_SCHEMES = new Set(['devtools:', 'chrome-devtools:', 'data:', 'blob:']);

/**
 * Filtre des requêtes de la session de la fenêtre principale (SEC-N01, SAP-10 de l'audit du 21/12/2026) : `true` pour
 * refuser. La page n'a besoin d'aucun réseau ni d'aucun fichier : une adresse `file:` est toujours refusée, et, pour une
 * requête venue d'une page ou d'un de ses travailleurs (`fromPage` : cadre ou origine d'émission connus), toute adresse
 * réseau ou d'un autre schéma aussi, sauf l'interface elle-même (`app://project-os`) et l'origine exacte du serveur de
 * développement (hôte et port, http et ws). Une requête lancée par le processus principal lui-même n'a ni cadre ni origine : elle
 * garde ses propres règles (la recherche des mises à jour a sa session à elle, `updates/electron-ports.ts`).
 */
export function pageRequestRefused(raw: string, fromPage: boolean, ctx: TrustContext): boolean {
  if (/^\s*file:/i.test(raw)) return true;
  if (!fromPage || isInterfaceUrl(raw)) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return true;
  }
  if (PAGE_LOCAL_SCHEMES.has(url.protocol)) return false;
  if (ctx.devOrigin !== null && ['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
    const dev = new URL(ctx.devOrigin);
    if (url.host === dev.host && (url.protocol === dev.protocol || url.protocol === (dev.protocol === 'https:' ? 'wss:' : 'ws:'))) return false;
  }
  return true;
}

/**
 * Réseau d'une page coupé au niveau de sa session (SAP-10, V-21 de l'audit du 21/12/2026). Le filtre des requêtes ne voit pas
 * WebRTC, et `disable_non_proxied_udp` n'arrête que l'UDP : une connexion TCP (serveur TURN, candidat TCP) partait encore.
 * Le mandataire désigné n'existe pas (port 9 de la boucle locale) et rien ne le contourne, pas même les adresses locales :
 * toute connexion de la page échoue avant de quitter le poste, comme dans les sessions des extensions, de l'impression et de
 * la lecture des PDF. Les recherches de noms, qui passent à côté, sont coupées par `name-lookups.ts`. En développement, seul le serveur de développement reste joint directement. L'interface (`app:`), la
 * capture du micro et celle du son du poste ne passent pas par le réseau.
 */
export function noNetworkProxy(devOrigin: string | null): { mode: 'fixed_servers'; proxyRules: string; proxyBypassRules: string } {
  return {
    mode: 'fixed_servers',
    proxyRules: 'socks5://127.0.0.1:9',
    proxyBypassRules: devOrigin === null ? '<-loopback>' : `<-loopback>;${new URL(devOrigin).host}`,
  };
}

/** Contexte de confiance : origine exacte du serveur de développement (`null` en empaqueté). */
export interface TrustContext {
  devOrigin: string | null;
}

/**
 * Vrai si `raw` peut porter le canal privilégié (navigation, permissions, IPC) : **origine exacte** de l'interface
 * (`app://project-os`) ou du serveur de développement (protocole + hôte + port) — jamais par préfixe, jamais `file:`.
 */
export function isTrustedSender(raw: string, ctx: TrustContext): boolean {
  if (isInterfaceUrl(raw)) return true;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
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
 * Options de lancement qui affaiblissent l'application (SEC-A-8) : celles du bac à sable (`WEAKENING_SWITCHES`,
 * même liste que l'hôte des extensions — jamais dupliquée) plus celles qui retirent des protections du contenu ou
 * ouvrent le débogage à distance.
 */
export const APP_WEAKENING_SWITCHES = [
  ...WEAKENING_SWITCHES,
  'disable-web-security',
  'remote-debugging-port',
  'remote-debugging-pipe',
  'inspect',
  'inspect-brk',
  'inspect-publish-url',
  // SAP-04, relecture : options qui ouvrent le débogage, retirent des contrôles de contenu ou de certificats, ou font lancer
  // les processus de la page par un autre programme.
  'remote-allow-origins',
  'js-flags',
  // (`--allow-file-access-from-files` n'y est pas : Electron le pose lui-même à chaque lancement ; sans effet, aucune page n'est
  // servie par `file:`.)
  'ignore-certificate-errors',
  'renderer-cmd-prefix',
  'utility-cmd-prefix',
  'gpu-launcher',
] as const;

/** Options affaiblissantes présentes à la ligne de commande (`hasSwitch` = `app.commandLine.hasSwitch`). */
export function weakeningSwitchesPresent(hasSwitch: (name: string) => boolean): string[] {
  return APP_WEAKENING_SWITCHES.filter((s) => hasSwitch(s));
}

/**
 * Options de débogage gardées par le seul paquet de recette (`POS_DIST_RECETTE=1`, jamais diffusé) : Playwright lance
 * l'application avec `--inspect=0` et `--remote-debugging-port=0`. Les options du bac à sable et `--disable-web-security`
 * restent refusées même là.
 */
export const RECETTE_DEBUG_SWITCHES: readonly string[] = ['inspect', 'inspect-brk', 'inspect-publish-url', 'remote-debugging-port', 'remote-debugging-pipe'];

/**
 * Refus du lancement de l'application installée avec des options affaiblissantes (SAP-04, audit du 21/12/2026). Le débogage
 * distant de Chromium (`--remote-debugging-port`) n'est coupé ni par le fusible de Node ni par `devTools: false` : tout
 * programme du poste pourrait piloter la page et son pont. Rend le message à montrer avant de quitter, ou `null` (lancement
 * permis). `recette` : vrai seulement dans le paquet de recette, fixé à la construction (jamais lu de l'environnement).
 */
export function packagedLaunchRefusal(present: readonly string[], recette: boolean): string | null {
  const refused = recette ? present.filter((s) => !RECETTE_DEBUG_SWITCHES.includes(s)) : [...present];
  if (refused.length === 0) return null;
  return (
    `Project OS a été lancé avec des options qui retirent ses protections : ${refused.map((s) => `--${s}`).join(', ')}.\n\n` +
    'Ces options servent seulement au développement : elles laisseraient un autre programme du poste lire ou piloter vos données. ' +
    'Project OS ne démarre donc pas ; rien n’a été ouvert ni modifié.\n\n' +
    'Relancez Project OS depuis son raccourci habituel. Si ce message revient, un programme ou un raccourci modifié lance Project OS avec ces options : ' +
    'signalez-le à la personne qui gère votre poste.'
  );
}

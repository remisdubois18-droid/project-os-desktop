/**
 * Manifeste d'extension « project-os/extension » v1 (UC-38) : lecture, validation, compatibilité et contrôle du
 * contenu de l'archive. Logique pure : aucune lecture de fichier, aucune primitive cryptographique (les empreintes
 * sont calculées par l'appelant, comme pour les packs de méthode).
 *
 * Archive (ZIP) :
 *   extension.json          manifeste (JSON indenté, lisible)
 *   methods/<nom>.json      packs « project-os/method-pack » v1
 *   templates/<nom>.<suffixe> modèles génériques (documents, et selon L classeurs et présentations) ; suffixes admis
 *                           lus dans `templateExtensions()` de L, seule source : aucune liste n'est recopiée ici
 *
 * Une extension déclarative apporte du CONTENU : une contribution d'une autre nature, un fichier exécutable ou un
 * fichier non déclaré sont refusés avec une explication.
 *
 * Extension à code (R-17, lot X2, ADR-N3 ; champ additif, une extension déclarative reste valide et inchangée) :
 *   code/<nom>.js           seul fichier de code admis, déclaré par `execution` avec son empreinte
 *   extension.sig           signature facultative (ADR-N4), seul fichier non déclaré admis
 * Ses permissions sont contrôlées contre le catalogue (`permissions.ts`) ; le code n'est jamais exécuté ici.
 */
import { z } from 'zod';
import {
  EXTENSION_CONTRIBUTION_KINDS,
  type ExtensionContributionKind,
  type ExtensionExecution,
  type ExtensionFinding,
  type ExtensionNetwork,
  type ExtensionManifest,
} from '../contracts/api/extensions';
import { PosError } from '../contracts/errors';
import { METHOD_FORMAT, METHOD_FORMAT_VERSION_MAX, SEMVER_PATTERN } from '../contracts/method';
import { compareSemver } from '../domain/semver';
import { METHOD_PACK_FORMAT, METHOD_PACK_FORMAT_VERSION_MAX } from '../studio/pack';
import { ELEMENT_PACK_FORMAT, ELEMENT_PACK_FORMAT_VERSION } from '../packs/format';
import { isSafeArchivePath } from '../domain/archive-paths';
import { templateExtensions } from '../formats/matrix';
import { checkEndpoint, originOf } from '../providers/endpoint';
import { APPLY_NETWORK_WARNING, EXTENSION_CODE_API_VERSION, permissionDef, permissionName, readNetworkWarning, readsAndSends } from './permissions';
import { EXTENSION_SIGNATURE_FILE } from './signature';

export const EXTENSION_FORMAT = 'project-os/extension' as const;
export const EXTENSION_FORMAT_VERSION = 1 as const;
export const EXTENSION_MANIFEST_FILE = 'extension.json';
/** Extension de fichier proposée (archive ZIP) ; `.zip` est aussi accepté. */
export const EXTENSION_FILE_SUFFIX = 'posext';
/** Limites : une extension est un petit fichier traité en mémoire. */
export const EXTENSION_MAX_BYTES = 20 * 1024 * 1024;
export const EXTENSION_MAX_ENTRIES = 200;
export const EXTENSION_MAX_ENTRY_BYTES = 10 * 1024 * 1024;
/** Taille totale décompressée maximale (protection contre les archives piégées). */
export const EXTENSION_MAX_TOTAL_BYTES = 50 * 1024 * 1024;

/** Formats connus de cette version du logiciel et version maximale lisible. */
export const KNOWN_FORMATS: Readonly<Record<string, number>> = {
  [METHOD_PACK_FORMAT]: METHOD_PACK_FORMAT_VERSION_MAX,
  [METHOD_FORMAT]: METHOD_FORMAT_VERSION_MAX,
  [ELEMENT_PACK_FORMAT]: ELEMENT_PACK_FORMAT_VERSION,
};

/** Dossier et suffixes de fichier attendus pour chaque nature de contribution. */
export const CONTRIBUTION_FILES: Readonly<Record<ExtensionContributionKind, { dir: string; suffixes: string[] }>> = {
  method: { dir: 'methods/', suffixes: ['.json'] },
  // Suffixes des modèles : ceux que le module Documents importe et produit (`templateExtensions()` de L, seule source).
  template: { dir: 'templates/', suffixes: templateExtensions() },
  // Packs d'éléments (mission 4) : fichier JSON du format `project-os/element-pack` (même suffixe que l'export de G).
  pack: { dir: 'packs/', suffixes: ['.json'] },
};

/** Natures qui désignent du code : refusées avec une explication propre (R-17). */
const CODE_KINDS = new Set([
  'code', 'script', 'scripts', 'module', 'plugin', 'executable', 'binary', 'hook', 'hooks', 'command', 'commands',
  'javascript', 'js', 'native', 'library', 'macro', 'action', 'provider', 'connector',
]);

/** Champs qui désignent du code à exécuter (manifeste ou contribution). */
const CODE_FIELDS = new Set(['main', 'entry', 'entrypoint', 'script', 'scripts', 'code', 'command', 'commands', 'exec', 'run', 'hooks', 'activate', 'activationEvents', 'module', 'modules', 'binary', 'executable']);

const MANIFEST_KEYS = new Set(['format', 'formatVersion', 'id', 'name', 'version', 'description', 'publisher', 'license', 'compatibility', 'permissions', 'contributions', 'createdAt', 'execution', 'network', 'relaysAiOutput']);

/** Fichier de code d'une extension : un seul, sous `code/`, suffixe `.js`, nom simple. */
export const EXECUTION_ENTRY_PATTERN = /^code\/[a-z0-9][a-z0-9_.-]{0,80}\.js$/;

/** Suffixes de fichiers exécutables ou interprétables : refusés où qu'ils soient dans l'archive. */
const EXECUTABLE_SUFFIXES = [
  '.js', '.mjs', '.cjs', '.ts', '.jsx', '.tsx', '.wasm', '.node', '.exe', '.dll', '.so', '.dylib', '.bat', '.cmd',
  '.com', '.ps1', '.psm1', '.vbs', '.vbe', '.wsf', '.sh', '.bash', '.py', '.pyc', '.rb', '.pl', '.jar', '.class',
  '.msi', '.scr', '.hta', '.lnk', '.app', '.docm', '.dotm', '.xlsm', '.pptm',
];

/**
 * Identifiant d'extension : même forme qu'une clé de méthode, mais notion distincte (une extension n'est pas une
 * méthode, et son identifiant pourra évoluer indépendamment) ; les versions suivent `SEMVER_PATTERN` du contrat.
 */
export const EXTENSION_ID_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const CONTRIBUTION_ID_PATTERN = /^[a-z0-9][a-z0-9_.-]*$/;
/** Longueur maximale d'un identifiant de contribution. */
export const CONTRIBUTION_ID_MAX = 80;
/** Identifiant de licence SPDX (ou expression simple : `MIT OR Apache-2.0`, `CC-BY-4.0`). */
const SPDX_PATTERN = /^[A-Za-z0-9.+-]+( (AND|OR|WITH) [A-Za-z0-9.+-]+)*$/;

const text = (max: number) => z.string().max(max);

/** Enveloppe tolérante : les champs sont contrôlés un à un pour produire des constats lisibles. */
const RawManifestSchema = z.object({
  format: z.literal(EXTENSION_FORMAT),
  formatVersion: z.literal(EXTENSION_FORMAT_VERSION),
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: text(2000).optional(),
  publisher: text(200).nullable().optional(),
  license: text(100).nullable().optional(),
  compatibility: z.object({ minAppVersion: z.string(), formats: z.record(z.string(), z.number().int()).optional() }),
  permissions: z.array(z.string().max(200)).max(100).optional(),
  contributions: z.array(z.record(z.string(), z.unknown())).max(100),
  createdAt: text(64).nullable().optional(),
  execution: z.record(z.string(), z.unknown()).optional(),
  network: z.record(z.string(), z.unknown()).optional(),
  relaysAiOutput: z.boolean().optional(),
});

export interface ParsedManifest {
  /** Manifeste normalisé ; les contributions refusées n'y figurent pas. */
  manifest: ExtensionManifest;
  findings: ExtensionFinding[];
}

const blocking = (code: string, message: string, contributionId?: string): ExtensionFinding => ({
  severity: 'blocking',
  code,
  message,
  ...(contributionId !== undefined ? { contributionId } : {}),
});

/**
 * Nom de fichier sûr dans l'archive : règle commune des archives (`isSafeArchivePath`), 200 caractères au plus. Un nom
 * réservé par Windows n'est pas refusé (NOUVEAU-C-1) : l'archive n'est jamais extraite sous ses noms d'entrée, chaque
 * contribution est lue sous un nom portable (`avoidReservedName`).
 */
export function isSafeEntryName(name: string): boolean {
  return isSafeArchivePath(name, 200);
}

export function isExecutableName(name: string): boolean {
  const lower = name.toLowerCase();
  return EXECUTABLE_SUFFIXES.some((s) => lower.endsWith(s));
}

/**
 * Lit et vérifie le manifeste. Lève une `PosError` VALIDATION si le texte n'est pas un manifeste d'extension
 * exploitable (JSON invalide, autre format, format plus récent, structure mal formée) ; sinon retourne le manifeste
 * normalisé et les constats (champs invalides, contributions refusées…).
 */
export function parseManifest(text: string): ParsedManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    throw new PosError('VALIDATION', 'Le manifeste de l’extension (extension.json) n’est pas un JSON lisible.');
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (typeof head !== 'object' || head === null || head.format !== EXTENSION_FORMAT) {
    throw new PosError('VALIDATION', 'Ce fichier n’est pas une extension Project OS (format « project-os/extension » attendu).');
  }
  if (typeof head.formatVersion === 'number' && head.formatVersion > EXTENSION_FORMAT_VERSION) {
    throw new PosError(
      'VALIDATION',
      `Cette extension utilise un format plus récent (version ${head.formatVersion}) : mettez à jour Project OS pour l’installer.`,
    );
  }
  const parsed = RawManifestSchema.safeParse(raw);
  if (!parsed.success) {
    throw new PosError(
      'VALIDATION',
      'Le manifeste de l’extension est mal formé.',
      parsed.error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message })),
    );
  }
  const m = parsed.data;
  const findings: ExtensionFinding[] = [];
  const unknownTop = Object.keys(raw as object).filter((k) => !MANIFEST_KEYS.has(k));
  const codeTop = unknownTop.filter((k) => CODE_FIELDS.has(k));
  if (codeTop.length > 0) {
    findings.push(
      blocking(
        'executable',
        `Le manifeste déclare du code à exécuter (${codeTop.join(', ')}) : le manifeste ne peut déclarer ainsi que du contenu. Le code d’une extension se déclare seulement par le champ « execution » (un seul fichier code/….js, exécuté dans un environnement isolé).`, // décision R-17
      ),
    );
  }
  const unknownCompat = Object.keys((raw as { compatibility: object }).compatibility).filter((k) => k !== 'minAppVersion' && k !== 'formats');
  if (unknownCompat.length > 0) {
    findings.push(blocking('unknown_field', `La compatibilité déclare des champs inconnus de cette version du logiciel (${unknownCompat.join(', ')}) : l’extension est refusée plutôt que partiellement comprise.`));
  }
  const otherTop = unknownTop.filter((k) => !CODE_FIELDS.has(k));
  if (otherTop.length > 0) {
    findings.push(blocking('unknown_field', `Le manifeste contient des champs inconnus de cette version du logiciel (${otherTop.join(', ')}) : l’extension est refusée plutôt que partiellement comprise.`));
  }

  if (!EXTENSION_ID_PATTERN.test(m.id) || m.id.length > 120) {
    findings.push(blocking('id', `Identifiant d’extension invalide (« ${m.id} ») : minuscules, chiffres, « _ » et « . », commençant par une lettre.`));
  }
  if (m.name.trim() === '' || m.name.length > 200) findings.push(blocking('name', 'Le nom de l’extension est obligatoire (200 caractères au plus).'));
  if (!SEMVER_PATTERN.test(m.version)) {
    findings.push(blocking('version', `Version invalide (« ${m.version} ») : format MAJEUR.MINEUR.CORRECTIF attendu, par exemple 1.0.0.`));
  }
  if (!SEMVER_PATTERN.test(m.compatibility.minAppVersion)) {
    findings.push(blocking('compatibility_invalid', `Version minimale de l’application invalide (« ${m.compatibility.minAppVersion} ») : format 1.0.0 attendu.`));
  }
  const license = m.license?.trim() || null;
  if (license !== null && !SPDX_PATTERN.test(license)) {
    findings.push({ severity: 'warning', code: 'license', message: `La licence « ${license} » n’est pas un identifiant SPDX reconnaissable : vérifiez les conditions d’utilisation avant de partager.` });
  }
  const permissions = [...new Set((m.permissions ?? []).map((p) => p.trim()).filter((p) => p !== ''))];
  const execution = m.execution === undefined ? undefined : parseExecution(m.execution, findings);
  const network = m.network === undefined ? undefined : parseNetwork(m.network, findings);
  if (network && !permissions.includes('network.hosts')) {
    findings.push(blocking('network', `Le manifeste déclare des hôtes réseau sans demander la permission « ${permissionName('network.hosts')} » : déclaration incohérente, l’extension est refusée.`));
  }
  if (permissions.includes('network.hosts') && m.execution !== undefined && m.network === undefined) {
    findings.push(blocking('network', `La permission « ${permissionName('network.hosts')} » exige la liste des hôtes joints : elle manque dans le manifeste.`));
  }
  // EC-53 (D-08) : sortie d'IA relayée → jamais d'application sans confirmation.
  if (m.relaysAiOutput === true && permissions.includes('data.apply')) {
    findings.push({ severity: 'warning', code: 'ai_output_apply', message: 'L’extension déclare relayer la sortie d’un assistant (IA) : la permission « Appliquer sans confirmation » ne lui sera jamais accordée ; ses propositions attendent toujours la validation d’une personne.' });
  }
  // SEC-G-1 (CH-86, décision du propriétaire) : « Appliquer sans confirmation » + accès au réseau → tout contenu
  // obtenu par le réseau exige une acceptation humaine consignée ; la combinaison est REFUSÉE (constat bloquant).
  if (permissions.includes('data.apply') && permissions.includes('network.hosts')) {
    findings.push(blocking('apply_network', APPLY_NETWORK_WARNING));
  }
  // FDP-12 : lire les données et joindre le réseau → avertissement fort, adresses nommées (les envois ne sont ni masqués
  // ni montrés avant de partir).
  if (readsAndSends(permissions)) {
    findings.push({ severity: 'warning', code: 'read_network', message: readNetworkWarning((network?.hosts ?? []).map((h) => h.origin)) });
  }
  for (const p of permissions) {
    if (m.execution === undefined) {
      // Extension déclarative : aucune permission (règle inchangée).
      findings.push(blocking('permission', `L’extension demande la permission « ${permissionName(p)} », mais elle n’apporte que du contenu : aucune permission ne lui est accordée.`));
      continue;
    }
    const def = permissionDef(p);
    if (!def) findings.push(blocking('permission_unknown', `L’extension demande la permission « ${p} », inconnue de cette version du logiciel : elle est refusée.`));
    else if (!def.available) findings.push(blocking('permission_unavailable', `L’extension demande la permission « ${def.label} », prévue mais pas encore disponible dans cette version du logiciel.`));
  }

  const contributions: ExtensionManifest['contributions'] = [];
  const seenIds = new Set<string>();
  const seenFiles = new Set<string>();
  m.contributions.forEach((c, index) => {
    const id = typeof c.id === 'string' && c.id !== '' ? c.id : `#${index + 1}`;
    const kind = typeof c.kind === 'string' ? c.kind : '';
    if (!(EXTENSION_CONTRIBUTION_KINDS as readonly string[]).includes(kind)) {
      if (CODE_KINDS.has(kind.toLowerCase()) || (typeof c.file === 'string' && isExecutableName(c.file)) || Object.keys(c).some((key) => CODE_FIELDS.has(key))) {
        findings.push(
          blocking(
            'executable',
            `La contribution « ${id} » déclare du code (${kind || 'nature non précisée'}) : une contribution ne peut apporter que du contenu (méthodes, modèles documentaires). Le code d’une extension se déclare seulement par le champ « execution » (un seul fichier code/….js, exécuté dans un environnement isolé).`, // décision R-17
            id,
          ),
        );
      } else {
        findings.push(
          blocking('unknown_kind', `La contribution « ${id} » est d’une nature inconnue (« ${kind || 'non précisée'} ») : seules les méthodes et les modèles documentaires sont pris en charge.`, id),
        );
      }
      return;
    }
    const k = kind as ExtensionContributionKind;
    const problems: string[] = [];
    if (!CONTRIBUTION_ID_PATTERN.test(id) || id.length > CONTRIBUTION_ID_MAX) problems.push(`identifiant invalide (minuscules, chiffres, « _ », « - » et « . », ${CONTRIBUTION_ID_MAX} caractères au plus)`);
    if (seenIds.has(id)) problems.push('identifiant déjà utilisé par une autre contribution');
    const file = typeof c.file === 'string' ? c.file : '';
    const rule = CONTRIBUTION_FILES[k];
    if (!isSafeEntryName(file)) problems.push('chemin de fichier absent ou non sûr');
    else if (k === 'template' && file.startsWith(rule.dir) && !rule.suffixes.some((s) => file.toLowerCase().endsWith(s))) {
      // Refus nommé d'un format de modèle non pris en charge (L-1).
      const suffix = /\.[^./]+$/.exec(file)?.[0] ?? 'sans extension';
      findings.push(
        blocking(
          'template_format',
          `Le modèle « ${id} » est au format « ${suffix} », non pris en charge dans une extension (formats acceptés : ${rule.suffixes.join(', ')}).`,
          id,
        ),
      );
      return;
    } else if (!file.startsWith(rule.dir) || !rule.suffixes.some((s) => file.toLowerCase().endsWith(s))) {
      problems.push(`fichier attendu dans « ${rule.dir} » avec l’extension ${rule.suffixes.join(', ')}`);
    }
    if (seenFiles.has(file)) problems.push('fichier déjà déclaré par une autre contribution');
    const sha = typeof c.sha256 === 'string' ? c.sha256.toLowerCase() : '';
    if (!SHA256_PATTERN.test(sha)) problems.push('empreinte SHA-256 absente ou invalide');
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    if (k === 'template' && (name === '' || name.length > 200)) problems.push('nom du modèle obligatoire (200 caractères au plus)');
    const description = typeof c.description === 'string' ? c.description.trim().slice(0, 2000) : '';
    const extra = Object.keys(c).filter((key) => !['id', 'kind', 'file', 'sha256', 'name', 'description'].includes(key));
    if (extra.some((key) => CODE_FIELDS.has(key))) {
      findings.push(
        blocking(
          'executable',
          `La contribution « ${id} » déclare du code à exécuter (${extra.filter((key) => CODE_FIELDS.has(key)).join(', ')}) : une contribution ne peut apporter que du contenu. Le code d’une extension se déclare seulement par le champ « execution » (un seul fichier code/….js, exécuté dans un environnement isolé).`, // R-17
          id,
        ),
      );
      return;
    }
    if (extra.length > 0) problems.push(`${extra.length > 1 ? 'champs inconnus' : 'champ inconnu'} : ${extra.join(', ')}`);
    seenIds.add(id);
    seenFiles.add(file);
    if (problems.length > 0) {
      findings.push(blocking('contribution', `Contribution « ${id} » invalide : ${problems.join(' ; ')}.`, id));
      return;
    }
    contributions.push({ id, kind: k, file, sha256: sha, name, description });
  });
  if (m.contributions.length === 0 && m.execution === undefined) {
    findings.push({ severity: 'warning', code: 'empty', message: 'L’extension n’apporte aucune contribution : son installation ne changera rien.' });
  }

  const manifest: ExtensionManifest = {
    format: EXTENSION_FORMAT,
    formatVersion: EXTENSION_FORMAT_VERSION,
    id: m.id,
    name: m.name.trim(),
    version: m.version,
    description: (m.description ?? '').trim(),
    publisher: m.publisher?.trim() || null,
    license,
    compatibility: { minAppVersion: m.compatibility.minAppVersion, formats: { ...(m.compatibility.formats ?? {}) } },
    permissions,
    contributions,
    createdAt: m.createdAt ?? null,
    ...(execution ? { execution } : {}),
    ...(network ? { network } : {}),
    ...(m.relaysAiOutput === true ? { relaysAiOutput: true as const } : {}),
  };
  return { manifest, findings };
}

/**
 * Hôtes réseau déclarés (mission 2) : HTTPS seulement, sans identifiant, chemin, paramètre ni fragment ; origine
 * normalisée par l'aide commune de M (`originOf` : nom international converti, port par défaut retiré). `local` : hôte
 * du poste ou du réseau local, déclaré explicitement (sinon les adresses locales résolues sont refusées).
 */
function parseNetwork(raw: Record<string, unknown>, findings: ExtensionFinding[]): ExtensionNetwork | undefined {
  const extra = Object.keys(raw).filter((k) => k !== 'hosts');
  const list = Array.isArray(raw.hosts) ? raw.hosts : null;
  if (extra.length > 0 || !list || list.length === 0 || list.length > 20) {
    findings.push(blocking('network', 'Déclaration réseau invalide : « network » ne contient que « hosts », une liste de 1 à 20 hôtes.'));
    return undefined;
  }
  const hosts: ExtensionNetwork['hosts'] = [];
  for (const h of list) {
    const entry = typeof h === 'object' && h !== null ? (h as Record<string, unknown>) : {};
    const url = typeof entry.url === 'string' ? entry.url : '';
    const unknownKeys = Object.keys(entry).filter((k) => k !== 'url' && k !== 'local');
    const check = checkEndpoint(url);
    let u: URL | null = null;
    try {
      u = new URL(url);
    } catch {
      u = null;
    }
    const problems = [...(check.ok ? [] : check.problems)];
    if (u && u.protocol !== 'https:') problems.push('HTTPS seulement');
    if (u && u.pathname !== '/') problems.push('origine seulement (sans chemin)');
    if (unknownKeys.length > 0) problems.push(`${unknownKeys.length > 1 ? 'champs inconnus' : 'champ inconnu'} : ${unknownKeys.join(', ')}`);
    if (entry.local !== undefined && typeof entry.local !== 'boolean') problems.push('« local » vaut vrai ou faux');
    const origin = originOf(url);
    if (problems.length > 0 || !origin) {
      findings.push(blocking('network', `Hôte déclaré invalide (« ${url.slice(0, 200)} ») : ${problems.join(' ; ') || 'adresse illisible'}.`));
      continue;
    }
    if (!hosts.some((x) => x.origin === origin)) hosts.push({ origin, local: entry.local === true });
  }
  return { hosts };
}

/** Contrôle du champ `execution` ; `undefined` (et constat bloquant) s'il est invalide. */
function parseExecution(raw: Record<string, unknown>, findings: ExtensionFinding[]): ExtensionExecution | undefined {
  const problems: string[] = [];
  const extra = Object.keys(raw).filter((k) => !['entry', 'sha256', 'api'].includes(k));
  if (extra.length > 0) problems.push(`${extra.length > 1 ? 'champs inconnus' : 'champ inconnu'} : ${extra.join(', ')}`);
  const entry = typeof raw.entry === 'string' ? raw.entry : '';
  if (!EXECUTION_ENTRY_PATTERN.test(entry) || !isSafeEntryName(entry)) problems.push('fichier de code attendu sous « code/ » avec l’extension .js (nom simple)');
  const sha = typeof raw.sha256 === 'string' ? raw.sha256.toLowerCase() : '';
  if (!SHA256_PATTERN.test(sha)) problems.push('empreinte SHA-256 du code absente ou invalide');
  if (typeof raw.api === 'number' && raw.api > EXTENSION_CODE_API_VERSION) {
    findings.push(blocking('compatibility', `Le code de l’extension utilise l’interface version ${raw.api} ; cette application offre la version ${EXTENSION_CODE_API_VERSION} : mettez-la à jour.`));
    return undefined;
  }
  if (raw.api !== EXTENSION_CODE_API_VERSION) problems.push(`version d’interface attendue : ${EXTENSION_CODE_API_VERSION}`);
  if (problems.length > 0) {
    findings.push(blocking('execution', `Déclaration du code invalide : ${problems.join(' ; ')}.`));
    return undefined;
  }
  return { entry, sha256: sha, api: EXTENSION_CODE_API_VERSION };
}

/** Version de l'application réduite à MAJEUR.MINEUR.CORRECTIF (`0.3.0-beta` → `0.3.0`), ou `null`. */
export function normalizeAppVersion(appVersion: string): string | null {
  const m = /^(\d+\.\d+\.\d+)(?:[-+].*)?$/.exec(appVersion.trim());
  return m ? m[1]! : null;
}

/** Compatibilité avec cette version de l'application : version minimale et formats déclarés. */
export function checkCompatibility(manifest: ExtensionManifest, appVersion: string): ExtensionFinding[] {
  const findings: ExtensionFinding[] = [];
  const app = normalizeAppVersion(appVersion);
  if (SEMVER_PATTERN.test(manifest.compatibility.minAppVersion) && app !== null && compareSemver(app, manifest.compatibility.minAppVersion) < 0) {
    findings.push(
      blocking(
        'compatibility',
        `Cette extension demande Project OS ${manifest.compatibility.minAppVersion} ou plus récent ; cette application est en version ${appVersion} : mettez-la à jour pour installer l’extension.`,
      ),
    );
  }
  for (const [format, version] of Object.entries(manifest.compatibility.formats)) {
    const known = KNOWN_FORMATS[format];
    if (known === undefined) {
      findings.push(blocking('compatibility', `L’extension utilise le format « ${format} », inconnu de cette version du logiciel.`));
    } else if (version > known) {
      findings.push(blocking('compatibility', `L’extension utilise le format « ${format} » en version ${version} ; cette application lit jusqu’à la version ${known} : mettez-la à jour.`));
    }
  }
  return findings;
}

/** Entrée de l'archive avec l'empreinte de son contenu (calculée par l'appelant). */
export interface ArchiveEntryFact {
  name: string;
  size: number;
  sha256: string | null;
}

/**
 * Contrôle le contenu de l'archive par rapport au manifeste : fichiers exécutables, noms non sûrs, fichiers non
 * déclarés, fichiers manquants, empreintes. Retourne les constats (bloquants).
 */
export function checkArchive(manifest: ExtensionManifest, entries: ArchiveEntryFact[]): ExtensionFinding[] {
  const findings: ExtensionFinding[] = [];
  const declared = new Map(manifest.contributions.map((c) => [c.file, c]));
  const codeEntry = manifest.execution?.entry ?? null;
  const byName = new Map<string, ArchiveEntryFact>();
  for (const e of entries) {
    if (e.name.endsWith('/') && e.size === 0) {
      // Entrée « dossier » : rien n'est écrit sous son nom, mais un chemin non sûr trahit une archive fabriquée (C-I-10).
      if (!isSafeEntryName(e.name.slice(0, -1))) findings.push(blocking('unsafe_path', `L’archive contient un chemin non sûr (« ${e.name} ») : l’extension est refusée.`));
      continue;
    }
    if (!isSafeEntryName(e.name)) {
      findings.push(blocking('unsafe_path', `L’archive contient un chemin non sûr (« ${e.name} ») : l’extension est refusée.`));
      continue;
    }
    if (isExecutableName(e.name) && e.name !== codeEntry) {
      findings.push(
        blocking(
          'executable',
          `L’archive contient un fichier exécutable ou un script (« ${e.name} ») : seul le fichier de code déclaré par le champ « execution » est admis. Le code d’une extension se déclare seulement par le champ « execution » (un seul fichier code/….js, exécuté dans un environnement isolé).`, // R-17
        ),
      );
      continue;
    }
    if (byName.has(e.name)) {
      findings.push(blocking('duplicate_entry', `L’archive contient deux fois le fichier « ${e.name} ».`));
      continue;
    }
    byName.set(e.name, e);
    if (e.name !== EXTENSION_MANIFEST_FILE && e.name !== EXTENSION_SIGNATURE_FILE && e.name !== codeEntry && !declared.has(e.name)) {
      findings.push(blocking('undeclared', `Le fichier « ${e.name} » n’est pas déclaré dans le manifeste : l’extension a pu être modifiée, elle est refusée.`));
    }
  }
  if (manifest.execution) {
    const e = byName.get(manifest.execution.entry);
    if (!e) findings.push(blocking('missing_file', `Le fichier de code « ${manifest.execution.entry} » est absent de l’archive.`));
    else if (e.sha256 !== manifest.execution.sha256) {
      findings.push(blocking('checksum', `Le fichier de code « ${manifest.execution.entry} » ne correspond pas à son empreinte déclarée : il a été modifié après la création de l’extension.`));
    }
  }
  for (const c of manifest.contributions) {
    const e = byName.get(c.file);
    if (!e) {
      findings.push(blocking('missing_file', `Le fichier « ${c.file} » de la contribution « ${c.id} » est absent de l’archive.`, c.id));
    } else if (e.sha256 !== c.sha256) {
      findings.push(
        blocking('checksum', `Le fichier « ${c.file} » ne correspond pas à son empreinte déclarée : il a été modifié après la création de l’extension.`, c.id),
      );
    }
  }
  return findings;
}

/** Texte du manifeste : JSON indenté, lisible et comparable ligne à ligne. */
export function serializeManifest(manifest: ExtensionManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/** Contrôle des paramètres d'une extension à créer (identifiant, version, licence). */
export function checkNewManifestFields(p: { id: string; version: string; license?: string | undefined }): string[] {
  const problems: string[] = [];
  if (!EXTENSION_ID_PATTERN.test(p.id)) problems.push('Identifiant invalide : minuscules, chiffres, « _ » et « . », commençant par une lettre (ex. « partage.suivi_simple »).');
  if (!SEMVER_PATTERN.test(p.version)) problems.push('Version invalide : format MAJEUR.MINEUR.CORRECTIF attendu, par exemple 1.0.0.');
  if (p.license && !SPDX_PATTERN.test(p.license)) problems.push('Licence : indiquez un identifiant SPDX (ex. « CC-BY-4.0 », « MIT ») ou laissez vide.');
  return problems;
}

/**
 * Identifiant de contribution dérivé et borné (NOUVEAU-R3-1) : `base` s'il tient dans la limite, sinon sa troncature
 * suivie des 8 premiers caractères de `digest` (empreinte de ce qui identifie la contribution, fournie par l'appelant).
 * Stable pour une même contribution ; un identifiant dérivé ne fait jamais refuser une contribution valide.
 */
export function boundedContributionId(base: string, digest: string, max = CONTRIBUTION_ID_MAX): string {
  if (base.length <= max) return base;
  const suffix = `-${digest.slice(0, 8)}`;
  return `${base.slice(0, max - suffix.length).replace(/[-_.]+$/, '')}${suffix}`;
}

/** Fichier prévu dans l'archive d'une extension à créer, avec sa taille (connue ou estimée). */
export interface PlannedEntry {
  /** Contribution concernée, pour le message (ex. « modèle « Compte rendu » »). */
  label: string;
  size: number;
}

/**
 * Limites de l'archive contrôlées AVANT la création (NOUVEAU-R3-3), les mêmes qu'à l'inspection : taille de chaque
 * fichier, taille totale décompressée, nombre de fichiers. `entries` comprend le manifeste (NOUVEAU-R4-1). La taille de l'archive compressée n'est
 * connue qu'après écriture : elle est contrôlée à ce moment-là par l'appelant.
 */
export function checkPlannedEntries(entries: PlannedEntry[]): string[] {
  const problems: string[] = [];
  for (const e of entries) {
    if (e.size > EXTENSION_MAX_ENTRY_BYTES) {
      problems.push(`${e.label} dépasse la taille maximale d’un fichier d’extension (${EXTENSION_MAX_ENTRY_BYTES / 1024 / 1024} Mo).`);
    }
  }
  const total = entries.reduce((n, e) => n + e.size, 0);
  if (total > EXTENSION_MAX_TOTAL_BYTES) {
    problems.push(`Le contenu choisi dépasse la taille totale maximale d’une extension (${EXTENSION_MAX_TOTAL_BYTES / 1024 / 1024} Mo une fois décompressé).`);
  }
  if (entries.length > EXTENSION_MAX_ENTRIES) {
    problems.push(`Trop de contributions : une extension contient au plus ${EXTENSION_MAX_ENTRIES} fichiers, manifeste compris.`);
  }
  return problems;
}

/**
 * Identifiants de contribution dérivés, bornés et uniques (NOUVEAU-R4-4) : chaque identifiant est borné par
 * `boundedContributionId` ; un doublon (collision de l'empreinte courte après troncature) est numéroté `-2`, `-3`…
 * dans la limite de longueur, dans l'ordre des contributions : une contribution valide n'est jamais refusée pour son
 * identifiant.
 */
export function uniqueContributionIds(items: { base: string; digest: string }[], max = CONTRIBUTION_ID_MAX): string[] {
  const taken = new Set<string>();
  return items.map(({ base, digest }) => {
    const first = boundedContributionId(base, digest, max);
    let id = first;
    for (let n = 2; taken.has(id); n++) {
      const suffix = `-${n}`;
      id = `${first.slice(0, max - suffix.length)}${suffix}`;
    }
    taken.add(id);
    return id;
  });
}

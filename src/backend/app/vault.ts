/**
 * Coffre des secrets du poste — sélection et états (CH-87, SEC-01, décision propriétaire).
 *
 * Un **coffre chiffré sur tout poste** : trousseau du système (`safeStorage`, coffre `secrets.json`
 * existant) quand il existe ; sinon — ou par choix — un **coffre applicatif** `.posvault` chiffré par
 * mot de passe (enveloppe POSENC, `docs/formats/POSVAULT.md`). L'utilisateur peut aussi **déclarer ou
 * incorporer un coffre existant** (fichier choisi par lui, chemin gardé dans `vault.json`). Quand aucune
 * solution n'est retenue, il peut **accepter explicitement le risque** : secrets gardés non chiffrés au
 * repos (`secrets.plaintext.json`) et sauvegardes automatiques en clair — l'acceptation est tracée dans
 * le journal de l'espace (`security.vault.risk_accepted` / `security.vault.risk_revoked`, par l'appelant)
 * et dans les réglages du poste.
 *
 * États du coffre applicatif : absent, **verrouillé**, **déverrouillé**. Le mot de passe ne vit qu'en
 * mémoire (jamais sur disque, dans les journaux ni dans l'espace) ; un mot de passe faux, une
 * falsification ou une troncature rendent la même erreur normalisée POSENC — pas d'oracle. Verrouillé,
 * les opérations de secret rendent `vaultLockedError` (`details.vaultLocked`) : déverrouillage paresseux,
 * jamais de repli en clair.
 *
 * Temporisation anti-force-brute (CH-95, constat CH-90-C-6, option actée) : chaque échec de vérification
 * impose une fenêtre d'attente croissante AVANT la tentative suivante (`details.retryAfterMs`), état en
 * mémoire de session par chemin de coffre — voir le bloc dédié plus bas et `docs/formats/POSVAULT.md`.
 *
 * `DelegatingSecretStore` : la racine injectée partout (`ModuleContext.secrets`, `beforeMigrate`) ; les
 * vues scoppées (`scopedSecrets`) la capturent et restent valides quand le coffre actif change en cours
 * de session — chaque appel est routé vers le coffre courant.
 */
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, realpathSync } from 'node:fs';
import { hardenFile, stationAclNotices } from '../util/acl';
import { readBoundedFile } from '../util/bounded-file';
import { writePrivateFileDurable } from '../util/files';
import { sha256 } from '../util/hash';
import { basename, dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import type { VaultApi, VaultStatus, VaultStatusInfo } from '../../core/contracts/api/vault';
import { PosError } from '../../core/contracts/errors';
import { encryptPayload, peekPosencHeader, PosencReader } from '../modules/backup/crypto';
import { plural } from '../../core/domain/text';
import type { Handlers } from '../modules/types';
import type { Clock } from '../workspace/session';
import { assertSecretKey, FileSecretStore, isVaultLockedError, vaultLockedError, type SecretCipher, type SecretStore } from './secrets';

/* ------------------------------------------------------------------ constantes */

/** Coffre applicatif par défaut, dans les réglages du poste. */
export const DEFAULT_VAULT_FILE = 'secrets.posvault';
/** Secrets gardés non chiffrés sous acceptation de risque tracée. */
export const PLAINTEXT_SECRETS_FILE = 'secrets.plaintext.json';
/** Réglage du coffre (déclaration + acceptation), dans les réglages du poste, privé 0o600. */
export const VAULT_CONFIG_FILE = 'vault.json';

/** Bornes du contenu du coffre : un coffre tient des secrets, pas des mégaoctets (revue SEC-D-7). */
const VAULT_PAYLOAD_MAX_BYTES = 4 * 1024 * 1024;
const VAULT_SECRETS_MAX = 5000;
/**
 * Taille au-delà de laquelle le fichier d'un coffre n'est pas relu pour en prendre l'empreinte : contenu de 4 Mio au
 * plus, enveloppe POSENC (en-tête, longueur et étiquette de chaque bloc) comprise, avec marge. Un fichier plus gros
 * n'est jamais gardé en mémoire : chaque accès le relit et le déchiffre, ou le refuse.
 */
const VAULT_FILE_MAX_BYTES = VAULT_PAYLOAD_MAX_BYTES + 1024 * 1024;

/* ------------------------------------------------- temporisation du déverrouillage (CH-95) */

/**
 * Retard progressif anti-force-brute (CH-95, constat CH-90-C-6, option actée par la coordination) :
 * chaque échec de vérification d'un mot de passe (`unlock`) impose une fenêtre d'attente croissante
 * appliquée AVANT la tentative suivante — 0,5 s, 1 s, 2 s, 4 s, 8 s, 16 s puis 30 s plafond. Pendant
 * la fenêtre, la tentative est refusée **sans dérivation** (`VALIDATION` + `details.retryAfterMs`,
 * message annonçant l'attente restante, jamais le nombre d'échecs) : mot de passe juste ou faux y
 * rendent la même erreur — aucun oracle, aucun coût scrypt brûlé sur une tentative refusée.
 *
 * État **en mémoire de session seulement**, indexé par chemin de coffre résolu : il survit à `lock()`
 * (un verrouillage n'est pas une échappatoire), à `forget()` puis nouvelle déclaration et à toute
 * reconstruction du magasin ; il est remis à zéro par un déverrouillage réussi et disparaît au
 * redémarrage du processus. Limite assumée (`docs/formats/POSVAULT.md`) : relancer l'application
 * réinitialise le compteur — la vraie défense reste le coût scrypt de chaque essai (N = 2^17 depuis la
 * décision 4C : environ 0,5 s sous Node, 1 s sous Electron, mesuré le 2026-10-15 ; un coffre écrit avant 4C garde N = 2^15, ~0,1 s par essai, jusqu'à sa prochaine écriture : aucun rechiffrement au déverrouillage) et un mot de passe robuste ; une copie du fichier attaquée hors-ligne échappe à toute temporisation.
 */
const UNLOCK_DELAY_BASE_MS = 500;
const UNLOCK_DELAY_MAX_MS = 30_000;

/** Délai ouvrant après le n-ième échec consécutif (`failures` ≥ 1) : doublement borné au plafond. */
const unlockDelayMs = (failures: number) => Math.min(UNLOCK_DELAY_BASE_MS * 2 ** (failures - 1), UNLOCK_DELAY_MAX_MS);

interface UnlockDelayState {
  /** Échecs de vérification consécutifs en session (jamais rendu, journalisé ni persisté). */
  failures: number;
  /** Instant (ms, horloge injectable) avant lequel toute tentative est refusée sans dérivation. */
  nextAllowedAt: number;
}

/** Fenêtres par chemin de coffre : vit et meurt avec le processus, jamais écrite sur disque. */
const unlockDelays = new Map<string, UnlockDelayState>();

/**
 * Libellé normalisé d'un chemin de coffre pour la fenêtre d'attente : sous Windows, préfixe `\\?\` retiré et casse
 * repliée (NTFS ne distingue pas `C:\X\S.posvault` de `c:\x\s.posvault`).
 */
export function normalizeThrottlePath(path: string, platform: NodeJS.Platform = process.platform): string {
  return platform === 'win32' ? path.replace(/^\\\\\?\\/, '').toLowerCase() : path;
}

/**
 * Clé de la fenêtre d'attente d'un coffre : le **même fichier** désigné sous un autre libellé (casse, préfixe `\\?\`,
 * nom court 8.3, lien) garde le même compteur — `forget` puis `declare` sous un alias ne repart plus de zéro (revue du
 * 2026-10-14 zone 1 m-1). Chemin réel quand le fichier existe (`realpath` natif : liens et noms courts résolus).
 */
function unlockThrottleKey(file: string): string {
  let path = resolve(file);
  try {
    path = realpathSync.native(path);
  } catch {
    /* fichier absent : chemin résolu (aucun essai n'a lieu sur un fichier absent) */
  }
  return normalizeThrottlePath(path);
}

/**
 * Refus « fenêtre d'attente » : `VALIDATION` comme toute erreur du coffre ; `retryAfterMs` donne au
 * renderer l'attente restante (affichage/compte à rebours) sans révéler le nombre d'échecs.
 */
const unlockDelayedError = (retryAfterMs: number) =>
  new PosError(
    'VALIDATION',
    `Trop de tentatives de déverrouillage rapprochées : patientez encore ${Math.max(1, Math.ceil(retryAfterMs / 1000))} s avant de réessayer.`,
    { retryAfterMs },
  );

/**
 * Clé de secret masquée pour erreurs et journal (CH-101) : le module reste lisible et les deux
 * premiers caractères du nom aident à reconnaître l'entrée, mais la clé complète — qui peut porter
 * un identifiant de compte ou de connexion — n'est jamais rendue (`providers/op***`).
 */
const maskSecretKey = (key: string): string => {
  const slash = key.indexOf('/');
  if (slash < 0) return '***';
  return `${key.slice(0, slash + 1)}${key.slice(slash + 1, slash + 3)}***`;
};

/* ------------------------------------------------------------------ coffre applicatif (.posvault) */

interface VaultPayload {
  version: 1;
  secrets: Record<string, string>;
}

/** Contenu du coffre non conforme (forme, bornes, valeurs) : jamais lu comme vide, jamais réécrit. */
const invalidVaultPayload = (path: string) =>
  new PosError('VALIDATION', 'Le contenu du coffre n’est pas conforme au format attendu : il n’a pas été modifié.', { path });

function parseVaultPayload(text: string, path: string): VaultPayload {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw invalidVaultPayload(path);
  }
  const p = raw as { version?: unknown; secrets?: unknown } | null;
  if (p === null || typeof p !== 'object' || p.version !== 1 || p.secrets === null || typeof p.secrets !== 'object' || Array.isArray(p.secrets)) {
    throw invalidVaultPayload(path);
  }
  const entries = Object.entries(p.secrets as Record<string, unknown>);
  if (entries.length > VAULT_SECRETS_MAX) throw invalidVaultPayload(path);
  for (const [k, v] of entries) {
    // Même règle de clés que le coffre du système et valeurs texte seulement : autre chose n'est pas un coffre.
    try {
      assertSecretKey(k);
    } catch {
      throw invalidVaultPayload(path);
    }
    if (typeof v !== 'string') throw invalidVaultPayload(path);
  }
  return { version: 1, secrets: Object.fromEntries(entries) as Record<string, string> };
}

/**
 * Coffre applicatif : fichier `.posvault` — enveloppe POSENC genre `vault` dont le contenu chiffré est le
 * JSON `{ version: 1, secrets }`. États : absent, verrouillé, déverrouillé. `available()` rend vrai dès que
 * le fichier existe — un coffre déclaré peut garder des secrets, le verrouillage se paie par l'erreur
 * dédiée `vaultLockedError` sur chaque opération (déverrouillage paresseux ; `SecretStore.available`,
 * contrat CH-87). Depuis `641c5bed` (décision 4C), le contenu déchiffré est gardé en mémoire tant que le coffre
 * est déverrouillé, avec l'empreinte SHA-256 des octets du fichier dont il vient : chaque accès relit le fichier en
 * entier, sans dérivation (coût proportionnel à sa taille, voir `fileDigest`), et compare l'empreinte ; un fichier
 * modifié ailleurs, altéré sur place ou remplacé est relu, seule l'écriture redérive, `lock()` oublie mot de passe et
 * contenu. Un vidage de la mémoire du processus déverrouillé révèle donc les secrets (comme il révélait déjà le mot de
 * passe).
 */
export class AppVaultSecretStore implements SecretStore {
  private password: string | null = null;
  /**
   * Contenu déchiffré gardé tant que le coffre est déverrouillé, avec l'empreinte SHA-256 des **octets** du fichier dont
   * il vient (décision 4C du 2026-10-15) : chaque lecture du fichier dérive la clé en scrypt N = 2^17, environ 1 s sous
   * Electron, en synchrone dans le processus principal. Le synchroniseur lit son jeton à chaque requête : sans ce
   * contenu gardé, les requêtes dépassaient leur délai. Le mot de passe est déjà en mémoire pendant le déverrouillage :
   * garder le contenu ne change pas ce qu'un accès à la mémoire révèle. Le contenu gardé n'est servi qu'après une
   * relecture du fichier dont l'empreinte est égale : jamais les métadonnées (nœud, taille, date), qui ne distinguent
   * pas un fichier altéré sur place dont la date n'a pas bougé. Constaté sur le poste Windows hébergé (windows-2022,
   * 2026-10-15) : `set` sur un coffre altéré sur place ne levait aucune erreur (et, d'après le code, réécrivait le
   * coffre). Mécanisme probable, établi par élimination et non mesuré sous Windows : nœud et taille sont constants par
   * construction, seule la date pouvait coïncider — date NTFS au pas d'horloge, l'altération suivant l'écriture de
   * quelques millisecondes ; reproduit sous Linux en figeant la date. Tout fichier réécrit ailleurs (autre instance,
   * copie, restauration, altération) a d'autres octets et est relu ; `lock()` oublie le contenu.
   */
  private cache: { digest: string; payload: VaultPayload } | null = null;
  /** Horloge milliseconde de la temporisation (injectable en essai ; horloge réelle par défaut). */
  private readonly now: () => number;
  /** Appelé après chaque écriture réussie du fichier (re-durcissement NTFS d'un coffre hors des réglages). */
  private readonly afterWrite: ((file: string) => void) | null;

  constructor(readonly file: string, opts?: { now?: () => number; afterWrite?: (file: string) => void }) {
    this.now = opts?.now ?? (() => Date.now());
    this.afterWrite = opts?.afterWrite ?? null;
  }

  /** Le fichier du coffre existe-t-il (déclaré ou créé puis disparu : `false`). */
  exists(): boolean {
    return existsSync(this.file);
  }

  get locked(): boolean {
    return this.password === null;
  }

  /** Un coffre déclaré peut garder des secrets, y compris verrouillé (voir l'en-tête du fichier). */
  available(): boolean {
    return this.exists();
  }

  /** Crée le coffre (refus `CONFLICT` si le fichier existe — jamais réécrit) et le déverrouille. */
  create(password: string): void {
    if (existsSync(this.file)) {
      throw new PosError('CONFLICT', 'Un fichier existe déjà à cet emplacement : rien n’a été écrasé.', { path: this.file });
    }
    this.writePayload({ version: 1, secrets: {} }, password);
    this.password = password;
  }

  /**
   * Déverrouille : mot de passe faux = falsification, une seule erreur normalisée POSENC.
   * Temporisation CH-95 : des échecs enregistrés en session pour ce fichier imposent la fenêtre
   * d'attente AVANT la dérivation — la tentative trop rapprochée est refusée (`details.retryAfterMs`,
   * juste ou faux indiscernables) ; chaque échec réel allonge la fenêtre suivante, un succès la purge.
   */
  unlock(password: string): void {
    const key = unlockThrottleKey(this.file);
    const pending = unlockDelays.get(key);
    const now = this.now();
    if (pending !== undefined && now < pending.nextAllowedAt) {
      throw unlockDelayedError(pending.nextAllowedAt - now);
    }
    try {
      this.loadPayload(password);
    } catch (e) {
      // Seul un échec de vérification (VALIDATION : mot de passe faux, falsification, contenu non
      // conforme) compte — un fichier absent (NOT_FOUND) n'a rien à forcer. Le refus d'attente ci-dessus
      // ne compte pas non plus : la fenêtre est fixe, jamais prolongée par les tentatives refusées.
      if (PosError.is(e) && e.code === 'VALIDATION') {
        const failures = (unlockDelays.get(key)?.failures ?? 0) + 1;
        // Fenêtre comptée depuis l'échec, pas depuis la tentative : la dérivation (scrypt N = 2^17, ~1 s sous
        // Electron, décision 4C) dépasse la première fenêtre ; comptée depuis le début, elle serait déjà échue.
        unlockDelays.set(key, { failures, nextAllowedAt: this.now() + unlockDelayMs(failures) });
      }
      throw e;
    }
    unlockDelays.delete(key); // succès : compteur remis à zéro.
    this.password = password;
  }

  /** Verrouille : ni le mot de passe ni le contenu déchiffré ne restent en mémoire. */
  lock(): void {
    this.password = null;
    this.cache = null;
  }

  private requirePassword(): string {
    if (this.password === null) throw vaultLockedError();
    return this.password;
  }

  private requireFile(): void {
    if (!this.exists()) {
      throw new PosError('NOT_FOUND', 'Le fichier du coffre déclaré est introuvable : il a peut-être été déplacé ou supprimé. Déclarez son nouvel emplacement ou retirez la déclaration.', { path: this.file });
    }
  }

  /** `NOT_FOUND` de la couche POSENC dit « sauvegarde » : le message du coffre nomme le bon objet. */
  private openReader(password: string): PosencReader {
    try {
      return PosencReader.openSync(this.file, { password });
    } catch (e) {
      if (PosError.is(e) && e.code === 'NOT_FOUND') {
        throw new PosError('NOT_FOUND', 'Le fichier du coffre est introuvable ou illisible : il a peut-être été déplacé ou supprimé.', { path: this.file });
      }
      throw e;
    }
  }

  private readPayload(password: string): VaultPayload {
    const reader = this.openReader(password);
    try {
      if (reader.header.kind !== 'vault') {
        throw new PosError('VALIDATION', 'Ce fichier chiffré n’est pas un coffre Project OS : déclarez un fichier « .posvault ».', { path: this.file });
      }
      if (reader.size > VAULT_PAYLOAD_MAX_BYTES) throw invalidVaultPayload(this.file);
      return parseVaultPayload(reader.readAt(0, reader.size).toString('utf8'), this.file);
    } finally {
      reader.close();
    }
  }

  /**
   * Empreinte SHA-256 des octets que le fichier a **maintenant** (relus à chaque appel) ; `null` quand ils ne peuvent
   * être relus : fichier absent, illisible, qui n'est pas un fichier ordinaire, trop gros ou modifié pendant la lecture.
   * Coût à chaque accès proportionnel à la taille du fichier (lecture complète, SHA-256, une allocation de cette taille) :
   * mesuré sous Linux (Node 22, tmpfs, 2026-10-16) à environ 0,04 ms pour un coffre de quelques Kio, 5 ms pour 1 Mio et
   * 19 ms pour 3,9 Mo, près de la borne — contre environ 1 s par dérivation scrypt. Non mesuré sous Windows ni sur un
   * dossier réseau. Hypothèse non essayée : sous Windows, un processus qui tient le fichier sans partage en lecture rend
   * `null` ici, donc une relecture par `PosencReader` qui échoue aussi — une erreur, jamais le contenu gardé.
   */
  private fileDigest(): string | null {
    try {
      return sha256(readBoundedFile(this.file, VAULT_FILE_MAX_BYTES, 'Le fichier du coffre'));
    } catch {
      return null;
    }
  }

  /**
   * Lit et déchiffre le fichier, puis garde son contenu avec l'empreinte de ses octets. L'empreinte est relevée avant
   * et après la dérivation : un fichier modifié pendant la lecture n'est pas gardé (il serait relu à l'accès suivant).
   * Limite connue, non fermée : l'empreinte vient d'une lecture distincte de celle que `PosencReader` déchiffre. Un
   * remplacement « ABA » pendant la dérivation (autre coffre valide sous le même mot de passe, puis retour octet pour
   * octet au fichier d'origine avant la seconde empreinte) ferait garder le contenu de l'autre coffre sous l'empreinte du
   * premier ; il suppose un accès en écriture au fichier, et la validation par métadonnées d'avant avait la même
   * fenêtre. La fermer demanderait de déchiffrer le tampon dont l'empreinte a été prise. Hors ce cas, la seconde
   * empreinte est redondante avec le contrôle de l'accès suivant ; d'après la relecture indépendante du correctif, une
   * mutation qui la retire passe les suites unitaires du coffre (aucun essai ne la couvre seule).
   */
  private loadPayload(password: string): VaultPayload {
    const digest = this.fileDigest();
    const payload = this.readPayload(password);
    this.cache = digest !== null && digest === this.fileDigest() ? { digest, payload: structuredClone(payload) } : null;
    return payload;
  }

  /**
   * Contenu courant : celui gardé si les octets du fichier sont ceux dont il vient — vérifié par une relecture à chaque
   * appel, jamais par les métadonnées —, sinon relu. Une copie : l'appelant la modifie.
   */
  private currentPayload(password: string): VaultPayload {
    if (this.cache !== null && this.cache.digest === this.fileDigest()) return structuredClone(this.cache.payload);
    return this.loadPayload(password);
  }

  private writePayload(payload: VaultPayload, password: string): void {
    const text = JSON.stringify(payload);
    if (Buffer.byteLength(text, 'utf8') > VAULT_PAYLOAD_MAX_BYTES) {
      throw new PosError('VALIDATION', 'Le coffre dépasse la taille attendue : écriture refusée, rien n’a été modifié.', { path: this.file });
    }
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    // Écriture durable (fsync avant renommage, revue zone 1 m-5) : une coupure ne laisse jamais un coffre vide.
    this.cache = null;
    const bytes = encryptPayload('vault', password, Buffer.from(text, 'utf8'));
    writePrivateFileDurable(this.file, bytes);
    // Empreinte des octets écrits ; le contenu gardé n'est servi qu'après relecture du fichier et égalité des empreintes.
    this.cache = { digest: sha256(bytes), payload: structuredClone(payload) };
    // Le renommage a remplacé le fichier par le temporaire, né dans le dossier du coffre avec les droits de ce dossier.
    this.afterWrite?.(this.file);
  }

  /**
   * Contenu **relu du fichier** (dérivation et déchiffrement), hors contenu gardé, qui est alors rafraîchi. Pour la
   * vérification de la migration depuis `secrets.json` : le retrait d'une entrée d'origine exige que la valeur soit
   * lisible dans le fichier, non seulement en mémoire (contre-revue indépendante du 2026-10-15).
   */
  readStoredSecrets(): Record<string, string> {
    this.requireFile();
    return { ...this.loadPayload(this.requirePassword()).secrets };
  }

  set(key: string, value: string): void {
    assertSecretKey(key);
    this.requireFile();
    const password = this.requirePassword();
    const payload = this.currentPayload(password);
    payload.secrets[key] = value;
    this.writePayload(payload, password);
  }

  get(key: string): string | null {
    assertSecretKey(key);
    this.requireFile();
    const password = this.requirePassword();
    return this.currentPayload(password).secrets[key] ?? null;
  }

  delete(key: string): boolean {
    assertSecretKey(key);
    this.requireFile();
    const password = this.requirePassword();
    const payload = this.currentPayload(password);
    if (!(key in payload.secrets)) return false;
    delete payload.secrets[key];
    this.writePayload(payload, password);
    return true;
  }

  keys(prefix = ''): string[] {
    this.requireFile();
    const password = this.requirePassword();
    return Object.keys(this.currentPayload(password).secrets)
      .filter((k) => k.startsWith(prefix))
      .sort();
  }
}

/* ------------------------------------------------------------------ coffre délégué et repli */

/** Coffre racine injecté partout : route chaque appel vers le coffre actif courant (changement en session). */
export class DelegatingSecretStore implements SecretStore {
  constructor(public current: SecretStore) {}
  available(): boolean {
    return this.current.available();
  }
  set(key: string, value: string): void {
    this.current.set(key, value);
  }
  get(key: string): string | null {
    return this.current.get(key);
  }
  delete(key: string): boolean {
    return this.current.delete(key);
  }
  keys(prefix?: string): string[] {
    return this.current.keys(prefix);
  }
}

/** SEC-001 : inventaire local non secret, indépendant du coffre déclaré et des espaces ouverts. */
class AccountCodeProtections {
  private keys = new Set<string>();
  private cleared = new Set<string>();
  private observed = new Set<string>();
  constructor(private readonly file: string) {
    if (!existsSync(file)) return;
    try {
      const value = z.strictObject({ version: z.literal(1), keys: z.array(z.string().startsWith('access/pin.')).max(5000), cleared: z.array(z.string().startsWith('access/pin.')).max(5000).default([]), observed: z.array(z.string()).max(5000) }).parse(JSON.parse(readFileSync(file, 'utf8')));
      this.keys = new Set(value.keys);
      this.cleared = new Set(value.cleared);
      this.observed = new Set(value.observed);
    } catch {
      throw new PosError('VALIDATION', 'Le registre local des protections de comptes est illisible. Restaurez ce fichier depuis une sauvegarde du poste ; il ne peut pas être ignoré comme un registre vide.', { path: file });
    }
  }
  has(key: string): boolean { return this.keys.has(key); }
  wasCleared(key: string): boolean { return this.cleared.has(key); }
  list(): string[] { return [...this.keys]; }
  known(source: string): boolean { return this.observed.has(source); }
  remember(key: string): void {
    if (!key.startsWith('access/pin.') || this.keys.has(key)) return;
    const wasCleared = this.cleared.delete(key);
    this.keys.add(key);
    try { this.save(); } catch (e) { this.keys.delete(key); if (wasCleared) this.cleared.add(key); throw e; }
  }
  forget(key: string): void {
    if (!key.startsWith('access/pin.')) return;
    const previous = this.keys.delete(key);
    const alreadyCleared = this.cleared.has(key);
    this.cleared.add(key);
    try { this.save(); } catch (e) { if (previous) this.keys.add(key); if (!alreadyCleared) this.cleared.delete(key); throw e; }
  }
  observe(source: string, keys: string[]): void {
    const previousKeys = new Set(this.keys);
    const previousObserved = new Set(this.observed);
    const previousCleared = new Set(this.cleared);
    let changed = !this.observed.has(source);
    for (const key of keys) {
      if (key.startsWith('access/pin.') && !this.keys.has(key) && !this.cleared.has(key)) { this.keys.add(key); changed = true; }
    }
    this.observed.add(source);
    if (changed) {
      try { this.save(); } catch (e) { this.keys = previousKeys; this.observed = previousObserved; this.cleared = previousCleared; throw e; }
    }
  }
  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, JSON.stringify({ version: 1, keys: [...this.keys].sort(), cleared: [...this.cleared].sort(), observed: [...this.observed].sort() }));
  }
}

/** La disparition du vérificateur ne signifie jamais que le compte n'a pas de code. */
class ProtectedAccountSecretStore implements SecretStore {
  constructor(private readonly target: SecretStore, private readonly protections: AccountCodeProtections) {}
  available(): boolean { return this.target.available(); }
  get(key: string): string | null {
    // Métadonnée réservée à access, jamais un secret ni une clé écrite dans le coffre. Un retrait autorisé
    // doit aussi être reconnu dans une autre copie locale de l'espace portant les mêmes identifiants.
    if (key.startsWith('access/pin-cleared.')) return this.protections.wasCleared(`access/pin.${key.slice('access/pin-cleared.'.length)}`) ? '1' : null;
    const value = this.target.get(key);
    if (value !== null) this.protections.remember(key);
    else if (this.protections.has(key)) {
      throw new PosError('VALIDATION', 'Le code de ce compte est absent du coffre actif ; sa protection sur ce poste est conservée. Rétablissez le coffre d’origine ou utilisez un autre gestionnaire autorisé.', { accountCode: 'missing-verifier' });
    }
    return value;
  }
  set(key: string, value: string): void {
    // Marquer avant l'écriture du secret : un arrêt entre les deux doit rester fermé, jamais effacer la protection.
    const previous = this.protections.has(key);
    if (this.target.available()) this.protections.remember(key);
    try { this.target.set(key, value); } catch (e) {
      if (!previous) this.protections.forget(key);
      throw e;
    }
    this.protections.remember(key);
  }
  delete(key: string): boolean {
    const deleted = this.target.delete(key);
    this.protections.forget(key); // uniquement via l'opération autorisée de retrait, jamais par changement de coffre.
    return deleted;
  }
  keys(prefix = ''): string[] {
    const keys = this.target.keys(prefix);
    for (const key of keys) this.protections.remember(key);
    return [...new Set([...keys, ...this.protections.list().filter((key) => key.startsWith(prefix))])].sort();
  }
}

/** Chiffrement « identité » : le stockage en clair n'existe que sous acceptation de risque tracée. */
const plaintextCipher = (): SecretCipher => ({
  available: () => true,
  encrypt: (plain) => Buffer.from(plain, 'utf8'),
  decrypt: (encrypted) => encrypted.toString('utf8'),
});

/**
 * Aucun coffre en service (ni OS, ni applicatif, ni acceptation) : les écritures sont refusées avec un
 * message qui guide vers le choix — jamais d'écriture en clair silencieuse ; lectures et liste vides.
 * Sert aussi de trousseau OS « absente » (aiguillage de développement `PROJECT_OS_NO_KEYRING`).
 */
export const refusedSecrets = (): SecretStore => ({
  available: () => false,
  set: () => {
    throw new PosError(
      'UNSUPPORTED',
      'Aucun coffre chiffré n’est en service sur ce poste : créez ou déclarez un coffre applicatif dans « Coffre des secrets », ou acceptez explicitement le risque « sans coffre » (choix tracé dans le journal). Rien n’a été enregistré.',
    );
  },
  get: () => null,
  delete: () => false,
  keys: () => [],
});

/* ------------------------------------------------------------------ réglage persisté (vault.json) */

const VaultConfigSchema = z.object({
  version: z.literal(1),
  vault: z.object({ kind: z.literal('app-vault'), path: z.string() }).nullable(),
  risk: z.object({ acceptedAt: z.string() }).nullable(),
});
type VaultConfig = z.infer<typeof VaultConfigSchema>;
const VAULT_CONFIG_DEFAULTS: VaultConfig = { version: 1, vault: null, risk: null };

/** État du coffre tel que le crochet `beforeMigrate` le consomme (`BeforeMigrateInput.vault`, CH-87). */
export interface VaultAvailability {
  /** Coffre chiffré prêt (trousseau OS ou applicatif déverrouillé) : la clé d'espace y est gardée. */
  usable: boolean;
  /** Coffre applicatif déclaré mais verrouillé : l'opération rend l'erreur « verrouillé », jamais le repli. */
  locked: boolean;
  /** Acceptation tracée en vigueur : le repli en clair est permis et journalisé. */
  riskAccepted: boolean;
}

export interface VaultManagerOptions {
  settingsDir: string;
  /** Coffre du système (safeStorage ou équivalent de test) : le « trousseau OS » de l'interface. */
  osStore: SecretStore;
  /**
   * Magasin-fichier historique `secrets.json` (repli fichier / trousseau dégradé `basic_text`) :
   * source de la migration guidée `vault.migrateSecrets` (CH-101). Optionnel ; à défaut, `osStore`
   * est repris quand c'en est un (`FileSecretStore`) — le câblage ordinaire de `main.ts`.
   */
  legacyStore?: FileSecretStore;
  /**
   * Anomalies du durcissement NTFS du dossier des réglages relevées par le processus principal avant la
   * construction (`hardenStationStorage`, CH-102) : rendues par `vault.status` pour la bannière du poste.
   */
  storageWarnings?: readonly string[];
  clock?: Clock;
}

export class VaultManager {
  /** Racine injectée partout (`scopedSecrets`) : suit le coffre actif. */
  readonly store: DelegatingSecretStore;
  private readonly configFile: string;
  private readonly plaintext: FileSecretStore;
  private readonly refused = refusedSecrets();
  private readonly legacy: FileSecretStore | null;
  private readonly accountProtections: AccountCodeProtections;
  private config: VaultConfig;
  private appVault: AppVaultSecretStore | null = null;
  /** `vault.json` présent mais illisible au lancement : dit dans l'état du coffre, jamais une remise à zéro muette. */
  private configIssue: string | null = null;
  /** Anomalie du dernier re-durcissement NTFS d'un coffre hors des réglages, après écriture (`rehardenExternalVault`). */
  private vaultAclWarning: string | null = null;
  /** Dernières lignes `[securite]` affichées pour ce re-durcissement (une même anomalie n'est pas répétée à chaque écriture). */
  private vaultAclConsole = '';

  constructor(private readonly opts: VaultManagerOptions) {
    this.configFile = join(opts.settingsDir, VAULT_CONFIG_FILE);
    this.accountProtections = new AccountCodeProtections(join(opts.settingsDir, 'account-code-protections.json'));
    this.plaintext = new FileSecretStore(join(opts.settingsDir, PLAINTEXT_SECRETS_FILE), plaintextCipher());
    this.legacy = opts.legacyStore ?? (opts.osStore instanceof FileSecretStore ? opts.osStore : null);
    this.config = this.loadConfig();
    if (this.config.vault !== null) this.appVault = this.newAppVault(this.config.vault.path);
    this.store = new DelegatingSecretStore(new ProtectedAccountSecretStore(this.activeStore(), this.accountProtections));
    // Un coffre ancien verrouillé/illisible reste indéterminé. Le statut et la reprise restent accessibles ;
    // toute bascule rejoue l'inventaire et rend l'erreur tant qu'il n'est pas établi.
    try { this.observeAccountProtections(); } catch { /* inventaire inconnu, jamais marqué comme vide */ }
  }

  private now(): string {
    return (this.opts.clock ?? (() => new Date()))().toISOString();
  }

  /** Horloge milliseconde partagée avec la temporisation CH-95 des coffres qu'il construit. */
  private nowMs(): number {
    return this.opts.clock === undefined ? Date.now() : this.opts.clock().getTime();
  }

  /**
   * Coffre applicatif au chemin donné. Hors du dossier des réglages (même règle que `hardenStationStorage` : dossier
   * parent autre que `settingsDir`), il est **re-durci après chaque écriture** (création, secret posé ou retiré) :
   * l'écriture durable passe par un temporaire créé dans le dossier du coffre puis renommé sur lui, et ce temporaire
   * porte les droits de ce dossier (Administrateurs, Utilisateurs… selon l'emplacement choisi). Sans cela, l'ACL posée
   * au démarrage était perdue dès la première écriture de la session (relecture croisée du 2026-10-16). Dans le
   * dossier des réglages, l'héritage du dossier durci suffit.
   */
  private newAppVault(path: string): AppVaultSecretStore {
    const external = resolve(dirname(path)) !== resolve(this.opts.settingsDir);
    return new AppVaultSecretStore(path, { now: () => this.nowMs(), ...(external ? { afterWrite: (file: string) => this.rehardenExternalVault(file) } : {}) });
  }

  /**
   * Re-durcissement NTFS d'un coffre hors des réglages après une écriture (`hardenFile` : sans effet hors Windows, jamais
   * d'exception). Dit comme au démarrage (`stationAclNotices`) : ligne `[securite]` sur la console quand elle change,
   * anomalie rendue par `vault.status` (bannière) jusqu'à une écriture suivante re-durcie sans anomalie. Coût sous
   * Windows : une pose et une relecture `icacls` par écriture, à côté de la dérivation scrypt de l'écriture. Limite :
   * entre le renommage et ce re-durcissement, le fichier porte les droits de son dossier ; son contenu reste chiffré.
   */
  private rehardenExternalVault(file: string): void {
    const notices = stationAclNotices([{ path: file, ...hardenFile(file) }]);
    const consoleText = notices.console.join('\n');
    if (consoleText !== '' && consoleText !== this.vaultAclConsole) for (const line of notices.console) console.warn(line);
    this.vaultAclConsole = consoleText;
    this.vaultAclWarning = notices.warnings[0] ?? null;
  }

  private loadConfig(): VaultConfig {
    if (!existsSync(this.configFile)) return structuredClone(VAULT_CONFIG_DEFAULTS);
    try {
      const parsed = VaultConfigSchema.safeParse(JSON.parse(readFileSync(this.configFile, 'utf8')));
      if (parsed.success) return parsed.data;
    } catch {
      /* illisible : traité ci-dessous */
    }
    // Revue du 2026-10-14 zone 1 m-7 : fail-closed (aucun coffre déclaré, aucun risque accepté), mais jamais en silence.
    // Le fichier est gardé à côté avant que la prochaine écriture ne le remplace ; l'état du coffre le dit.
    const kept = `${this.configFile}.illisible-${this.now().replace(/[:.]/g, '-')}`;
    let keptNote = '';
    try {
      copyFileSync(this.configFile, kept);
      keptNote = ` Une copie a été gardée : « ${kept} ».`;
    } catch {
      /* copie impossible : le message le dit sans chemin */
      keptNote = ' La copie de sauvegarde du fichier a échoué.';
    }
    this.configIssue = `La déclaration du coffre (« ${this.configFile} ») est illisible : aucun coffre déclaré ni risque accepté n’a été repris — redéclarez votre coffre « .posvault ».${keptNote}`;
    return structuredClone(VAULT_CONFIG_DEFAULTS);
  }

  private saveConfig(): void {
    mkdirSync(dirname(this.configFile), { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.configFile, JSON.stringify(this.config, null, 2));
  }

  /** Coffre actif : applicatif déclaré (verrouillé ou non), sinon trousseau OS, sinon clair accepté, sinon refus. */
  private activeStore(): SecretStore {
    if (this.appVault !== null) return this.appVault;
    if (this.opts.osStore.available()) return this.opts.osStore;
    if (this.config.risk !== null) return this.plaintext;
    return this.refused;
  }

  private protectionSource(): string {
    return this.config.vault ? `app:${resolve(this.config.vault.path)}` : this.opts.osStore.available() ? 'os' : this.config.risk ? 'plaintext' : 'none';
  }

  private observeAccountProtections(): void {
    if (this.legacy) this.accountProtections.observe('legacy-file', this.legacy.keys('access/pin.'));
    const source = this.protectionSource();
    try {
      this.accountProtections.observe(source, this.activeStore().keys('access/pin.'));
    } catch (e) {
      // Un coffre déjà inventorié est sûr à retirer même verrouillé : toutes ses poses passent par le proxy.
      if (isVaultLockedError(e) && this.accountProtections.known(source)) return;
      throw e;
    }
  }

  private refresh(): void {
    this.store.current = new ProtectedAccountSecretStore(this.activeStore(), this.accountProtections);
  }

  status(): VaultStatusInfo {
    const status: VaultStatus =
      this.appVault !== null
        ? this.appVault.locked
          ? 'app-vault-locked'
          : 'app-vault-unlocked'
        : this.opts.osStore.available()
          ? 'os-keyring'
          : this.config.risk !== null
            ? 'risk-accepted'
            : 'none';
    let plaintextKeys: number;
    try {
      plaintextKeys = this.plaintext.keys().length;
    } catch {
      plaintextKeys = -1; // fichier en clair illisible : signalé par la valeur sentinelle, jamais relu comme vide.
    }
    let legacyKeys: number;
    try {
      legacyKeys = this.legacy?.keys().length ?? 0;
    } catch {
      legacyKeys = -1; // fichier historique illisible : même sentinelle que `plaintextKeys`.
    }
    const storageWarnings = [
      ...(this.opts.storageWarnings ?? []),
      ...(this.vaultAclWarning === null || this.opts.storageWarnings?.includes(this.vaultAclWarning) ? [] : [this.vaultAclWarning]),
      ...(this.configIssue === null ? [] : [this.configIssue]),
    ];
    return {
      status,
      osKeyring: this.opts.osStore.available(),
      vaultPath: this.config.vault?.path ?? null,
      vaultExists: this.appVault?.exists() ?? false,
      riskAcceptedAt: this.config.risk?.acceptedAt ?? null,
      plaintextKeys,
      legacyKeys,
      ...(storageWarnings.length > 0 ? { storageWarnings } : {}),
    };
  }

  /** État du coffre consommé par `beforeMigrate` (module `backup`, CH-87). */
  state(): VaultAvailability {
    const s = this.status().status;
    return { usable: s === 'os-keyring' || s === 'app-vault-unlocked', locked: s === 'app-vault-locked', riskAccepted: s === 'risk-accepted' };
  }

  /** Crée un coffre applicatif (fichier `.posvault`), le déclare et le garde déverrouillé. */
  create(params: { path?: string; password: string; migratePlaintext?: boolean }): VaultStatusInfo {
    if (this.appVault !== null) {
      throw new PosError('VALIDATION', 'Un coffre applicatif est déjà déclaré : retirez-le d’abord (« Retirer la déclaration »), ou déverrouillez-le.', { vaultPath: this.config.vault?.path });
    }
    this.observeAccountProtections();
    const target = resolve(params.path ?? join(this.opts.settingsDir, DEFAULT_VAULT_FILE));
    const store = this.newAppVault(target);
    store.create(params.password); // CONFLICT si le fichier existe : jamais écrasé.
    this.appVault = store;
    this.config = { ...this.config, vault: { kind: 'app-vault', path: target } };
    this.saveConfig();
    this.refresh();
    let migratedKeys = 0;
    if (params.migratePlaintext) migratedKeys = this.migratePlaintextInto(store);
    this.observeAccountProtections();
    return { ...this.status(), migratedKeys };
  }

  /** Incorpore un coffre existant choisi par l'utilisateur (déverrouillage à part, `vault.unlock`). */
  declare(params: { path: string }): VaultStatusInfo {
    if (this.appVault !== null) {
      throw new PosError('VALIDATION', 'Un coffre applicatif est déjà déclaré : retirez-le d’abord (« Retirer la déclaration »).', { vaultPath: this.config.vault?.path });
    }
    this.observeAccountProtections();
    const target = resolve(params.path);
    if (!existsSync(target)) {
      throw new PosError('NOT_FOUND', 'Le fichier indiqué est introuvable : choisissez un fichier coffre « .posvault » existant.', { path: target });
    }
    let kind: string | null = null;
    try {
      kind = peekPosencHeader(target)?.kind ?? null;
    } catch (e) {
      throw new PosError('VALIDATION', `Ce fichier n’est pas un coffre Project OS lisible : ${e instanceof Error ? e.message : String(e)}`, { path: target });
    }
    if (kind !== 'vault') {
      throw new PosError('VALIDATION', 'Ce fichier n’est pas un coffre Project OS (« .posvault ») : déclarez un coffre créé par l’application.', { path: target });
    }
    this.appVault = this.newAppVault(target);
    this.config = { ...this.config, vault: { kind: 'app-vault', path: target } };
    this.saveConfig();
    this.refresh();
    return this.status();
  }

  /** Déverrouille le coffre applicatif déclaré (erreur normalisée si le mot de passe est faux). */
  unlock(params: { password: string }): VaultStatusInfo {
    if (this.appVault === null) {
      throw new PosError('VALIDATION', 'Aucun coffre applicatif n’est déclaré : créez-en un ou déclarez un fichier « .posvault » d’abord.');
    }
    this.appVault.unlock(params.password);
    this.observeAccountProtections();
    this.refresh();
    return this.status();
  }

  /** Verrouille le coffre applicatif : le mot de passe n'est plus en mémoire. */
  lock(): VaultStatusInfo {
    this.appVault?.lock();
    this.refresh();
    return this.status();
  }

  /** Retire la déclaration du coffre applicatif (le fichier n'est pas touché). */
  forget(): VaultStatusInfo {
    this.observeAccountProtections();
    this.appVault = null;
    this.vaultAclWarning = null;
    this.vaultAclConsole = '';
    if (this.config.vault !== null) {
      this.config = { ...this.config, vault: null };
      this.saveConfig();
    }
    this.refresh();
    return this.status();
  }

  /**
   * Acceptation explicite du risque « sans coffre chiffré » (tracée ici dans `vault.json`, et dans le
   * journal de l'espace par le gestionnaire `vault.acceptRisk`). Refusée quand un coffre chiffré est
   * utilisable ou déclaré : elle serait sans objet. Idempotente (une seule trace).
   */
  acceptRisk(): { status: VaultStatusInfo; recorded: boolean; acceptedAt: string } {
    if (this.config.risk !== null) return { status: this.status(), recorded: false, acceptedAt: this.config.risk.acceptedAt };
    if (this.appVault !== null || this.opts.osStore.available()) {
      throw new PosError('VALIDATION', 'Un coffre chiffré est disponible ou déclaré sur ce poste : l’acceptation du risque « sans coffre » est sans objet.');
    }
    const acceptedAt = this.now();
    this.config = { ...this.config, risk: { acceptedAt } };
    this.saveConfig();
    this.refresh();
    return { status: this.status(), recorded: true, acceptedAt };
  }

  /**
   * Retire l'acceptation du risque (tracée par le gestionnaire `vault.revokeRisk`) et coupe le stockage en
   * clair : `migrate` — les secrets gardés en clair sont copiés dans le coffre actif (refus s'il n'est pas
   * déverrouillé) puis leur fichier est supprimé ; `delete` — supprimés sans copie.
   */
  revokeRisk(params: { plaintext: 'migrate' | 'delete' }): { status: VaultStatusInfo; migratedKeys: number; deletedFile: boolean } {
    this.observeAccountProtections();
    if (this.config.risk === null) {
      throw new PosError('VALIDATION', 'Aucune acceptation du risque « sans coffre » n’est en vigueur sur ce poste.');
    }
    let migratedKeys = 0;
    let deletedFile = false;
    if (params.plaintext === 'migrate') {
      const target = this.appVault !== null ? (this.appVault.locked ? null : this.appVault) : this.opts.osStore.available() ? this.opts.osStore : null;
      if (target === null) {
        throw new PosError('VALIDATION', 'La migration demande un coffre déverrouillé : déverrouillez ou créez un coffre d’abord, ou choisissez « Supprimer les secrets en clair ».');
      }
      migratedKeys = this.migratePlaintextInto(target);
      deletedFile = true;
    } else if (existsSync(this.plaintext.file)) {
      rmSync(this.plaintext.file);
      deletedFile = true;
    }
    this.config = { ...this.config, risk: null };
    this.saveConfig();
    this.refresh();
    return { status: this.status(), migratedKeys, deletedFile };
  }

  /** Copie les secrets gardés en clair vers `target` puis supprime leur fichier (jamais sur échec partiel). */
  private migratePlaintextInto(target: SecretStore): number {
    const keys = this.plaintext.keys(); // fichier illisible : erreur explicite, rien n'est supprimé ni copié.
    let done = 0;
    for (const k of keys) {
      const v = this.plaintext.get(k);
      if (v !== null) {
        new ProtectedAccountSecretStore(target, this.accountProtections).set(k, v);
        done += 1;
      }
    }
    if (existsSync(this.plaintext.file)) rmSync(this.plaintext.file);
    return done;
  }

  /**
   * Migration guidée `secrets.json` → coffre applicatif déverrouillé (CH-101 ; lève la limite CH-87
   * « `secrets.json` existant n'est pas migré automatiquement » — la bascule reste **consentie**,
   * jamais silencieuse : l'appel vient de l'invitation du panneau du coffre).
   *
   * Chaque entrée est lue par `readForMigration` (déchiffrement tenté même sous chiffrement déclaré
   * indisponible — `basic_text` déchiffre encore), copiée dans le coffre, puis **relue dans le
   * fichier du coffre** (une seule fois pour toutes les entrées copiées, hors contenu gardé en mémoire), et retirée de
   * `secrets.json` seulement si sa valeur y est retrouvée telle quelle ; les clés sont gardées
   * telles quelles. Avant la première suppression, le fichier entier est sauvegardé à côté
   * (`secrets.json.migrated-*.bak` — jamais relu par l'application).
   *
   * Échec partiel : les entrées déjà basculées restent dans le coffre, les autres en place dans le
   * fichier, et l'erreur `INTERNAL` dit combien ont migré (`details.migratedKeys`, `remainingKeys`,
   * `failedKeys` **masquées**, `backupFile`). Un coffre en défaut interrompt la boucle (les entrées
   * restantes sont comptées conservées) ; une entrée indéchiffrable n'arrête pas les suivantes.
   */
  migrateSecrets(): { status: VaultStatusInfo; migratedKeys: number; remainingKeys: number; backupFile: string | null } {
    if (this.appVault === null) {
      throw new PosError('VALIDATION', 'Aucun coffre applicatif n’est déclaré : la migration demande un coffre « .posvault » cible, créé ou déclaré puis déverrouillé.');
    }
    if (this.appVault.locked) throw vaultLockedError();
    const legacy = this.legacy;
    const keys = legacy?.keys() ?? []; // fichier illisible : l'erreur remonte, rien n'est touché.
    if (legacy === null || keys.length === 0) {
      return { status: { ...this.status(), migratedKeys: 0, remainingKeys: 0 }, migratedKeys: 0, remainingKeys: 0, backupFile: null };
    }
    if (!this.appVault.exists()) {
      throw new PosError('NOT_FOUND', 'Le fichier du coffre déclaré est introuvable : rien n’a été migré et « secrets.json » est intact.', { path: this.appVault.file });
    }
    // Copie de sécurité du fichier d'origine AVANT toute suppression : en cas d'échec partiel ou de
    // regret, les valeurs chiffrées d'origine restent récupérables à la main (jamais relues ici).
    const backupFile = this.backupLegacyFile(legacy.file);
    const failed: string[] = [];
    let migrated = 0;
    // Entrées à vérifier contre le FICHIER avant tout retrait de secrets.json (écrites, ou déjà au coffre : valeur du coffre attendue).
    const copied: Array<[string, string]> = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i]!;
      let value: string | null;
      try {
        value = legacy.readForMigration(k);
      } catch {
        failed.push(k); // indéchiffrable sur ce poste : l'entrée reste en place, les suivantes tentées.
        continue;
      }
      if (value === null) {
        failed.push(k); // listée puis absente à la relecture : rien à copier, comptée non migrée.
        continue;
      }
      // Le coffre l'emporte (décision du propriétaire, D-223) : une valeur déjà gardée au coffre n'est jamais remplacée
      // par celle de « secrets.json » (une clé de sauvegarde automatique régénérée après la création du coffre serait
      // sinon écrasée, rendant illisibles les copies faites depuis). La lecture passe par le contenu déverrouillé gardé
      // en mémoire (pas une relecture du fichier) : aucune dérivation scrypt de plus. L'entrée déjà au coffre n'est pas
      // réécrite ; seul son doublon est retiré du fichier, préservé dans la copie .bak ; la valeur attendue à la
      // relecture de vérification est celle du coffre.
      const existing = this.appVault.get(k);
      if (existing !== null) {
        copied.push([k, existing]);
        continue;
      }
      try {
        new ProtectedAccountSecretStore(this.appVault, this.accountProtections).set(k, value);
      } catch {
        // Coffre en défaut (écriture) : les entrées restantes ne peuvent pas basculer.
        failed.push(k, ...keys.slice(i + 1));
        break;
      }
      copied.push([k, value]);
    }
    // Une seule relecture du fichier du coffre pour toutes les entrées copiées (une dérivation scrypt de plus, non une
    // par entrée) : seule une valeur retrouvée telle quelle dans le fichier autorise le retrait de l'entrée d'origine.
    let stored: Record<string, string> | null = null;
    if (copied.length > 0) {
      try {
        stored = this.appVault.readStoredSecrets();
      } catch {
        stored = null; // relecture impossible : aucune entrée d'origine n'est retirée, doublons laissés en place.
      }
    }
    for (const [k, value] of copied) {
      if (stored === null || stored[k] !== value) {
        failed.push(k); // copiée mais non retrouvée dans le fichier : l'entrée d'origine reste en place.
        continue;
      }
      try {
        legacy.delete(k);
      } catch {
        failed.push(k); // copiée et vérifiée mais non retirée : doublon laissé en place, état cohérent.
        continue;
      }
      migrated += 1;
    }
    if (failed.length > 0) {
      throw new PosError(
        'INTERNAL',
        `Migration partielle : ${plural(migrated, 'secret basculé', 'secrets basculés')} vers le coffre applicatif, ${plural(failed.length, 'non migré et conservé', 'non migrés et conservés')} dans « secrets.json » (copie complète : ${basename(backupFile)}).`,
        { migratedKeys: migrated, remainingKeys: failed.length, failedKeys: failed.map(maskSecretKey), backupFile },
      );
    }
    return {
      status: { ...this.status(), migratedKeys: migrated, remainingKeys: 0, migrationBackup: backupFile },
      migratedKeys: migrated,
      remainingKeys: 0,
      backupFile,
    };
  }

  /** Copie de sécurité du fichier historique, `<fichier>.migrated-<horodatage>.bak` (mode 0o600, jamais relue). */
  private backupLegacyFile(file: string): string {
    const stamp = this.now().replace(/[:.]/g, '-'); // ISO 8601 assainie : « : » et « . » interdits sous Windows.
    let backup = `${file}.migrated-${stamp}.bak`;
    for (let i = 2; existsSync(backup); i++) backup = `${file}.migrated-${stamp}-${i}.bak`;
    copyFileSync(file, backup);
    chmodSync(backup, 0o600);
    return backup;
  }

  /** Fin de session applicative : le mot de passe du coffre applicatif n'est plus en mémoire. */
  dispose(): void {
    this.appVault?.lock();
  }
}

/* ------------------------------------------------------------------ gestionnaires d'API `vault.*` */

/**
 * Gestionnaires `vault.*` (CH-87) : construits par `BackendApp` (le coffre appartient à l'application,
 * pas à un module) ; `record` inscrit l'événement d'espace quand une session est ouverte — l'acceptation
 * du risque et sa révocation sont tracées au journal (`security.vault.*`).
 */
export function createVaultHandlers(vault: VaultManager, record: (action: string, data?: Record<string, unknown>) => void): Handlers<keyof VaultApi & string> {
  return {
    'vault.status': () => vault.status(),
    'vault.create': (p) => vault.create(p),
    'vault.declare': (p) => vault.declare(p),
    'vault.unlock': (p) => vault.unlock(p),
    'vault.lock': () => vault.lock(),
    'vault.forget': () => vault.forget(),
    'vault.migrateSecrets': () => {
      try {
        const r = vault.migrateSecrets();
        if (r.migratedKeys > 0) {
          record('security.vault.secrets_migrated', {
            migratedKeys: r.migratedKeys,
            backupFile: r.backupFile === null ? null : basename(r.backupFile),
            summary: `Migration guidée des secrets du poste : ${plural(r.migratedKeys, 'secret basculé', 'secrets basculés')} de « secrets.json » vers le coffre applicatif ; copie de sécurité « ${r.backupFile === null ? '' : basename(r.backupFile)} » conservée à côté.`,
          });
        }
        return r.status;
      } catch (e) {
        // Échec partiel (INTERNAL + détails de migration) : tracé pareil — compteurs et clés masquées.
        if (PosError.is(e) && e.code === 'INTERNAL' && typeof (e.details as { migratedKeys?: unknown } | undefined)?.migratedKeys === 'number') {
          const d = e.details as { migratedKeys: number; remainingKeys: number; failedKeys?: string[]; backupFile?: string };
          record('security.vault.secrets_migration_partial', {
            migratedKeys: d.migratedKeys,
            remainingKeys: d.remainingKeys,
            failedKeys: d.failedKeys ?? [],
            summary: `Migration guidée partielle : ${plural(d.migratedKeys, 'secret basculé', 'secrets basculés')} vers le coffre applicatif, ${plural(d.remainingKeys, 'non migré et conservé', 'non migrés et conservés')} dans « secrets.json ».`,
          });
        }
        throw e;
      }
    },
    'vault.acceptRisk': () => {
      const r = vault.acceptRisk();
      if (r.recorded) {
        record('security.vault.risk_accepted', {
          acceptedAt: r.acceptedAt,
          summary: 'Acceptation explicite du risque « sans coffre chiffré » sur ce poste : les secrets sont gardés non chiffrés au repos et les sauvegardes automatiques sont écrites en clair, jusqu’à révocation.',
        });
      }
      return r.status;
    },
    'vault.revokeRisk': (p) => {
      const r = vault.revokeRisk(p);
      record('security.vault.risk_revoked', {
        plaintext: p.plaintext,
        migratedKeys: r.migratedKeys,
        deletedFile: r.deletedFile,
        summary:
          p.plaintext === 'migrate'
            ? `Retrait de l’acceptation du risque « sans coffre » : ${plural(r.migratedKeys, 'secret en clair migré', 'secrets en clair migrés')} vers le coffre, fichier en clair supprimé.`
            : 'Retrait de l’acceptation du risque « sans coffre » : les secrets gardés en clair ont été supprimés.',
      });
      return r.status;
    },
  };
}

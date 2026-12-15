/**
 * Coffre à mots de passe du poste (décision R-27, conception `docs/conception/FOURNISSEURS.md` §3 et §4.3) : clés d'API,
 * jetons et mots de passe d'application des fournisseurs, connecteurs et, plus tard, points de synchronisation.
 * Jamais dans un espace de travail, une sauvegarde, un export ni le dépôt : le coffre appartient à l'utilisateur du
 * poste (dossier des réglages). Contrat partagé tenu par la coordination (pré-câblage des chantiers K, M, N du
 * 2026-09-28). Chaque module n'y accède que par **sa** vue, reçue dans son contexte (`ctx.secrets`), limitée aux clés
 * `<id du module>/…` (`providers/openai`, `connectors/<connexion>`) ; le coffre complet n'est conservé ni exposé par
 * l'application. Limite : les modules du backend sont du code du produit, relu, dans un même processus ; ce cloisonnement
 * évite les erreurs et les accès croisés par l'API, il n'isole pas un code hostile. Le code d'une extension, lui,
 * s'exécute hors de ce processus (isolation par le système, RC-02) et n'atteint jamais le coffre.
 *
 * Le chiffrement est fourni par le processus principal (Electron `safeStorage` : protection des données de Windows,
 * trousseau de macOS, trousseau libsecret ou KWallet sous Linux) ; le backend ne voit jamais la clé de chiffrement.
 * Sans chiffrement réel disponible sur le poste, un secret n'est **jamais** écrit : l'écriture est refusée avec un
 * message explicite. Sous Linux, le repli « texte simple » d'Electron (`basic_text`, clé connue) ne compte pas comme
 * un chiffrement (`safeStorageCipher`). Un coffre illisible ou d'une version inconnue n'est jamais réécrit : rien
 * n'est perdu (revue du moment A du 2026-09-28, NOUVEAU-KLMN-10).
 *
 * CH-87 (SEC-01, décision propriétaire) : le coffre actif est choisi par `VaultManager` (`app/vault.ts`) —
 * trousseau OS, coffre applicatif `.posvault` chiffré par mot de passe, ou stockage en clair **sous acceptation
 * de risque explicite et tracée**. `available()` rend vrai quand le coffre actif peut garder des secrets — y
 * compris en clair sous acceptation tracée (le choix appartient à l'utilisateur, pas au module : son écriture
 * n'est jamais refusée, c'est le niveau de protection qui change). Un coffre applicatif **verrouillé** rend
 * l'erreur dédiée `vaultLockedError` (`details.vaultLocked`) sur chaque opération de secret : l'interface la
 * traduit en invite de déverrouillage puis réessaie (déverrouillage paresseux, jamais de repli en clair).
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { writePrivateFileDurable } from '../util/files';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';

export interface SecretStore {
  /**
   * Vrai si le coffre actif peut garder des secrets (chiffré utilisable, coffre applicatif déclaré —
   * y compris verrouillé, voir `vaultLockedError` — ou stockage en clair sous acceptation tracée) ;
   * sinon toute écriture est refusée.
   */
  available(): boolean;
  /** Enregistre (ou remplace) un secret. */
  set(key: string, value: string): void;
  /** Valeur en clair, ou `null` si absente. */
  get(key: string): string | null;
  /** Retire un secret ; `false` s'il n'existait pas. */
  delete(key: string): boolean;
  /** Clés présentes (jamais les valeurs), éventuellement limitées à un préfixe (`providers/`). */
  keys(prefix?: string): string[];
}

/** Clé de secret : `<module>/<nom>`, caractères sûrs seulement. */
const KEY_PATTERN = /^[a-z][a-z0-9-]*\/[A-Za-z0-9._:@-]{1,200}$/;

export function assertSecretKey(key: string): void {
  if (!KEY_PATTERN.test(key)) {
    throw new PosError('VALIDATION', 'Clé de secret invalide : « <module>/<nom> » attendu.', { key });
  }
}

/** Coffre en mémoire : tests et environnements sans poste (non persistant). */
export class MemorySecretStore implements SecretStore {
  private readonly values = new Map<string, string>();
  constructor(private readonly encryption = true) {}
  available(): boolean {
    return this.encryption;
  }
  set(key: string, value: string): void {
    assertSecretKey(key);
    if (!this.encryption) throw unavailable();
    this.values.set(key, value);
  }
  get(key: string): string | null {
    assertSecretKey(key);
    return this.values.get(key) ?? null;
  }
  delete(key: string): boolean {
    assertSecretKey(key);
    return this.values.delete(key);
  }
  keys(prefix = ''): string[] {
    return [...this.values.keys()].filter((k) => k.startsWith(prefix)).sort();
  }
}

/** Chiffrement fourni par le processus principal (Electron `safeStorage`). */
export interface SecretCipher {
  available(): boolean;
  encrypt(plain: string): Buffer;
  decrypt(encrypted: Buffer): string;
}

/**
 * Chiffrement du poste à partir de l'objet `safeStorage` d'Electron (passé par le processus principal, type
 * structurel pour rester testable sans Electron). Sous Linux, un stockage `basic_text` (ou inconnu) n'est pas un
 * chiffrement : indisponible.
 */
export function safeStorageCipher(
  api: {
    isEncryptionAvailable(): boolean;
    encryptString(plain: string): Buffer;
    decryptString(encrypted: Buffer): string;
    getSelectedStorageBackend?(): string;
  },
  platform: string,
): SecretCipher {
  return {
    available: () => {
      if (!api.isEncryptionAvailable()) return false;
      if (platform !== 'linux') return true;
      const backend = api.getSelectedStorageBackend?.() ?? 'unknown';
      return backend !== 'basic_text' && backend !== 'unknown';
    },
    encrypt: (plain) => api.encryptString(plain),
    decrypt: (encrypted) => api.decryptString(encrypted),
  };
}

/**
 * Vue d'un coffre limitée aux clés d'un module (`<module>/…`) : un module ne lit ni n'écrit les secrets d'un autre.
 * `sharedKeys` : clés entières ouvertes en plus, par exception nominative du lanceur (`backend-app.ts`).
 */
export function scopedSecrets(store: SecretStore, moduleId: string, sharedKeys: readonly string[] = []): SecretStore {
  const prefix = `${moduleId}/`;
  const own = (key: string) => {
    assertSecretKey(key);
    // SM-35 (ADR-0030) : seules les clés listées EXACTEMENT par le lanceur sont ouvertes en plus (jamais un préfixe, jamais `keys`).
    if (!key.startsWith(prefix) && !sharedKeys.includes(key)) throw new PosError('FORBIDDEN', `Le module « ${moduleId} » n’a accès qu’à ses propres secrets (${prefix}…).`, { key });
    return key;
  };
  return {
    available: () => store.available(),
    // Intégration g42 (revue sécurité de SM-35) : une clé partagée se lit et se crée une fois ; elle ne s'écrase ni ne s'efface
    // jamais depuis un autre module que son propriétaire (l'identité du poste ne dépend que de lui).
    set: (key, value) => {
      const k = own(key);
      if (!k.startsWith(prefix) && store.get(k) !== null) throw new PosError('FORBIDDEN', `Le module « ${moduleId} » n’a accès qu’en lecture à « ${k} », qui existe déjà.`, { key: k });
      return store.set(k, value);
    },
    get: (key) => store.get(own(key)),
    delete: (key) => {
      const k = own(key);
      if (!k.startsWith(prefix)) throw new PosError('FORBIDDEN', `Le module « ${moduleId} » n’a accès qu’à ses propres secrets (${prefix}…).`, { key: k });
      return store.delete(k);
    },
    keys: (sub = '') => store.keys(prefix + sub),
  };
}

/**
 * Coffre applicatif déclaré mais verrouillé (CH-87) : erreur dédiée (`details.vaultLocked`) que l'interface
 * traduit en invite de déverrouillage puis réessaie — le déverrouillage paresseux. Jamais un repli en clair.
 */
export const vaultLockedError = () =>
  new PosError('VALIDATION', 'Le coffre applicatif est verrouillé : déverrouillez-le avec son mot de passe puis réessayez.', { vaultLocked: true });

/** Vrai pour l'erreur « coffre verrouillé » (au fil de l'API, `PosError` ou sa forme sérialisée). */
export const isVaultLockedError = (e: unknown): boolean =>
  PosError.is(e) && e.code === 'VALIDATION' && (e.details as { vaultLocked?: unknown } | undefined)?.vaultLocked === true;

const unreadable = (file: string) =>
  new PosError('INTERNAL', 'Le coffre des secrets du poste est illisible ou d’une version inconnue : il n’a pas été modifié et aucun secret n’a été perdu.', { file });

const unavailable = () =>
  new PosError(
    'UNSUPPORTED',
    'Le chiffrement des secrets n’est pas disponible sur ce poste : la clé n’a pas été enregistrée (jamais en clair). Sous Linux, un trousseau (libsecret) est nécessaire.',
  );

/**
 * Coffre persistant : un fichier JSON `{ version: 1, secrets: { clé: base64(chiffré) } }` dans le dossier des
 * réglages, écrit de façon atomique. Les valeurs ne sont déchiffrées qu'à la lecture d'une clé.
 */
export class FileSecretStore implements SecretStore {
  constructor(
    readonly file: string,
    private readonly cipher: SecretCipher,
  ) {}

  available(): boolean {
    return this.cipher.available();
  }

  private load(): Record<string, string> {
    if (!existsSync(this.file)) return {};
    let raw: { version?: unknown; secrets?: unknown } | null;
    try {
      raw = JSON.parse(readFileSync(this.file, 'utf8')) as { version?: unknown; secrets?: unknown };
    } catch {
      throw unreadable(this.file);
    }
    // Version inconnue ou forme inattendue : jamais lu comme vide (une écriture effacerait les secrets existants).
    if (raw === null || typeof raw !== 'object' || raw.version !== 1 || !raw.secrets || typeof raw.secrets !== 'object' || Array.isArray(raw.secrets)) {
      throw unreadable(this.file);
    }
    const entries = Object.entries(raw.secrets as Record<string, unknown>);
    if (entries.some(([, v]) => typeof v !== 'string')) throw unreadable(this.file);
    return Object.fromEntries(entries) as Record<string, string>;
  }

  private save(secrets: Record<string, string>): void {
    mkdirSync(dirname(this.file), { recursive: true });
    writePrivateFileDurable(this.file, JSON.stringify({ version: 1, secrets }, null, 2));
  }

  set(key: string, value: string): void {
    assertSecretKey(key);
    if (!this.cipher.available()) throw unavailable();
    const secrets = this.load();
    secrets[key] = this.cipher.encrypt(value).toString('base64');
    this.save(secrets);
  }

  get(key: string): string | null {
    assertSecretKey(key);
    const stored = this.load()[key];
    if (stored === undefined) return null;
    if (!this.cipher.available()) throw unavailable();
    try {
      return this.cipher.decrypt(Buffer.from(stored, 'base64'));
    } catch {
      throw new PosError('INTERNAL', 'Ce secret ne peut pas être déchiffré sur ce poste (autre session ou autre poste) : saisissez-le de nouveau.', { key });
    }
  }

  /**
   * Lecture réservée à la migration guidée `secrets.json` → coffre applicatif (CH-101, `vault.ts`) :
   * déchiffre une entrée **même quand le chiffrement du poste est déclaré indisponible** — le repli
   * Linux `basic_text` déchiffre encore, seule sa qualité de « chiffrement » est refusée au service
   * ordinaire (`get`/`set` restent refusés). Jamais utilisée pour servir les modules : elle n'existe
   * que pour la bascule consentie vers le coffre, et une entrée indéchiffrable (autre poste, autre
   * session) lève la même erreur explicite que `get`.
   */
  readForMigration(key: string): string | null {
    assertSecretKey(key);
    const stored = this.load()[key];
    if (stored === undefined) return null;
    try {
      return this.cipher.decrypt(Buffer.from(stored, 'base64'));
    } catch {
      throw new PosError('INTERNAL', 'Ce secret ne peut pas être déchiffré sur ce poste (autre session ou autre poste) : il n’a pas été migré.', { key });
    }
  }

  delete(key: string): boolean {
    assertSecretKey(key);
    const secrets = this.load();
    if (!(key in secrets)) return false;
    delete secrets[key];
    this.save(secrets);
    return true;
  }

  keys(prefix = ''): string[] {
    return Object.keys(this.load())
      .filter((k) => k.startsWith(prefix))
      .sort();
  }
}

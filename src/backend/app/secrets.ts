/**
 * Coffre des secrets du poste (décision R-27, conception `docs/conception/FOURNISSEURS.md` §3 et §4.3) : clés d'API,
 * jetons et mots de passe d'application des fournisseurs, connecteurs et, plus tard, points de synchronisation.
 * Jamais dans un espace de travail, une sauvegarde, un export ni le dépôt : le coffre appartient à l'utilisateur du
 * poste (dossier des réglages). Contrat partagé tenu par la coordination (pré-câblage des chantiers K, M, N du
 * 2026-09-28) ; les modules l'utilisent par `ctx.app.secrets`, avec une clé préfixée par leur identifiant
 * (`providers/openai`, `connectors/<connexion>`).
 *
 * Le chiffrement est fourni par le processus principal (Electron `safeStorage` : protection des données de Windows,
 * trousseau de macOS, trousseau libsecret sous Linux) ; le backend ne voit jamais la clé de chiffrement. Sans
 * chiffrement disponible sur le poste, un secret n'est **jamais** écrit en clair : l'écriture est refusée avec un
 * message explicite.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';

export interface SecretStore {
  /** Vrai si le poste peut chiffrer les secrets ; sinon toute écriture est refusée. */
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
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as { version?: unknown; secrets?: unknown };
      if (raw.version !== 1 || !raw.secrets || typeof raw.secrets !== 'object') return {};
      return Object.fromEntries(Object.entries(raw.secrets as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'));
    } catch {
      throw new PosError('INTERNAL', 'Le coffre des secrets du poste est illisible : aucun secret n’a été modifié.', { file: this.file });
    }
  }

  private save(secrets: Record<string, string>): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp-${process.pid}`;
    try {
      writeFileSync(tmp, JSON.stringify({ version: 1, secrets }, null, 2), { encoding: 'utf8', mode: 0o600 });
      renameSync(tmp, this.file);
    } catch (e) {
      rmSync(tmp, { force: true });
      throw e;
    }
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

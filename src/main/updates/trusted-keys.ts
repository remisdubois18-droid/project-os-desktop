/**
 * Clés de publication des mises à jour (D-338) : la ou les clés publiques Ed25519 dont la signature est exigée sur l'avis de
 * version (`project-os-update.json`). Elles sont compilées dans l'application (archive app.asar, dont l'intégrité est ancrée
 * dans l'exécutable sous Windows, fusible `enableEmbeddedAsarIntegrityValidation`) : un avis signé par une autre clé est refusé.
 *
 * **Liste vide = mises à jour désactivées** : l'écran le dit, aucune source n'est lue. Pour les activer, le propriétaire crée sa
 * clé principale et sa clé de secours (`npm run update:keygen`, deux fois, qui écrit chaque clé privée chiffrée hors du dépôt et
 * affiche la ligne à coller ici), puis chaque version publiée est signée par `npm run update:sign`. Garder plusieurs clés
 * permet d'en changer sans casser les postes installés : la nouvelle est ajoutée une version avant que l'ancienne soit retirée
 * ou n'arrive à sa date de fin. Jamais de clé privée dans ce dépôt.
 */
export interface TrustedUpdateKey {
  /** Empreinte courte : 16 premiers caractères hexadécimaux du sha256 de la clé publique (forme DER « SPKI »). */
  id: string;
  /** Clé publique Ed25519 au format PEM (« -----BEGIN PUBLIC KEY----- »). */
  publicKeyPem: string;
  /** Pour s'y retrouver : qui la détient, depuis quand. */
  label: string;
  /**
   * Rôle (audit du 21/12/2026, EFC-12) : `principale` signe les versions ; `secours`, créée en même temps et gardée hors
   * ligne, ne sert qu'à publier la version qui retire une clé perdue ou volée (`docs/exploitation/MISES_A_JOUR.md`).
   * Absent : clé d'avant cette règle, tenue pour principale.
   */
  role?: 'principale' | 'secours';
  /**
   * Dernier jour de validité (AAAA-MM-JJ, inclus, heure du poste) : après lui, un avis signé par cette clé est refusé. Une
   * nouvelle clé s'ajoute une version avant. Absent : sans date de fin (clé d'avant cette règle ; `update:keygen` en met
   * toujours une).
   */
  expiresAt?: string;
}

export const TRUSTED_UPDATE_KEYS: readonly TrustedUpdateKey[] = [];

/**
 * Signature Windows (Authenticode) de l'installateur : liste vide tant qu'aucun certificat n'est acheté (R-24, R-47 ; l'installateur
 * n'est pas signé). Le jour où il l'est, mettre ici l'empreinte (« Thumbprint », 40 caractères hexadécimaux) du certificat de
 * signature : chaque mise à jour exigera alors, **en plus** de l'avis signé, un installateur signé par ce certificat précis et reconnu
 * valide par Windows. L'empreinte, et non le nom de l'éditeur, est comparée : une autre autorité pourrait délivrer un certificat
 * homonyme. Au renouvellement du certificat, ajouter la nouvelle empreinte une version avant de retirer l'ancienne.
 */
export const TRUSTED_WINDOWS_CERT_THUMBPRINTS: readonly string[] = [];

/**
 * Ce que le mot de passe de l'espace protège, et ce qu'il ne protège pas (constat SEC-N03 de l'audit du 2026-12-16).
 * Mêmes phrases à la création de l'espace, à la protection d'un espace antérieur et dans « Chiffrement de l'espace » :
 * la base de l'espace est chiffrée (D-315) ; les fichiers rangés dans son dossier ne le sont pas
 * (docs/formats/WORKSPACE_KEY.md, « Ce qui est chiffré »).
 */

/** Ce qui est chiffré : les données de la base de l'espace. */
export const PROTECTED_SCOPE =
  'Le mot de passe de l’espace chiffre les données de vos projets (projets, actions, décisions, notes, journal) : sans lui, ou sans un poste qui se souvient de l’espace, elles sont illisibles.';

/** Ce qui ne l'est pas : les fichiers du dossier de l'espace, et ce qu'il faut faire pour eux. */
export const UNPROTECTED_FILES =
  'Il ne chiffre pas les fichiers : documents et leurs versions, pièces jointes, enregistrements des réunions, fichiers importés, échangés ou exportés restent lisibles dans le dossier de l’espace. Pour eux, activez le chiffrement de l’appareil de Windows (BitLocker) et ne rangez pas l’espace dans un dossier synchronisé.';

/**
 * Avertissement quand Windows dit que le disque de l'espace n'est pas chiffré (D-466, constat DON-02) : les fichiers de
 * l'espace se lisent si le PC est perdu ou volé. Le logiciel ne chiffre pas les fichiers (D-368) : il le dit et conseille.
 */
export function diskNotEncryptedText(volume: string | null): string {
  const disk = volume ? `le disque ${volume}, qui garde des fichiers de l’espace,` : 'le disque qui garde des fichiers de l’espace';
  return `Windows indique que ${disk} n’est pas protégé par le chiffrement (BitLocker coupé ou suspendu). Le mot de passe de l’espace protège les données des projets, pas les fichiers : documents, pièces jointes et enregistrements se lisent si le PC est perdu ou volé. Activez le chiffrement de l’appareil de Windows (BitLocker), ou demandez-le à votre service informatique.`;
}

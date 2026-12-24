/**
 * Ce que le mot de passe de l'espace protège, et ce qu'il ne protège pas (constat SEC-N03 de l'audit du 2026-12-16).
 * Mêmes phrases à la création de l'espace, à la protection d'un espace antérieur et dans « Chiffrement de l'espace » :
 * la base de l'espace est chiffrée (D-315), et les fichiers que l'application garde pour elle aussi (D-500) ; les autres ne le sont pas
 * (docs/formats/WORKSPACE_KEY.md, « Ce qui est chiffré »).
 */

/** Ce qui est chiffré : les données de la base de l'espace. */
export const PROTECTED_SCOPE =
  'Le mot de passe de l’Espace de travail chiffre les données de vos projets (projets, actions, décisions, notes, journal). Sans lui, ou sans un poste qui s’en souvient, elles sont illisibles.';

/** Ce qui ne l'est pas : les fichiers du dossier de l'espace, et ce qu'il faut faire pour eux. */
export const UNPROTECTED_FILES =
  'Il ne chiffre pas tous les fichiers du dossier de l’Espace de travail. Les documents en cours, les pièces jointes et les fichiers échangés y restent lisibles. Les anciennes versions, les modèles de documents, le son des réunions et les fichiers importés y sont chiffrés. Pour les autres, activez le chiffrement de l’appareil de Windows (BitLocker) et ne rangez pas l’Espace de travail dans un dossier synchronisé.';

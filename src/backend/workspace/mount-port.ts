/**
 * Port des modules vers les autorisations du poste (D233-DISQUE-SANS-LETTRE) : un dossier créé par Project OS qui est un disque
 * monté sans lettre de lecteur (verdict `unletteredMount` de `util/place.ts`) est refusé, sauf si la personne l'a autorisé sur ce
 * poste. Sur le modèle de `documentsFolderOf` (`workspace/integrity.ts`) : un `WeakMap` indexé par la base ouverte, rattaché par
 * `BackendApp.attach` (création et ouverture de l'espace). Les modules ne lisent jamais les réglages eux-mêmes.
 *
 * Sans port rattaché (essais d'un service seul, espace sans application), aucun dossier n'est autorisé : le refus est le
 * comportement sûr.
 */
import type { Db } from '../db/sqlite';

/** Où se trouve le dossier : le dossier réservé du partage de projets, ou un dossier des documents de l'espace. */
export type MountPlace = 'documents' | 'partage';
/** Où le refus a été vu (affiché par la rubrique) ; `synchronisation` : étape 2 (réception). */
export type MountSeenIn = 'partage' | 'documents' | 'synchronisation';

/** Le dossier tel qu'il est : `dev` et `ino` relevés en `bigint` au moment du choix. */
export interface MountKey {
  place: MountPlace;
  /** Chemin dans l'espace, avec des « / » (`files/documents/<id>/versions`, `projets-partages`) ; jamais affiché. */
  path: string;
  dev: bigint;
  ino: bigint;
}

export interface MountPort {
  /** Une autorisation correspond-elle à ce dossier ? Sinon le refus est noté dans la mémoire des refus récents. */
  permitted(key: MountKey, seenIn: MountSeenIn, label: string): boolean;
}

const ports = new WeakMap<Db, MountPort>();

/** Rattache (ou retire, `null`) le port des autorisations du poste à la base ouverte. */
export function attachMountPort(db: Db, port: MountPort | null): void {
  if (port === null) ports.delete(db);
  else ports.set(db, port);
}

/**
 * Ce dossier est-il autorisé sur ce poste ? Faux sans port, et faux si le port échoue (autorisation illisible : jamais
 * tenue pour vraie). Si faux, le refus est noté dans la mémoire des refus récents de la session du backend.
 */
export function mountPermitted(db: Db, key: MountKey, seenIn: MountSeenIn, label: string): boolean {
  const port = ports.get(db);
  if (!port) return false;
  try {
    return port.permitted(key, seenIn, label);
  } catch {
    return false;
  }
}

/** Fin des messages de refus : ce qu'il faut faire, et où (chemin valable dans les trois modèles de menu). Ne conseille jamais la lettre seule. */
export const MOUNT_ADVICE =
  'Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier)';
/** Qui peut le faire (un compte sans le droit d'écrire dans l'espace ne peut pas lever le refus sur son poste). */
export const MOUNT_WHO = 'Un compte qui peut modifier l’espace peut autoriser ce dossier sur ce poste.';

/** Libellé d'un dossier de document à défaut de titre. */
export const MOUNT_LABEL_DOCUMENTS = 'Un dossier des documents';
const MOUNT_LABEL_TEMPLATES = 'Un dossier des modèles';
/** Libellé du dossier réservé du partage (jamais le chemin, jamais un identifiant). */
export const MOUNT_LABEL_SHARED = 'Dossier « projets-partages » du dossier partagé';

/**
 * Libellé du dossier `path` (chemin dans l'espace) écrit pour une personne, **sans identifiant** (un identifiant est un mot
 * proscrit à l'écran) : « Dossier du document « Titre » », « Dossier du modèle « Nom » », ou « Un dossier des documents » /
 * « Un dossier des modèles » à défaut (titre introuvable). Lit la base ; ne lève jamais.
 */
export function mountLabelOf(db: Db, place: MountPlace, path: string): string {
  if (place === 'partage') return MOUNT_LABEL_SHARED;
  const parts = path.split('/');
  try {
    if (parts[2] === 'modeles') {
      const row = parts[3] ? db.get<{ name: string }>('SELECT name FROM document_templates WHERE id = ?', parts[3]) : undefined;
      return row?.name ? `Dossier du modèle « ${row.name} »` : MOUNT_LABEL_TEMPLATES;
    }
    const row = parts[2] ? db.get<{ title: string }>('SELECT title FROM items WHERE id = ?', parts[2]) : undefined;
    return row?.title ? `Dossier du document « ${row.title} »` : MOUNT_LABEL_DOCUMENTS;
  } catch {
    return parts[2] === 'modeles' ? MOUNT_LABEL_TEMPLATES : MOUNT_LABEL_DOCUMENTS;
  }
}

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

/**
 * Façon de consulter les autorisations (session 1c, avenant D-234 ; demande P-9 n° 3 de D234-CHANGEMENT-DOSSIER). `note: false` :
 * consultation **sans note** : la mémoire des refus récents n'est pas touchée (rien noté, rien retiré). Elle sert à reconnaître une
 * autorisation déjà donnée pour un dossier qui n'est pas encore en usage : la rubrique ne doit pas proposer un geste qui échouerait.
 * Défaut (`note` absent ou vrai) : un refus est noté, comme avant.
 */
export interface MountConsultation {
  note?: boolean | undefined;
}

export interface MountPort {
  /** Une autorisation correspond-elle à ce dossier ? Sinon le refus est noté dans la mémoire des refus récents, sauf `{ note: false }`. */
  permitted(key: MountKey, seenIn: MountSeenIn, label: string, options?: MountConsultation): boolean;
  /** Tous les dossiers autorisés en ce lieu, pour un contrôle mené dans le programme des dossiers partagés, sans la base. */
  allowed(place: MountPlace): { path: string; dev: string; ino: string }[];
}

const ports = new WeakMap<Db, MountPort>();

/** Rattache (ou retire, `null`) le port des autorisations du poste à la base ouverte. */
export function attachMountPort(db: Db, port: MountPort | null): void {
  if (port === null) ports.delete(db);
  else ports.set(db, port);
}

/**
 * Ce dossier est-il autorisé sur ce poste ? Faux sans port, et faux si le port échoue (autorisation illisible : jamais
 * tenue pour vraie). Si faux, le refus est noté dans la mémoire des refus récents de la session du backend ; avec
 * `{ note: false }` (consultation sans note, `MountConsultation`), cette mémoire n'est pas touchée.
 */
export function mountPermitted(db: Db, key: MountKey, seenIn: MountSeenIn, label: string, options: MountConsultation = {}): boolean {
  const port = ports.get(db);
  if (!port) return false;
  try {
    return port.permitted(key, seenIn, label, options);
  } catch {
    return false;
  }
}

/** Dossiers autorisés sous `root` (chemin dans l'espace) ; aucun sans port, ou si le port échoue. */
export function mountsPermitted(db: Db, place: MountPlace, root: string): { rel: string; dev: string; ino: string }[] {
  try {
    return (ports.get(db)?.allowed(place) ?? []).filter((m) => m.path.startsWith(`${root}/`)).map(({ path, dev, ino }) => ({ rel: path.slice(root.length + 1), dev, ino }));
  } catch {
    return [];
  }
}

/** Fin des messages de refus : ce qu'il faut faire, et où (chemin valable dans les trois modèles de menu). Ne conseille jamais la lettre seule. */
export const MOUNT_ADVICE =
  'Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Paramètres > Dossiers à autoriser)';

/** Libellé d'un dossier de document à défaut de titre. */
export const MOUNT_LABEL_DOCUMENTS = 'Un dossier des documents';
/** Libellé d'un dossier de modèle à défaut de nom (exporté pour le filtre des résultats du module des droits, session 1c, D-234). */
export const MOUNT_LABEL_TEMPLATES = 'Un dossier des modèles';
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

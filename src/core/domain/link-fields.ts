/**
 * Champs qui désignent autre chose que leur propre texte : un élément du projet, plusieurs (D-732), ou des pièces jointes (D-731).
 * Fonctions pures et sans dépendance : les conditions et les totaux les lisent aussi.
 */
import type { FieldValue } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';

/** Éléments au plus dans un champ « Plusieurs éléments » (D-732). */
export const REFERENCES_MAX = 50;
/** Champ qui désigne d'autres éléments du projet : un seul, ou plusieurs (D-732). */
export const isLinkField = (f: Pick<FieldDef, 'type'>): boolean => f.type === 'reference' || f.type === 'references';
/** Identifiants désignés par la valeur d'un champ « lien », un ou plusieurs. */
export const linkedIds = (value: unknown): string[] => (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string' && v !== '');
/** La même valeur sans certains éléments, ou avec d'autres à leur place ; `null` : il n'en reste aucun. */
export function mapLinked(value: FieldValue, to: (id: string) => string | null): FieldValue {
  const ids = [...new Set(linkedIds(value).map(to).filter((id): id is string => id !== null))];
  return ids.length === 0 ? null : Array.isArray(value) ? ids : ids[0]!;
}

/**
 * Champ « Fichier ou image » (D-731) : il désigne des pièces jointes de son élément, « identifiant/nom ». Le nom est gardé avec
 * l'identifiant : il se lit dans une liste, un document ou l'historique sans aller chercher la pièce, même une fois retirée.
 */
export const FILES_IN_FIELD_MAX = 20;
const FILE_LINK = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([^/\\]{1,255})$/;
export const isFileLink = (v: string): boolean => FILE_LINK.test(v);
export const fileLink = (id: string, name: string): string => `${id}/${name}`;
export const fileLinkId = (link: string): string => link.slice(0, link.indexOf('/'));
export const fileLinkName = (link: string): string => link.slice(link.indexOf('/') + 1);
export const fileLinks = (value: unknown): string[] => linkedIds(value).filter(isFileLink);

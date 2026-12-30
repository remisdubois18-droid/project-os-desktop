/** CONTRAT DE MODULE « suppliers » (D-786 à D-788 ; UC-18, UC-21) : l'annuaire des fournisseurs, commun à tous les projets. */
import { z } from 'zod';
import { isSupplierEmail, isSupplierName, supplierKey, supplierName, SUPPLIER_ADDRESS_MAX, SUPPLIER_CONTACT_MAX, SUPPLIER_EMAIL_MAX, SUPPLIER_NAME_MAX, SUPPLIER_NOTES_MAX, SUPPLIER_OTHER_NAMES_MAX, SUPPLIER_PHONE_MAX } from '../../suppliers';
import type { SupplierChange } from '../../suppliers/right';
import type { SharedHistory } from '../../team/history';
import { idSchema, revSchema, type ModuleApi } from './common';

export interface SupplierCard {
  id: string;
  name: string;
  /** Autres écritures du même nom : anciens noms, façons de l'écrire dans un projet. */
  otherNames: string[];
  contact: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  rev: number;
  /** Nom de la personne qui a changé la fiche en dernier, et quand (lecture seule). Absent sur une fiche d'avant l'équipe. */
  updatedBy?: string;
  updatedAt?: string;
}

const upTo = (max: number) => z.string().trim().max(max, `${max} signes au plus.`);
const line = z.string().transform(supplierName).pipe(z.string().max(SUPPLIER_NAME_MAX, `Un nom a ${SUPPLIER_NAME_MAX} signes au plus.`));
const name = line.refine(isSupplierName, 'Donnez un nom.');
const card = {
  name,
  otherNames: z.array(line.refine((n) => supplierKey(n) === '' || isSupplierName(n), 'Une écriture a un signe qui ne se lit pas.')).max(SUPPLIER_OTHER_NAMES_MAX, `${SUPPLIER_OTHER_NAMES_MAX} autres écritures au plus.`),
  contact: upTo(SUPPLIER_CONTACT_MAX),
  phone: upTo(SUPPLIER_PHONE_MAX),
  email: upTo(SUPPLIER_EMAIL_MAX).refine(isSupplierEmail, 'Cette adresse n’est pas complète. Exemple : contact@exemple.fr'),
  address: upTo(SUPPLIER_ADDRESS_MAX),
  notes: upTo(SUPPLIER_NOTES_MAX),
  // Champs en lecture seule, renvoyés sur une fiche : un appel qui réécrit la fiche peut les repasser tels quels, ils sont ignorés et la partie
  // locale les refixe toujours à partir de l'auteur du geste.
  updatedBy: z.string().optional(),
  updatedAt: z.string().optional(),
};

/** Fournisseurs ajoutés en une fois depuis les projets. */
export const SUPPLIERS_ADDED_MAX = 1000;

export const suppliersParams = {
  'suppliers.list': z.strictObject({}),
  /** Qui a changé quoi dans l'annuaire, et quand ; dans une équipe, les gestes de tous ses membres (D-1041). */
  'suppliers.history': z.strictObject({}),
  /** `restoring` : « Annuler » d'un retrait, la fiche revient telle qu'elle était, même si une autre porte le même nom. */
  'suppliers.add': z.strictObject({ ...card, restoring: z.boolean().optional() }),
  /** Renommer garde l'ancien nom parmi les autres écritures : les projets s'y retrouvent. */
  'suppliers.update': z.strictObject({ id: idSchema, rev: revSchema, ...card }),
  /** Fiches changées par d'autres et pas encore vues, pour qui suit des achats (D-1207). */
  'suppliers.changes': z.strictObject({}),
  /** « J'ai vu », jusqu'au repère rendu avec la liste : ce qui est arrivé depuis reste à voir. */
  'suppliers.changesSeen': z.strictObject({ to: z.string().max(100_000) }),
  /** Une fiche par nom qui n'en a pas encore ; les autres sont ignorés. */
  'suppliers.addNames': z.strictObject({ names: z.array(name).min(1).max(SUPPLIERS_ADDED_MAX) }),
  /** « C'est le même » : ce nom désigne aussi cette fiche. */
  'suppliers.attachName': z.strictObject({ id: idSchema, name }),
  /** Réunit deux fiches : il ne reste que le contenu de la première, les noms de la seconde et ce qui manquait à la première sont repris. */
  'suppliers.merge': z.strictObject({ keepId: idSchema, keepRev: revSchema, otherId: idSchema, otherRev: revSchema }),
  /** Efface la fiche commune ; les projets gardent leurs éléments. */
  'suppliers.remove': z.strictObject({ id: idSchema, rev: revSchema }),
};

export interface SuppliersResults {
  'suppliers.history': SharedHistory;
  /** `mayWrite` : dans une équipe, les administrateurs et qui a reçu d'eux le droit « Fournisseurs » (D-1207) ; `admins` : à qui le demander. */
  'suppliers.list': { suppliers: SupplierCard[]; inTeam: boolean; mayWrite: boolean; admins: string[] };
  'suppliers.changes': { changes: SupplierChange[]; to: string };
  'suppliers.changesSeen': { ok: true };
  'suppliers.add': SupplierCard;
  'suppliers.update': SupplierCard;
  'suppliers.addNames': { added: SupplierCard[] };
  'suppliers.attachName': SupplierCard;
  'suppliers.merge': SupplierCard;
  /** La fiche telle qu'elle était, pour « Annuler ». */
  'suppliers.remove': SupplierCard;
}

export type SuppliersApi = ModuleApi<typeof suppliersParams, SuppliersResults>;

/**
 * Colonnes du tableau du planning (D-941, UC-16), sans React : celles que l'on peut montrer, leur largeur et leur texte. Sans choix de la personne, celles
 * de départ paraissent selon la largeur (D-555) ; choisies, elles se montrent toutes, et le tableau défile de côté s'il manque de place.
 */
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { availableColumns } from '../../../../core/domain/list-display';
import { findType } from '../../../../core/domain/method-model';
import { isModuleColumn } from '../../../../core/domain/view-columns';
import { viewColumn } from '../../../../core/domain/view-table';

/** Colonnes que l'on corrige sur place ; les autres se lisent, sauf `preds`, qui se tape aussi (D-1392). */
export type PlanEditColumn = 'person' | 'start' | 'end' | 'days' | 'percent';
export type PlanReadColumn = 'state' | 'totalFloat' | 'freeFloat' | 'critical' | 'deadline' | 'constraint' | 'actualStart' | 'actualEnd' | 'refStart' | 'refEnd' | 'refGap';

export interface PlanColumn {
  key: string;
  /** En-tête court ; vide : le titre est lu, sans être écrit. */
  label: string;
  title: string;
  px: number;
  number?: true;
}

/** Colonnes de départ, dans l'ordre où elles apparaissent quand on élargit. */
export const EDIT_COLUMNS: readonly (PlanColumn & { key: PlanEditColumn })[] = [
  { key: 'person', label: '', title: 'Responsable', px: 40 },
  { key: 'start', label: 'Début', title: 'Début', px: 94 },
  { key: 'end', label: 'Fin', title: 'Fin', px: 94 },
  { key: 'days', label: 'Durée', title: 'Durée en jours de travail', px: 62, number: true },
  { key: 'percent', label: '%', title: 'Pourcentage achevé', px: 54, number: true },
];
export const READ_COLUMNS: readonly (PlanColumn & { key: PlanReadColumn | 'preds' })[] = [
  { key: 'state', label: 'Statut', title: 'Statut', px: 110 },
  { key: 'totalFloat', label: 'Marge', title: 'Marge totale, en jours de travail', px: 66, number: true },
  { key: 'freeFloat', label: 'M. libre', title: 'Marge libre, en jours de travail', px: 70, number: true },
  { key: 'critical', label: 'Critique', title: 'Sur le chemin critique', px: 66 },
  { key: 'preds', label: 'Prédécesseurs', title: 'Prédécesseurs (tâches attendues)', px: 150 },
  { key: 'deadline', label: 'Date limite', title: 'Date limite', px: 94 },
  { key: 'constraint', label: 'Contrainte', title: 'Contrainte de date', px: 190 },
  { key: 'actualStart', label: 'Début réel', title: 'Début réel', px: 94 },
  { key: 'actualEnd', label: 'Fin réelle', title: 'Fin réelle', px: 94 },
  { key: 'refStart', label: 'Début réf.', title: 'Début à la référence choisie', px: 94 },
  { key: 'refEnd', label: 'Fin réf.', title: 'Fin à la référence choisie', px: 94 },
  { key: 'refGap', label: 'Écart', title: 'Écart de fin sur la référence choisie, en jours de travail', px: 86 },
];

const FIELD = 'field:';
const FIELD_PX = 130;
/** Champ de la méthode montré par cette colonne ; `null` : une colonne du planning. */
export const fieldOfColumn = (key: string): string | null => (key.startsWith(FIELD) ? key.slice(FIELD.length) : null);

/** Informations de la méthode qui ne sont pas déjà une colonne du planning. */
export function fieldColumns(def: MethodDefinition, view: ViewDef): PlanColumn[] {
  const roles = new Set(view.typeKeys.flatMap((k) => Object.values(findType(def, k)?.roles ?? {})));
  const taken = new Set(['ref', 'title', 'state', ...roles]);
  return availableColumns(def, view)
    .filter((k) => !taken.has(k) && !isModuleColumn(k))
    .map((k) => {
      const { label } = viewColumn(def, view, k);
      return { key: `${FIELD}${k}`, label, title: label, px: FIELD_PX };
    });
}

export const NAME_MIN = 150;

/** Colonnes de départ qui tiennent à côté du nom de la tâche. */
export function columnsFor(width: number): PlanEditColumn[] {
  const out: PlanEditColumn[] = [];
  let left = width - NAME_MIN;
  for (const c of EDIT_COLUMNS) {
    if (c.px > left) break;
    left -= c.px;
    out.push(c.key);
  }
  return out;
}

/** Colonnes choisies encore proposées, dans l'ordre du planning ; un champ retiré de la méthode est ignoré. */
export const chosenPlanColumns = (all: readonly PlanColumn[], chosen: readonly string[]): PlanColumn[] => all.filter((c) => chosen.includes(c.key));

/** Largeur du tableau où le nom et ces colonnes tiennent. */
export const widthOf = (columns: readonly PlanColumn[]): number => NAME_MIN + 50 + columns.reduce((n, c) => n + c.px, 0);

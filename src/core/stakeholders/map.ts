/**
 * Chantier BAO-12 — registre et carte influence × intérêt des parties prenantes : calcul pur, sur les éléments reçus (ceux que
 * le compte lit). Registre et carte portent sur la même sélection : mêmes éléments, mêmes identifiants. Une partie prenante
 * sans influence ou sans intérêt (ou dont la valeur n'est plus une option) est listée à part, jamais placée au hasard.
 */
import type { Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { StakeholderTypeConfig } from './config';

export interface StakeholderOption {
  key: string;
  label: string;
}

/** Ligne du registre. */
export interface StakeholderRow {
  id: string;
  ref: string;
  title: string;
  state: string | null;
  /** Valeur du champ « personne » ; `null` : non renseignée (ou type sans champ « personne »). */
  person: string | null;
  influence: StakeholderOption | null;
  interest: StakeholderOption | null;
  expectations: string | null;
}

export interface StakeholderMapCell {
  influence: string;
  interest: string;
  /** Libellé facultatif de la case, tel que le bloc de la méthode l'écrit. */
  label: string | null;
  itemIds: string[];
}

export interface StakeholderMap {
  influenceLabel: string;
  interestLabel: string;
  /** Lignes de la grille : de la plus forte influence à la plus faible. */
  influences: StakeholderOption[];
  /** Colonnes de la grille : du plus faible intérêt au plus fort. */
  interests: StakeholderOption[];
  /** Une case par couple, ligne par ligne. */
  cells: StakeholderMapCell[];
  /** Parties prenantes non placées, avec la raison. */
  unplaced: { id: string; reason: string }[];
}

export interface StakeholderRegister {
  typeKey: string;
  rows: StakeholderRow[];
  map: StakeholderMap;
  /** Libellé du champ « personne » ; `null` : le type n'en désigne pas. */
  personLabel: string | null;
  expectationsLabel: string | null;
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null);

function optionOf(field: FieldDef | undefined, value: unknown): StakeholderOption | null {
  if (typeof value !== 'string') return null;
  const o = field?.options?.find((x) => x.key === value);
  return o ? { key: o.key, label: o.label } : null;
}

/** Options d'une échelle, de la plus faible à la plus forte, quel que soit le sens d'écriture de la méthode. */
function ascending(field: FieldDef | undefined, cfg: StakeholderTypeConfig, axis: 'influence' | 'interest'): StakeholderOption[] {
  const options = (field?.options ?? []).map((o) => ({ key: o.key, label: o.label }));
  // Le sens propre à l'axe l'emporte sur le sens commun (échelles écrites dans des sens différents).
  const scale = (axis === 'influence' ? cfg.influenceScale : cfg.interestScale) ?? cfg.scale;
  return scale === 'descending' ? options.reverse() : options;
}

/** Raison pour laquelle une partie prenante n'est pas placée ; `null` si elle l'est. */
function unplacedReason(influenceField: FieldDef | undefined, interestField: FieldDef | undefined, row: StakeholderRow, item: Item, cfg: StakeholderTypeConfig): string | null {
  const rawInfluence = text(item.fields[cfg.influenceField]);
  const rawInterest = text(item.fields[cfg.interestField]);
  const influenceLabel = influenceField?.label ?? 'Influence';
  const interestLabel = interestField?.label ?? 'Intérêt';
  if (!rawInfluence && !rawInterest) return `${influenceLabel} et ${interestLabel.toLowerCase()} non renseignés`;
  if (!rawInfluence) return `${influenceLabel} non renseignée`;
  if (!rawInterest) return `${interestLabel} non renseigné`;
  if (!row.influence) return `${influenceLabel} : valeur « ${rawInfluence} » inconnue`;
  if (!row.interest) return `${interestLabel} : valeur « ${rawInterest} » inconnue`;
  return null;
}

/** Registre et carte d'un type de partie prenante, sur les éléments non supprimés de ce type, dans l'ordre reçu. */
export function computeStakeholderRegister(def: MethodDefinition, cfg: StakeholderTypeConfig, items: readonly Item[]): StakeholderRegister {
  const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
  const field = (key: string | undefined) => (key ? type?.fields.find((f) => f.key === key) : undefined);
  const influenceField = field(cfg.influenceField);
  const interestField = field(cfg.interestField);
  const personField = field(cfg.personField);
  const expectationsField = field(cfg.expectationsField);

  const influences = ascending(influenceField, cfg, 'influence').reverse();
  const interests = ascending(interestField, cfg, 'interest');
  const cells: StakeholderMapCell[] = influences.flatMap((i) =>
    interests.map((n) => ({
      influence: i.key,
      interest: n.key,
      label: cfg.cells?.find((c) => c.influence === i.key && c.interest === n.key)?.label ?? null,
      itemIds: [],
    })),
  );
  const rows: StakeholderRow[] = [];
  const unplaced: { id: string; reason: string }[] = [];
  for (const item of items) {
    if (item.typeKey !== cfg.typeKey || item.deletedAt) continue;
    const row: StakeholderRow = {
      id: item.id,
      ref: item.ref,
      title: item.title,
      state: item.state,
      person: personField ? text(item.fields[personField.key]) : null,
      influence: optionOf(influenceField, item.fields[cfg.influenceField]),
      interest: optionOf(interestField, item.fields[cfg.interestField]),
      expectations: expectationsField ? text(item.fields[expectationsField.key]) : null,
    };
    rows.push(row);
    const reason = unplacedReason(influenceField, interestField, row, item, cfg);
    if (reason) unplaced.push({ id: item.id, reason });
    else cells.find((c) => c.influence === row.influence!.key && c.interest === row.interest!.key)!.itemIds.push(item.id);
  }
  return {
    typeKey: cfg.typeKey,
    rows,
    map: {
      influenceLabel: influenceField?.label ?? 'Influence',
      interestLabel: interestField?.label ?? 'Intérêt',
      influences,
      interests,
      cells,
      unplaced,
    },
    personLabel: personField?.label ?? null,
    expectationsLabel: expectationsField?.label ?? null,
  };
}

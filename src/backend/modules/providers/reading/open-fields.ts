/**
 * Champs qu'une application peut proposer de remplir (D-1356) : ceux de la fiche, sauf ceux qui ont leur propre mot (description, échéance,
 * responsable), les calculs, les liens et les fichiers. Un texte long, une personne ou un montant ne s'ouvre qu'avec la donnée correspondante.
 */
import type { FieldDef, MethodDefinition, OptionDef } from '../../../../core/contracts/method';
import { isPersonField } from '../../../../core/domain/fields';
import { findType, roleField } from '../../../../core/domain/method-model';
import { dueField } from '../../../../core/domain/work-due';
import type { DataClassKey } from '../../../../core/providers/data-classes';
import { amountKeysOf } from '../contexts/classes';

export const FIELD_KINDS = {
  text: 'texte court',
  longtext: 'texte long',
  number: 'nombre',
  boolean: 'oui ou non',
  date: 'date',
  enum: 'un choix',
  multienum: 'un ou plusieurs choix',
  person: 'une personne',
  people: 'une ou plusieurs personnes',
  url: 'adresse web',
  reference: 'élément',
  references: 'éléments',
  file: 'fichier',
} as const satisfies Record<FieldDef['type'], string>;

export interface OpenField {
  def: FieldDef;
  /** Choix proposés à la saisie ; vide pour un autre genre de champ. */
  options: readonly OptionDef[];
}

export function openFields(method: MethodDefinition, typeKey: string, classes: readonly DataClassKey[]): OpenField[] {
  const type = findType(method, typeKey);
  const own = new Set([roleField(type, 'description'), roleField(type, 'assignee'), dueField(method, typeKey)].map((f) => f?.key));
  const amounts = amountKeysOf(method, typeKey);
  const closed = (f: FieldDef): boolean =>
    (f.type === 'longtext' && !classes.includes('project.long-text')) || (isPersonField(f) && !classes.includes('project.people')) || (amounts.has(f.key) && !classes.includes('project.amounts'));
  return (type?.fields ?? [])
    .filter((f) => !f.formula && !own.has(f.key) && f.type !== 'reference' && f.type !== 'references' && f.type !== 'file' && !closed(f))
    .map((def) => ({ def, options: def.type === 'enum' || def.type === 'multienum' ? (def.options ?? []).filter((o) => o.retired !== true) : [] }));
}

/**
 * Montant négatif permis par une marque de l'outil (avoir d'un fournisseur, D-1215). Les méthodes donnent un minimum de 0 au montant d'une facture ;
 * l'élément qui porte la marque a la borne inverse. Une seule règle pour l'écriture, la lecture, l'équipe, le changement de méthode et la fiche.
 */
import type { FieldValues } from '../contracts/entities';
import type { FieldDef } from '../contracts/method';

/** Donnée de l'outil dont la valeur « oui » rend négatif le montant `turns` de son élément. */
export interface SigningFieldDef extends FieldDef {
  turns: string;
}

const signing = (defs: readonly FieldDef[]): SigningFieldDef | undefined => defs.find((d): d is SigningFieldDef => typeof (d as Partial<SigningFieldDef>).turns === 'string');

const withoutMin = ({ min: _min, ...rest }: FieldDef): FieldDef => rest;

/** Les définitions telles qu'elles valent pour ces valeurs ; les mêmes sans marque. Un calcul qui part du montant devient négatif avec lui. */
export function definitionsFor<D extends readonly FieldDef[]>(defs: D, values: Readonly<Record<string, unknown>>): D {
  const mark = signing(defs);
  if (!mark || values[mark.key] !== true) return defs;
  return defs.map((d) => (d.key === mark.turns ? { ...withoutMin(d), max: 0 } : d.formula ? withoutMin(d) : d)) as unknown as D;
}

/** La marque change sans que son montant change : lui aussi est à revoir. */
export function amountToReview(defs: readonly FieldDef[], current: FieldValues, patch: Readonly<Record<string, unknown>>): string | null {
  const mark = signing(defs);
  return mark && mark.key in patch && !(mark.turns in patch) && current[mark.turns] !== undefined && (patch[mark.key] === true) !== (current[mark.key] === true) ? mark.turns : null;
}

/** Fiche du Portefeuille modifiée ailleurs pendant la saisie : seuls les champs touchés partent, un conflit se confirme champ par champ. */
import { useState } from 'react';
import { formatDateFr, isIsoDate } from '../../../../core/domain/dates';
import { clashesSeen, formEdit, type Clashes } from '../../../../core/portfolio/form-edit';
import { Sign } from '../../../components/icons';

/** Valeur enregistrée ailleurs, telle qu'elle se lit ; rien pour un choix gardé sous un code (urgence, programme, projets). */
function readable(field: string, raw: string): string {
  const value: unknown = JSON.parse(raw);
  if (CODED.has(field) || (typeof value === 'object' && value !== null)) return '';
  if (value === null || value === '') return ' (vide maintenant)';
  const text = typeof value === 'number' ? value.toLocaleString('fr-FR') : isIsoDate(String(value)) ? formatDateFr(String(value)) : String(value);
  return ` (« ${text.length > 80 ? `${text.slice(0, 80)}…` : text} » maintenant)`;
}
const CODED: ReadonlySet<string> = new Set(['urgency', 'programId', 'kind', 'source', 'projectIds']);

export function useEditElsewhere<T extends object>(labels: Record<keyof T, string>, together: readonly (keyof T)[] = []) {
  const [seen, setSeen] = useState<Clashes<T>>({});
  const names = (Object.keys(seen) as (keyof T)[]).map((k) => `${labels[k]}${readable(String(k), seen[k]!)}`);
  return {
    /** Champs à enregistrer sur la fiche du moment ; `null` : un conflit vient d'être montré, la personne doit confirmer. */
    patchFor: (opened: T, typed: T, current: T): Partial<T> | null => {
      const { patch, clashes } = formEdit(opened, typed, current, together);
      if (clashesSeen(clashes, seen)) return patch;
      setSeen(clashes);
      return null;
    },
    notice: names.length > 0 && (
      <div role="alert" className="demand-similar" data-conflit-saisie="">
        <Sign kind="warning" />
        <span>Modifié ailleurs pendant votre saisie : {names.join(', ')}. Enregistrez de nouveau pour garder votre texte.</span>
      </div>
    ),
  };
}

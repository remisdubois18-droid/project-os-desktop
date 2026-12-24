/** Fiche du Portefeuille modifiée ailleurs pendant la saisie : seuls les champs touchés partent, un conflit se confirme champ par champ. */
import { useState } from 'react';
import { clashesSeen, formEdit, type Clashes } from '../../../../core/portfolio/form-edit';
import { Sign } from '../../../components/icons';

export function useEditElsewhere<T extends object>(labels: Record<keyof T, string>, together: readonly (keyof T)[] = []) {
  const [seen, setSeen] = useState<Clashes<T>>({});
  const names = (Object.keys(seen) as (keyof T)[]).map((k) => labels[k]);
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

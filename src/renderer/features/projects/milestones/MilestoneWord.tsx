/** Mot « Jalon » sur la pastille du calendrier d'un élément de trait `milestone` (BAO-26, étape 2). Rien pour un autre élément. */
import type { MethodDefinition } from '../../../../core/contracts/method';
import { isPointMilestone, MILESTONE_OFF_WORD, MILESTONE_WORD } from './milestone-marks';

export function MilestoneWord({ def, typeKey }: { def: MethodDefinition; typeKey: string }) {
  if (!isPointMilestone(def, typeKey)) return null;
  return (
    <span className="milestone-word" data-milestone="true">
      {MILESTONE_WORD}{' '}
    </span>
  );
}

/**
 * Mot « Jour non travaillé » devant le titre d'un jalon de la frise posé un jour non travaillé (jalon-ferme, CH-390). Pastille d'avertissement
 * existante (`badge-warning`, taille de la marque compacte) ; écart et non-rétrécissement en ligne : aucune règle ajoutée à une feuille de style.
 */
export function MilestoneOffWord() {
  return (
    <span className="badge badge-warning overdue-tag-compact" data-milestone-off="true" style={{ flex: 'none', marginRight: 6 }}>
      {MILESTONE_OFF_WORD}
    </span>
  );
}

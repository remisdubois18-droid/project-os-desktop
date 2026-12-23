/** « Pendant votre absence » (F3) : la synthèse de l'aperçu d'une mise à jour, par jour et par personne, sans texte saisi. */
import type { ProjectFileAbsence } from '../../../core/contracts/api/projectfile';
import { absenceLines } from '../../components/absence-lines';

export function AbsenceSummary({ absence }: { absence: ProjectFileAbsence }) {
  return (
    <div>
      <h3>Pendant votre absence</h3>
      <ul>
        {absenceLines(absence).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </div>
  );
}

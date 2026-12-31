/** Réglage « Fonctions nouvelles » de la rubrique Apparence (D-1415) : le point des menus, montré ou non sur ce poste. */
import { showNewMarks, useNewMarks } from './new-marks';

export function NewMarksPanel() {
  const marks = useNewMarks();
  return (
    <fieldset className="form-section theme-choice" data-new-marks-choice="">
      <legend>Fonctions nouvelles</legend>
      <label className="checkbox">
        <input type="checkbox" checked={!marks?.off} disabled={!marks} onChange={(e) => showNewMarks(e.target.checked)} />
        Les signaler d’un point dans les menus, jusqu’à ce que j’ouvre leur rubrique
      </label>
    </fieldset>
  );
}

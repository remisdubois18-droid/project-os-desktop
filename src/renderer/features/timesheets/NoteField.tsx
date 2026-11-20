/**
 * Champ de la note facultative d'une case de la grille (BAO-4, relance D-264 étape R-b) — affichage seul, sans appel. Sous le champ, la
 * phrase qui dit qui lit la note (m11), rattachée au champ par `aria-describedby`. Texte brut : la note n'est jamais interprétée.
 */
import { NOTE_READERS, TIME_NOTE_MAX } from '../../../core/timesheets';

export function NoteField(props: { id: string; label: string; value: string; disabled: boolean; error: string | null; onChange: (text: string) => void }) {
  const { id, label, value, disabled, error, onChange } = props;
  const readers = `${id}-lecteurs`;
  const errorId = `${id}-erreur`;
  return (
    <div className="timesheets-note-field" data-timesheets="note">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        className="timesheets-note-input"
        value={value}
        maxLength={TIME_NOTE_MAX}
        disabled={disabled}
        autoComplete="off"
        spellCheck
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={error ? `${readers} ${errorId}` : readers}
        aria-invalid={error ? true : undefined}
      />
      <p className="muted small" id={readers} data-timesheets="note-lecteurs">
        {NOTE_READERS} Facultative, une ligne, {TIME_NOTE_MAX} caractères au plus ; retirer le temps de la case retire sa note.
      </p>
      {error && (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

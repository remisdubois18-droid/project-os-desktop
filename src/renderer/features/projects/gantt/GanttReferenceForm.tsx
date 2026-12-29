/** Nommer la référence du planning que l'on prend maintenant (D-329, UC-19). */
import * as M from './gantt-messages';

export interface GanttReferenceFormProps {
  name: string;
  paused: { 'aria-disabled': true | undefined };
  hint: string;
  onName: (name: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function GanttReferenceForm({ name, paused, hint, onName, onSubmit, onClose }: GanttReferenceFormProps) {
  return (
    <form
      className="gantt-ref-capture"
      aria-label={M.REF_CAPTURE_TITLE}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      data-testid="gantt-ref-capture-form"
    >
      <label className="small">
        {M.REF_CAPTURE_NAME} <input type="text" value={name} maxLength={200} onChange={(e) => onName(e.target.value)} data-testid="gantt-ref-name" autoFocus />
      </label>{' '}
      <button type="submit" className="btn btn-primary btn-sm" disabled={!name.trim()} {...paused} data-testid="gantt-ref-save">
        {M.REF_CAPTURE_SUBMIT}
      </button>{' '}
      <button type="button" className="btn btn-link btn-sm" onClick={onClose}>
        {M.REF_CAPTURE_CLOSE}
      </button>
      <p className="muted small">{hint}</p>
    </form>
  );
}

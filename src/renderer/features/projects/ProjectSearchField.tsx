/**
 * Champ « Rechercher un projet » (T9a) : cherche dans le nom et dans le code, s'ajoute au choix « Actifs / Clôturés /
 * Archivés / Tous ». Échap vide le champ et le focus y reste. Une région `status` (présente avant le message) dit combien
 * de projets sont trouvés. Le texte est un état d'écran : rien n'est écrit.
 */
import { SEARCH_HINT, SEARCH_LABEL, searchFound, searchMaxLength } from './project-marks-messages';
import './project-marks.css';

export function ProjectSearchField({
  value,
  found,
  onChange,
}: {
  value: string;
  /** Nombre de projets trouvés ; annoncé seulement quand un texte est saisi. */
  found: number;
  onChange: (value: string) => void;
}) {
  const searching = value.trim() !== '';
  return (
    <div className="mark-search" role="search">
      <label htmlFor="project-search-input" className="mark-search-label">
        {SEARCH_LABEL}
      </label>
      <input
        id="project-search-input"
        type="search"
        className="input"
        value={value}
        maxLength={searchMaxLength}
        autoComplete="off"
        aria-describedby="project-search-hint"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value !== '') {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      <span id="project-search-hint" className="muted small">
        {SEARCH_HINT}
      </span>
      <p role="status" className="muted small mark-search-status" data-testid="project-search-status">
        {searching ? searchFound(found) : ''}
      </p>
    </div>
  );
}

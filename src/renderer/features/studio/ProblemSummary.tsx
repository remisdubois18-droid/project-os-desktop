/**
 * Liste des problèmes de la méthode (SM-10 ; §22, E09, ARB-I-28) : une phrase de comptage annoncée, puis une ligne par
 * problème — icône (⛔ ⚠, masquée aux lecteurs d'écran, affichée par le style : elle n'est pas dans le texte), mot
 * « Bloquant » ou « À vérifier », message, et un bouton qui mène à l'élément. Aucun chemin technique, aucune clé.
 */
import { goLabel, locateProblems, problemsSentence, targetOfProblem, type Problem } from '../../../core/studio/issue-text';

/** Nom accessible du bouton : « Aller à l’étape 2 — Libellé obligatoire. » (rang tiré du chemin, sinon « n sur m »). */
function goName(p: Problem, where: string): string {
  const label = goLabel(targetOfProblem(p));
  const rank = where && !/ sur /.test(where) && (targetOfProblem(p) === 'step' || targetOfProblem(p) === 'document') ? ` ${where.replace(/^\S+ /, '')}` : '';
  const tail = where && !rank ? ` (${where})` : '';
  return `${label}${rank} — ${p.message}${tail}`;
}

const WORD = { blocking: 'Bloquant', check: 'À vérifier' } as const;
const ICON = { blocking: '⛔', check: '⚠' } as const;

export function ProblemSummary({ problems, onGo }: { problems: Problem[]; onGo: (problem: Problem) => void }) {
  const where = locateProblems(problems);
  return (
    <div className="studio-problems">
      <p className="studio-problems-count" role="status" aria-live="polite">
        <strong>{problemsSentence(problems)}</strong>
      </p>
      {problems.length > 0 && (
        <ul className="studio-problem-list">
          {problems.map((p, i) => (
            <li key={i} className={`studio-problem studio-problem-${p.severity}`}>
              <span className="studio-problem-icon" aria-hidden="true" data-icon={ICON[p.severity]} />
              <strong>{WORD[p.severity]}</strong>
              {' : '}
              <span>{p.message}</span>
              {where[i] && <span className="muted"> ({where[i]})</span>}{' '}
              <button type="button" className="link-button" aria-label={goName(p, where[i] ?? '')} onClick={() => onGo(p)}>
                {goLabel(targetOfProblem(p))}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

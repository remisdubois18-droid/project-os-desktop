/**
 * Liste des problèmes de la méthode (SM-10 ; §22, E09, ARB-I-28) : une phrase de comptage annoncée, puis une ligne par
 * problème — icône (⛔ ⚠, masquée aux lecteurs d'écran, affichée par le style : elle n'est pas dans le texte), mot
 * « Bloquant » ou « À vérifier », message, et un bouton qui mène à l'élément. Aucun chemin technique, aucune clé.
 */
import { goLabel, problemsSentence, targetOfProblem, type Problem } from '../../../core/studio/issue-text';

const WORD = { blocking: 'Bloquant', check: 'À vérifier' } as const;
const ICON = { blocking: '⛔', check: '⚠' } as const;

export function ProblemSummary({ problems, onGo }: { problems: Problem[]; onGo: (problem: Problem) => void }) {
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
              <span>{p.message}</span>{' '}
              <button type="button" className="link-button" aria-label={`${goLabel(targetOfProblem(p))} — ${p.message}`} onClick={() => onGo(p)}>
                {goLabel(targetOfProblem(p))}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

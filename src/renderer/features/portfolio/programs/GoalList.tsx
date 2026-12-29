/** Objectifs, les plus pressants d'abord (D-578) : la mesure, la cible, le chemin fait et l'état en mots. */
import type { PortfolioGoal } from '../../../../core/contracts/api/portfolio-goals';
import { formatDateFr } from '../../../../core/domain/dates';
import { gainSentence, goalGain, goalStatus, goalValue, leftOutText, sortGoals, type GoalStatus } from '../../../../core/portfolio/goals';
import { Avatar } from '../../../components/Avatar';
import { Sign } from '../../../components/icons';
import { useLateCount } from '../../../components/late-days';
import { ProgressBar } from '../../../components/progress-bar';

export function GoalTag({ status }: { status: GoalStatus }) {
  return (
    <span className="goal-tag" data-etat={status.state}>
      {status.state === 'late' && <Sign kind="late" />}
      {status.label}
    </span>
  );
}

export function GoalList({ goals, today, programName, onOpen }: { goals: readonly PortfolioGoal[]; today: string; programName?: (g: PortfolioGoal) => string; onOpen: (g: PortfolioGoal) => void }) {
  const countLate = useLateCount();
  return (
    <ul className="goal-list">
      {sortGoals(goals, today).map((g) => {
        const s = goalStatus(g, today, countLate);
        const from = programName?.(g);
        const gain = goalGain(g, today);
        return (
          <li key={g.id} data-objectif={g.title}>
            <div className="goal-name">
              <button type="button" className="link-button" onClick={() => onOpen(g)}>
                {g.title}
              </button>
              <span className="demand-from">
                {from}
                {from && g.dueOn ? ' · ' : ''}
                {g.dueOn && `Pour le ${formatDateFr(g.dueOn)}`}
              </span>
              {g.leftOut && <span className="demand-from">{leftOutText(g.leftOut)}</span>}
              {gain && <span className="demand-from">{`Gain : ${gainSentence(gain, g.gainUnit)}`}</span>}
            </div>
            <div className="goal-path">
              <span>
                <strong>{s.last ? goalValue(g, s.last.value) : '—'}</strong>
                {g.kind === 'number' && <span className="muted">{` sur ${goalValue(g, g.target)}`}</span>}
              </span>
              {g.kind === 'number' && <ProgressBar done={s.progress ?? 0} counted={1} />}
            </div>
            <GoalTag status={s} />
            {g.owner ? (
              <span className="goal-owner" title={g.owner}>
                <Avatar name={g.owner} />
                <span className="sr-only">{`Suivi par ${g.owner}`}</span>
              </span>
            ) : (
              <span className="goal-owner" />
            )}
          </li>
        );
      })}
    </ul>
  );
}

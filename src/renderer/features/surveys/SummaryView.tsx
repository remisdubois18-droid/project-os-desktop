/**
 * Synthèse d'un sondage à l'écran (chantier SONDAGES, D-258) : un tableau par question, avec des barres en CSS simple. Chaque
 * barre est doublée d'un texte (nombre et part) : rien n'est dit par la seule couleur ou la seule longueur. L'écran ne
 * recalcule rien : il montre la synthèse rendue par le serveur.
 */
import { displayValue } from '../../../core/domain/fields';
import type { QuestionSummary, SurveySummary } from '../../../core/surveys';
import { VOTE_NOT_DECISION } from './messages';

const fr = (n: number | null): string => (n === null ? '—' : String(n).replace('.', ','));
const pct = (share: number): string => `${Math.round(share * 100)} %`;

function Bar({ share }: { share: number }) {
  return (
    <span className="survey-bar" aria-hidden="true">
      <span className="survey-bar-fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%` }} />
    </span>
  );
}

function Question({ q }: { q: QuestionSummary }) {
  if (q.kind === 'withheld') {
    return (
      <section className="survey-result" data-survey-result={q.key} data-survey-withheld="true">
        <h4>{q.label}</h4>
        <p className="banner banner-info" role="note">
          {q.message}
        </p>
      </section>
    );
  }
  return (
    <section className="survey-result" data-survey-result={q.key}>
      <h4>{q.label}</h4>
      <p className="small muted">
        {q.answered} réponse{q.answered > 1 ? 's' : ''} à cette question
      </p>
      {q.kind === 'choice' && (
        <table className="survey-table">
          <thead>
            <tr>
              <th scope="col">Option</th>
              <th scope="col">Réponses</th>
              <th scope="col">Part</th>
              <th scope="col" aria-hidden="true" />
            </tr>
          </thead>
          <tbody>
            {q.options.map((o) => (
              <tr key={o.key} data-survey-option={o.key} className={q.top.includes(o.key) ? 'survey-top' : undefined}>
                <th scope="row">
                  {o.label}
                  {q.top.includes(o.key) && <span className="badge badge-info survey-top-badge">le plus choisi</span>}
                </th>
                <td>{o.count}</td>
                <td>{pct(o.share)}</td>
                <td>
                  <Bar share={o.share} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.kind === 'number' && (
        <>
          <p data-survey-stats={q.key}>
            Moyenne : <strong>{fr(q.mean)}</strong> · Médiane : <strong>{fr(q.median)}</strong> · Minimum : <strong>{fr(q.min)}</strong> · Maximum : <strong>{fr(q.max)}</strong>
          </p>
          <table className="survey-table">
            <thead>
              <tr>
                <th scope="col">Valeur</th>
                <th scope="col">Réponses</th>
                <th scope="col">Part</th>
                <th scope="col" aria-hidden="true" />
              </tr>
            </thead>
            <tbody>
              {q.distribution.map((d) => {
                const share = q.answered ? d.count / q.answered : 0;
                return (
                  <tr key={d.value}>
                    <th scope="row">{fr(d.value)}</th>
                    <td>{d.count}</td>
                    <td>{pct(share)}</td>
                    <td>
                      <Bar share={share} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      {q.kind === 'dates' && (
        <table className="survey-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Réponses</th>
            </tr>
          </thead>
          <tbody>
            {q.values.map((d) => (
              <tr key={d.value}>
                <th scope="row">{displayValue({ key: q.key, label: q.label, type: 'date' }, d.value)}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {q.kind === 'texts' &&
        (q.texts.length === 0 ? (
          <p className="small muted">Aucun texte.</p>
        ) : (
          <ul className="survey-texts" data-survey-texts={q.key}>
            {q.texts.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        ))}
    </section>
  );
}

export function SummaryView({ summary }: { summary: SurveySummary }) {
  if (summary.status !== 'ok') {
    return (
      <p className="banner banner-info" role="note" data-survey="synthese-absente" data-survey-status={summary.status}>
        {summary.message}
      </p>
    );
  }
  return (
    <div className="survey-summary" data-survey="synthese">
      <p data-survey="total">
        <strong>{summary.responses}</strong> réponse{(summary.responses ?? 0) > 1 ? 's' : ''} au sondage
      </p>
      {summary.questions.map((q) => (
        <Question key={q.key} q={q} />
      ))}
      <p className="small muted" role="note">
        {VOTE_NOT_DECISION}
      </p>
    </div>
  );
}

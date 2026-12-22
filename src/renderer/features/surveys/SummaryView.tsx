/**
 * Synthèse d'un sondage à l'écran (chantier SONDAGES, D-258) : un tableau par question, avec des barres en CSS simple. Chaque
 * barre est doublée d'un texte (nombre et part) : rien n'est dit par la seule couleur ou la seule longueur. L'écran ne
 * recalcule rien : il montre la synthèse rendue par le serveur.
 *
 * Mandat D-288, atelier (S16), ajout : avec `onPropose` (panneau « Sondages de la réunion »), chaque réponse ou conclusion de la
 * synthèse porte un bouton « Proposer une action ». Le choix est remis à l'appelant tel que la synthèse le montre (question et
 * réponse) : aucun nom n'y entre, la synthèse n'en porte pas. Sans `onPropose` (onglet « Sondages »), rendu inchangé.
 * Tranche atelier-exigence : `proposeWords` (« une action ou une exigence ») nomme les natures offertes ; absent, « une action ».
 */
import type { ReactNode } from 'react';
import { displayValue } from '../../../core/domain/fields';
import type { QuestionSummary, SurveySummary } from '../../../core/surveys';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import { VOTE_NOT_DECISION } from './messages';

const fr = (n: number | null): string => (n === null ? '—' : String(n).replace('.', ','));
const pct = (share: number): string => `${Math.round(share * 100)} %`;

/** Réponse ou conclusion choisie dans la synthèse : la question et la réponse, telles que la synthèse les montre. */
export interface SummaryPick {
  questionKey: string;
  question: string;
  /** Réponse telle que le bouton la nomme (option, date, texte, moyenne). */
  name: string;
  answer: string;
}

/** Taille maximale de l'extrait d'une proposition (contrat `meetings.createProposal`, `excerpt`). */
const EXCERPT_MAX = 10_000;

const dateFr = (q: QuestionSummary, value: string): string => displayValue({ key: q.key, label: q.label, type: 'date' }, value);

/**
 * Réponses ou conclusions d'une question qui peuvent servir d'extrait, dans l'ordre de l'écran ; rien sous le seuil, rien pour une
 * option ou une date que personne n'a choisie.
 */
export function summaryPicks(q: QuestionSummary): SummaryPick[] {
  const pick = (name: string, answer: string): SummaryPick => ({ questionKey: q.key, question: q.label, name, answer });
  switch (q.kind) {
    case 'choice':
      return q.options.filter((o) => o.count > 0).map((o) => pick(o.label, `« ${o.label} » : ${plural(o.count, 'réponse', 'réponses')} sur ${q.answered} (${pct(o.share)})`));
    case 'number':
      return q.answered === 0 ? [] : [pick(`moyenne ${fr(q.mean)}`, `moyenne ${fr(q.mean)} ; médiane ${fr(q.median)} ; minimum ${fr(q.min)} ; maximum ${fr(q.max)} (${plural(q.answered, 'réponse', 'réponses')})`)];
    case 'dates':
      return q.values.filter((d) => d.count > 0).map((d) => pick(dateFr(q, d.value), `« ${dateFr(q, d.value)} » : ${plural(d.count, 'réponse', 'réponses')}`));
    case 'texts':
      return q.texts.map((t) => pick(t, `« ${t} »`));
    default:
      return [];
  }
}

/** Extrait d'une proposition : sondage, question, réponse (point d'origine), borné à la taille du contrat. */
export function summaryExcerpt(surveyTitle: string, pick: SummaryPick): string {
  const text = `Sondage « ${surveyTitle} », question « ${pick.question} » : ${pick.answer}`;
  return text.length <= EXCERPT_MAX ? text : `${text.slice(0, EXCERPT_MAX - 1)}…`;
}

/** Libellé court d'une réponse pour le nom accessible du bouton. */
const shortLabel = (label: string): string => (label.length > 80 ? `${label.slice(0, 79)}…` : label);

/** Natures nommées par défaut sur les boutons. */
const DEFAULT_PROPOSE_WORDS = 'une action';

function ProposeButton({ pick, onPropose, words, named }: { pick: SummaryPick; onPropose: (pick: SummaryPick) => void; words: string; named?: boolean }): ReactNode {
  const label = `Proposer ${words} depuis « ${shortLabel(pick.name)} »`;
  return (
    <Button size="sm" variant="ghost" data-survey-propose={pick.questionKey} aria-label={label} onClick={() => onPropose(pick)}>
      {named ? label : `Proposer ${words}`}
    </Button>
  );
}

/** Boutons sous un tableau (options, dates) : hors des cellules, pour que les en-têtes de ligne restent ceux des données. */
function ProposeRow({ picks, onPropose, words }: { picks: SummaryPick[]; onPropose: ((pick: SummaryPick) => void) | undefined; words: string }): ReactNode {
  if (!onPropose || picks.length === 0) return null;
  return (
    <p className="survey-actions">
      {picks.map((p, i) => (
        <ProposeButton key={i} pick={p} onPropose={onPropose} words={words} named />
      ))}
    </p>
  );
}

function Bar({ share }: { share: number }) {
  return (
    <span className="survey-bar" aria-hidden="true">
      <span className="survey-bar-fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, share)) * 100)}%` }} />
    </span>
  );
}

function Question({ q, onPropose, words }: { q: QuestionSummary; onPropose?: ((pick: SummaryPick) => void) | undefined; words: string }) {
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
  const picks = onPropose ? summaryPicks(q) : [];
  return (
    <section className="survey-result" data-survey-result={q.key}>
      <h4>{q.label}</h4>
      <p className="small muted">
        {q.answered} réponse{q.answered > 1 ? 's' : ''} à cette question
      </p>
      {q.kind === 'choice' && (
        <table aria-label={q.label} className="survey-table">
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
            {onPropose && picks[0] && (
              <>
                {' '}
                <ProposeButton pick={picks[0]} onPropose={onPropose} words={words} />
              </>
            )}
          </p>
          <table aria-label={q.label} className="survey-table">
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
        <table aria-label={q.label} className="survey-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Réponses</th>
            </tr>
          </thead>
          <tbody>
            {q.values.map((d) => (
              <tr key={d.value}>
                <th scope="row">{dateFr(q, d.value)}</th>
                <td>{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(q.kind === 'choice' || q.kind === 'dates') && <ProposeRow picks={picks} onPropose={onPropose} words={words} />}
      {q.kind === 'texts' &&
        (q.texts.length === 0 ? (
          <p className="small muted">Aucun texte.</p>
        ) : (
          <ul className="survey-texts" data-survey-texts={q.key}>
            {q.texts.map((t, i) => (
              <li key={i}>
                {t}
                {onPropose && (
                  <>
                    {' '}
                    <ProposeButton pick={picks[i]!} onPropose={onPropose} words={words} />
                  </>
                )}
              </li>
            ))}
          </ul>
        ))}
    </section>
  );
}

export function SummaryView({
  summary,
  onPropose,
  proposeWords = DEFAULT_PROPOSE_WORDS,
}: {
  summary: SurveySummary;
  onPropose?: ((pick: SummaryPick) => void) | undefined;
  /** Natures offertes, pour les boutons (« une action ou une exigence ») ; par défaut « une action ». */
  proposeWords?: string | undefined;
}) {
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
        <Question key={q.key} q={q} onPropose={onPropose} words={proposeWords} />
      ))}
      <p className="small muted" role="note">
        {VOTE_NOT_DECISION}
      </p>
    </div>
  );
}

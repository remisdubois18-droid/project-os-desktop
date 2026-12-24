/**
 * Agenda dans les deux sens (D-586) : l'analyse montrée, les choix de la personne, puis l'application. Rien n'est écrit avant
 * son accord ; un choix changé après l'accord le retire.
 */
import { useCallback, useEffect, useId, useState } from 'react';
import type { AgendaAnalysis, AgendaConnection, AgendaRun } from '../../../../core/contracts/api/connectors-agenda';
import { agendaTotals, conflictKey, decisionOf, type AgendaChoices, type AgendaDecision, type AgendaResolution, type AgendaRow } from '../../../../core/connectors/agenda/plan';
import { formatDateFr, addDays } from '../../../../core/domain/dates';
import { call } from '../../../api/client';
import { Badge, Button, ErrorBanner, Spinner } from '../../../components/ui';
import { plural } from '../../../components/text';
import { useRunner } from '../../../components/use-runner';
import { DECISION_LABELS, RESOLUTION_LABELS, grouped, runLine, summaryLine } from './review';

function Changes({ row, choices, onResolve }: { row: AgendaRow; choices: AgendaChoices; onResolve: (key: string, r: AgendaResolution) => void }) {
  const uid = useId();
  return (
    <ul className="connectors-lines">
      {row.changes.map((c) => {
        const key = conflictKey(row.id, c.field);
        return (
          <li key={c.field}>
            {c.direction === 'conflict' ? (
              <fieldset className="connectors-fieldset">
                <legend>{c.label} : changé des deux côtés</legend>
                <p className="connectors-values">
                  Project OS : « {c.project || 'vide'} ». Agenda : « {c.agenda || 'vide'} ».{c.base !== null ? ` Avant : « ${c.base || 'vide'} ».` : ''}
                </p>
                <div className="connectors-radios">
                  {c.options.map((o) => (
                    <label key={o}>
                      <input type="radio" name={`${uid}-${c.field}`} checked={choices.conflicts?.[key] === o} onChange={() => onResolve(key, o)} /> {RESOLUTION_LABELS[o]}
                    </label>
                  ))}
                </div>
              </fieldset>
            ) : c.direction === 'to_project' ? (
              <>
                {c.label}, dans le projet : « {c.project || 'vide'} » devient « {c.agenda || 'vide'} »
              </>
            ) : (
              <>
                {c.label}, dans l’agenda : « {c.agenda || 'vide'} » devient « {c.project || 'vide'} »
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Row({ row, choices, onDecide, onResolve }: { row: AgendaRow; choices: AgendaChoices; onDecide: (d: AgendaDecision) => void; onResolve: (key: string, r: AgendaResolution) => void }) {
  const decision = decisionOf(row, choices);
  const act = row.allowed.find((d) => d !== 'skip');
  const name = `${row.ref ? `${row.ref} ` : ''}${row.title}`;
  return (
    <tr data-agenda-row={row.title}>
      <td>
        <strong>{row.title}</strong> {row.ref && <span className="muted">{row.ref}</span>} {row.private && <Badge tone="neutral">Privé</Badge>} {row.recurring && <Badge tone="neutral">Série</Badge>}
        <div className="muted">
          {row.when}
          {row.place && ` — ${row.place}`}
        </div>
      </td>
      <td>
        {row.changes.length > 0 && <Changes row={row} choices={choices} onResolve={onResolve} />}
        {row.notes.map((n) => (
          <p key={n} className="muted small">
            {n}
          </p>
        ))}
      </td>
      <td>
        {act && row.allowed.length === 2 ? (
          <label className="connectors-check">
            <input type="checkbox" checked={decision !== 'skip'} aria-label={`${DECISION_LABELS[act]} : ${name}`} onChange={(e) => onDecide(e.target.checked ? act : 'skip')} /> {DECISION_LABELS[act]}
          </label>
        ) : act ? (
          <select value={decision} aria-label={`Que faire de : ${name}`} onChange={(e) => onDecide(e.target.value as AgendaDecision)}>
            {row.allowed.map((d) => (
              <option key={d} value={d}>
                {DECISION_LABELS[d]}
              </option>
            ))}
          </select>
        ) : (
          <span className="muted">{DECISION_LABELS.skip}</span>
        )}
      </td>
    </tr>
  );
}

export function RunResult({ run }: { run: AgendaRun }) {
  const kept = run.lines.filter((l) => l.outcome !== 'done');
  return (
    <div data-agenda-result>
      <p>{runLine(run.counts)}.</p>
      {kept.length > 0 && (
        <ul className="connectors-lines">
          {kept.map((l, i) => (
            <li key={i} className={l.outcome === 'failed' ? 'connectors-error' : 'connectors-warning'}>
              {l.title ?? l.ref ?? l.what} ({l.date}) : {l.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AgendaReview({ connection, onClose, onApplied }: { connection: AgendaConnection; onClose: () => void; onApplied: () => void }) {
  const uid = useId();
  const [analysis, setAnalysis] = useState<AgendaAnalysis | null>(null);
  const [choices, setChoices] = useState<AgendaChoices>({});
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<AgendaRun | null>(null);
  const { busy, error, run } = useRunner();
  const id = connection.id;
  const analyse = useCallback(
    () =>
      run(async () => {
        setAnalysis(null);
        setResult(null);
        setConsent(false);
        setChoices({});
        setAnalysis(await call('connectors.agendaAnalyse', { id }));
      }),
    [run, id],
  );
  useEffect(() => void analyse(), [analyse]);
  const change = (next: AgendaChoices) => {
    setChoices(next);
    setConsent(false);
  };
  const apply = () =>
    run(async () => {
      setConsent(false);
      const done = await call('connectors.agendaApply', { id, fingerprint: analysis!.fingerprint, choices, consent: true });
      setAnalysis(null);
      setResult(done);
      onApplied();
    });
  const rows = analysis?.rows ?? [];
  const totals = agendaTotals(rows, choices);
  const doing = totals.toAgenda + totals.toProject + totals.settled;
  const fresh = rows.filter((r) => r.kind === 'new_in_agenda');
  return (
    <section className="connectors-card" aria-labelledby={`${uid}-t`} aria-busy={busy} data-agenda-review>
      <div className="connectors-head">
        <h4 id={`${uid}-t`}>Comparaison</h4>
        <Button size="sm" variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
      {busy && <Spinner />}
      <ErrorBanner error={error} />
      {result && (
        <div role="status">
          <RunResult run={result} />
        </div>
      )}
      {analysis && (
        <>
          <p role="status" data-agenda-summary>
            <strong>{rows.length ? summaryLine(totals, fresh.filter((r) => decisionOf(r, choices) === 'skip').length) : 'Tout est à jour.'}</strong>
          </p>
          <p className="muted small">
            Du {formatDateFr(analysis.from)} au {formatDateFr(addDays(analysis.to, -1))}. {plural(analysis.unchanged, 'élément déjà à jour', 'éléments déjà à jour')}.
            {analysis.otherProjects > 0 && ` ${plural(analysis.otherProjects, 'événement d’un autre projet, laissé tel quel', 'événements d’autres projets, laissés tels quels')}.`}
            {!analysis.writable && ' Agenda en lecture seule.'}
          </p>
          {analysis.problem && <p className="connectors-warning">{analysis.problem}</p>}
          {grouped(rows).map((g) => (
            <div key={g.key} className="table-wrap" data-agenda-group={g.key}>
              <table className="table connectors-rows">
                <caption className="connectors-caption">
                  {g.title} ({g.rows.length}){' '}
                  {g.key === 'new' && (
                    <Button size="sm" onClick={() => change({ ...choices, rows: { ...choices.rows, ...Object.fromEntries(g.rows.map((r) => [r.id, 'create' as const])) } })}>
                      Tout cocher
                    </Button>
                  )}
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Élément</th>
                    <th scope="col">Ce qui change</th>
                    <th scope="col">Votre choix</th>
                  </tr>
                </thead>
                <tbody>
                  {g.rows.map((r) => (
                    <Row
                      key={r.id}
                      row={r}
                      choices={choices}
                      onDecide={(d) => change({ ...choices, rows: { ...choices.rows, [r.id]: d } })}
                      onResolve={(key, x) => change({ ...choices, conflicts: { ...choices.conflicts, [key]: x } })}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {doing > 0 && !analysis.problem && (
            <>
              <label className="connectors-check">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> J’ai lu ces changements et je les accepte.
              </label>
              <div className="connectors-actions">
                <Button variant="primary" disabled={busy || !consent} onClick={() => void apply()}>
                  Appliquer
                </Button>
              </div>
            </>
          )}
        </>
      )}
      {!busy && (result || error || (analysis && doing === 0)) && (
        <div className="connectors-actions">
          <Button onClick={() => void analyse()}>Analyser de nouveau</Button>
        </div>
      )}
    </section>
  );
}

/**
 * Agenda dans les deux sens (D-586) : l'analyse montrée, les choix de la personne, puis l'application. Rien n'est écrit avant
 * son accord ; un choix changé après l'accord le retire.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { AgendaAnalysis, AgendaConnection, AgendaProgress, AgendaRun } from '../../../../core/contracts/api/connectors-agenda';
import { agendaTotals, conflictKey, decisionOf, type AgendaChoices, type AgendaDecision, type AgendaResolution, type AgendaRow } from '../../../../core/connectors/agenda/plan';
import { formatDateFr, addDays } from '../../../../core/domain/dates';
import { call } from '../../../api/client';
import { Badge, Button, ErrorBanner, Spinner } from '../../../components/ui';
import { plural } from '../../../components/text';
import { useRunner } from '../../../components/use-runner';
import { DECISION_LABELS, RESOLUTION_LABELS, groupChoices, grouped, keepChoices, runLine, summaryLine, withDecision, type GroupChoice } from './review';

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
            ) : c.direction === 'none' ? (
              <>
                {c.label}. Agenda : « {c.agenda || 'vide'} ». Project OS : « {c.project || 'vide'} ».
              </>
            ) : c.direction === 'to_project' && choices.conflicts?.[key] !== 'project' ? (
              <>
                {c.label}, dans le projet : « {c.project || 'vide'} » devient « {c.agenda || 'vide'} »{' '}
                {c.options.includes('project') && (
                  <Button size="sm" onClick={() => onResolve(key, 'project')} aria-label={`${RESOLUTION_LABELS.project} : ${c.label}, ${row.title}`}>
                    {RESOLUTION_LABELS.project}
                  </Button>
                )}
              </>
            ) : (
              <>
                {c.label}, dans l’agenda : « {c.agenda || 'vide'} » devient « {c.project || 'vide'} »{' '}
                {c.direction === 'to_project' && (
                  <Button size="sm" onClick={() => onResolve(key, 'agenda')} aria-label={`${RESOLUTION_LABELS.agenda} : ${c.label}, ${row.title}`}>
                    {RESOLUTION_LABELS.agenda}
                  </Button>
                )}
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

/** Choix pour tout un groupe : il remplit la colonne « Votre choix », rien de plus ; l'accord et « Appliquer » restent à donner. */
function GroupActions({ choices, onChoose }: { choices: GroupChoice[]; onChoose: (x: GroupChoice) => void }) {
  if (!choices.length) return null;
  return (
    <div role="group" aria-label="Choix pour tout le groupe" className="connectors-actions">
      {choices.map((x) => (
        <Button key={x.decision} size="sm" aria-pressed={x.current} onClick={() => !x.current && onChoose(x)}>
          {x.label}
        </Button>
      ))}
    </div>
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

const PROGRESS_MS = 500;

/** Mise à jour en cours : où elle en est, et l'arrêt entre deux événements. Ce qui est déjà parti reste fait. */
function Going({ connectionId, live, onStop }: { connectionId: string; live: AgendaProgress | null; onStop: () => void }) {
  const { busy, error, run } = useRunner();
  const box = useRef<HTMLDivElement>(null);
  // La liste a disparu avec le clic sur « Appliquer » : l'avancement vient sous les yeux.
  useEffect(() => void box.current?.scrollIntoView({ block: 'nearest' }), []);
  const stopping = live?.stopping === true;
  const known = live !== null && live.total > 0;
  return (
    <div data-agenda-progress ref={box}>
      <p role="status">{stopping ? 'Arrêt demandé : l’événement en cours se termine.' : 'Mise à jour en cours. Vous pouvez l’arrêter : ce qui est déjà parti reste fait.'}</p>
      <div className="connectors-actions">
        {known && (
          <span>
            <progress aria-label="Changements faits" value={live.done} max={live.total} /> <span data-agenda-count>{live.done} sur {live.total}</span>
          </span>
        )}
        <Button disabled={busy || stopping} onClick={() => void run(async () => { await call('connectors.agendaStop', { id: connectionId }); onStop(); })}>
          Arrêter
        </Button>
      </div>
      <ErrorBanner error={error} />
    </div>
  );
}

/** `round` : augmente à chaque « Comparer » demandé alors que l'analyse est déjà ouverte ; elle est alors refaite. */
export function AgendaReview({ connection, round, onClose, onApplied }: { connection: AgendaConnection; round: number; onClose: () => void; onApplied: () => void }) {
  const uid = useId();
  const [analysis, setAnalysis] = useState<AgendaAnalysis | null>(null);
  const [choices, setChoices] = useState<AgendaChoices>({});
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<AgendaRun | null>(null);
  /** Choix revenus à la proposition parce que leur ligne a changé. */
  const [redo, setRedo] = useState(0);
  // Un seul travail à la fois : une analyse demandée pendant une application ne vient pas s'y mêler.
  const { busy, error, run } = useRunner({ once: true });
  const id = connection.id;
  const shown = useRef({ analysis, choices });
  shown.current = { analysis, choices };
  const analyse = useCallback(() => {
    const before = shown.current;
    return run(
      async () => {
        setAnalysis(null);
        setResult(null);
        setCut(false);
        setConsent(false);
        setRedo(0);
        const next = await call('connectors.agendaAnalyse', { id });
        const kept = before.analysis ? keepChoices(before.analysis.rows, next.rows, before.choices) : { choices: {}, redo: 0 };
        setChoices(kept.choices);
        setRedo(kept.redo);
        setAnalysis(next);
      },
      undefined,
      // Agenda injoignable : l'analyse et les choix d'avant reviennent à l'écran, avec l'erreur.
      () => setAnalysis(before.analysis),
    );
  }, [run, id]);
  // Mise à jour suivie : lancée ici (`mine`), ou déjà en cours quand la page s'ouvre ; la comparaison attend alors sa fin.
  const [watching, setWatching] = useState(false);
  const [live, setLive] = useState<AgendaProgress | null>(null);
  const mine = useRef(false);
  const elsewhere = useRef(false);
  /** Dernier bilan connu quand le suivi commence : un autre, à la fin, est celui de cet envoi. */
  const lastRun = useRef<Promise<string | null>>(Promise.resolve(null));
  const [cut, setCut] = useState(false);
  useEffect(() => {
    let on = true;
    call('connectors.agendaProgress', { id }).then(
      (p) => {
        if (!on || (p && mine.current)) return;
        if (!p) return void analyse();
        elsewhere.current = true;
        lastRun.current = call('connectors.agendaRuns', { id }).then((r) => r[0]?.id ?? null, () => null);
        setLive(p);
        setWatching(true);
      },
      () => on && void analyse(),
    );
    return () => {
      on = false;
    };
  }, [analyse, round, id]);
  useEffect(() => {
    if (!watching) return;
    let on = true;
    const tick = () =>
      call('connectors.agendaProgress', { id }).then(
        (p) => {
          if (!on) return;
          if (p) return setLive(p);
          if (!elsewhere.current) return;
          elsewhere.current = false;
          setWatching(false);
          void (async () => {
            await analyse();
            const [before, run] = [await lastRun.current, (await call('connectors.agendaRuns', { id }))[0]];
            if (run && run.id !== before) setResult(run);
            else setCut(true);
          })().catch(() => undefined);
        },
        () => undefined,
      );
    const t = setInterval(() => void tick(), PROGRESS_MS);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [watching, id, analyse]);
  const change = (next: AgendaChoices) => {
    setChoices(next);
    setConsent(false);
  };
  const apply = () =>
    run(async () => {
      setConsent(false);
      setLive(null);
      mine.current = true;
      setWatching(true);
      const done = await call('connectors.agendaApply', { id, fingerprint: analysis!.fingerprint, choices, consent: true }).finally(() => {
        mine.current = false;
        setWatching(false);
      });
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
      {busy && !watching && <Spinner />}
      {watching && <Going connectionId={id} live={live} onStop={() => setLive((x) => ({ done: 0, total: 0, ...x, stopping: true }))} />}
      {cut && <p className="connectors-warning">La mise à jour s’est arrêtée sans bilan. La comparaison ci-dessous montre ce qui reste.</p>}
      <ErrorBanner error={error} />
      {result && (
        <div role="status">
          <RunResult run={result} />
        </div>
      )}
      {analysis && !watching && (
        <>
          <p role="status" data-agenda-summary>
            <strong>{rows.length ? summaryLine(totals, fresh.filter((r) => decisionOf(r, choices) === 'skip').length) : analysis.unread.length ? 'Rien à mettre à jour parmi les événements lus.' : 'Tout est à jour.'}</strong>
          </p>
          <p className="muted small">
            Du {formatDateFr(analysis.from)} au {formatDateFr(addDays(analysis.to, -1))}. {plural(analysis.unchanged, 'élément déjà à jour', 'éléments déjà à jour')}.
            {analysis.otherProjects > 0 && ` ${plural(analysis.otherProjects, 'événement de Project OS que ce projet ne connaît pas, laissé tel quel', 'événements de Project OS que ce projet ne connaît pas, laissés tels quels')}.`}
            {!analysis.writable && ' Agenda en lecture seule.'}
          </p>
          {analysis.problem && <p className="connectors-warning">{analysis.problem}</p>}
          {analysis.unread.length > 0 && (
            <div className="connectors-warning" data-agenda-unread>
              <p>
                {plural(analysis.unread.length, 'événement de l’agenda n’a pas pu être lu : il est laissé tel quel', 'événements de l’agenda n’ont pas pu être lus : ils sont laissés tels quels')}. Les autres sont comparés.
              </p>
              <ul className="connectors-lines">
                {analysis.unread.map((u, i) => (
                  <li key={i}>
                    « {u.title} »{u.date && ` (${formatDateFr(u.date)})`} : {u.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {redo > 0 && (
            <p className="connectors-warning" data-agenda-redo>
              {redo} choix à refaire : {redo > 1 ? 'ces lignes ont' : 'la ligne a'} changé depuis la comparaison précédente. Les autres choix sont gardés.
            </p>
          )}
          {grouped(rows).map((g) => (
            <div key={g.key} className="table-wrap" data-agenda-group={g.key}>
              <table className="table connectors-rows">
                <caption className="connectors-caption">
                  {g.title} ({g.rows.length}){' '}
                  <GroupActions choices={groupChoices(g, choices)} onChoose={(x) => change(withDecision(choices, x))} />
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
      {!busy && !watching && (result || error || (analysis && doing === 0)) && (
        <div className="connectors-actions">
          <Button onClick={() => void analyse()}>Comparer</Button>
        </div>
      )}
    </section>
  );
}

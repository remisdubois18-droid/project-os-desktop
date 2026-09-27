/**
 * Synchronisation d'une connexion (UC-39), en deux temps :
 * 1) analyse sans écriture (`connectors.analyse`) : changements de chaque côté ligne par ligne, statuts visés,
 *    conflits, lignes nouvelles, disparues ou supprimées, erreurs expliquées ; chaque choix relance l'analyse ;
 * 2) application confirmée (`connectors.apply`) de l'analyse montrée (même empreinte), avec confirmation distincte
 *    des décisions qui arrivent dans un état terminé. En cas d'échec, rien n'est modifié : la cause est affichée et
 *    « Relancer l'analyse » permet de reprendre.
 */
import { useEffect, useId, useState } from 'react';
import type {
  ConnectorAnalysis,
  ConnectorResolution,
  ConnectorRowDecision,
  ConnectorSummary,
  ConnectorSyncDetail,
  ConnectorSyncRow,
  SyncChoices,
} from '../../../core/contracts/api/connectors';
import { call, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { SYNC_DECISION_LABELS, SYNC_DIRECTION_LABELS, SYNC_MASTER_LABELS, SYNC_RESOLUTION_LABELS, SYNC_ROW_KIND_LABELS, SYNC_STATUS_LABELS, SYNC_STATUS_TONES } from './labels';
import { CountsList } from './SyncHistory';

export function SyncPanel({ connection, onClose }: { connection: ConnectorSummary; onClose: () => void }) {
  const uid = useId();
  const [choices, setChoices] = useState<SyncChoices>({});
  const [analysis, setAnalysis] = useState<ConnectorAnalysis | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [applyError, setApplyError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmDecisions, setConfirmDecisions] = useState(false);
  const [done, setDone] = useState<ConnectorSyncDetail | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);

  const run = async (next: SyncChoices) => {
    setLoading(true);
    setError(null);
    try {
      setAnalysis(await call('connectors.analyse', { id: connection.id, choices: next }));
    } catch (e) {
      setError(toApiError(e));
      setAnalysis(null);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void run({});
    // Nouvelle analyse à chaque connexion choisie.
  }, [connection.id]);

  const update = (next: SyncChoices) => {
    setChoices(next);
    setApplyError(null);
    void run(next);
  };
  const resolve = (conflictId: string, r: ConnectorResolution) => update({ ...choices, conflicts: { ...choices.conflicts, [conflictId]: r } });
  const decide = (rowId: string, d: ConnectorRowDecision) => update({ ...choices, rows: { ...choices.rows, [rowId]: d } });

  const apply = async () => {
    if (!analysis) return;
    setLoading(true);
    setApplyError(null);
    try {
      const result = await call('connectors.apply', {
        id: connection.id,
        fingerprint: analysis.fingerprint,
        choices,
        ...(analysis.decisionsTaken ? { confirmDecisionsTaken: confirmDecisions } : {}),
      });
      setDone(result);
      setAnalysis(null);
    } catch (e) {
      setApplyError(toApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const restart = () => {
    setDone(null);
    setApplyError(null);
    setChoices({});
    setConfirmDecisions(false);
    void run({});
  };

  if (done) {
    return (
      <section className="connectors-card" aria-labelledby={`${uid}-done`}>
        <h3 id={`${uid}-done`}>Synchronisation appliquée</h3>
        <p className="connectors-done" role="status">
          Synchronisation de « {connection.label} » appliquée : {done.counts.toProject} ligne(s) reportée(s) dans le projet, {done.counts.toFile} dans le fichier.
        </p>
        <CountsList counts={done.counts} />
        {done.previousCopy && <p className="muted">Version précédente du fichier conservée dans l’espace : {done.previousCopy}</p>}
        <div className="connectors-actions">
          <Button onClick={restart}>Nouvelle analyse</Button>
          <Button variant="ghost" onClick={onClose}>
            Fermer
          </Button>
        </div>
      </section>
    );
  }

  const rows = analysis?.rows ?? [];
  const visible = showUnchanged ? rows : rows.filter((r) => r.status !== 'unchanged');
  const blocked = !analysis || analysis.problems.length > 0 || (analysis.decisionsTaken > 0 && !confirmDecisions);

  return (
    <section className="connectors-card" aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`}>Analyse de la synchronisation</h3>
      <p className="muted">Rien n’est modifié tant que vous n’avez pas confirmé l’application. Chaque choix relance l’analyse.</p>
      {loading && <Spinner label="Analyse en cours…" />}
      <ErrorBanner error={error} title="L’analyse n’a pas pu être faite" />
      {analysis && (
        <>
          <p>
            {analysis.first ? 'Première synchronisation' : 'Synchronisation'} avec « {analysis.file.fileName} »
            {analysis.file.exists ? ` (${analysis.file.dataRows} ligne(s) ou événement(s))` : ' (le fichier sera créé)'}.
          </p>
          {analysis.problems.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>La synchronisation ne peut pas être appliquée :</strong>
              <ul>
                {analysis.problems.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
          {analysis.warnings.length > 0 && (
            <ul className="connectors-messages" aria-label="Avertissements">
              {analysis.warnings.map((w, i) => (
                <li key={i} className="connectors-warning">
                  {w}
                </li>
              ))}
            </ul>
          )}
          <CountsList counts={analysis.counts} />
          {analysis.nothingToDo && <p className="connectors-done">Rien à synchroniser : Project OS et le fichier sont à jour.</p>}
          {rows.length > 0 && (
            <label className="connectors-check">
              <input type="checkbox" checked={showUnchanged} onChange={(e) => setShowUnchanged(e.target.checked)} /> Afficher aussi les lignes inchangées
            </label>
          )}
          {visible.length > 0 && (
            <div className="table-wrap">
              <table className="table connectors-rows">
                <caption className="sr-only">Lignes analysées</caption>
                <thead>
                  <tr>
                    <th scope="col">Ligne</th>
                    <th scope="col">Objet</th>
                    <th scope="col">État</th>
                    <th scope="col">Changements</th>
                    <th scope="col">Choix et messages</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <SyncRowView key={r.id} row={r} choices={choices} onResolve={resolve} onDecide={decide} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {analysis.decisionsTaken > 0 && (
            <label className="connectors-check connectors-decisions">
              <input type="checkbox" checked={confirmDecisions} onChange={(e) => setConfirmDecisions(e.target.checked)} />
              Je confirme que {analysis.decisionsTaken} décision(s) arrivent dans un état terminé (décisions prises), comme indiqué ci-dessus.
            </label>
          )}
          <ErrorBanner error={applyError} title="La synchronisation n’a pas été appliquée : rien n’a été modifié" />
          <div className="connectors-actions">
            <Button variant="primary" disabled={blocked || loading} onClick={() => void apply()}>
              Appliquer la synchronisation
            </Button>
            <Button onClick={restart}>Relancer l’analyse</Button>
            <Button variant="ghost" onClick={onClose}>
              Fermer
            </Button>
          </div>
        </>
      )}
      {!analysis && error && (
        <div className="connectors-actions">
          <Button onClick={restart}>Relancer l’analyse</Button>
        </div>
      )}
    </section>
  );
}

function SyncRowView({
  row,
  choices,
  onResolve,
  onDecide,
}: {
  row: ConnectorSyncRow;
  /** Choix faits (affichés tout de suite, avant le retour de la nouvelle analyse). */
  choices: SyncChoices;
  onResolve: (conflictId: string, r: ConnectorResolution) => void;
  onDecide: (rowId: string, d: ConnectorRowDecision) => void;
}) {
  const name = row.ref ? `${row.ref} « ${row.title} »` : `« ${row.title} »`;
  return (
    <tr
      className={row.status === 'error' ? 'connectors-row-error' : row.status === 'conflict' ? 'connectors-row-conflict' : undefined}
      data-row={row.ref ?? `ligne-${row.line ?? ''}`}
      data-status={row.status}
    >
      <td>{row.line ?? '—'}</td>
      <td>
        <div>{row.ref ?? ''}</div>
        <div>{row.title}</div>
        <div className="muted">{SYNC_ROW_KIND_LABELS[row.kind]}</div>
      </td>
      <td>
        <Badge tone={SYNC_STATUS_TONES[row.status]}>{SYNC_STATUS_LABELS[row.status]}</Badge>
        {row.state && (
          <div className="muted">
            Statut : {row.state.from} → {row.state.steps.join(' → ')}
          </div>
        )}
      </td>
      <td>
        {row.changes.length > 0 && (
          <dl className="connectors-changes">
            {row.changes.map((c) => (
              <div key={c.target}>
                <dt>
                  {c.label} <span className="muted">(maître : {SYNC_MASTER_LABELS[c.master]})</span>
                </dt>
                <dd>
                  {c.direction === 'conflict' ? (
                    <>
                      dernier état « {c.base ?? ''} » ; Project OS « {c.project} » ; fichier « {c.file} »
                    </>
                  ) : (
                    <>
                      {c.direction === 'to_project' ? `« ${c.project} » → « ${c.result} »` : c.direction === 'to_file' ? `« ${c.file} » → « ${c.result} »` : c.file}{' '}
                      <span className="muted">({SYNC_DIRECTION_LABELS[c.direction]})</span>
                    </>
                  )}
                  {c.note && <div className="muted">{c.note}</div>}
                </dd>
                {c.conflictId && (
                  <dd>
                    <fieldset className="connectors-resolution">
                      <legend>
                        Conflit sur « {c.label} » de {name}
                      </legend>
                      {(['project', 'file', 'ignore'] as ConnectorResolution[]).map((r) => (
                        <label key={r}>
                          <input type="radio" name={c.conflictId!} checked={(choices.conflicts?.[c.conflictId!] ?? c.resolution) === r} onChange={() => onResolve(c.conflictId!, r)} /> {SYNC_RESOLUTION_LABELS[r]}
                        </label>
                      ))}
                    </fieldset>
                  </dd>
                )}
              </div>
            ))}
          </dl>
        )}
      </td>
      <td>
        {row.allowed.length > 0 && (
          <select aria-label={`Décision pour ${name}`} value={choices.rows?.[row.id] ?? row.decision ?? ''} onChange={(e) => onDecide(row.id, e.target.value as ConnectorRowDecision)}>
            {row.allowed.map((d) => (
              <option key={d} value={d}>
                {SYNC_DECISION_LABELS[d]}
              </option>
            ))}
          </select>
        )}
        {(row.errors.length > 0 || row.warnings.length > 0) && (
          <ul className="connectors-messages">
            {row.errors.map((m, i) => (
              <li key={`e${i}`} className="connectors-error">
                {m}
              </li>
            ))}
            {row.warnings.map((m, i) => (
              <li key={`w${i}`} className="connectors-warning">
                {m}
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
  );
}

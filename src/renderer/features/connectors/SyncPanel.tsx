/**
 * Synchronisation d'une connexion (UC-39), en deux temps :
 * 1) analyse sans écriture (`connectors.analyse`) : changements de chaque côté ligne par ligne, statuts visés,
 *    conflits, lignes nouvelles, disparues ou supprimées, erreurs expliquées ; chaque choix relance l'analyse ;
 * 2) application confirmée (`connectors.apply`) de l'analyse montrée (même empreinte), avec confirmation distincte
 *    des décisions qui arrivent dans un état terminé. En cas d'échec, rien n'est modifié : la cause est affichée et
 *    « Relancer l'analyse » permet de reprendre ; « Synchroniser » cliqué de nouveau fait de même (`round`), et les choix
 *    des lignes inchangées sont gardés (`keepSyncChoices`).
 *
 * Quand rien n'est à écrire, les lignes signalées sont citées au lieu de « Rien à synchroniser … à jour ».
 *
 * CF-FINALISATION T1 (= CF-Tb, fiche §3.5 point 8) : une analyse refusée parce que la clé de comparaison manque, est
 * indéchiffrable ou n'est pas celle des liens (`details.linkKeyMissing`) propose « Réinitialiser la comparaison de cette
 * connexion… » ; le premier geste relit la connexion et demande la confirmation, seule la confirmation appelle
 * `connectors.rekeyLinks` (révision lue au premier geste) ; puis nouvelle analyse, où les champs qui diffèrent sont à arbitrer.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type {
  ConnectorValueChoice,
  ConnectorAnalysis,
  ConnectorResolution,
  ConnectorRowDecision,
  ConnectorSummary,
  ConnectorSyncDetail,
  ConnectorSyncRow,
  SyncChoices,
} from '../../../core/contracts/api/connectors';
import { SOURCE_REMOTE_KINDS } from '../../../core/contracts/api/connectors';
import { call, toApiError, type ApiError } from '../../api/client';
import { loadGenerations } from '../../api/load-generations';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import { SOURCE_MASTER_LABEL, SOURCE_RESOLUTION_LABELS, SYNC_DECISION_LABELS, SYNC_DIRECTION_LABELS, SYNC_MASTER_LABELS, SOURCE_ROW_KIND_LABELS, SYNC_RESOLUTION_LABELS, SYNC_ROW_KIND_LABELS, SYNC_STATUS_LABELS, SYNC_STATUS_TONES } from './labels';
import { nothingToDoMessage } from './pending-rows';
import { countChoices, keepSyncChoices } from './sync-choices';
import { CountsList } from './SyncHistory';
import { failureCause, failureCauseText } from '../../../core/connectors/failure-cause';
import { plural } from '../../components/text';
import { CopyButton } from '../../components/CopyButton';
import { WritebackEntry, WritebackPanel } from './WritebackPanel';

/** `round` : augmente à chaque « Synchroniser » demandé alors que le panneau est déjà ouvert ; l'analyse est alors refaite. */
export function SyncPanel({ connection, round, onClose }: { connection: ConnectorSummary; round: number; onClose: () => void }) {
  const uid = useId();
  const peer = syncPeer(connection);
  const [choices, setChoices] = useState<SyncChoices>({});
  const [analysis, setAnalysis] = useState<ConnectorAnalysis | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [applyError, setApplyError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirmDecisions, setConfirmDecisions] = useState(false);
  const [done, setDone] = useState<ConnectorSyncDetail | null>(null);
  const [showUnchanged, setShowUnchanged] = useState(false);
  // Sortie « Réinitialiser la comparaison » (CF-Tb) : étape, révision lue au premier geste, refus, avis du succès.
  const [resetStep, setResetStep] = useState<ResetStep>('offer');
  const [resetRev, setResetRev] = useState<number | null>(null);
  const [resetError, setResetError] = useState<ApiError | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const refusal = linkKeyRefusal(error);
  // Renvoi vers l'outil (D-589) : ouvert à la place de l'analyse, qui est refaite au retour.
  const [writeback, setWriteback] = useState(false);
  /** Vrai pendant un envoi vers l'outil : le panneau de renvoi reste alors ouvert. */
  const sending = useRef(false);
  /** Choix revenus à la proposition parce que leur ligne a changé. */
  const [redo, setRedo] = useState(0);
  const [reads] = useState(loadGenerations);
  /** Dernière analyse lue et ses choix : ce qui est comparé quand l'analyse est refaite. */
  const seen = useRef<{ analysis: ConnectorAnalysis; choices: SyncChoices } | null>(null);

  const run = async (next: SyncChoices, before: typeof seen.current = null) => {
    // Deux choix rapprochés : seule la dernière analyse demandée s'affiche.
    const isLatest = reads.start();
    const analyse = (c: SyncChoices) => call('connectors.analyse', { id: connection.id, choices: c });
    setLoading(true);
    setError(null);
    setRedo(0);
    try {
      let result = await analyse(next);
      let kept = { choices: next, redo: 0 };
      if (before && isLatest()) {
        kept = keepSyncChoices(before.analysis, result, next);
        if (countChoices(kept.choices) < countChoices(next)) result = await analyse(kept.choices);
      }
      if (!isLatest()) return;
      // Lecture empêchée : la comparaison se fera avec la dernière analyse qui montrait les lignes.
      if (result.rows.length > 0 || result.problems.length === 0) seen.current = { analysis: result, choices: kept.choices };
      setChoices(kept.choices);
      setRedo(kept.redo);
      setAnalysis(result);
    } catch (e) {
      if (!isLatest()) return;
      setError(toApiError(e));
      setAnalysis(null);
    } finally {
      if (isLatest()) setLoading(false);
    }
  };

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
      setResetNotice(null);
    } catch (e) {
      setApplyError(toApiError(e));
    } finally {
      setLoading(false);
    }
  };

  const askReset = async () => {
    setResetError(null);
    try {
      // La confirmation porte sur l'état relu ici : un changement entre-temps est refusé (`CONFLICT`).
      const current = await call('connectors.get', { id: connection.id });
      setResetRev(current.rev);
      setResetStep((s) => resetTransition(s, 'ask').step);
    } catch (e) {
      setResetError(toApiError(e));
    }
  };
  const confirmReset = async () => {
    const t = resetTransition(resetStep, 'confirm');
    setResetStep(t.step);
    if (!t.call || resetRev === null) return;
    setResetError(null);
    try {
      const r = await call('connectors.rekeyLinks', { id: connection.id, rev: resetRev });
      setResetNotice(`Comparaison réinitialisée : ${plural(r.reset, 'lien à comparer', 'liens à comparer')} de nouveau ; les champs dont les deux valeurs diffèrent sont à arbitrer.`);
      setResetStep('offer');
      setResetRev(null);
      restart();
    } catch (e) {
      setResetError(toApiError(e));
      setResetStep((s) => resetTransition(s, 'failed').step);
    }
  };
  const cancelReset = () => setResetStep((s) => resetTransition(s, 'cancel').step);

  const again = (next: SyncChoices, before: typeof seen.current) => {
    // Une confirmation en attente ne survit pas à une nouvelle analyse : elle porterait sur un état relu avant.
    setResetStep('offer');
    setResetRev(null);
    setDone(null);
    setApplyError(null);
    setChoices(next);
    setConfirmDecisions(false);
    void run(next, before);
  };
  const restart = () => again({}, null);
  /** Analyse refaite en cours de choix ; sans effet pendant une lecture, une application ou un envoi. */
  const refresh = () => {
    if (loading || sending.current || resetStep === 'running') return;
    if (done || writeback) {
      setWriteback(false);
      restart();
      return;
    }
    setAnalysis(null);
    again(choices, seen.current);
  };
  // Première analyse à l'ouverture, puis une nouvelle à chaque « Synchroniser » ; le panneau est remonté pour une autre connexion.
  useEffect(() => refresh(), [round]);

  if (writeback)
    return (
      <WritebackPanel
        connectionId={connection.id}
        sending={sending}
        onClose={() => {
          setWriteback(false);
          restart();
        }}
      />
    );

  if (done) {
    return (
      <section className="connectors-card" aria-labelledby={`${uid}-done`}>
        <h3 id={`${uid}-done`}>Synchronisation appliquée</h3>
        <p className="connectors-done" role="status">
          Synchronisation de « {connection.label} » appliquée : {plural(done.counts.toProject, 'ligne reportée', 'lignes reportées')} dans le projet{peer === 'source' ? '.' : `, ${done.counts.toFile} dans le fichier.`}
        </p>
        <CountsList counts={done.counts} fromTool={peer === 'source'} />
        {done.previousCopy && <p className="muted">Version précédente du fichier conservée dans l’Espace de travail : {done.previousCopy}</p>}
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
      {peer === 'source' && <WritebackEntry connectionId={connection.id} onOpen={() => setWriteback(true)} />}
      {loading && <Spinner label="Analyse en cours…" />}
      {resetNotice && (
        <p className="connectors-done" role="status">
          {resetNotice}
        </p>
      )}
      <ErrorBanner error={error} title="L’analyse n’a pas pu être faite" />
      {!analysis && refusal && <ComparisonResetOffer refusal={refusal} step={resetStep} onAsk={() => void askReset()} onConfirm={() => void confirmReset()} onCancel={cancelReset} />}
      <ErrorBanner error={resetError} title="La comparaison n’a pas été réinitialisée" />
      {analysis && (
        <>
          <p>{analysisLine(analysis, peer)}</p>
          {analysis.file.format === 'xlsx' && (
            <p className="muted small" data-xlsx-note>
              Classeur : seules les cellules synchronisées de cette feuille changent ; les autres feuilles, les styles et les formules sont conservés. Une
              cellule qui contient une formule n’est jamais remplacée ; une ligne retirée est vidée sans décaler les suivantes.
            </p>
          )}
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
          {redo > 0 && (
            <p className="connectors-warning" data-sync-redo>
              {redo} choix à refaire : {redo > 1 ? 'ces lignes ont' : 'la ligne a'} changé depuis l’analyse précédente. Les autres choix sont gardés.
            </p>
          )}
          <CountsList counts={analysis.counts} fromTool={peer === 'source'} />
          {analysis.valueChoices.length > 0 && (
            <ValueMappingsEditor
              analysis={analysis}
              onSaved={() => void run(choices)}
              onError={(e) => setError(e)}
            />
          )}
          {analysis.nothingToDo && <NothingToDoNotice rows={rows} fromTool={peer === 'source'} />}
          {rows.length > 0 && (
            <label className="connectors-check">
              <input type="checkbox" checked={showUnchanged} onChange={(e) => setShowUnchanged(e.target.checked)} /> Afficher aussi les lignes inchangées
            </label>
          )}
          {visible.length > 0 && <SyncRowsTable connection={connection} rows={visible} choices={choices} onResolve={resolve} onDecide={decide} />}
          {analysis.decisionsTaken > 0 && (
            <label className="connectors-check connectors-decisions">
              <input type="checkbox" checked={confirmDecisions} onChange={(e) => setConfirmDecisions(e.target.checked)} />
              Je confirme que {plural(analysis.decisionsTaken, 'décision arrive', 'décisions arrivent')} dans un état terminé (décisions prises), comme indiqué ci-dessus.
            </label>
          )}
          <ErrorBanner error={applyError} title="La synchronisation n’a pas été appliquée" />
          {applyError && <ApplyCause error={applyError} />}
          <div className="connectors-actions">
            <Button variant="primary" disabled={blocked || loading} onClick={() => void apply()}>
              Appliquer la synchronisation
            </Button>
            <Button disabled={loading} onClick={refresh}>
              Relancer l’analyse
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Fermer
            </Button>
          </div>
        </>
      )}
      {!analysis && error && (
        <div className="connectors-actions">
          <Button onClick={refresh}>Relancer l’analyse</Button>
        </div>
      )}
    </section>
  );
}

/** Refus de l'analyse qui ouvre la sortie « Réinitialiser la comparaison » (CF-Tb) : clé absente, illisible, ou d'un autre identifiant. */
export type LinkKeyRefusal = 'missing' | 'unreadable' | 'mismatch';
export function linkKeyRefusal(error: ApiError | null): LinkKeyRefusal | null {
  if (!error || error.code !== 'VALIDATION') return null;
  const d = error.details as { linkKeyMissing?: unknown; linkKeyUnreadable?: unknown; linkKeyMismatch?: unknown } | null | undefined;
  if (d?.linkKeyMissing !== true) return null;
  return d.linkKeyUnreadable === true ? 'unreadable' : d.linkKeyMismatch === true ? 'mismatch' : 'missing';
}

/**
 * Pas à pas de la confirmation (CF-Tb, essai W-4 ; défaut D-W4 « action sans confirmation ») : le premier geste demande la
 * confirmation sans appel ; seule la confirmation, à l'étape de confirmation, appelle `connectors.rekeyLinks` ; annuler ou un
 * échec revient à l'offre ; un geste rejoué pendant l'appel ne fait rien.
 */
export type ResetStep = 'offer' | 'confirm' | 'running';
export type ResetEvent = 'ask' | 'confirm' | 'cancel' | 'failed';
export function resetTransition(step: ResetStep, event: ResetEvent): { step: ResetStep; call: boolean } {
  if (step === 'offer' && event === 'ask') return { step: 'confirm', call: false };
  if (step === 'confirm' && event === 'confirm') return { step: 'running', call: true };
  if (step === 'confirm' && event === 'cancel') return { step: 'offer', call: false };
  if (step === 'running' && event === 'failed') return { step: 'offer', call: false };
  return { step, call: false };
}

const REFUSAL_WHY: Record<LinkKeyRefusal, string> = {
  missing: 'La clé de comparaison de cette connexion est absente de ce poste (coffre des secrets remplacé, poste restauré).',
  unreadable: 'La clé de comparaison de cette connexion ne peut pas être déchiffrée sur ce poste (autre session ou autre poste).',
  mismatch: 'La clé de comparaison rangée sur ce poste n’est pas celle des liens de cette connexion (coffre des secrets créé, déplacé ou retiré).',
};

/** Sortie proposée après le refus (CF-Tb) : explication, action, puis confirmation explicite de ce qu'elle fait. */
export function ComparisonResetOffer({
  refusal,
  step,
  onAsk,
  onConfirm,
  onCancel,
}: {
  refusal: LinkKeyRefusal;
  step: ResetStep;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="banner banner-warning" data-comparison-reset={step}>
      <p>
        Les liens de cette connexion ne peuvent plus être comparés sur ce poste. {REFUSAL_WHY[refusal]} Vous pouvez réinitialiser la comparaison.
      </p>
      {step === 'offer' && (
        <div className="connectors-actions">
          <Button onClick={onAsk}>Réinitialiser la comparaison de cette connexion…</Button>
        </div>
      )}
      {step !== 'offer' && (
        <div role="alertdialog" aria-label="Réinitialiser la comparaison de cette connexion">
          <p>
            <strong>Réinitialiser la comparaison de cette connexion ?</strong>
          </p>
          <p>
            Le dernier état connu de chaque lien est oublié et la prochaine analyse tirera une clé de comparaison neuve : les champs dont les deux valeurs
            diffèrent seront à arbitrer, les autres reprendront leur comparaison. Aucun lien n’est supprimé et aucun objet n’est modifié. Cette action est inscrite au Journal.
          </p>
          <div className="connectors-actions">
            {step === 'confirm' ? (
              <>
                <Button variant="primary" onClick={onConfirm}>
                  Confirmer la réinitialisation
                </Button>
                <Button variant="ghost" onClick={onCancel}>
                  Annuler
                </Button>
              </>
            ) : (
              <Button disabled>Réinitialisation en cours…</Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Message de l'analyse sans écriture (tranche CF-E0) : « Rien à synchroniser … à jour » seulement si aucune ligne
 * n'est signalée ; sinon « Rien à écrire » et les lignes signalées, calculées à partir des lignes rendues.
 */
export function NothingToDoNotice({ rows, fromTool = false }: { rows: readonly ConnectorSyncRow[]; fromTool?: boolean }) {
  return (
    <p className="connectors-done" data-nothing-to-do>
      {nothingToDoMessage(rows, fromTool)}
    </p>
  );
}

/**
 * Ce qui est en face de Project OS dans l'analyse (tranche CF-Ta) : source entrante (transport `webdav` et genre de source,
 * le test de `ConnectionForm.tsx`), agenda entrant, ou fichier (tableur local ou WebDAV, agenda CalDAV). Lu sur la
 * connexion, jamais sur l'analyse (`analysis.source` manque quand la lecture de la source a échoué).
 */
export type SyncPeer = 'file' | 'calendar-incoming' | 'source';
export function syncPeer(connection: Pick<ConnectorSummary, 'transport' | 'remote' | 'calendar'>): SyncPeer {
  if (connection.transport === 'webdav' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(connection.remote?.kind ?? '')) return 'source';
  return connection.calendar?.direction === 'incoming' ? 'calendar-incoming' : 'file';
}

/** Phrase d'en-tête de l'analyse : le fichier lu, l'agenda entrant ou l'outil interrogé (jamais « fichier » pour un outil). */
export function analysisLine(analysis: Pick<ConnectorAnalysis, 'first' | 'file'>, peer: SyncPeer): string {
  const head = analysis.first ? 'Première synchronisation' : 'Synchronisation';
  const f = analysis.file;
  if (peer === 'source') return `${head} avec l’outil « ${f.fileName} » ${f.exists ? `(${plural(f.dataRows, 'enregistrement lu', 'enregistrements lus')})` : '(lecture de l’outil impossible)'}.`;
  const sheet = f.sheet ? `, feuille « ${f.sheet} »` : '';
  return `${head} avec « ${f.fileName} »${sheet} ${f.exists ? `(${plural(f.dataRows, 'ligne ou événement', 'lignes ou événements')})` : peer === 'calendar-incoming' ? '(fichier source indisponible)' : '(le fichier sera créé)'}.`;
}

/** Tableau des lignes analysées ; l'état en face (`syncPeer`) est calculé ici et transmis à chaque ligne (tranche CF-Ta). */
export function SyncRowsTable({
  connection,
  rows,
  choices,
  onResolve,
  onDecide,
}: {
  connection: ConnectorSummary;
  rows: readonly ConnectorSyncRow[];
  choices: SyncChoices;
  onResolve: (conflictId: string, r: ConnectorResolution) => void;
  onDecide: (rowId: string, d: ConnectorRowDecision) => void;
}) {
  const peer = syncPeer(connection);
  return (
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
          {rows.map((r) => (
            <SyncRowView key={r.id} row={r} choices={choices} onResolve={onResolve} onDecide={onDecide} peer={peer} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Valeur entre guillemets ; une valeur vide est dite « (vide) » plutôt que montrée par des guillemets vides. */
const quoted = (v: string | null | undefined) => (v ? `« ${v} »` : '(vide)');

export function SyncRowView({
  row,
  choices,
  onResolve,
  onDecide,
  peer,
}: {
  peer: SyncPeer;
  row: ConnectorSyncRow;
  /** Choix faits (affichés tout de suite, avant le retour de la nouvelle analyse). */
  choices: SyncChoices;
  onResolve: (conflictId: string, r: ConnectorResolution) => void;
  onDecide: (rowId: string, d: ConnectorRowDecision) => void;
}) {
  const name = row.ref ? `${row.ref} « ${row.title} »` : `« ${row.title} »`;
  const source = peer === 'source';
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
        {row.remoteId && (
          <div className="muted" data-remote-id>
            Identifiant : <code>{row.remoteId}</code> <CopyButton text={row.remoteId} label="Copier" name={`Copier l’identifiant de « ${row.title} »`} />
          </div>
        )}
        <div className="muted">{(source && SOURCE_ROW_KIND_LABELS[row.kind]) || SYNC_ROW_KIND_LABELS[row.kind]}</div>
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
                  {c.label} <span className="muted">(maître : {source && c.master === 'file' ? SOURCE_MASTER_LABEL : SYNC_MASTER_LABELS[c.master]})</span>
                </dt>
                <dd>
                  {c.direction === 'conflict' ? (
                    <>
                      {source ? 'dernier état : non conservé' : `dernier état « ${c.base ?? ''} »`} ; Project OS « {c.project} » ; {source ? 'source' : 'fichier'} « {c.file} »
                    </>
                  ) : (
                    <>
                      {c.direction === 'to_project' ? `${quoted(c.project)} → « ${c.result} »` : c.direction === 'to_file' ? `${quoted(c.file)} → « ${c.result} »` : c.file}{' '}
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
                      {((peer !== 'file' ? ['file', 'ignore'] : ['project', 'file', 'ignore']) as ConnectorResolution[]).map((r) => (
                        <label key={r}>
                          <input type="radio" name={c.conflictId!} checked={(choices.conflicts?.[c.conflictId!] ?? c.resolution) === r} onChange={() => onResolve(c.conflictId!, r)} /> {source && r !== 'project' ? SOURCE_RESOLUTION_LABELS[r] : SYNC_RESOLUTION_LABELS[r]}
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

/**
 * Correspondances de valeurs (C-J-7), sur le modèle de l'import : libellé lu dans le fichier ↔ statut, phase ou
 * option. Proposées automatiquement (libellé ou clé identiques), modifiables ; enregistrées dans la connexion
 * (`valueMappings`), puis l'analyse est relancée. Rien n'est écrit dans le projet ni dans le fichier.
 */
function ValueMappingsEditor({ analysis, onSaved, onError }: { analysis: ConnectorAnalysis; onSaved: () => void; onError: (e: ApiError) => void }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const incoming = analysis.connection.calendar?.direction === 'incoming' ? analysis.connection.calendar : null;
  const config = incoming ?? analysis.connection.spreadsheet;
  if (!config) return null;
  const fromTool = syncPeer(analysis.connection) === 'source';
  const shown = analysis.valueChoices.filter((v) => all || v.automatic === null || v.mappedTo !== null);
  const save = async (v: ConnectorValueChoice, value: string) => {
    const mappings = { ...(config.valueMappings ?? {}) };
    const forTarget = { ...(mappings[v.target] ?? {}) };
    if (value === '__auto__' || value === '__none__') delete forTarget[v.raw];
    else forTarget[v.raw] = value;
    if (Object.keys(forTarget).length) mappings[v.target] = forTarget;
    else delete mappings[v.target];
    setBusy(true);
    try {
      await call('connectors.update', { id: analysis.connection.id, rev: analysis.connection.rev, ...(incoming ? { calendar: { ...incoming, valueMappings: mappings } } : { spreadsheet: { ...analysis.connection.spreadsheet!, valueMappings: mappings } }) });
      onSaved();
    } catch (e) {
      onError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const unresolved = analysis.valueChoices.filter((v) => !v.resolved).length;
  return (
    <fieldset className="connectors-fieldset connectors-values">
      <legend>Correspondances de valeurs</legend>
      <p className="hint">
        Libellés lus {fromTool ? 'dans l’outil' : 'dans le fichier'} pour les statuts, étapes et options. {unresolved > 0 ? `${plural(unresolved, 'valeur sans correspondance', 'valeurs sans correspondance')} : les lignes concernées sont en erreur.` : 'Toutes les valeurs sont reconnues.'}{' '}
        Un choix est enregistré dans la connexion et relance l’analyse.
      </p>
      <label className="connectors-check">
        <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> Afficher aussi les valeurs reconnues automatiquement
      </label>
      {shown.length > 0 && (
        <table className="table">
          <caption className="sr-only">Correspondances de valeurs</caption>
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">{fromTool ? 'Valeur de l’outil' : 'Valeur du fichier'}</th>
              <th scope="col">Lignes</th>
              <th scope="col">Correspondance</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((v) => {
              const auto = v.automatic ? v.candidates.find((c) => c.key === v.automatic)?.label ?? v.automatic : null;
              const value = v.mappedTo ?? (auto ? '__auto__' : '__none__');
              return (
                <tr key={`${v.target}|${v.raw}`} data-value={v.raw}>
                  <td>{v.targetLabel}</td>
                  <td>« {v.raw} »</td>
                  <td>{v.count}</td>
                  <td>
                    <select aria-label={`Correspondance de « ${v.raw} » (${v.targetLabel})`} value={value} disabled={busy} onChange={(e) => void save(v, e.target.value)}>
                      {auto ? <option value="__auto__">Automatique : {auto}</option> : <option value="__none__">— À choisir —</option>}
                      {v.candidates.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                      <option value="">(laisser vide)</option>
                    </select>
                    {!v.resolved && <div className="connectors-error">Sans correspondance</div>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </fieldset>
  );
}

/**
 * Cause classée d'un « Appliquer » refusé (S35-c, mandat D-288 x-c-connecteurs) : en mots, temporaire ou non ; rien n'est
 * dit d'une erreur non reconnue (le bandeau d'erreur montre déjà son texte exact).
 */
function ApplyCause({ error }: { error: ApiError }) {
  // Chaque problème est classé à part ; la cause n'est dite que si tous les problèmes reconnus en donnent une seule.
  const issues = Array.isArray(error.details) ? (error.details as { message?: unknown }[]).map((i) => (typeof i?.message === 'string' ? i.message : '')).filter(Boolean) : [];
  const causes = (issues.length ? issues : [error.message]).map((m) => failureCause(m, error.code)).filter((c) => c.kind !== 'unknown');
  const cause = causes[0];
  if (!cause || causes.some((c) => c.kind !== cause.kind || c.transient !== cause.transient)) return null;
  return (
    <p className="connectors-error" data-testid="apply-cause">
      {failureCauseText(cause)}
    </p>
  );
}

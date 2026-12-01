/**
 * Section « Validation des temps » de l'onglet « Temps » (BAO-4, relance D-264 étape R-c) — affichage seul, sans appel : le réglage du
 * projet, lu par tout lecteur ; les états par personne et période, lus par le seul viseur (`canReview`, même droit pour lire et viser : m6).
 * Relance 8 (m4) : chaque geste — changer le réglage, viser, refuser avec un motif, retirer — n'est offert que si le serveur le dit permis
 * (`gestures`) ; l'écran n'inscrit donc aucun refus au Journal. Relance 8 (m3) : en équipe, aucun geste sur ses propres temps (`own`).
 * Relance 9 (C1) : un visa posé par le compte de la personne sur ses propres temps ne compte pas (`voided`) : l'écran le dit.
 * EQUIPE-DROITS 5 : viseur lié à aucune personne (`ownPersonMissing`, `namedLikeCaller`) — deux phrases du serveur, aucun geste retiré.
 * Aucun classement, aucune alerte sur une personne : une période « à viser » est un travail du viseur.
 */
import { useState, type FormEvent } from 'react';
import type { TimesheetReviewPeriodRow, TimesheetReviewSettings } from '../../../core/contracts/api/timesheets';
import { formatAmount } from '../../../core/finance/format';
import { decisionText, NAMED_LIKE_CALLER, OWN_DECISION_VOID, OWN_PERSON_MISSING, OWN_TIMES_REVIEW, REVIEW_PERIOD_LABELS, REVIEW_PERIODS, reviewSettingText, TIME_NOTE_MAX, type ReviewMode, type ReviewPeriod } from '../../../core/timesheets';
import { Button } from '../../components/ui';
import { periodText, reviewStateLabel } from './review';

export interface ReviewViewProps {
  ids: string;
  settings: TimesheetReviewSettings;
  unit: string;
  /** Le projet se modifie (ni clos, ni archivé, ni prêté sans accord). */
  writable: boolean;
  busy: boolean;
  onSettings: (mode: ReviewMode, period: ReviewPeriod) => void;
  onApprove: (row: TimesheetReviewPeriodRow) => void;
  onUnapprove: (row: TimesheetReviewPeriodRow) => void;
  onRefuse: (row: TimesheetReviewPeriodRow, reason: string) => void;
}

function Settings({ ids, settings, busy, onSettings }: Pick<ReviewViewProps, 'ids' | 'settings' | 'busy' | 'onSettings'>) {
  const [mode, setMode] = useState<ReviewMode>(settings.mode);
  const [period, setPeriod] = useState<ReviewPeriod>(settings.period);
  const changed = mode !== settings.mode || (mode === 'visa' && period !== settings.period);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (changed) onSettings(mode, period);
  };
  return (
    <form className="timesheets-review-settings" onSubmit={submit} data-timesheets="validation-reglage">
      <fieldset>
        <legend>Validation des temps de ce projet</legend>
        <label>
          <input type="radio" name={`${ids}-mode`} value="none" checked={mode === 'none'} onChange={() => setMode('none')} disabled={busy} /> Pas de validation
        </label>
        <label>
          <input type="radio" name={`${ids}-mode`} value="visa" checked={mode === 'visa'} onChange={() => setMode('visa')} disabled={busy} /> Visa du chef de projet
        </label>
        <label htmlFor={`${ids}-period`}>Période du visa</label>{' '}
        <select id={`${ids}-period`} value={period} onChange={(e) => setPeriod(e.target.value as ReviewPeriod)} disabled={busy || mode !== 'visa'}>
          {REVIEW_PERIODS.map((p) => (
            <option key={p} value={p}>
              {REVIEW_PERIOD_LABELS[p]}
            </option>
          ))}
        </select>{' '}
        <Button type="submit" size="sm" disabled={busy || !changed}>
          Enregistrer le réglage
        </Button>
      </fieldset>
    </form>
  );
}

function RefuseForm({ row, who, busy, onRefuse, onCancel }: { row: TimesheetReviewPeriodRow; who: string; busy: boolean; onRefuse: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  const id = `timesheets-refuse-${row.personId}-${row.start}`;
  const ok = reason.trim() !== '';
  return (
    <form
      className="timesheets-refuse"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onRefuse(reason);
      }}
    >
      <label htmlFor={id}>
        Motif du refus ({who}, {periodText(row)}) — obligatoire ; lu par la personne et par vous seulement
      </label>
      <input id={id} type="text" value={reason} maxLength={TIME_NOTE_MAX} onChange={(e) => setReason(e.target.value)} disabled={busy} autoComplete="off" />
      <Button type="submit" size="sm" variant="danger" disabled={busy || !ok}>
        Confirmer le refus
      </Button>
      <Button size="sm" disabled={busy} onClick={onCancel}>
        Annuler
      </Button>
    </form>
  );
}

export function ReviewView(props: ReviewViewProps) {
  const { ids, settings, unit, writable, busy, onSettings, onApprove, onUnapprove, onRefuse } = props;
  const [refusing, setRefusing] = useState<string | null>(null);
  const g = settings.gestures;
  const anyGesture = writable && (g.approve || g.refuse || g.unapprove);
  const keyOf = (r: TimesheetReviewPeriodRow) => `${r.personId}|${r.start}|${r.end}`;
  return (
    <section className="timesheets-block" aria-labelledby={`${ids}-review-title`} data-timesheets="validation">
      <h2 id={`${ids}-review-title`}>Validation des temps</h2>
      <p data-timesheets="validation-mode">
        Réglage du projet : <strong>{reviewSettingText(settings.mode, settings.period)}</strong>.{' '}
        {settings.mode === 'visa'
          ? 'Les temps sont comptés tout de suite, visés ou non. Une période visée ne se corrige plus sans retrait du visa ; une période refusée se corrige, puis repasse « à viser ».'
          : 'Les temps saisis comptent tels quels, sans visa.'}
      </p>
      {g.settings && writable && <Settings key={`${settings.mode}|${settings.period}`} ids={ids} settings={settings} busy={busy} onSettings={onSettings} />}
      {settings.ownPersonMissing && (
        <p className="timesheets-note" role="note" data-timesheets="validation-sans-personne">
          {OWN_PERSON_MISSING}
        </p>
      )}
      {settings.mode === 'visa' && settings.periods && (
        <div className="table-wrap">
          <table className="table timesheets-review" data-timesheets="validation-etats">
            <caption>Temps par personne et par période, en {unit} — états lus par vous seul (viseur)</caption>
            <thead>
              <tr>
                <th scope="col">Personne</th>
                <th scope="col">Période</th>
                <th scope="col" className="timesheets-num">
                  Temps ({unit})
                </th>
                <th scope="col">État</th>
                {anyGesture && <th scope="col">Gestes</th>}
              </tr>
            </thead>
            <tbody>
              {settings.periods.map((r) => {
                const who = r.name ?? 'personne retirée de la liste';
                const of = `les temps de ${who} ${periodText(r)}`;
                const ofThe = `des temps de ${who} ${periodText(r)}`;
                return (
                  <tr key={keyOf(r)} data-state={r.state}>
                    <th scope="row">{who}</th>
                    <td>{periodText(r)}</td>
                    <td className="timesheets-num">{formatAmount(r.quantity)}</td>
                    <td>
                      {reviewStateLabel(r.state)}
                      {r.decidedAt && r.decidedBy && (r.state === 'approved' || r.state === 'refused') && <span className="muted small"> — {decisionText(r.state, r.decidedAt, r.decidedBy)}</span>}
                      {r.reason && <span className="small"> — motif : « {r.reason} »</span>}
                      {r.voided && (
                        <span className="small" data-timesheets="validation-visa-sans-effet">
                          {' '}
                          — {OWN_DECISION_VOID}
                        </span>
                      )}
                      {r.namedLikeCaller && (
                        <span className="small" data-timesheets="validation-nom-du-compte">
                          {' '}
                          — {NAMED_LIKE_CALLER}
                        </span>
                      )}
                    </td>
                    {anyGesture && r.own && (
                      <td className="muted small" data-timesheets="validation-propres-temps">
                        {OWN_TIMES_REVIEW}
                      </td>
                    )}
                    {anyGesture && !r.own && (
                      <td>
                        {g.approve && (r.state === 'to_review' || r.state === 'refused') && (
                          <Button size="sm" disabled={busy} onClick={() => onApprove(r)} aria-label={`Viser ${of}`}>
                            Viser
                          </Button>
                        )}{' '}
                        {g.refuse &&
                          r.state === 'to_review' &&
                          (refusing === keyOf(r) ? (
                            <RefuseForm
                              row={r}
                              who={who}
                              busy={busy}
                              onRefuse={(reason) => {
                                // Le formulaire se ferme à l'envoi : une période dont le refus est levé plus tard repart du bouton « Refuser ».
                                setRefusing(null);
                                onRefuse(r, reason);
                              }}
                              onCancel={() => setRefusing(null)}
                            />
                          ) : (
                            <Button size="sm" disabled={busy} onClick={() => setRefusing(keyOf(r))} aria-label={`Refuser ${of}`}>
                              Refuser
                            </Button>
                          ))}
                        {g.unapprove && r.state === 'approved' && (
                          <Button size="sm" disabled={busy} onClick={() => onUnapprove(r)} aria-label={`Retirer le visa ${ofThe}`}>
                            Retirer le visa
                          </Button>
                        )}
                        {g.unapprove && r.state === 'refused' && (
                          <Button size="sm" disabled={busy} onClick={() => onUnapprove(r)} aria-label={`Retirer le refus ${ofThe}`}>
                            Retirer le refus
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {settings.mode === 'visa' && settings.canManage && !settings.canReview && (
        <p className="muted small" data-timesheets="validation-sans-visa">
          Les états et le visa reviennent à un compte qui gère les temps du projet, tient le droit « Viser les temps » et lit tous ses éléments.
        </p>
      )}
      <p className="muted small">Réglage et visas sont propres à ce poste : le viseur ne vise que les temps saisis sur ce poste, tant que le partage en équipe est en pause.</p>
    </section>
  );
}

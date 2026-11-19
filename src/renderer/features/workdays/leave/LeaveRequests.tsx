/**
 * « Demander une absence et la faire valider » — chantier BAO-27 (D-259, « Sans motif, sur un poste »), dans la rubrique « Mes jours de travail »,
 * en espace d'équipe seulement. La personne demande (dates et partie de journée, aucun motif) et peut retirer ; un Administrateur ou son
 * responsable (N+1) valide ou refuse, d'un geste, sans texte ; l'absence validée est inscrite par l'écrivain d'aujourd'hui (`workcal.setPerson`) :
 * par l'Administrateur dans la foulée, sinon par la personne (« Inscrire dans mes jours »). La demande est facultative, et reste sur ce poste.
 * Rien n'est décidé par l'écran : le serveur rejuge chaque geste.
 */
import { useState } from 'react';
import type { WorkcalLeave, WorkcalLeaves } from '../../../../core/contracts/api/workcal';
import { toApiError, type ApiError } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { confirmLeaveGuards } from '../../../components/leave-guard';
import { Button, ErrorBanner } from '../../../components/ui';
import { askLeave, decideLeave, loadLeaves, recordLeave, withdrawLeave, type LeaveView } from './leave-api';
import {
  APPROVED_NOT_RECORDED_MESSAGE,
  APPROVED_RECORDED_MESSAGE,
  APPROVED_TO_RECORD_MESSAGE,
  APPROVE_BUTTON,
  ASKED_MESSAGE,
  ASK_BUTTON,
  FROM_LABEL,
  LEAVE_NOBODY_NOTE,
  LEAVE_NO_REASON_NOTE,
  LEAVE_OPTIONAL_NOTE,
  LEAVE_STATION_NOTE,
  LEAVE_TITLE,
  LEAVE_WHO_NOTE,
  MINE_TITLE,
  NEW_REQUEST_TITLE,
  NO_MINE,
  PART_LABEL,
  PART_OPTIONS,
  RECORDED_MESSAGE,
  RECORD_MINE_BUTTON,
  RECORD_OTHER_BUTTON,
  REFUSED_MESSAGE,
  REFUSE_BUTTON,
  TO_DECIDE_TITLE,
  TO_LABEL,
  WITHDRAWN_MESSAGE,
  WITHDRAW_BUTTON,
  actionsOf,
  emptyLeaveDraft,
  leaveDraftProblem,
  mineOf,
  othersOf,
  pendingCount,
  pendingText,
  requestText,
  spanOfDraft,
  stageOf,
  type LeaveDraft,
} from './leave-messages';
import { spanText } from '../people-workdays-messages';
import './leave.css';

export interface LeaveRequestsViewProps {
  leaves: WorkcalLeaves;
  draft: LeaveDraft;
  busy: boolean;
  error: { message: string } | ApiError | null;
  problem: string | null;
  message: string | null;
  onDraft(next: LeaveDraft): void;
  onAsk(): void;
  onWithdraw(r: WorkcalLeave): void;
  onDecide(r: WorkcalLeave, decision: 'approve' | 'refuse'): void;
  onRecord(r: WorkcalLeave): void;
}

function Row({ r, p }: { r: WorkcalLeave; p: LeaveRequestsViewProps }) {
  const actions = actionsOf(r, p.leaves);
  const what = `${r.mine ? '' : `${r.accountName}, `}${spanText({ from: r.from, to: r.to, part: r.part })}`;
  return (
    <li className="workdays-row" data-testid="leave-row" data-stage={stageOf(r)}>
      <span>{requestText(r)}</span>
      {actions.withdraw && (
        <Button size="sm" disabled={p.busy} aria-label={`${WITHDRAW_BUTTON} : ${what}`} onClick={() => p.onWithdraw(r)}>
          {WITHDRAW_BUTTON}
        </Button>
      )}
      {actions.decide && (
        <>
          <Button size="sm" variant="primary" disabled={p.busy} aria-label={`${APPROVE_BUTTON} : ${what}`} onClick={() => p.onDecide(r, 'approve')}>
            {APPROVE_BUTTON}
          </Button>
          <Button size="sm" disabled={p.busy} aria-label={`${REFUSE_BUTTON} : ${what}`} onClick={() => p.onDecide(r, 'refuse')}>
            {REFUSE_BUTTON}
          </Button>
        </>
      )}
      {actions.record && (
        <Button size="sm" variant="primary" disabled={p.busy} aria-label={`${r.mine ? RECORD_MINE_BUTTON : RECORD_OTHER_BUTTON} : ${what}`} onClick={() => p.onRecord(r)}>
          {r.mine ? RECORD_MINE_BUTTON : RECORD_OTHER_BUTTON}
        </Button>
      )}
    </li>
  );
}

/** Affichage seul (essayé en markup statique) : aucun appel, aucune lecture d'horloge. Rien en espace individuel. */
export function LeaveRequestsView(p: LeaveRequestsViewProps) {
  const { leaves } = p;
  if (!leaves.team || leaves.accountId === null) return null;
  const mine = mineOf(leaves);
  const others = othersOf(leaves);
  return (
    <section className="workdays-leave" aria-labelledby="workdays-leave-h" data-testid="leave-requests">
      <h2 id="workdays-leave-h" tabIndex={-1}>
        {LEAVE_TITLE}
      </h2>
      <p data-testid="leave-optional">{LEAVE_OPTIONAL_NOTE}</p>
      <p className="workdays-note" data-testid="leave-station">
        {LEAVE_STATION_NOTE}
      </p>
      <p className="muted">{LEAVE_NO_REASON_NOTE}</p>
      <p className="muted">{LEAVE_WHO_NOTE}</p>
      {leaves.admin && !leaves.hasManager && (
        <p className="muted" data-testid="leave-nobody">
          {LEAVE_NOBODY_NOTE}
        </p>
      )}
      <section className="workdays-block" aria-labelledby="workdays-leave-new-h">
        <h3 id="workdays-leave-new-h">{NEW_REQUEST_TITLE}</h3>
        <div className="workdays-leave-form">
          <label>
            <span>Premier jour</span>
            <input type="date" aria-label={FROM_LABEL} value={p.draft.from} disabled={p.busy} onChange={(e) => p.onDraft({ ...p.draft, from: e.target.value })} />
          </label>
          <label>
            <span>Dernier jour (vide : le même jour)</span>
            <input type="date" aria-label={TO_LABEL} value={p.draft.to} disabled={p.busy} onChange={(e) => p.onDraft({ ...p.draft, to: e.target.value })} />
          </label>
          <label>
            <span>Partie de journée</span>
            <select aria-label={PART_LABEL} value={p.draft.part} disabled={p.busy} onChange={(e) => p.onDraft({ ...p.draft, part: e.target.value as LeaveDraft['part'] })}>
              {PART_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <Button variant="primary" disabled={p.busy} onClick={p.onAsk}>
            {ASK_BUTTON}
          </Button>
        </div>
      </section>
      <ErrorBanner error={p.error} />
      {p.problem !== null && (
        <p role="alert" className="workdays-problem" data-testid="leave-problem">
          {p.problem}
        </p>
      )}
      {p.message !== null && (
        <p role="status" data-testid="leave-message">
          {p.message}
        </p>
      )}
      <section className="workdays-block" aria-labelledby="workdays-leave-mine-h" data-testid="leave-mine">
        <h3 id="workdays-leave-mine-h">{MINE_TITLE}</h3>
        {mine.length === 0 && <p className="muted">{NO_MINE}</p>}
        <ul className="workdays-rows">
          {mine.map((r) => (
            <Row key={r.id} r={r} p={p} />
          ))}
        </ul>
      </section>
      {others.length > 0 && (
        <section className="workdays-block" aria-labelledby="workdays-leave-others-h" data-testid="leave-to-decide">
          <h3 id="workdays-leave-others-h">{TO_DECIDE_TITLE}</h3>
          <p className="workdays-leave-count" data-testid="leave-pending-count">
            {pendingText(pendingCount(others))}
          </p>
          <ul className="workdays-rows">
            {others.map((r) => (
              <Row key={r.id} r={r} p={p} />
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

export function LeaveRequests() {
  // Les demandes n'écrivent aucun événement : l'écran relit après chacun de ses gestes ; il relit aussi quand les jours de travail ou les droits
  // changent (« inscrite » se calcule sur les jours ; le droit de valider est relu par le serveur).
  const q = useQuery<LeaveView>(loadLeaves, [], (notices) => notices.some((n) => n.action.startsWith('workcal.') || n.entityKind.startsWith('access')));
  const [fresh, setFresh] = useState<{ account: LeaveView['account']; leaves: WorkcalLeaves } | null>(null);
  const [draft, setDraft] = useState<LeaveDraft>(emptyLeaveDraft());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const view = q.data;
  // Une relecture qui échoue (changement de compte compris) ne laisse jamais à l'écran les demandes lues avant.
  if (q.error) return <ErrorBanner error={q.error} />;
  if (!view) return null;
  if (view.leaves === null) return null;
  // Résultat du dernier geste, tant que la relecture n'est pas revenue et que le compte n'a pas changé.
  const leaves = fresh && fresh.account === view.account && q.loading ? fresh.leaves : view.leaves;

  const run = async (work: () => Promise<{ leaves: WorkcalLeaves; message: string }>) => {
    setBusy(true);
    setError(null);
    setProblem(null);
    setMessage(null);
    try {
      const done = await work();
      setFresh({ account: view.account, leaves: done.leaves });
      setMessage(done.message);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      q.reload();
    }
  };

  /** Inscrire change les jours affichés au-dessus : une saisie en cours non enregistrée y serait perdue, la garde de sortie la protège (UI-02). */
  const record = async (r: WorkcalLeave): Promise<WorkcalLeaves | null> => ((await confirmLeaveGuards()) ? recordLeave(view, r) : null);

  return (
    <LeaveRequestsView
      leaves={leaves}
      draft={draft}
      busy={busy}
      error={error}
      problem={problem}
      message={message}
      onDraft={(d) => {
        setDraft(d);
        setProblem(null);
        setMessage(null);
      }}
      onAsk={() => {
        const bad = leaveDraftProblem(draft);
        setProblem(bad);
        setMessage(null);
        if (bad) return;
        void run(async () => {
          const next = await askLeave(view, spanOfDraft(draft));
          setDraft(emptyLeaveDraft());
          return { leaves: next, message: ASKED_MESSAGE };
        });
      }}
      onWithdraw={(r) => void run(async () => ({ leaves: await withdrawLeave(view, r), message: WITHDRAWN_MESSAGE }))}
      onDecide={(r, decision) =>
        void run(async () => {
          // Premier temps : la décision, sur ce poste. Elle n'écrit aucun jour.
          const decided = await decideLeave(view, r, decision);
          if (decision === 'refuse') return { leaves: decided, message: REFUSED_MESSAGE };
          // Second temps, pour l'Administrateur seul (il écrit déjà les jours de tout le monde) : l'inscription, dans la foulée.
          if (!decided.admin) return { leaves: decided, message: APPROVED_TO_RECORD_MESSAGE };
          try {
            // La demande telle qu'elle vient d'être relue (validée) : elle porte ce que le service dit des jours saisis par le nom.
            const recorded = await record(decided.requests.find((x) => x.id === r.id) ?? r);
            return recorded ? { leaves: recorded, message: APPROVED_RECORDED_MESSAGE } : { leaves: decided, message: APPROVED_NOT_RECORDED_MESSAGE };
          } catch (e) {
            // La validation est acquise ; l'inscription a échoué : la demande reste « à inscrire », avec son bouton.
            setFresh({ account: view.account, leaves: decided });
            throw e;
          }
        })
      }
      onRecord={(r) =>
        void run(async () => {
          const recorded = await record(r);
          return recorded ? { leaves: recorded, message: RECORDED_MESSAGE } : { leaves, message: APPROVED_NOT_RECORDED_MESSAGE };
        })
      }
    />
  );
}

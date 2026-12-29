/**
 * Clôture, archivage et réouverture du projet (UC-22). Les fenêtres de clôture et de réouverture, le calcul des genres de décision,
 * les phrases d'indisponibilité et l'affichage d'erreur sont des exports : la fiche du projet **et** le menu du tableau (TL2, une
 * seconde porte, jamais une seconde règle) les appellent, avec les mêmes propriétés, les mêmes textes et les mêmes refus.
 */
import { useRef, useState } from 'react';
import type { ClosureOverview, MilestoneDecisionKind, Project, StrictDecider } from '../../../core/contracts/entities';
import { call, toApiError, withBatch, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useDirtyGuard } from '../../components/leave-guard';
import { ReadFailed } from '../../components/query-state';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { ApprovalNote, CheckList, DECISION_LABELS, DecisionDialog, DecisionHistory } from './PhasesTab';
import { TimerNotice } from './time/StopTimer';
import { DecisionRequestButton, DecisionRequestDialog, type DecisionRequestTarget } from './DecisionRequestDialog';
import { ExpectedDocuments } from './ExpectedDocuments';
import { ExpectedMeetings } from './ExpectedMeetings';
import { SheetExpectedMissing } from './ExpectedMissing';
import { ownerNote, readOnlyNote } from '../../../core/domain/project-writable';
import { useReserveFollow } from '../../components/reserve-follow';
import { decisionWhy } from './decision-why';
import { closureRemaining, closureRemainingLines, closureReminderLines } from '../../../core/domain/closure-remaining';
import { toIsoDate } from '../../../core/domain/dates';
import { useFollowupPicker } from '../../components/followup-picker';
import { ClosureTodo, useBookingRelease } from './closure-todo';

/** Genres de décision possibles pour clôturer : approuvé (avec ou sans réserves), sinon dérogation si elle est possible, sinon aucun. */
export function closureKinds(o: Pick<ClosureOverview, 'canClose' | 'derogable'>): MilestoneDecisionKind[] {
  return o.canClose ? ['approved', 'approved_with_reserves'] : o.derogable ? ['derogation'] : [];
}

/** Phrases d'indisponibilité de la clôture (mêmes mots dans la fiche et dans le menu). */
export const PHASES_FIRST_NOTE = 'Toutes les étapes doivent d’abord avoir passé leur jalon (rubrique « Étapes et jalons »).';
/** La même, avec l'issue que la fenêtre propose déjà quand la méthode permet une exception. */
export const phasesFirstNote = (o: Pick<ClosureOverview, 'derogable'>): string => (o.derogable ? `${PHASES_FIRST_NOTE} Sinon, clôturez avec une exception justifiée.` : PHASES_FIRST_NOTE);
export const CLOSE_BLOCKED_NOTE = 'Clôture impossible tant que les prérequis ne sont pas remplis.';

/** Manques de la clôture dits à l'écran hors des prérequis : tant que des étapes n'ont pas passé leur jalon, `PHASES_FIRST_NOTE`. */
const closureExtraMissing = (o: Pick<ClosureOverview, 'phasesComplete'>): string[] => (o.phasesComplete ? [] : [PHASES_FIRST_NOTE]);

/**
 * Pourquoi « Validé » n'est pas proposé dans « Clôturer le projet » (mandat D-288, decision-motif) : mêmes manques que la demande de
 * décision de la clôture (prérequis du noyau, étapes non passées), par `decisionWhy` ; vide quand « Validé » est proposé.
 */
export function closureWhy(o: Pick<ClosureOverview, 'checks' | 'phasesComplete'>, kinds: readonly MilestoneDecisionKind[]): string[] {
  return decisionWhy({ kinds, checks: o.checks, extraMissing: closureExtraMissing(o) });
}

/**
 * Demande de décision de la clôture (mandat D-288, EXT-A-5) : décideur de l'approbation réservée, sinon le décideur attendu ; les
 * prérequis du noyau et, tant que des étapes n'ont pas passé leur jalon (`phasesComplete`, hors `checks`), la phrase de l'écran.
 * `null` sans rôle décideur.
 */
export function closureRequestTarget(o: Pick<ClosureOverview, 'approval' | 'decider' | 'checks' | 'phasesComplete'>): DecisionRequestTarget | null {
  const decider = o.approval?.role ?? o.decider;
  if (!decider) return null;
  return {
    milestone: { kind: 'closure' },
    phaseKey: null,
    at: { kind: 'closure' },
    decider,
    delegates: o.approval?.delegates ?? [],
    checks: o.checks,
    extraMissing: closureExtraMissing(o),
  };
}

/**
 * Fenêtre « Clôturer le projet » : décision, bilan obligatoire ; `kinds` non vide. `why` (facultatif) : lignes de `closureWhy`, le
 * motif dit sous « Décision » quand « Validé » n'est pas proposé.
 */
export function ClosureDialog({
  project,
  kinds,
  onClose,
  why,
  remaining,
  ctx,
  strict,
}: {
  project: Project;
  kinds: MilestoneDecisionKind[];
  onClose: () => void;
  why?: readonly string[];
  /** FUN-N29 : ce qui reste ouvert, lu sur les éléments du projet (`closureLines`). */
  remaining?: readonly string[];
  /** Méthode et éléments du projet : les suites à garder après la clôture (D-793). */
  ctx?: Pick<ProjectContext, 'method' | 'items'>;
  /** Blocage strict du décideur (D-770). */
  strict?: StrictDecider | undefined;
}) {
  const toast = useToast();
  const reminders = useQuery(() => call('reminder.list', {}), []);
  const followups = useFollowupPicker(project, ctx?.method?.definition, ctx?.items);
  const bookings = useBookingRelease(project.id);
  const kept = (reminders.data ?? []).filter((r) => r.projectId === project.id && r.when.kind === 'at').length;
  return (
    <DecisionDialog
      title="Clôturer le projet"
      kinds={kinds}
      strict={strict}
      {...(why ? { why } : {})}
      remaining={[...(remaining ?? []), ...closureReminderLines(kept)]}
      notice={
        <>
          <TimerNotice scope={{ projectId: project.id }} once="le projet clôturé" />
          {followups.node}
          {bookings.node}
        </>
      }
      commentLabel="Bilan de clôture"
      commentAlwaysRequired
      onClose={onClose}
      onSubmit={async (kind, comment, reserves, received) => {
        if (kind === 'rejected') return;
        if (followups.unread) throw new Error(followups.unread);
        // Les suites cochées, les réservations annulées et la clôture s'écrivent ensemble : une clôture refusée n'en laisse aucune.
        const close = { id: project.id, rev: project.rev, kind, comment, ...(reserves ? { reserves } : {}), ...(received ? { received } : {}) };
        if (followups.count === 0 && bookings.count === 0) await call('projects.close', close);
        else
          await withBatch(async (inBatch) => {
            if (followups.count > 0) await followups.create(inBatch);
            if (bookings.count > 0) await bookings.cancel(inBatch);
            await inBatch('projects.close', close);
          });
        toast.success(`Projet clôturé (${DECISION_LABELS[kind].toLowerCase()})${followups.count > 0 ? `. ${plural(followups.count, 'suite gardée', 'suites gardées')} dans « Suites du projet »` : ''}${bookings.count > 0 ? `. ${plural(bookings.count, 'réservation annulée', 'réservations annulées')}` : ''}`);
      }}
    />
  );
}

/** Phrases « encore ouverts » de la fenêtre de clôture (FUN-N29), sur les éléments que la page a lus ; aujourd'hui du poste. */
export function closureLines(ctx: Pick<ProjectContext, 'method' | 'items'>, today: string = toIsoDate(new Date())): string[] {
  // Contexte partiel (méthode sans types d'objet lus) : aucun rappel plutôt qu'une fenêtre qui ne s'ouvre pas.
  const def = ctx.method?.definition;
  return def && Array.isArray(def.objectTypes) ? closureRemainingLines(closureRemaining(def, ctx.items ?? [], today)) : [];
}

/** Fenêtre « Rouvrir le projet » : motif obligatoire ; un refus (révision périmée…) s'affiche dans la fenêtre. */
export function ReopenDialog({ project, onClose, onError }: { project: Project; onClose: () => void; onError?: (error: ApiError | null) => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  // RCI-05 (audit du 21/12/2026) : motif de réouverture tapé et pas encore enregistré : quitter la rubrique demande confirmation.
  // Le bilan de clôture est gardé par la fenêtre de décision commune (`DecisionDialog`).
  useDirtyGuard(reason.trim() !== '');
  const fail = (e: ApiError | null) => {
    setError(e);
    onError?.(e);
  };
  const act = async () => {
    fail(null);
    try {
      await call('projects.reopen', { id: project.id, rev: project.rev, reason: reason.trim() });
      toast.success('Projet rouvert');
      onClose();
    } catch (e) {
      fail(toApiError(e));
    }
  };
  return (
    <Modal
      title="Rouvrir le projet"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!reason.trim()} onClick={() => void act()}>
            Rouvrir
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <FormField label="Motif de la réouverture" htmlFor="reopen-reason" required>
        <textarea id="reopen-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

export function ClosurePanel({ ctx, project }: { ctx: ProjectContext; project: Project }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === project.id);
  const overview = useQuery(() => call('projects.closureOverview', { id: project.id }), [project.id], concerns);
  const [closing, setClosing] = useState(false);
  const [reopening, setReopening] = useState(false);
  // Demande de décision à copier (mandat D-288, EXT-A-5) : rien n'est écrit. Obligations effectives (vue du noyau, comme « Documents à
  // fournir ») lues seulement à l'ouverture de la fenêtre ; lecture en échec : la méthode seule. La fenêtre est montée
  // quand la lecture de CETTE ouverture est arrivée (jamais d'après `loading`) ; une relecture après un avis du projet garde la
  // donnée en place : la fenêtre reste montée, avec le format choisi.
  const [requesting, setRequesting] = useState<number | null>(null);
  const opened = useRef(0);
  const expected = useQuery(
    async () =>
      requesting === null
        ? null
        : await call('phases.overview', { projectId: project.id }).catch(() => null).then((ov) => ({ open: requesting, views: ov?.expected?.documents ?? undefined, roles: ov?.roles })),
    [project.id, requesting],
    concerns,
  );
  const [error, setError] = useState<ApiError | null>(null);
  // Réserves de la clôture (mandat D-288, CH-RD) : un projet clôturé est en lecture, rien ne se crée (la phrase le dit) ; après
  // réouverture, « Suivre ces réserves… » est offert dans l'historique.
  const follow = useReserveFollow({ def: ctx.method?.definition, project, items: ctx.items, openItem: ctx.openItem });
  const o = overview.data;
  // RCI-03 (audit du 21/12/2026) : une lecture en échec ne fait plus disparaître toute la clôture ; elle le dit, avec « Réessayer ».
  if (!o)
    return overview.error ? (
      <section className="card closure-panel" aria-labelledby="closure-title">
        <h2 id="closure-title">Clôture du projet</h2>
        <ReadFailed what="l’état de la clôture du projet" error={overview.error} onRetry={overview.reload} testId="closure-non-lue" />
      </section>
    ) : null;
  const kinds = closureKinds(o);
  const requestTarget = closureRequestTarget(o);

  const act = async (fn: () => Promise<unknown>, message: string) => {
    setError(null);
    try {
      await fn();
      toast.success(message);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  // Projet partagé (D-535) : clôturer, rouvrir et archiver sont réservés à la personne responsable.
  const notOwner = ownerNote(project);
  // Blocage strict (D-770) : la raison est dite par la note de l'approbation. La personne qui décide sans être responsable du projet fait inscrire sa décision.
  const strict = o.approval?.strict;
  const notMine = notOwner && strict?.mine ? 'La clôture vous revient, mais seule la personne responsable du projet peut clôturer : donnez-lui votre décision, elle l’inscrira.' : notOwner;

  return (
    <section className="card closure-panel" aria-labelledby="closure-title">
      <h2 id="closure-title">
        Clôture du projet{' '}
        {project.status !== 'active' && <Badge tone="warning">{project.status === 'closed' ? 'Clôturé' : 'Archivé'}</Badge>}
      </h2>
      <ErrorBanner error={error} />
      {overview.error && <ReadFailed what="l’état de la clôture du projet" error={overview.error} onRetry={overview.reload} stale testId="closure-non-lue" />}
      {project.status === 'active' && project.handedBack !== undefined && <p className="small muted">{readOnlyNote(project)}</p>}
      {project.status === 'active' && project.handedBack === undefined && (
        <>
          {!o.phasesComplete && <p className="small">{phasesFirstNote(o)}</p>}
          {o.approval ? (
            <ApprovalNote approval={o.approval} what="de la clôture" />
          ) : o.decider && (
            <p className="small" data-closure="decider">
              Décideur attendu de la clôture : {o.decider.label} ({o.decider.person ?? 'non attribué'}) ; une clôture décidée par une autre personne reste possible et est tracée.
            </p>
          )}
          {project.currentPhase === null && <SheetExpectedMissing ctx={ctx} />}
          <ExpectedDocuments ctx={ctx} phaseKey={null} />
          <ExpectedMeetings ctx={ctx} phaseKey={null} />
          <CheckList checks={o.checks} ctx={ctx} />
          <ClosureTodo ctx={ctx} project={project} />
          <DecisionRequestButton decider={o.approval?.role ?? o.decider} label="Préparer la demande de décision de la clôture…" onOpen={() => setRequesting(++opened.current)} />
          <p>
            {/* S2 (audit de simplicité) : le bouton bleu de la fiche est « Enregistrer la fiche » ; clôturer est un geste rare. */}
            <Button disabled={kinds.length === 0 || notMine !== null || !!strict?.refusal} onClick={() => setClosing(true)}>
              Clôturer le projet…
            </Button>{' '}
            <span className="small muted">Une fois clôturé, le projet pourra être archivé ici.</span>
            {(notMine ?? (kinds.length === 0 ? CLOSE_BLOCKED_NOTE : null)) && (
              <span className="small muted" data-closure="blocked">
                {' '}
                {notMine ?? CLOSE_BLOCKED_NOTE}
              </span>
            )}
          </p>
        </>
      )}
      {project.status === 'closed' && (
        <p className="closure-actions">
          <Button disabled={notOwner !== null} onClick={() => setReopening(true)}>Rouvrir le projet…</Button>
          <Button disabled={notOwner !== null} onClick={() => void act(() => call('projects.archive', { id: project.id, rev: project.rev }), 'Projet archivé')}>Archiver</Button>
          {notOwner && <span className="small muted"> {notOwner}</span>}
        </p>
      )}
      {project.status === 'archived' && (
        <p>
          <Button disabled={notOwner !== null} onClick={() => void act(() => call('projects.unarchive', { id: project.id, rev: project.rev }), 'Projet sorti des archives')}>Sortir des archives</Button>
          {notOwner && <span className="small muted"> {notOwner}</span>}
        </p>
      )}
      <h3>Décisions de clôture</h3>
      <DecisionHistory decisions={o.decisions} label={() => 'clôture'} follow={follow.summary} anchor={ctx.opening} />
      {follow.dialog}
      {closing && <ClosureDialog project={project} kinds={kinds} why={closureWhy(o, kinds)} remaining={closureLines(ctx)} strict={strict} ctx={ctx} onClose={() => setClosing(false)} />}
      {requesting !== null && expected.data?.open === requesting && requestTarget && (
        <DecisionRequestDialog ctx={ctx} target={requestTarget} views={expected.data.views} roles={expected.data.roles} onClose={() => setRequesting(null)} />
      )}
      {reopening && <ReopenDialog project={project} onClose={() => setReopening(false)} />}
    </section>
  );
}

/**
 * Clôture, archivage et réouverture du projet (UC-22). Les fenêtres de clôture et de réouverture, le calcul des genres de décision,
 * les phrases d'indisponibilité et l'affichage d'erreur sont des exports : la fiche du projet **et** le menu du tableau (TL2, une
 * seconde porte, jamais une seconde règle) les appellent, avec les mêmes propriétés, les mêmes textes et les mêmes refus.
 */
import { useRef, useState } from 'react';
import type { ClosureOverview, MilestoneDecisionKind, Project } from '../../../core/contracts/entities';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { useDirtyGuard } from '../../components/leave-guard';
import { ReadFailed } from '../../components/query-state';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import { ApprovalNote, CheckList, DECISION_LABELS, DecisionDialog, DecisionHistory } from './PhasesTab';
import { NoRightNote, usePilotRights } from '../../components/pilot-rights';
import { DecisionRequestButton, DecisionRequestDialog, type DecisionRequestTarget } from './DecisionRequestDialog';
import { ExpectedDocuments } from './ExpectedDocuments';
import { ExpectedMeetings } from './ExpectedMeetings';
import { readOnlyNote } from '../../../core/domain/project-writable';
import { useReserveFollow } from '../../components/reserve-follow';
import { decisionWhy } from './decision-why';
import { closureRemaining, closureRemainingLines } from '../../../core/domain/closure-remaining';
import { toIsoDate } from '../../../core/domain/dates';

/**
 * Genres de décision possibles pour clôturer : approuvé (avec ou sans réserves), sinon dérogation si elle est possible, sinon aucun.
 * Clôture à approbation réservée à un autre que le compte de l'appel (mandat D-288) : aucun (la clôture n'a pas de refus).
 */
export function closureKinds(o: Pick<ClosureOverview, 'canClose' | 'derogable' | 'approval'>): MilestoneDecisionKind[] {
  if (o.approval && !o.approval.canDecide) return [];
  return o.canClose ? ['approved', 'approved_with_reserves'] : o.derogable ? ['derogation'] : [];
}

/** Phrases d'indisponibilité de la clôture (mêmes mots dans la fiche et dans le menu). */
export const PHASES_FIRST_NOTE = 'Toutes les étapes doivent d’abord avoir passé leur jalon (rubrique « Étapes et jalons »).';
export const CLOSE_BLOCKED_NOTE = 'Clôture impossible tant que les prérequis ne sont pas remplis.';

/**
 * Pourquoi la clôture n'est pas proposée (mêmes mots dans la fiche et dans le menu du tableau) : la raison du noyau quand
 * l'approbation est réservée à un autre compte (mandat D-288), sinon les prérequis.
 */
export function closureBlockedNote(o: Pick<ClosureOverview, 'approval'>): string {
  return o.approval && !o.approval.canDecide && o.approval.reason ? o.approval.reason : CLOSE_BLOCKED_NOTE;
}

/** Manques de la clôture dits à l'écran hors des prérequis : tant que des étapes n'ont pas passé leur jalon, `PHASES_FIRST_NOTE`. */
const closureExtraMissing = (o: Pick<ClosureOverview, 'phasesComplete'>): string[] => (o.phasesComplete ? [] : [PHASES_FIRST_NOTE]);

/**
 * Pourquoi « Validé » n'est pas proposé dans « Clôturer le projet » (mandat D-288, decision-motif) : mêmes manques que la demande de
 * décision de la clôture (prérequis du noyau, étapes non passées), par `decisionWhy` ; vide quand « Validé » est proposé. Une clôture
 * réservée à un autre compte n'ouvre pas la fenêtre (`closureKinds` vide) : sa phrase est dite dans le panneau (`closureBlockedNote`).
 */
export function closureWhy(o: Pick<ClosureOverview, 'checks' | 'phasesComplete' | 'approval'>, kinds: readonly MilestoneDecisionKind[]): string[] {
  return decisionWhy({ kinds, checks: o.checks, extraMissing: closureExtraMissing(o), approval: o.approval });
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
}: {
  project: Project;
  kinds: MilestoneDecisionKind[];
  onClose: () => void;
  why?: readonly string[];
  /** FUN-N29 : ce qui reste ouvert, lu sur les éléments du projet (`closureLines`). */
  remaining?: readonly string[];
}) {
  const toast = useToast();
  return (
    <DecisionDialog
      title="Clôturer le projet"
      kinds={kinds}
      {...(why ? { why } : {})}
      {...(remaining ? { remaining } : {})}
      commentLabel="Bilan de clôture"
      commentAlwaysRequired
      onClose={onClose}
      onSubmit={async (kind, comment, reserves) => {
        if (kind === 'rejected') return;
        await call('projects.close', { id: project.id, rev: project.rev, kind, comment, ...(reserves ? { reserves } : {}) });
        toast.success(`Projet clôturé (${DECISION_LABELS[kind].toLowerCase()})`);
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

/** Fenêtre « Rouvrir le projet » : motif obligatoire ; un refus (révision périmée, droit retiré) s'affiche dans la fenêtre. */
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
  // fournir ») lues seulement à l'ouverture de la fenêtre ; lecture refusée ou en échec : la méthode seule. La fenêtre est montée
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
  // Boutons absents quand le refus est certain (PIL-B, D-UC08-3) ; aucun bouton tant que les droits ne sont pas lus.
  const can = usePilotRights(project);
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
          {!o.phasesComplete && <p className="small">{PHASES_FIRST_NOTE}</p>}
          {o.approval ? (
            <ApprovalNote approval={o.approval} what="de la clôture" refusalOpen={false} canDecideRight={false} />
          ) : o.decider && (
            <p className="small" data-closure="decider">
              Décideur attendu de la clôture : {o.decider.label} ({o.decider.person ?? 'non attribué'}) ; une clôture décidée par une autre personne reste possible et est tracée.
            </p>
          )}
          <ExpectedDocuments ctx={ctx} phaseKey={null} />
          <ExpectedMeetings ctx={ctx} phaseKey={null} />
          <CheckList checks={o.checks} ctx={ctx} />
          <DecisionRequestButton decider={o.approval?.role ?? o.decider} label="Préparer la demande de décision de la clôture…" onOpen={() => setRequesting(++opened.current)} />
          {can?.('projects.close') && (
            <p>
              {/* S2 (audit de simplicité) : le bouton bleu de la fiche est « Enregistrer la fiche » ; clôturer est un geste rare. */}
              <Button disabled={kinds.length === 0} onClick={() => setClosing(true)}>
                Clôturer le projet…
              </Button>
              {kinds.length === 0 && (
                <span className="small muted" data-closure="blocked">
                  {' '}
                  {closureBlockedNote(o)}
                </span>
              )}
            </p>
          )}
          {can && !can('projects.close') && <NoRightNote>Vous pouvez consulter les contrôles de clôture ; vous n’avez pas le droit de clôturer le projet.</NoRightNote>}
        </>
      )}
      {project.status === 'closed' && can && (can('projects.reopen') || can('projects.archive')) && (
        <p className="closure-actions">
          {can('projects.reopen') && <Button onClick={() => setReopening(true)}>Rouvrir le projet…</Button>}
          {can('projects.archive') && (
            <Button onClick={() => void act(() => call('projects.archive', { id: project.id, rev: project.rev }), 'Projet archivé')}>Archiver</Button>
          )}
        </p>
      )}
      {project.status === 'closed' && can && !(can('projects.reopen') && can('projects.archive')) && (
        <NoRightNote>
          {!can('projects.reopen') && !can('projects.archive')
            ? 'Vous n’avez pas le droit de rouvrir ni d’archiver le projet.'
            : !can('projects.reopen')
              ? 'Vous n’avez pas le droit de rouvrir le projet.'
              : 'Vous n’avez pas le droit d’archiver le projet.'}
        </NoRightNote>
      )}
      {project.status === 'archived' && can?.('projects.unarchive') && (
        <p>
          <Button onClick={() => void act(() => call('projects.unarchive', { id: project.id, rev: project.rev }), 'Projet sorti des archives')}>Sortir des archives</Button>
        </p>
      )}
      {project.status === 'archived' && can && !can('projects.unarchive') && <NoRightNote>Vous n’avez pas le droit de sortir le projet des archives.</NoRightNote>}
      <h3>Décisions de clôture</h3>
      <DecisionHistory decisions={o.decisions} label={() => 'clôture'} follow={follow.summary} anchor={ctx.opening} />
      {follow.dialog}
      {closing && <ClosureDialog project={project} kinds={kinds} why={closureWhy(o, kinds)} remaining={closureLines(ctx)} onClose={() => setClosing(false)} />}
      {requesting !== null && expected.data?.open === requesting && requestTarget && (
        <DecisionRequestDialog ctx={ctx} target={requestTarget} views={expected.data.views} roles={expected.data.roles} onClose={() => setRequesting(null)} />
      )}
      {reopening && <ReopenDialog project={project} onClose={() => setReopening(false)} />}
    </section>
  );
}

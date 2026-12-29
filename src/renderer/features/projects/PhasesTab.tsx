/**
 * Phases et jalons (UC-09, UC-20) : phase courante, livrables attendus, prérequis contrôlés avec explications,
 * décision humaine (validation, réserves, refus, dérogation motivée) et historique des décisions.
 */
import { WordHelp } from '../../components/word-help';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useDirtyGuard } from '../../components/leave-guard';
import type {
  CheckResult,
  MilestoneApprovalView,
  MilestoneDecision,
  MilestoneDecisionKind,
  PhaseOverview,
  PointOverview,
  PointState,
  ProjectRoleAbsenceView,
  ProjectRoleView,
  ReceivedDecision,
  StrictDecider,
} from '../../../core/contracts/entities';
import { findType } from '../../../core/domain/method-model';
import { formatDateFr } from '../../../core/domain/dates';
import { phaseMilestoneLabel } from '../../../core/domain/phases';
import {
  absenceDatesError,
  absenceLineText,
  absencePeriodText,
  absenceStateText,
  delegatesAt,
  delegatesChangedText,
  delegatesText,
  holderAbsenceText,
} from '../../../core/domain/role-absence';
import type { MethodDefinition } from '../../../core/contracts/method';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { PersonInput } from '../../components/PersonInput';
import { usePeople } from '../../components/people-context';
import type { ProjectContext } from '../types';
import { DecisionRequestButton, DecisionRequestDialog, missingPointsText, type DecisionRequestTarget } from './DecisionRequestDialog';
import { CarriedOverItems } from './CarriedOverItems';
import { ExpectedDocuments } from './ExpectedDocuments';
import { ExpectedMeetings } from './ExpectedMeetings';
import { ExpectedMissing } from './ExpectedMissing';
import { StateBadge } from './StateBadge';
import { findWorkflow } from '../../../core/domain/method-model';
import { decisionPlace, RESERVES_DECISION_LABEL } from '../../../core/quality/reserve-follow';
import { milestoneDecisionAnchor } from '../../../core/decisions';
import { useAnchorFocus } from '../../components/anchor-focus';
import { useReserveFollow } from '../../components/reserve-follow';
import { DECISION_WHY_TITLE, exitWhy, pointWhy } from './decision-why';
import { Sign } from '../../components/icons';
import { MoreItem, useSliced } from '../../components/slice-row';
import { ownsProject, projectWritable } from '../../../core/domain/project-writable';
import { STRICT_ROLE_NOTE, strictRoles } from '../../../core/domain/decider-who';

export const DECISION_LABELS: Record<MilestoneDecisionKind, string> = {
  approved: 'Validé',
  approved_with_reserves: RESERVES_DECISION_LABEL,
  rejected: 'Refusé',
  derogation: 'Passage par exception justifiée',
};

/** États d'un point de validation, écrits en toutes lettres (jamais la couleur seule). */
export const POINT_STATE_LABELS: Record<PointState, string> = {
  undecided: 'Non décidé',
  approved: 'Validé',
  approved_with_reserves: RESERVES_DECISION_LABEL,
  refused: 'Refusé',
  derogated: 'Passé par exception justifiée',
};
export const POINT_LEVEL_LABELS = { info: 'Pour information', required: 'Obligatoire' } as const;

/** Décisions offertes pour un point : « pour information » n'a ni prérequis bloquant ni exception ; « obligatoire » comme une sortie. */
export function pointKinds(p: Pick<PointOverview, 'level' | 'canApprove' | 'derogable'>): MilestoneDecisionKind[] {
  if (p.level === 'info') return ['approved', 'approved_with_reserves', 'rejected'];
  return [...(p.canApprove ? (['approved', 'approved_with_reserves'] as const) : []), 'rejected', ...(p.derogable && !p.canApprove ? (['derogation'] as const) : [])];
}

/** Décisions offertes pour la sortie de l'étape courante (même règle que les points ; un point obligatoire manquant n'a pas d'exception de sortie). */
export function exitKinds(o: Pick<PhaseOverview, 'canApprove' | 'derogable' | 'missingPoints'>): MilestoneDecisionKind[] {
  return [...(o.canApprove ? (['approved', 'approved_with_reserves'] as const) : []), 'rejected', ...(o.derogable && !o.canApprove && (o.missingPoints ?? []).length === 0 ? (['derogation'] as const) : [])];
}

/** « Sponsor (Marie Martin) » ; rôle non nommé : « Sponsor (non attribué) ». */
const roleWords = (r: { label: string; person: string | null }) => `${r.label} (${r.person ?? 'non attribué'})`;

/** Approbation réservée d'un jalon, dite à l'écran (mandat D-288) : qui décide et les délégataires prévus. */
export function ApprovalNote({ approval, what }: { approval: MilestoneApprovalView; what: string }) {
  // Pendant l'absence du titulaire (j4a, relance 1, C5) : une seule source, le relevé de l'absence ; un changement depuis est dit à part.
  const away = approval.holderAbsence;
  const delegates = away ? away.delegates : approval.delegates;
  const changed = away ? delegatesChangedText(away.delegates, approval.delegates) : null;
  return (
    <div className="small" data-approval="reserved">
      <p>
        Approbation {what} réservée au rôle {roleWords(approval.role)}
        {delegates.length > 0 ? ` ; délégataires prévus par la méthode : ${delegates.map(roleWords).join(', ')}` : ''}.
      </p>
      {/* Absence datée du titulaire en vigueur aujourd'hui (mandat D-288, j4a ; D-297) : texte du noyau, rien sans absence. */}
      {away && (
        <p data-approval="holder-absence">
          {holderAbsenceText(away)}
          {changed ? ` ${changed}` : ''}
        </p>
      )}
      {approval.strict && (
        <p data-approval="strict">
          {approval.strict.refusal ??
            (approval.strict.mine
              ? 'La décision vous revient : elle est refusée aux autres personnes.'
              : `Seule la décision de ${approval.strict.deciders.join(' ou ')} compte. Vous pouvez l’inscrire en disant où et quand elle a été prise.`)}
        </p>
      )}
    </div>
  );
}

/** `phases` : étapes de la méthode, pour la couleur que l'auteur leur a donnée ; le nom et l'état se lisent toujours en mots. */
export function PhaseStepper({ overview, phases = [] }: { overview: PhaseOverview; phases?: MethodDefinition['phases'] }) {
  const colors = new Map(phases.map((p) => [p.key, p.color]));
  return (
    <ol className="phase-stepper" aria-label="Étapes du projet">
      {overview.phases.map((p, i) => (
        <li key={p.key} className={`phase-step phase-${p.status}`} aria-current={p.status === 'active' ? 'step' : undefined}>
          <span className="phase-index">{p.status === 'passed' ? <Sign kind="yes" /> : i + 1}</span>
          <span className="phase-label">
            {colors.get(p.key) && <span className="step-dot" aria-hidden={true} style={{ background: colors.get(p.key) }} />}
            {p.label}
            {p.plannedEnd && p.status !== 'passed' && <span className="phase-date"> · jalon le {formatDateFr(p.plannedEnd)}</span>}
          </span>
          <span className="sr-only">{p.status === 'passed' ? '(passée)' : p.status === 'active' ? '(en cours)' : '(à venir)'}</span>
        </li>
      ))}
    </ol>
  );
}

export function CheckList({ checks, ctx }: { checks: CheckResult[]; ctx: ProjectContext }) {
  if (checks.length === 0) return <p className="muted small">Aucun prérequis défini : la décision est laissée à l’appréciation du décideur.</p>;
  return (
    <ul className="check-list">
      {checks.map((c, i) => (
        <li key={i} className={c.ok ? 'check-ok' : 'check-ko'}>
          <span className="check-icon" aria-hidden="true"><Sign kind={c.ok ? 'yes' : 'no'} /></span>
          <div>
            <strong>{c.message}</strong> <span className="small muted">{c.ok ? 'Rempli' : 'Non rempli'} — {c.detail}</span>
            {c.failing.length > 0 && (
              <ul className="check-failing">
                {c.failing.map((f) => (
                  <li key={f.id}>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(f.id)}>
                      <span className="ref">{f.ref}</span> {f.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Historique des décisions. `follow` (facultatif, mandat D-288, CH-RD) : sous une décision « Validé avec réserves », les réserves
 * suivies et « Suivre ces réserves… » (`useReserveFollow`). `anchor` (D-332, facultatif) : paramètre d'ouverture de l'onglet qui
 * porte le repère de la décision ouverte depuis le registre des décisions (`milestoneDecisionAnchor`), montrée à l'arrivée.
 */
export function DecisionHistory({
  decisions,
  label,
  follow,
  anchor,
}: {
  decisions: MilestoneDecision[];
  label: (d: MilestoneDecision) => string;
  follow?: ((d: MilestoneDecision) => ReactNode) | undefined;
  anchor?: { anchor?: string | undefined } | undefined;
}) {
  // Demande d'ouverture (paramètre de l'onglet) : montrée une fois, même si l'écran est remonté par une écriture.
  useAnchorFocus(anchor?.anchor, decisions.length > 0, anchor);
  if (decisions.length === 0) return <p className="muted small">Aucune décision enregistrée.</p>;
  return (
    <ul className="decision-history">
      {decisions.map((d) => (
        <li key={d.id} data-anchor={milestoneDecisionAnchor(d.id)}>
          <Badge tone={d.kind === 'rejected' ? 'warning' : d.kind === 'derogation' ? 'warning' : 'success'}>{DECISION_LABELS[d.kind]}</Badge> {label(d)} —{' '}
          {d.decidedBy}, {formatDateTime(d.decidedAt)}
          {d.comment && <div className="small">Motif / commentaire : « {d.comment} »</div>}
          {d.reserves && <div className="small">Réserves : « {d.reserves} »</div>}
          {follow?.(d)}
          {d.checks.some((c) => !c.ok) && (
            <div className="small muted">Prérequis non remplis au moment de la décision : {d.checks.filter((c) => !c.ok).map((c) => c.message).join(' ; ')}</div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function DecisionDialog({
  title,
  kinds,
  onSubmit,
  onClose,
  commentLabel,
  commentAlwaysRequired,
  why,
  remaining,
  notice,
  strict,
}: {
  title: string;
  kinds: MilestoneDecisionKind[];
  onSubmit: (kind: MilestoneDecisionKind, comment: string, reserves: string, received?: ReceivedDecision) => Promise<void>;
  onClose: () => void;
  commentLabel?: string;
  commentAlwaysRequired?: boolean;
  /**
   * Pourquoi « Validé » n'est pas proposé (mandat D-288, decision-motif ; Demande D4 de s05) : lignes de `decision-why.ts`, déjà
   * vides quand « Validé » est proposé. Rien d'autre n'est lu ni écrit ; absent ou vide : aucun bloc.
   */
  why?: readonly string[];
  /** Audit du 2026-12-16, FUN-N29 : ce qui reste ouvert (`closureRemainingLines`), dit pour information avant la décision ; vide : rien. */
  remaining?: readonly string[];
  /** Encart propre à cette décision (clôture : le minuteur qui tourne dans le projet). */
  notice?: ReactNode;
  /** Blocage strict du décideur (D-770) : une personne qui ne décide pas elle-même dit de qui vient la décision, et d'où (D-771). */
  strict?: StrictDecider | undefined;
}) {
  const [kind, setKind] = useState<MilestoneDecisionKind>(kinds[0]!);
  const [comment, setComment] = useState('');
  const [reserves, setReserves] = useState('');
  const [person, setPerson] = useState(strict?.deciders[0] ?? '');
  const [source, setSource] = useState('');
  const receives = strict?.receive === true;
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // RCI-05 (audit du 21/12/2026) : commentaire, bilan ou réserves tapés et pas encore enregistrés : quitter la rubrique demande
  // confirmation (fenêtre de décision d'une étape, d'un point de contrôle ou de la clôture).
  useDirtyGuard(comment.trim() !== '' || reserves.trim() !== '' || source.trim() !== '');
  const commentRequired = commentAlwaysRequired || kind === 'rejected' || kind === 'derogation';
  const commentName = commentLabel ?? (kind === 'derogation' ? 'Motif de l’exception justifiée' : kind === 'rejected' ? 'Motif du refus' : 'Commentaire');
  // Bouton grisé : l'aide du champ manquant le dit et le bouton y est relié (W4-6, D-222).
  const missingComment = commentRequired && !comment.trim();
  const missingReserves = kind === 'approved_with_reserves' && !reserves.trim();
  const missingSource = receives && !source.trim();
  const whyDisabled = [missingSource ? 'decision-source-hint' : null, missingReserves ? 'decision-reserves-hint' : null, missingComment ? 'decision-comment-hint' : null].filter(Boolean).join(' ');
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(kind, comment.trim(), reserves.trim(), receives ? { person, source: source.trim() } : undefined);
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={busy || missingSource || missingComment || missingReserves}
            aria-describedby={whyDisabled || undefined}
            onClick={() => void submit()}
          >
            Enregistrer la décision
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {notice}
      {remaining && remaining.length > 0 && (
        <div className="banner banner-warning small" role="note" data-decision="remaining">
          {remaining.map((line, i) => (
            <p key={i}>{i === 0 ? <strong>{line}</strong> : line}</p>
          ))}
        </div>
      )}
      {receives && (
        <>
          <FormField label="Décision prise par" htmlFor="decision-person" required>
            <select id="decision-person" value={person} onChange={(e) => setPerson(e.target.value)}>
              {strict.deciders.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField
            label="Où et quand"
            htmlFor="decision-source"
            required
            hint={`${missingSource ? 'Remplissez « Où et quand » pour pouvoir enregistrer la décision. ' : ''}Par exemple : comité du 12 janvier, courriel du 3 mars.`}
          >
            <input id="decision-source" maxLength={500} value={source} onChange={(e) => setSource(e.target.value)} />
          </FormField>
        </>
      )}
      <fieldset className="decision-kinds" aria-describedby={why && why.length > 0 ? 'decision-why' : undefined}>
        <legend>Décision</legend>
        {kinds.map((k) => (
          <label key={k} className="checkbox">
            <input type="radio" name="decision-kind" checked={kind === k} onChange={() => setKind(k)} />
            {DECISION_LABELS[k]}
          </label>
        ))}
      </fieldset>
      {why && why.length > 0 && (
        <div id="decision-why" className="small" role="note" data-decision="why">
          <p>
            <strong>{DECISION_WHY_TITLE}</strong>
          </p>
          <ul>
            {why.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {kind === 'approved_with_reserves' && (
        <FormField
          label="Réserves"
          htmlFor="decision-reserves"
          required
          hint={missingReserves ? 'Remplissez « Réserves » pour pouvoir enregistrer la décision.' : undefined}
        >
          <textarea id="decision-reserves" rows={2} value={reserves} onChange={(e) => setReserves(e.target.value)} />
        </FormField>
      )}
      <FormField
        label={commentName}
        htmlFor="decision-comment"
        required={commentRequired}
        hint={`${missingComment ? `Remplissez « ${commentName} » pour pouvoir enregistrer la décision. ` : ''}Enregistré avec votre nom et la date ; la décision ne pourra plus être modifiée.`}
      >
        <textarea id="decision-comment" rows={3} value={comment} onChange={(e) => setComment(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/**
 * Saisie d'une date enregistrée à la sortie du champ (ou sur Entrée) : pendant la frappe, un champ date passe par
 * des dates intermédiaires valides (année 0002, 0020…) qui ne doivent pas être enregistrées ni tracées.
 */
function PlannedDateInput({ label, value, onCommit }: { label: string; value: string | null; onCommit: (v: string | null) => void }) {
  const [draft, setDraft] = useState(value ?? '');
  useEffect(() => setDraft(value ?? ''), [value]);
  const commit = () => {
    const next = draft || null;
    if (next !== value && (next === null || /^\d{4}-\d{2}-\d{2}$/.test(next))) onCommit(next);
  };
  return (
    <input
      type="date"
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
      }}
    />
  );
}

/**
 * Dates prévues des jalons de sortie (demande F-3) : facultatives, planifiables tant que la phase n'est pas passée.
 * Date suggérée par la méthode (durée indicative, décision R-11, écart EC-38) : affichée avec son calcul, appliquée
 * seulement sur action de l'utilisateur, puis libre de changer ; chaque modification est tracée.
 */
function MilestonePlanning({ ctx, overview, reload }: { ctx: ProjectContext; overview: PhaseOverview; reload: () => void }) {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const def = ctx.method.definition;
  const writable = projectWritable(ctx.project, 'pilotage');
  // Contrôle de version (DATA-08, US-010, D-351) : la date montrée part avec la saisie ; changée entre-temps, le refus dit la date actuelle
  // et le tableau est relu (la saisie suivante part de la date à jour).
  // Dernière date écrite par cet écran pour une étape, tant que le tableau n'est pas relu : deux saisies rapides de suite ne se heurtent pas à
  // leur propre écriture.
  const written = useRef<{ overview: PhaseOverview; dates: Record<string, string | null> }>({ overview, dates: {} });
  if (written.current.overview !== overview) written.current = { overview, dates: {} };
  const plan = async (phaseKey: string, plannedEnd: string | null, shown: string | null, suggested = false) => {
    setError(null);
    const mine = written.current.dates;
    const previousPlannedEnd = phaseKey in mine ? mine[phaseKey]! : shown;
    try {
      await call('phases.plan', { projectId: ctx.project.id, phaseKey, plannedEnd, previousPlannedEnd });
      if (written.current.dates === mine) mine[phaseKey] = plannedEnd;
      toast.success(plannedEnd ? `Jalon prévu le ${formatDateFr(plannedEnd)}${suggested ? ' (date suggérée par la méthode)' : ''}` : 'Date prévue retirée');
    } catch (e) {
      const err = toApiError(e);
      setError(err);
      if (err.code === 'CONFLICT') reload();
    }
  };
  return (
    <section className="card" aria-labelledby="milestone-planning-title">
      <div className="title-with-help">
        <h2 id="milestone-planning-title">Planning des jalons</h2>
        <WordHelp word="jalon" />
      </div>
      <ErrorBanner error={error} />
      <div className="table-wrap">
        <table aria-label="Planning des jalons" className="table milestone-planning">
          <thead>
            <tr>
              <th scope="col">Étape</th>
              <th scope="col">Jalon de sortie</th>
              <th scope="col">Date prévue</th>
            </tr>
          </thead>
          <tbody>
            {overview.phases.map((p) => {
              const phaseDef = def.phases.find((x) => x.key === p.key);
              const label = phaseMilestoneLabel(p.label, phaseDef?.exit?.label);
              return (
                <tr key={p.key} data-phase={p.key}>
                  <td>{p.label}</td>
                  <td>{label}</td>
                  <td>
                    {p.status === 'passed' || !writable ? (
                      p.plannedEnd ? formatDateFr(p.plannedEnd) : <span className="muted">—</span>
                    ) : (
                      <PlannedDateInput label={`Date prévue du jalon « ${label} »`} value={p.plannedEnd} onCommit={(v) => void plan(p.key, v, p.plannedEnd)} />
                    )}
                    {p.status === 'passed' && <span className="small muted"> (étape passée)</span>}
                    {p.status !== 'passed' && p.suggestedEnd && (
                      <div className="milestone-suggestion small" data-suggestion={p.key}>
                        <span className="muted">
                          Date suggérée par la méthode : <strong>{formatDateFr(p.suggestedEnd)}</strong> ({p.suggestionBasis})
                          {p.plannedEnd === p.suggestedEnd ? ' — retenue' : ''}
                        </span>
                        {writable && p.plannedEnd !== p.suggestedEnd && (
                          <Button size="sm" onClick={() => void plan(p.key, p.suggestedEnd!, p.plannedEnd, true)} aria-label={`Utiliser cette date pour le jalon « ${label} »`}>
                            Utiliser cette date
                          </Button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Rôles de projet (UC-09, ADR-R7) : rôles déclarés par la méthode, attribués ici à une personne ; information seulement,
 * aucun droit donné ni retiré. Un rôle retiré de la méthode reste listé (« absent de la version ») tant qu'il est attribué.
 */
function ProjectRoles({ ctx, roles }: { ctx: ProjectContext; roles: ProjectRoleView[] }) {
  const def = ctx.method.definition;
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // RCI-05 : nom tapé pour un rôle et pas encore attribué : quitter la rubrique demande confirmation.
  // Comparé au titulaire actuel : vider un rôle attribué est une modification, retaper le même nom n'en est pas une.
  useDirtyGuard(Object.entries(drafts).some(([key, d]) => d.trim() !== (roles.find((r) => r.key === key)?.person ?? '').trim()));
  // Absence du titulaire (mandat D-288, j4a) : rôle dont la fenêtre de saisie est ouverte.
  const [absenceOf, setAbsenceOf] = useState<ProjectRoleView | null>(null);
  const writable = projectWritable(ctx.project, 'pilotage');
  const people = usePeople();
  const assign = async (r: ProjectRoleView, person: string | null) => {
    setError(null);
    try {
      await call('phases.assignRole', { projectId: ctx.project.id, roleKey: r.key, person });
      setDrafts(({ [r.key]: _d, ...rest }) => rest);
      toast.success(person ? `Rôle « ${r.label} » attribué à ${person}` : `Attribution du rôle « ${r.label} » retirée`);
    } catch (e) {
      setError(toApiError(e));
    }
  };
  // Absence datée : l'appel n'écrit que l'absence ; le titulaire est gardé.
  // Le relevé (titulaire, délégataires prévus) est celui que la fenêtre montre ; le noyau le contrôle (règle unique `delegatesAt`).
  const saveAbsence = async (r: ProjectRoleView, from: string, to: string) => {
    const relevé = roleAbsenceRecord(def, r, roles);
    await call('phases.assignRole', { projectId: ctx.project.id, roleKey: r.key, person: r.person, absence: { from, to, ...relevé } });
    toast.success(`Absence de ${r.person} enregistrée (rôle « ${r.label} »)`);
  };
  const withdrawAbsence = async (r: ProjectRoleView, a: ProjectRoleAbsenceView) => {
    setError(null);
    try {
      await call('phases.assignRole', { projectId: ctx.project.id, roleKey: r.key, person: r.person, absence: { withdraw: a.id } });
      toast.success(`Absence de ${a.holder.person} ${absencePeriodText(a)} retirée`);
      // Le bouton « Retirer » disparaît avec le retrait : le focus revient au bouton « Absence du titulaire… » de la ligne.
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`tr[data-role="${CSS.escape(r.key)}"] [data-role-absence="open"]`)?.focus());
    } catch (e) {
      setError(toApiError(e));
    }
  };
  // D-631 : passages réservés à un rôle.
  const passages = def.workflows.some((w) => w.transitions?.some((t) => t.roles?.length));
  // D-770 : rôles qui disent qui peut valider ; D-772 : dans un projet partagé, la personne responsable les attribue.
  const strict = strictRoles(def);
  const named = (r: ProjectRoleView) => ownsProject(ctx.project) || !strict.has(r.key);
  // Ce que le rôle pilote et décide (jalons-suites, EXT-A-10) : sorties d'étape, points, clôture, et leur approbation réservée.
  const reservedTail = (reserved: boolean | undefined) => (reserved ? ' (approbation réservée)' : '');
  const uses = (r: ProjectRoleView) =>
    [
      ...r.phases.map((p) => (p.as === 'owner' ? `pilote de « ${p.label} »` : `décide le jalon de « ${p.label} »${reservedTail(p.reserved)}`)),
      ...(r.decides ?? []).map((d) => `${d.kind === 'point' ? `décide le point « ${d.label} »` : `décide la clôture « ${d.label} »`}${reservedTail(d.reserved)}`),
    ].join(' ; ');
  return (
    <section className="card" aria-labelledby="project-roles-title" data-phases="roles">
      <h2 id="project-roles-title">Rôles du projet</h2>
      <p className="small muted">
        {strict.size > 0 ? 'Rôles prévus par la méthode. Certaines validations sont refusées à qui ne tient pas le rôle qui décide.' : passages ? 'Rôles prévus par la méthode. Ils ne donnent aucun droit, mais certains changements de statut leur sont réservés.' : 'Rôles prévus par la méthode ; information seulement : ils ne donnent ni ne retirent aucun droit.'}
      </p>
      <ErrorBanner error={error} />
      <div className="table-wrap">
        <table aria-label="Rôles du projet" className="table">
          <thead>
            <tr>
              <th scope="col">Rôle</th>
              <th scope="col">Dans la méthode</th>
              <th scope="col">Personne</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => {
              const draft = drafts[r.key] ?? r.person ?? '';
              return (
                <tr key={r.key} data-role={r.key}>
                  <td>
                    {r.label}
                    {!r.inMethod && <Badge tone="warning">absent de la version de la méthode</Badge>}
                  </td>
                  <td className="small">{uses(r) || <span className="muted">—</span>}</td>
                  <td>
                    {writable && r.inMethod ? (
                      <>
                        {!named(r) && (
                          <>
                            {r.person ?? <span className="muted">non attribué</span>} <span className="small muted">{STRICT_ROLE_NOTE}</span>
                          </>
                        )}
                        {named(r) && <form
                          className="inline-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void assign(r, draft.trim() || null);
                          }}
                        >
                          <PersonInput
                            id={`project-role-${r.key}`}
                            aria-label={`Personne du rôle « ${r.label} »`}
                            value={draft}
                            maxLength={200}
                            choices={people}
                            onChange={(v) => setDrafts({ ...drafts, [r.key]: v })}
                          />
                          <Button size="sm" type="submit" disabled={draft.trim() === (r.person ?? '') && !r.accountId}>
                            Enregistrer
                          </Button>
                        </form>}
                        {r.person && named(r) && (
                          <Button size="sm" variant="ghost" data-role-absence="open" aria-haspopup="dialog" onClick={() => setAbsenceOf(r)}>
                            Absence du titulaire…
                          </Button>
                        )}
                      </>
                    ) : (
                      <>
                        {r.person ?? <span className="muted">non attribué</span>}
                        {writable && !r.inMethod && (
                          <Button size="sm" variant="ghost" onClick={() => void assign(r, null)} aria-label={`Retirer l’attribution du rôle « ${r.label} »`}>
                            Retirer
                          </Button>
                        )}
                      </>
                    )}
                    {(r.absences ?? []).length > 0 && (
                      <ul className="small" data-role-absences={r.key} aria-label={`Absences du titulaire du rôle « ${r.label} »`}>
                        {r.absences!.map((a) => (
                          <li key={a.id} data-absence-state={a.state}>
                            {`${absenceStateText(a, a.state)} : ${absenceLineText(a)}`}
                            {writable && named(r) && a.state !== 'withdrawn' && (
                              <>
                                {' '}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  data-role-absence-withdraw={a.id}
                                  aria-label={`Retirer l’absence de ${a.holder.person} ${absencePeriodText(a)}`}
                                  onClick={() => void withdrawAbsence(r, a)}
                                >
                                  Retirer
                                </Button>
                              </>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {absenceOf && (
        <RoleAbsenceDialog
          role={absenceOf}
          delegates={roleAbsenceRecord(def, absenceOf, roles).delegates}
          onSave={(from, to) => saveAbsence(absenceOf, from, to)}
          onClose={() => setAbsenceOf(null)}
        />
      )}
    </section>
  );
}

/**
 * Relevé d'une absence vu par l'écran : le titulaire et les délégataires prévus d'aujourd'hui, par la règle unique (`delegatesAt`) sur les
 * rôles rendus par le noyau. Envoyé avec la déclaration, contrôlé par le noyau, puis porté par l'opération (relance 1, C1 à C3).
 */
export function roleAbsenceRecord(def: MethodDefinition, role: ProjectRoleView, roles: readonly ProjectRoleView[]) {
  const held = Object.fromEntries(roles.filter((r) => r.person !== null).map((r) => [r.key, { person: r.person!, accountId: r.accountId ?? null, label: r.label }]));
  return { holder: { person: role.person ?? '', accountId: role.accountId ?? null }, delegates: delegatesAt(def, role.key, held) };
}

/** Refus des dates dit dans la fenêtre avant l'appel : la règle unique du noyau (`absenceDatesError`), jamais une copie. */
export const roleAbsenceFormError = absenceDatesError;

/**
 * Fenêtre « Absence du titulaire » (mandat D-288, j4a ; D-297) : deux dates, bornes comprises ; aucun motif ; les délégataires ne sont
 * jamais choisis ici (ceux que la méthode prévoit, relevés par le noyau). Un refus est dit dans la fenêtre, qui reste ouverte ; Échap
 * la referme et rend le focus au bouton (`Modal`).
 */
export function RoleAbsenceDialog({
  role,
  delegates,
  initial,
  initialError = null,
  onSave,
  onClose,
}: {
  role: ProjectRoleView;
  /** Délégataires prévus qui seront relevés (règle unique) : montrés, jamais choisis. */
  delegates: { label: string; person: string | null }[];
  initial?: { from: string; to: string };
  initialError?: string | null;
  onSave: (from: string, to: string) => Promise<void>;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(initial?.from ?? '');
  const [to, setTo] = useState(initial?.to ?? '');
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const refused = roleAbsenceFormError(from, to);
    if (refused) {
      setError(refused);
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onSave(from, to);
      onClose();
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Absence du titulaire"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="role-absence-form" disabled={busy}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form
        id="role-absence-form"
        data-role-absence="form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p>
          Absence de {role.person} (rôle « {role.label} »), dates comprises.
        </p>
        <p data-role-absence="delegates">{delegatesText(delegates).replace(/^./, (c) => c.toUpperCase())}.</p>
        <p className="small muted">Les délégataires sont ceux que la méthode prévoit pour ce rôle, avec les personnes qui tiennent ces rôles aujourd’hui ; aucun motif n’est demandé.</p>
        <FormField label="Du" htmlFor="role-absence-from" required>
          <input id="role-absence-from" type="date" min="2000-01-01" max="2999-12-31" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Au" htmlFor="role-absence-to" required>
          <input id="role-absence-to" type="date" min="2000-01-01" max="2999-12-31" value={to} onChange={(e) => setTo(e.target.value)} />
        </FormField>
        <ErrorBanner error={error ? { message: error } : null} />
      </form>
    </Modal>
  );
}

export function PhasesTab({ ctx }: { ctx: ProjectContext }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null }[]) => n.some((x) => x.projectId === ctx.project.id);
  const overview = useQuery(() => call('phases.overview', { projectId: ctx.project.id }), [ctx.project.id], concerns);
  const [deciding, setDeciding] = useState(false);
  const [decidingPoint, setDecidingPoint] = useState<PointOverview | null>(null);
  // Demande de décision à copier (mandat D-288, EXT-A-5 ; D-290 Q19) : lecture seule, rien n'est écrit ni envoyé.
  // Jalon visé seulement : la cible (prérequis, documents) est recalculée à chaque lecture de la vue, jamais figée à l'ouverture.
  const [requesting, setRequesting] = useState<{ kind: 'exit' } | { kind: 'point'; key: string } | null>(null);
  const def = ctx.method.definition;
  // Réserves d'un « Validé avec réserves » suivies une à une (mandat D-288, CH-RD ; D-293 Q27) : fenêtre ouverte d'office après la décision.
  const follow = useReserveFollow({ def, project: ctx.project, items: ctx.items, openItem: ctx.openItem });
  const cut = useSliced();
  const o = overview.data;
  if (!o) return overview.error ? <ErrorBanner error={overview.error} /> : <Spinner />;
  const phaseDef = def.phases.find((p) => p.key === o.current);
  const deliverables = phaseDef ? ctx.items.filter((i) => i.phase === phaseDef.key && (phaseDef.deliverableTypes ?? []).includes(i.typeKey)) : [];
  const expected = cut(deliverables, phaseDef?.key);
  const missing = o.missingPoints ?? [];
  // Un point obligatoire manquant ne se règle pas par l'exception de la sortie : chaque point a la sienne (SM-14).
  const kinds = exitKinds(o);
  const canDecide = projectWritable(ctx.project, 'pilotage');
  const roleOf = (key: string | undefined) => (key ? o.roles?.find((r) => r.key === key) : undefined);
  // Décideur d'un jalon : celui de l'approbation réservée, sinon la personne du rôle décideur de la méthode.
  const deciderOf = (approval: PointOverview['approval'], roleKey: string | undefined) => approval?.role ?? roleOf(roleKey);
  const delegatesOf = (approval: PointOverview['approval']) => approval?.delegates ?? [];
  const pointTarget = (p: PointOverview): DecisionRequestTarget | null => {
    const decider = phaseDef && deciderOf(p.approval, phaseDef.points?.find((x) => x.id === p.key)?.deciderRole);
    return phaseDef && decider
      ? { milestone: { kind: 'point', phaseLabel: phaseDef.label, label: p.label }, phaseKey: phaseDef.key, at: { kind: 'point', phaseKey: phaseDef.key, pointId: p.key }, decider, delegates: delegatesOf(p.approval), checks: p.checks }
      : null;
  };
  const exitTarget = (): DecisionRequestTarget | null => {
    const decider = phaseDef && deciderOf(o.approval, phaseDef.exit?.deciderRole);
    return phaseDef && decider
      ? { milestone: { kind: 'exit', phaseLabel: phaseDef.label, label: o.milestoneLabel }, phaseKey: phaseDef.key, at: { kind: 'exit', phaseKey: phaseDef.key }, decider, delegates: delegatesOf(o.approval), checks: o.checks, missingPoints: o.missingPoints ?? [] }
      : null;
  };
  const requestTarget = requesting === null ? null : requesting.kind === 'exit' ? exitTarget() : ((p) => (p ? pointTarget(p) : null))(o.points?.find((x) => x.key === requesting.key));

  return (
    <div className="phases-tab">
      {follow.notice}
      <ExpectedMissing ctx={ctx} auto={o.auto} />
      {!phaseDef ? (
        <EmptyState title="Toutes les étapes sont passées">Le projet peut être clôturé depuis la fiche projet.</EmptyState>
      ) : (
        <section className="card" aria-labelledby="current-phase-title">
          <h2 id="current-phase-title">Étape en cours : {phaseDef.label}</h2>
          {phaseDef.description && <p className="muted">{phaseDef.description}</p>}
          {(phaseDef.deliverableTypes ?? []).length > 0 && (
            <>
              <div className="title-with-help">
                <h3>Éléments attendus dans l’étape</h3>
                <WordHelp word="element" />
              </div>
              {deliverables.length === 0 ? (
                <p className="muted small">
                  Aucun élément ({(phaseDef.deliverableTypes ?? []).map((k) => findType(def, k)?.pluralLabel ?? k).join(', ')}) rattaché à cette étape pour l’instant.
                </p>
              ) : (
                <ul className="cockpit-list">
                  {expected.shown.map((i) => (
                    <li key={i.id} className="cockpit-entry">
                      <span>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                          <span className="ref">{i.ref}</span> {i.title}
                        </button>{' '}
                        <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />
                      </span>
                    </li>
                  ))}
                  <MoreItem slice={expected} what="éléments" />
                </ul>
              )}
            </>
          )}
          <CarriedOverItems ctx={ctx} phaseKey={phaseDef.key} canReport={canDecide} />
          <ExpectedDocuments ctx={ctx} phaseKey={phaseDef.key} />
          <ExpectedMeetings ctx={ctx} phaseKey={phaseDef.key} />
          {(() => {
            const owner = o.roles?.find((r) => r.key === phaseDef.ownerRole);
            // Approbation réservée : la phrase « une autre personne reste possible » ne vaut plus (bloc ci-dessous).
            const decider = o.approval ? undefined : o.roles?.find((r) => r.key === phaseDef.exit?.deciderRole);
            return owner || decider ? (
              <p className="small" data-phases="roles-phase">
                {owner && (
                  <>
                    Pilote : {owner.label} ({owner.person ?? 'non attribué'}).{' '}
                  </>
                )}
                {decider && (
                  <>
                    Décideur attendu du jalon : {decider.label} ({decider.person ?? 'non attribué'}) ; une décision prise par une autre personne reste
                    possible et est tracée.
                  </>
                )}
              </p>
            ) : null;
          })()}
          {(o.points ?? []).length > 0 && (
            <>
              <h3>Points de validation de l’étape</h3>
              <ul className="point-list" aria-label="Points de validation de l’étape">
                {o.points!.map((p) => (
                  <li key={p.key} data-point={p.key}>
                    <strong>{p.label}</strong> <Badge tone={p.level === 'required' ? 'warning' : 'neutral'}>{POINT_LEVEL_LABELS[p.level]}</Badge> —{' '}
                    <span className="point-state">{POINT_STATE_LABELS[p.state]}</span>
                    {p.decidedBy && p.decidedAt && (
                      <span className="small muted">
                        {' '}
                        ({p.decidedBy}, {formatDateTime(p.decidedAt)})
                      </span>
                    )}
                    {p.description && <div className="small muted">{p.description}</div>}
                    {p.approval && <ApprovalNote approval={p.approval} what="de ce point" />}
                    <CheckList checks={p.checks} ctx={ctx} />
                    {canDecide && (
                      <Button size="sm" disabled={!!p.approval?.strict?.refusal} onClick={() => setDecidingPoint(p)}>
                        {`Décider le point « ${p.label} »…`}
                      </Button>
                    )}
                    {/* Point déjà validé ou passé par exception : plus de décision à demander (non décidé ou refusé : oui). */}
                    {canDecide && (p.state === 'undecided' || p.state === 'refused') && (
                      <DecisionRequestButton
                        decider={deciderOf(p.approval, phaseDef.points?.find((x) => x.id === p.key)?.deciderRole)}
                        label={`Préparer la demande de décision du point « ${p.label} »…`}
                        onOpen={() => setRequesting({ kind: 'point', key: p.key })}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>Jalon : {o.milestoneLabel}</h3>
          {missing.length > 0 && (
            <p className="small" data-phases="missing-points">
              {missingPointsText(missing)}
            </p>
          )}
          {o.approval && <ApprovalNote approval={o.approval} what="du jalon" />}
          <CheckList checks={o.checks} ctx={ctx} />
          {canDecide && (
            <DecisionRequestButton
              decider={deciderOf(o.approval, phaseDef.exit?.deciderRole)}
              label={`Préparer la demande de décision du jalon « ${o.milestoneLabel ?? phaseDef.label} »…`}
              onOpen={() => setRequesting({ kind: 'exit' })}
            />
          )}
          {canDecide && (
            <p>
              <Button variant="primary" disabled={!!o.approval?.strict?.refusal} onClick={() => setDeciding(true)}>
                Décider le jalon…
              </Button>
              {!o.canApprove && (
                <span className="small muted">
                  {' '}
                  {missing.length > 0
                    ? 'Validation impossible tant que des points obligatoires ne sont pas décidés.'
                    : o.derogable
                      ? 'Validation impossible sans exception justifiée.'
                      : 'Validation impossible tant que les prérequis ne sont pas remplis.'}
                </span>
              )}
            </p>
          )}
        </section>
      )}
      <MilestonePlanning ctx={ctx} overview={o} reload={overview.reload} />
      {(o.roles ?? []).length > 0 && <ProjectRoles ctx={ctx} roles={o.roles!} />}
      <section className="card">
        <h2>Décisions de jalon</h2>
        <DecisionHistory decisions={o.decisions} label={(d) => decisionPlace(def, d)} follow={follow.summary} anchor={ctx.opening} />
      </section>
      {decidingPoint && phaseDef && (
        <DecisionDialog
          title={`Point « ${decidingPoint.label} »`}
          kinds={pointKinds(decidingPoint)}
          strict={decidingPoint.approval?.strict}
          why={pointWhy(decidingPoint, pointKinds(decidingPoint))}
          onClose={() => setDecidingPoint(null)}
          onSubmit={async (kind, comment, reserves, received) => {
            const view = await call('phases.decide', {
              projectId: ctx.project.id,
              rev: ctx.project.rev,
              phaseKey: phaseDef.key,
              pointKey: decidingPoint.key,
              kind,
              ...(comment ? { comment } : {}),
              ...(reserves ? { reserves } : {}),
              ...(received ? { received } : {}),
            });
            toast.success(`Décision enregistrée : ${DECISION_LABELS[kind]}`);
            follow.afterDecision(view.decisions, { phaseKey: phaseDef.key, pointKey: decidingPoint.key, kind });
          }}
        />
      )}
      {follow.dialog}
      {requestTarget && <DecisionRequestDialog ctx={ctx} target={requestTarget} views={o.expected?.documents} roles={o.roles} onClose={() => setRequesting(null)} />}
      {deciding && phaseDef && (
        <DecisionDialog
          title={`Jalon « ${o.milestoneLabel} »`}
          kinds={kinds}
          strict={o.approval?.strict}
          why={exitWhy(o, kinds)}
          onClose={() => setDeciding(false)}
          onSubmit={async (kind, comment, reserves, received) => {
            const view = await call('phases.decide', {
              projectId: ctx.project.id,
              rev: ctx.project.rev,
              phaseKey: phaseDef.key,
              kind,
              ...(comment ? { comment } : {}),
              ...(reserves ? { reserves } : {}),
              ...(received ? { received } : {}),
            });
            toast.success(`Décision enregistrée : ${DECISION_LABELS[kind]}`);
            follow.afterDecision(view.decisions, { phaseKey: phaseDef.key, pointKey: null, kind });
          }}
        />
      )}
    </div>
  );
}

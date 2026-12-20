/**
 * Réunion sélectionnée : en-tête et zones (UI-13, CH-74) — « avant » (préparation), « pendant » (notes),
 * « après » (compte rendu et suites). Les zones sont les intitulés de groupe des onglets (`TabGroups`,
 * tranche A) : aucune transition forcée — la zone active ne change que sur choix de la personne ; l'état,
 * la date, les participants et l'état de saisie (modifiable / lecture seule) restent visibles en en-tête.
 *
 * B2 de l'audit du 16/12 (UX-N02, D-370) : les trois temps viennent juste après l'en-tête et ses bandeaux d'état ; les panneaux des
 * modules (transcription, sondages, envois…) sont rangés dessous, dans un bloc repliable (`MeetingTools`). Intitulés courts des
 * zones : « Avant », « Pendant », « Après » (une seule ligne d'onglets).
 *
 * Audit du 18/12/2026, chantier D4 (GES-01, PAR-05, TRV-16, D-474) : onglet « Préparation » sans chiffre ; l'onglet de prise de notes
 * s'appelle « Pendant la réunion » (« Tenue » reste le nom de l'état) ; « Clore la réunion » et « Annuler la réunion » dans l'en-tête dès
 * le jour de la réunion ; aucun bouton bleu dans la réunion (celui de la page est « Planifier une réunion », D-434) ; le bloc des outils
 * est replié par défaut (le choix de la personne reste gardé sur le poste).
 */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import './meeting-tools.css';
import type { MeetingDetail, MeetingTypeConfig } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, FormField, Spinner, TabGroups } from '../../components/ui';
import { MeetingSends } from '../../components/send-by-mail/MeetingSends';
import { StateBadge } from '../projects/StateBadge';
import { meetingPanels } from '../registry';
import type { MeetingProposalSource, ProjectContext } from '../types';
import { concernsProject, meetingProposeOffered, useRunner } from './common';
import { ProposalDialog } from './ProposalDialog';
import type { PassageRange } from '../../../core/meetings/proposal-source';
import { MinutesPanel } from './MinutesPanel';
import { ClosurePrompt } from './MinutesProcessing';
import { requestPassage } from './SpokenText';
import { MeetingCloseGestures, meetingClosableToday } from './PastMeetingClose';
import { PreparationPanel } from './PreparationPanel';
import { BeforeStart } from './BeforeSession';
import { OPEN_MEETING_TOOLS_EVENT, rememberTools, toolsFolded } from './meeting-tools';
import { ReviewPanel } from './ReviewPanel';
import { SeriesLine } from './Recurrence';
import { projectWritable } from '../../../core/domain/project-writable';
import { SessionPanel } from './SessionPanel';

type Step = 'preparation' | 'session' | 'review' | 'minutes';

/**
 * Mandat D-288, tranche B-4 (L2bis-E1) : version présentée au moment de chaque proposition — pièce de la réunion (nom gardé
 * avec son empreinte, même si la pièce est retirée depuis) et diapositive. Lecture seule ; rien n'est affiché sans
 * proposition faite pendant une projection.
 */
export function PresentedProvenance({ detail }: { detail: MeetingDetail }) {
  const rows = detail.proposals.filter((mp) => mp.presented);
  if (rows.length === 0) return null;
  const agendaTitle = new Map(detail.agenda.map((p) => [p.id, p.title]));
  const stillAttached = new Set(detail.attachments.map((a) => a.id));
  return (
    <section className="meetings-block" aria-labelledby="meetings-presented-h" data-presented-provenance>
      <h3 id="meetings-presented-h">Version présentée</h3>
      <ul className="meetings-dossier">
        {rows.map(({ proposal, presented, agendaId }) => (
          <li key={proposal.id} data-presented-for={proposal.payload.title}>
            « {proposal.payload.title} »{agendaId && agendaTitle.has(agendaId) ? ` (point « ${agendaTitle.get(agendaId)} »)` : ''} : proposé pendant la projection de « {presented!.fileName} »
            {presented!.slide ? `, diapositive ${presented!.slide}` : ''}
            {stillAttached.has(presented!.attachmentId) ? '' : ' — pièce retirée depuis'}
            <span className="muted small"> — empreinte {presented!.sha256.slice(0, 12)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * R3 (chantier U, constat 12 de l'audit) : compte rendu publié mais réunion encore à venir ou en cours. Propose le
 * passage à un état « terminé » du workflow de la réunion par la transition ordinaire (`items.transition`, mêmes
 * conditions et même historique que depuis la fiche) ; un commentaire exigé, un refus ou plusieurs états « terminé »
 * renvoient à « Fiche et statut ». Rien n'est fait sans le clic de la personne.
 */
function MarkHeldSuggestion({ meeting: m, ctx }: { meeting: Item; ctx: ProjectContext }) {
  const workflow = findWorkflow(ctx.method.definition, m.typeKey);
  const options = useQuery(() => (workflow ? call('items.availableTransitions', { id: m.id }) : Promise.resolve([])), [m.id, m.rev]);
  const { run, error, busy } = useRunner();
  if (!workflow) return null;
  const toDone = (options.data ?? []).filter((o) => findState(workflow, o.to)?.category === 'done');
  if (toDone.length === 0) return null;
  const direct = toDone.length === 1 && toDone[0]!.allowed && !toDone[0]!.commentRequired ? toDone[0]! : null;
  const target = findState(workflow, toDone[0]!.to)?.label ?? toDone[0]!.label;
  return (
    <div className="banner meetings-banner-info" role="status" data-testid="mark-held">
      <strong>Le compte rendu est publié.</strong> La réunion est encore « {findState(workflow, m.state)?.label ?? m.state} ».{' '}
      {direct ? (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void run(() => call('items.transition', { id: m.id, rev: m.rev, to: direct.to }), `${m.ref} : ${target}`)}
        >
          Marquer la réunion comme tenue
        </Button>
      ) : (
        <>
          {toDone.length === 1 && !toDone[0]!.allowed && toDone[0]!.reasons.length > 0 && <span className="small">{toDone[0]!.reasons.join(' ')} </span>}
          <Button size="sm" onClick={() => ctx.openItem(m.id)}>
            Changer le statut dans « Fiche et statut »
          </Button>
        </>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}

export { MEETING_TOOLS_FOLDED_KEY } from './meeting-tools';

/**
 * B2 de l'audit du 16/12 (UX-N02, D-370) : panneaux des modules de la réunion (pré-câblage P3-3), sous les trois temps de la
 * réunion, dans un bloc repliable ; le choix de la personne est gardé sur le poste. Replié, son contenu reste monté : un
 * enregistrement en cours continue. Sans panneau : la prise de notes manuelle est dite, comme avant.
 * D4 de l'audit du 18/12 (GES-01, D-474) : replié par défaut, pour que la page de la réunion reste courte ; l'onglet « Pendant la
 * réunion » l'ouvre d'un clic (`openMeetingTools`).
 */
export function MeetingTools({ empty, children }: { empty: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(() => !toolsFolded());
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      ref.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    };
    window.addEventListener(OPEN_MEETING_TOOLS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MEETING_TOOLS_EVENT, onOpen);
  }, []);
  if (empty)
    return (
      <p className="meetings-no-audio small" role="note">
        Prise de notes manuelle : aucun enregistrement audio ni transcription n’est réalisé.
      </p>
    );
  return (
    <details
      ref={ref}
      className="meetings-tools"
      open={open}
      data-meeting-tools
      onToggle={(e) => {
        const next = e.currentTarget.open;
        if (next === open) return;
        setOpen(next);
        rememberTools(next);
      }}
    >
      <summary>Enregistrement, transcription, sondages et envois</summary>
      <section className="meetings-panels" aria-label="Panneaux de la réunion">
        {children}
      </section>
    </details>
  );
}

/**
 * Corps de l'écran de réunion, données déjà chargées : en-tête (état, date, participants, type, saisie)
 * puis les trois zones avant / pendant / après en onglets groupés. Exporté pour les essais statiques.
 */
export function MeetingContent({
  detail: d,
  ctx,
  types,
  reload,
}: {
  detail: MeetingDetail;
  ctx: ProjectContext;
  /** Types de réunion proposés (configuration du projet). */
  types: MeetingTypeConfig[];
  reload: () => void;
}) {
  const [step, setStep] = useState<Step>('preparation');
  const { run, error } = useRunner();
  const m = d.meeting;
  const meetingId = m.id;
  const pending = d.proposals.filter((p) => p.proposal.status === 'pending').length;
  const panels = meetingPanels();
  // Mandat D-288, atelier (S16) : geste « Proposer » offert aux panneaux (synthèse d'un sondage) ; rien sans le droit de proposer,
  // sur une réunion non modifiable ou sans type proposable (chaque panneau cache son geste si aucune de ses natures n'est offerte).
  const [proposing, setProposing] = useState<MeetingProposalSource | null>(null);
  const propose = meetingProposeOffered({ permission: 'yes', editable: d.editable.content, def: ctx.method.definition }) ? setProposing : undefined;
  // D4 (PAR-05) : réunion du jour ou passée, encore ouverte : « Clore la réunion » dans l'en-tête ; la suggestion après publication
  // du compte rendu (D-386) ne sert plus qu'aux réunions à venir ou sans date.
  const closable = d.editable.content && meetingClosableToday({ date: d.date, category: d.category }, toIsoDate(new Date()));
  const suggestHeld = !closable && d.minutesVersions.length > 0 && (d.category === 'todo' || d.category === 'active' || d.category === null) && d.editable.content;
  // Mandat D-288, r2-source (RD-3c) : « Lire le passage » d'une proposition ouvre le texte parlé au passage, onglet « Compte rendu ».
  const readPassage = (recordingId: string, range: PassageRange) => {
    requestPassage(meetingId, recordingId, range);
    setStep('minutes');
  };

  return (
    <article className="meetings-meeting" data-meeting-ref={m.ref}>
      <header className="meetings-meeting-header">
        <div>
          <h2>
            <span className="ref">{m.ref}</span> {m.title}
          </h2>
          <div className="project-meta">
            <span>{d.date ? formatDateFr(d.date) : 'Sans date'}</span>
            <StateBadge workflow={findWorkflow(ctx.method.definition, m.typeKey)} state={m.state} />
            <Badge title="Type de réunion : sections du compte rendu">{d.meetingType.label}</Badge>
            {/* UI-13 : participants et état de saisie lisibles sans ouvrir une zone. */}
            <Badge title="Participants inscrits à la réunion (zone « Avant », onglet « Préparation »)">
              {plural(d.participants.length, 'participant', 'participants', 'Aucun participant')}
            </Badge>
            {!d.editable.content && (
              <Badge tone="neutral" title="Contenu en lecture seule : réunion annulée, ou projet clôturé, archivé ou rendu depuis ce poste">
                Lecture seule
              </Badge>
            )}
            {d.minutesVersions.length > 0 && <Badge tone="success">Compte rendu publié v{d.minutesVersions.at(-1)!.version}</Badge>}
          </div>
          {/* R1 (D-478) : séance d'une réunion qui se répète — place dans la série, rythme, « Gérer la série… ». */}
          <SeriesLine detail={d} writable={projectWritable(ctx.project)} onChanged={reload} />
        </div>
        <div className="meetings-meeting-actions">
          {types.length > 1 && d.editable.content && (
            <FormField label="Type de réunion" htmlFor="meetings-type-select">
              <select
                id="meetings-type-select"
                value={d.meetingType.key}
                onChange={(e) => void run(() => call('meetings.setMeetingType', { meetingId, meetingType: e.target.value }), 'Type de réunion modifié')}
              >
                {types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>
          )}
          {closable && <MeetingCloseGestures item={m} ctx={ctx} />}
          <Button onClick={() => ctx.openItem(m.id)} title="Champs, statut (planifiée, tenue…) et historique de la réunion">
            Fiche et statut
          </Button>
        </div>
      </header>
      {proposing && (
        <ProposalDialog
          ctx={ctx}
          meetingId={meetingId}
          sourceLabel={proposing.label}
          excerpt={proposing.excerpt}
          origin={{ excerptLabel: proposing.excerptLabel, natures: proposing.natures }}
          onClose={() => setProposing(null)}
        />
      )}
      {suggestHeld && step !== 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
      {d.category === 'done' && (
        <div className="banner meetings-banner-info meetings-state" role="status" data-meeting-state="held">
          <strong>Réunion tenue.</strong> L’ordre du jour est figé. Vous pouvez encore compléter les participants, les notes, les pièces jointes
          et le compte rendu. Les propositions ne deviennent des éléments du projet que si vous les acceptez.
        </div>
      )}
      {/* Mandat D-288, r2-source (RD-3a, D-300) : réunion tenue et enregistrée, un clic propose la transcription et le brouillon ;
          l'avancement se suit dans « Compte rendu ». Rien n'est lancé sans ce clic. */}
      {d.category === 'done' && step !== 'minutes' && <ClosurePrompt detail={d} onFollow={() => setStep('minutes')} />}
      {d.category === 'cancelled' && (
        <div className="banner banner-warning meetings-state" role="status" data-meeting-state="cancelled">
          <strong>Réunion annulée.</strong> Son contenu est en lecture seule. Les propositions déjà faites peuvent encore être acceptées ou
          rejetées ; les versions publiées du compte rendu restent consultables. Pour la reprendre, changez son statut depuis « Fiche et statut ».
        </div>
      )}
      <ErrorBanner error={error} />
      {/* UI-13 : trois zones nommées autour des onglets existants — préparation (avant), notes (pendant),
          propositions et compte rendu (après : validation humaine des suites et publication). Les clés et
          libellés d'onglets sont inchangés ; le changement de zone reste un choix de la personne. */}
      <TabGroups<Step>
        label="Zones de la réunion — avant : préparation ; pendant : notes ; après : compte rendu et suites"
        active={step}
        onChange={setStep}
        groups={[
          // D4 (GES-01) : sans chiffre — le nombre de points se lit dans l'ordre du jour.
          { key: 'avant', label: 'Avant', tabs: [{ key: 'preparation', label: 'Préparation' }] },
          // D4 (PAR-05) : « Tenue » reste le nom de l'état de la réunion, pas celui d'un onglet.
          { key: 'pendant', label: 'Pendant', tabs: [{ key: 'session', label: 'Pendant la réunion' }] },
          {
            key: 'apres',
            label: 'Après',
            tabs: [
              { key: 'review', label: `À valider${pending ? ` (${pending} en attente)` : ''}` },
              { key: 'minutes', label: 'Compte rendu' },
            ],
          },
        ]}
      >
        {step === 'preparation' && <PreparationPanel detail={d} ctx={ctx} />}
        {step === 'session' && (
          <>
            <BeforeStart detail={d} ctx={ctx} hasTools={panels.length > 0} />
            <SessionPanel detail={d} ctx={ctx} onRefresh={reload} />
          </>
        )}
        {step === 'review' && (
          <>
            <ReviewPanel detail={d} ctx={ctx} onReadPassage={readPassage} />
            <PresentedProvenance detail={d} />
          </>
        )}
        {step === 'minutes' && <MinutesPanel detail={d} />}
        {/* Sous le compte rendu, là où l'on vient de publier (R3). */}
        {suggestHeld && step === 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
      </TabGroups>
      {/* B2 de l'audit du 16/12 (UX-N02, D-370) : les outils des modules (enregistrement et transcription, propositions des
          services, Outlook et messagerie, sondages) viennent après les trois temps de la réunion, dans un bloc repliable dont
          l'état est gardé sur le poste ; la liste des envois de la réunion (L2bis-E7) les suit. */}
      <MeetingTools empty={panels.length === 0}>
        {panels.map((p) => (
          <Fragment key={p.key}>{p.render({ project: ctx, meetingId, category: d.category, editable: d.editable.content, ...(propose ? { propose } : {}) })}</Fragment>
        ))}
      </MeetingTools>
      <MeetingSends projectId={ctx.project.id} meetingId={meetingId} />
    </article>
  );
}

export function MeetingView({ meetingId, ctx }: { meetingId: string; ctx: ProjectContext }) {
  const detail = useQuery(() => call('meetings.get', { meetingId }), [meetingId], concernsProject(ctx.project.id));
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id]);

  if (detail.error) return <ErrorBanner error={detail.error} />;
  const d = detail.data;
  if (!d) return <Spinner />;
  const types = config.data?.config.meetingTypes ?? [d.meetingType];
  return <MeetingContent detail={d} ctx={ctx} types={types} reload={detail.reload} />;
}

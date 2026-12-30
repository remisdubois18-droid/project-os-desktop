/**
 * Réunion sélectionnée : en-tête et zones (UI-13, CH-74) — « avant » (préparation), « pendant » (notes),
 * « après » (compte rendu et suites). Les zones sont les intitulés de groupe des onglets (`TabGroups`,
 * tranche A) : aucune transition forcée — la zone active ne change que sur choix de la personne ; l'état,
 * la date, les participants et l'état de saisie (modifiable / lecture seule) restent visibles en en-tête.
 *
 * B2 de l'audit du 16/12 (UX-N02, D-370) : les trois temps viennent juste après l'en-tête et ses bandeaux d'état ; les panneaux des
 * modules (transcription, sondages, envois…) sont rangés dessous, dans un bloc repliable (`MeetingTools`). Intitulés courts des
 * zones : « Avant », « Pendant », « Après » (une seule ligne d'onglets).
 */
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import './meeting-tools.css';
import './meeting-panels-frise.css';
import type { MeetingDetail, MeetingTypeConfig } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findType, findWorkflow } from '../../../core/domain/method-model';
import { isDirectTransition } from '../../../core/domain/workflow';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { plural } from '../../components/text';
import { typingRecord } from '../../components/typing-record';
import { Badge, Button, ErrorBanner, FormField, Spinner, TabGroups } from '../../components/ui';
import { MeetingSends } from '../../components/send-by-mail/MeetingSends';
import { StateBadge } from '../projects/StateBadge';
import { meetingPanels, openedBy } from '../registry';
import type { MeetingProposalSource, ProjectContext } from '../types';
import { concernsProject, leaveStep, meetingProposeOffered } from './common';
import { ProposalDialog } from './ProposalDialog';
import type { PassageRange } from '../../../core/meetings/proposal-source';
import { notedParticipants } from '../../../core/meetings/noted-participants';
import { MinutesPanel } from './MinutesPanel';
import { ClosurePrompt } from './MinutesProcessing';
import { passageRequestOf, requestPassage } from '../../shell/menu/meeting-request';
import { PreparationPanel } from './PreparationPanel';
import { pendingCount, ReviewPanel, useAssistantProposals } from './ReviewPanel';
import { SessionPanel } from './SessionPanel';
import { useRunner } from '../../components/use-runner';
import { DropZone } from '../../components/drop/DropZone';
import { publishCardCreated } from '../projects/views/rules-events';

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
  const direct = toDone.length === 1 && isDirectTransition(toDone[0]!) ? toDone[0]! : null;
  const target = findState(workflow, toDone[0]!.to)?.label ?? toDone[0]!.label;
  return (
    <div className="banner meetings-banner-info" role="status" data-testid="mark-held">
      <strong>Le compte rendu est publié.</strong> La réunion est encore « {findState(workflow, m.state)?.label ?? m.state} ».{' '}
      {direct ? (
        <Button
          size="sm"
          variant="primary"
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

/**
 * Clé de la préférence du poste : « 1 » quand la personne a replié les outils de la réunion, « 0 » quand elle les a dépliés
 * (B2, UX-N02). Absente : repli par défaut selon l'onglet (audit du 21/12/2026, NOV-06).
 */
export const MEETING_TOOLS_FOLDED_KEY = 'project-os.reunion.outils-replies';

/** Choix gardé sur le poste : `true` replié, `false` déplié, `null` aucun choix (défaut selon l'onglet). */
function toolsChoice(): boolean | null {
  try {
    const v = window.localStorage.getItem(MEETING_TOOLS_FOLDED_KEY);
    return v === '1' ? true : v === '0' ? false : null;
  } catch {
    return null;
  }
}

/**
 * B2 de l'audit du 16/12 (UX-N02, D-370) : panneaux des modules de la réunion (pré-câblage P3-3), sous les trois temps de la
 * réunion, dans un bloc repliable ; le choix de la personne est gardé sur le poste. Replié, son contenu reste monté : un
 * enregistrement en cours continue. Sans panneau : la prise de notes manuelle est dite, comme avant.
 * Audit du 21/12/2026 (NOV-06, choix du propriétaire du 21/12) : sans choix gardé, le bloc est **replié**, sauf dans l'onglet
 * « Tenue » (`inSession`), où l'on démarre l'enregistrement.
 */
export function MeetingTools({ empty, inSession = false, children }: { empty: boolean; inSession?: boolean; children: ReactNode }) {
  const [choice, setChoice] = useState<boolean | null>(toolsChoice);
  // Relecture du 21/12 : ouvert une fois en Tenue, le bloc le reste pour cette réunion (un enregistrement lancé garde ses boutons
  // Arrêter et Pause en vue quand on passe au compte rendu).
  const [seenInSession, setSeenInSession] = useState(inSession);
  if (inSession && !seenInSession) setSeenInSession(true);
  const open = choice === null ? inSession || seenInSession : !choice;
  if (empty)
    return (
      <p className="meetings-no-audio small" role="note">
        Prise de notes manuelle : aucun enregistrement audio ni transcription n’est réalisé.
      </p>
    );
  return (
    <details
      className="meetings-tools"
      open={open}
      onToggle={(e) => {
        const next = e.currentTarget.open;
        if (next === open) return;
        setChoice(!next);
        try {
          window.localStorage.setItem(MEETING_TOOLS_FOLDED_KEY, next ? '0' : '1');
        } catch {
          // Préférence d'affichage seulement.
        }
      }}
    >
      <summary>Enregistrement, transcription, sondages et envois</summary>
      <section className="meetings-panels" aria-label="Panneaux de la réunion">
        {children}
      </section>
    </details>
  );
}

/** Vrai tant que la personne tape dans la réunion. Ses notes privées ne quittent pas l'ordinateur : elles ne comptent pas. */
function useTyping(): [boolean, (e: FormEvent) => void] {
  const [typing, setTyping] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    typing,
    (e) => {
      if ((e.target as HTMLElement).closest('[data-private-notes]')) return;
      setTyping(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setTyping(false), 2_000);
    },
  ];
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
  onOpenMeeting,
}: {
  detail: MeetingDetail;
  ctx: ProjectContext;
  /** Types de réunion proposés (configuration du projet). */
  types: MeetingTypeConfig[];
  reload: () => void;
  /** Ouvre une autre réunion de la série (D-566) ; absent : les dates sont seulement lues. */
  onOpenMeeting?: ((meetingId: string) => void) | undefined;
}) {
  const [step, setStep] = useState<Step>(() => (passageRequestOf(d.meeting.id) ? 'minutes' : 'preparation'));
  const { run, error } = useRunner();
  const m = d.meeting;
  const meetingId = m.id;
  const assistant = useAssistantProposals(meetingId, ctx.project.id);
  const pending = pendingCount(d.proposals.map((p) => p.proposal)) + pendingCount(assistant);
  const allPanels = meetingPanels();
  const panels = allPanels.filter((p) => !p.top);
  const shown = (list: typeof panels) =>
    list.map((p) => <Fragment key={p.key}>{p.render({ project: ctx, meetingId, category: d.category, editable: d.editable.content, ...(propose ? { propose } : {}) })}</Fragment>);
  const [typing, noteTyping] = useTyping();
  // Geste « Proposer » offert aux panneaux (synthèse d'un sondage) : rien sur une réunion non modifiable ou sans type proposable.
  const [proposing, setProposing] = useState<MeetingProposalSource | null>(null);
  const propose = meetingProposeOffered({ editable: d.editable.content, def: ctx.method.definition }) ? setProposing : undefined;
  const suggestHeld = d.minutesVersions.length > 0 && (d.category === 'todo' || d.category === 'active' || d.category === null) && d.editable.content;
  // Mandat D-288, r2-source (RD-3c) : « Lire le passage » d'une proposition ouvre le texte parlé au passage, onglet « Compte rendu ».
  const readPassage = (recordingId: string, range: PassageRange) => {
    requestPassage(meetingId, recordingId, range);
    setStep('minutes');
  };
  const goTo = (next: Step) => {
    if (next !== step) leaveStep(() => setStep(next));
  };

  return (
    // D-930 : fichiers et courriels déposés sur la réunion, joints ici ou repris en tâche.
    <DropZone
      target={
        d.editable.content
          ? {
              projectId: ctx.project.id,
              def: ctx.method.definition,
              project: ctx.project,
              items: ctx.items,
              cue: 'pour joindre à la réunion ou créer une tâche',
              here: { kind: 'meeting', meetingId },
              source: { id: meetingId, typeKey: m.typeKey, ref: m.ref, link: 'produced_by' },
              onOpenItem: ctx.openItem,
              onTaskCreated: (id) => publishCardCreated(ctx.project.id, id),
            }
          : null
      }
    >
    <article className="meetings-meeting" data-meeting-ref={m.ref} {...typingRecord('meeting', meetingId)} onInput={noteTyping}>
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
              {plural(d.participants.length, 'participant', 'participants', notedParticipants(findType(ctx.method.definition, m.typeKey), m.fields, d.participants) ? 'Participants notés dans la fiche' : 'Aucun participant')}
            </Badge>
            {!d.editable.content && (
              <Badge tone="neutral" title="Contenu en lecture seule : réunion annulée, projet clôturé, archivé ou rendu depuis ce poste, ou « Réunions » en Lecture">
                Lecture seule
              </Badge>
            )}
            {d.minutesVersions.length > 0 && <Badge tone="success">Compte rendu publié v{d.minutesVersions.at(-1)!.version}</Badge>}
          </div>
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
      {shown(allPanels.filter((p) => p.top))}
      {suggestHeld && step !== 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
      {d.category === 'done' && (
        <div className="banner meetings-banner-info meetings-state" role="status" data-meeting-state="held">
          <strong>Réunion tenue.</strong> L’ordre du jour est figé. Participants, notes, pièces jointes, propositions et compte rendu restent
          modifiables ; les propositions attendent toujours une validation explicite.
        </div>
      )}
      {/* Mandat D-288, r2-source (RD-3a, D-300) : réunion tenue et enregistrée, un clic propose la transcription et le brouillon ;
          l'avancement se suit dans « Compte rendu ». Rien n'est lancé sans ce clic. */}
      {d.category === 'done' && step !== 'minutes' && <ClosurePrompt detail={d} onFollow={() => goTo('minutes')} />}
      {d.category === 'cancelled' && (
        <div className="banner banner-warning meetings-state" role="status" data-meeting-state="cancelled">
          <strong>Réunion annulée.</strong> Son contenu est en lecture seule. Les propositions déjà faites peuvent encore être acceptées ou
          rejetées ; les versions publiées du compte rendu restent consultables. Pour la reprendre, changez son statut depuis « Fiche et statut ».
        </div>
      )}
      <ErrorBanner error={error} />
      {/* D-1205 : à plusieurs dans la même réunion, chacun voit qui d'autre y écrit. */}
      {openedBy({ projectId: ctx.project.id, itemId: meetingId, dirty: typing, what: 'réunion' })}
      {/* UI-13 : trois zones nommées autour des onglets existants — préparation (avant), notes (pendant),
          propositions et compte rendu (après : validation humaine des suites et publication). Les clés et
          libellés d'onglets sont inchangés ; le changement de zone reste un choix de la personne. */}
      <TabGroups<Step>
        label="Zones de la réunion — avant : préparation ; pendant : notes ; après : compte rendu et suites"
        active={step}
        onChange={goTo}
        groups={[
          { key: 'avant', label: 'Avant', tabs: [{ key: 'preparation', label: `Préparation (${d.agenda.length})` }] },
          { key: 'pendant', label: 'Pendant', tabs: [{ key: 'session', label: 'Tenue' }] },
          {
            key: 'apres',
            label: 'Après',
            tabs: [
              { key: 'review', label: `Propositions${pending ? ` (${pending} en attente)` : ''}` },
              { key: 'minutes', label: 'Compte rendu' },
            ],
          },
        ]}
      >
        {step === 'preparation' && <PreparationPanel detail={d} ctx={ctx} onOpenMeeting={onOpenMeeting} />}
        {step === 'session' && <SessionPanel detail={d} ctx={ctx} onRefresh={reload} />}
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
      <MeetingTools empty={panels.length === 0} inSession={step === 'session'}>
        {shown(panels)}
      </MeetingTools>
      <MeetingSends projectId={ctx.project.id} meetingId={meetingId} />
    </article>
    </DropZone>
  );
}

export function MeetingView({ meetingId, ctx, onOpenMeeting }: { meetingId: string; ctx: ProjectContext; onOpenMeeting?: ((meetingId: string) => void) | undefined }) {
  const detail = useQuery(() => call('meetings.get', { meetingId }), [meetingId], concernsProject(ctx.project.id));
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id], exceptProjectContent);

  if (detail.error) return <ErrorBanner error={detail.error} />;
  const d = detail.data;
  if (!d) return <Spinner />;
  const types = config.data?.config.meetingTypes ?? [d.meetingType];
  return <MeetingContent detail={d} ctx={ctx} types={types} reload={detail.reload} onOpenMeeting={onOpenMeeting} />;
}

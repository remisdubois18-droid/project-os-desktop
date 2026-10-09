/** Réunion sélectionnée : en-tête et étapes (préparation, tenue, propositions, compte rendu). */
import { Fragment, useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { findState, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Spinner, Tabs } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import { meetingPanels } from '../registry';
import type { ProjectContext } from '../types';
import { concernsProject, useRunner } from './common';
import { MinutesPanel } from './MinutesPanel';
import { PreparationPanel } from './PreparationPanel';
import { ReviewPanel } from './ReviewPanel';
import { SessionPanel } from './SessionPanel';

type Step = 'preparation' | 'session' | 'review' | 'minutes';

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

export function MeetingView({ meetingId, ctx }: { meetingId: string; ctx: ProjectContext }) {
  const detail = useQuery(() => call('meetings.get', { meetingId }), [meetingId], concernsProject(ctx.project.id));
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id]);
  const [step, setStep] = useState<Step>('preparation');
  const { run, error } = useRunner();

  if (detail.error) return <ErrorBanner error={detail.error} />;
  const d = detail.data;
  if (!d) return <Spinner />;
  const m = d.meeting;
  const pending = d.proposals.filter((p) => p.proposal.status === 'pending').length;
  const types = config.data?.config.meetingTypes ?? [d.meetingType];
  const panels = meetingPanels();
  const suggestHeld = d.minutesVersions.length > 0 && (d.category === 'todo' || d.category === 'active' || d.category === null) && d.editable.content;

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
      {panels.length === 0 ? (
        <p className="meetings-no-audio small" role="note">
          Prise de notes manuelle : aucun enregistrement audio ni transcription n’est réalisé.
        </p>
      ) : (
        // Panneaux des modules (pré-câblage P3-3 : enregistrement, chantier M), sous l'en-tête de la réunion.
        <section className="meetings-panels" aria-label="Panneaux de la réunion">
          {panels.map((p) => (
            <Fragment key={p.key}>{p.render({ project: ctx, meetingId, category: d.category, editable: d.editable.content })}</Fragment>
          ))}
        </section>
      )}
      {suggestHeld && step !== 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
      {d.category === 'done' && (
        <div className="banner meetings-banner-info meetings-state" role="status" data-meeting-state="held">
          <strong>Réunion tenue.</strong> L’ordre du jour est figé. Participants, notes, pièces jointes, propositions et compte rendu restent
          modifiables ; les propositions attendent toujours une validation explicite.
        </div>
      )}
      {d.category === 'cancelled' && (
        <div className="banner banner-warning meetings-state" role="status" data-meeting-state="cancelled">
          <strong>Réunion annulée.</strong> Son contenu est en lecture seule. Les propositions déjà faites peuvent encore être acceptées ou
          rejetées ; les versions publiées du compte rendu restent consultables. Pour la reprendre, changez son statut depuis « Fiche et statut ».
        </div>
      )}
      <ErrorBanner error={error} />
      <Tabs<Step>
        label="Étapes de la réunion"
        active={step}
        onChange={setStep}
        tabs={[
          { key: 'preparation', label: `Préparation (${d.agenda.length})` },
          { key: 'session', label: 'Tenue' },
          { key: 'review', label: `Propositions${pending ? ` (${pending} en attente)` : ''}` },
          { key: 'minutes', label: 'Compte rendu' },
        ]}
      />
      <div role="tabpanel">
        {step === 'preparation' && <PreparationPanel detail={d} ctx={ctx} />}
        {step === 'session' && <SessionPanel detail={d} ctx={ctx} onRefresh={detail.reload} />}
        {step === 'review' && <ReviewPanel detail={d} ctx={ctx} />}
        {step === 'minutes' && <MinutesPanel detail={d} />}
        {/* Sous le compte rendu, là où l'on vient de publier (R3). */}
        {suggestHeld && step === 'minutes' && <MarkHeldSuggestion meeting={m} ctx={ctx} />}
      </div>
    </article>
  );
}

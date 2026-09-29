/** Réunion sélectionnée : en-tête et étapes (préparation, tenue, propositions, compte rendu). */
import { Fragment, useState } from 'react';
import { formatDateFr } from '../../../core/domain/dates';
import { findWorkflow } from '../../../core/domain/method-model';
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
        {step === 'session' && <SessionPanel detail={d} ctx={ctx} />}
        {step === 'review' && <ReviewPanel detail={d} ctx={ctx} />}
        {step === 'minutes' && <MinutesPanel detail={d} />}
      </div>
    </article>
  );
}

/** Onglet « Réunions » d'un projet : réunions à venir et passées, planification, réunion sélectionnée. */
import { useState, type FormEvent } from 'react';
import type { MeetingSummary } from '../../../core/contracts/api/meetings';
import { toIsoDate, formatDateFr } from '../../../core/domain/dates';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { concernsProject, useRunner } from './common';
import { MeetingView } from './MeetingView';
import { takeRequestedMeeting } from '../../shell/menu/meeting-request';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';

function ScheduleDialog({ ctx, onClose, onScheduled }: { ctx: ProjectContext; onClose: () => void; onScheduled: (id: string) => void }) {
  const def = ctx.method.definition;
  const objectTypes = typesWithTrait(def, 'meeting');
  const config = useQuery(() => call('meetings.config', { projectId: ctx.project.id }), [ctx.project.id]);
  const [typeKey, setTypeKey] = useState(objectTypes[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [meetingType, setMeetingType] = useState('');
  const { run, error, busy } = useRunner();
  const objectType = objectTypes.find((t) => t.key === typeKey);
  const types = config.data?.config.meetingTypes ?? [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(
      () =>
        call('meetings.schedule', {
          projectId: ctx.project.id,
          typeKey,
          title,
          ...(objectType?.roles?.date && date ? { date } : {}),
          ...(meetingType ? { meetingType } : {}),
        }),
      (d) => `Réunion planifiée : ${d.meeting.ref}`,
    );
    if (r) onScheduled(r.meeting.id);
  };

  return (
    <Modal
      title="Planifier une réunion"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-schedule" disabled={busy || !title.trim()}>
            Planifier
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {config.data && config.data.issues.length > 0 && (
        <div className="banner banner-warning" role="status">
          La configuration des réunions de la méthode est invalide : la configuration par défaut est utilisée.
        </div>
      )}
      <form id="meetings-schedule" onSubmit={submit}>
        {objectTypes.length > 1 && (
          <FormField label="Type d’élément" htmlFor="meetings-object-type">
            <select id="meetings-object-type" value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
              {objectTypes.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </FormField>
        )}
        <FormField label={objectType?.titleLabel ?? 'Titre'} htmlFor="meetings-title" required>
          <input id="meetings-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
        </FormField>
        {objectType?.roles?.date && (
          <FormField label="Date de la réunion" htmlFor="meetings-date" required={!!objectType.fields.find((f) => f.key === objectType.roles?.date)?.required}>
            <input id="meetings-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </FormField>
        )}
        <FormField label="Type de réunion" htmlFor="meetings-meeting-type" hint="Détermine les sections du compte rendu.">
          <select id="meetings-meeting-type" value={meetingType} onChange={(e) => setMeetingType(e.target.value)}>
            {types.map((t, i) => (
              <option key={t.key} value={i === 0 ? '' : t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      </form>
    </Modal>
  );
}

function MeetingRow({ m, ctx, selected, onSelect }: { m: MeetingSummary; ctx: ProjectContext; selected: boolean; onSelect: () => void }) {
  return (
    <li>
      <button type="button" className={`meetings-row ${selected ? 'selected' : ''}`} aria-current={selected ? 'true' : undefined} onClick={onSelect} data-item-ref={m.item.ref}>
        <span className="meetings-row-title">
          <span className="ref">{m.item.ref}</span> {m.item.title}
        </span>
        <span className="meetings-row-meta small">
          {m.date ? formatDateFr(m.date) : 'Sans date'} · {m.meetingTypeLabel}
          {m.pendingProposals > 0 && ` · ${plural(m.pendingProposals, 'proposition en attente', 'propositions en attente')}`}
          {m.minutesVersion !== null && ` · compte rendu v${m.minutesVersion}`}
        </span>
        <StateBadge workflow={findWorkflow(ctx.method.definition, m.item.typeKey)} state={m.item.state} />
      </button>
    </li>
  );
}

export function MeetingsTab({ ctx }: { ctx: ProjectContext }) {
  const list = useQuery(() => call('meetings.list', { projectId: ctx.project.id }), [ctx.project.id], concernsProject(ctx.project.id));
  // Réunion demandée par la rubrique « Réunions » (lot U5), une seule fois.
  const [selected, setSelected] = useState<string | null>(() => takeRequestedMeeting(ctx.project.id));
  const [scheduling, setScheduling] = useState(false);
  const today = toIsoDate(new Date());
  const meetings = list.data ?? [];
  const upcoming = meetings.filter((m) => !m.date || m.date >= today);
  const past = meetings.filter((m) => m.date && m.date < today).reverse();
  const current = meetings.find((m) => m.item.id === selected) ? selected : null;
  const writable = projectWritable(ctx.project);

  return (
    <div className="meetings">
      <div className="meetings-layout">
        <nav className="meetings-list" aria-label="Réunions du projet">
          {writable && (
            <Button variant="primary" onClick={() => setScheduling(true)} className="meetings-schedule-btn">
              Planifier une réunion
            </Button>
          )}
          <ErrorBanner error={list.error} />
          {list.loading && !list.data && <Spinner />}
          <h3>À venir</h3>
          {upcoming.length === 0 ? (
            <p className="muted small">Aucune réunion à venir.</p>
          ) : (
            <ul className="meetings-rows">
              {upcoming.map((m) => (
                <MeetingRow key={m.item.id} m={m} ctx={ctx} selected={m.item.id === current} onSelect={() => setSelected(m.item.id)} />
              ))}
            </ul>
          )}
          <h3>Passées</h3>
          {past.length === 0 ? (
            <p className="muted small">Aucune réunion passée.</p>
          ) : (
            <ul className="meetings-rows">
              {past.map((m) => (
                <MeetingRow key={m.item.id} m={m} ctx={ctx} selected={m.item.id === current} onSelect={() => setSelected(m.item.id)} />
              ))}
            </ul>
          )}
        </nav>
        <section className="meetings-detail" aria-label="Réunion sélectionnée">
          {current ? (
            <MeetingView key={current} meetingId={current} ctx={ctx} />
          ) : (
            <EmptyState title={meetings.length ? 'Sélectionnez une réunion' : 'Aucune réunion pour l’instant'}>
              Planifiez une réunion pour préparer son ordre du jour à partir des actions et décisions du projet, prendre des notes et
              rédiger le compte rendu.
            </EmptyState>
          )}
        </section>
      </div>
      {scheduling && (
        <ScheduleDialog
          ctx={ctx}
          onClose={() => setScheduling(false)}
          onScheduled={(id) => {
            setScheduling(false);
            setSelected(id);
          }}
        />
      )}
    </div>
  );
}

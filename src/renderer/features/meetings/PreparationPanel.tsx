/** Préparation (UC-29) : ordre du jour ordonné et dossier proposé à partir des données du projet. */
import { useState, type FormEvent } from 'react';
import type { MeetingDetail, PreparationEntry } from '../../../core/contracts/api/meetings';
import { formatDateFr } from '../../../core/domain/dates';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { concernsProject, useRunner } from './common';
import { Participants } from './Participants';

function AgendaTitle({ id, title, editable }: { id: string; title: string; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const { run, error } = useRunner();
  if (!editing) {
    return (
      <span className="meetings-agenda-title">
        {title}
        {editable && (
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Renommer le point « ${title} »`}>
            Renommer
          </Button>
        )}
      </span>
    );
  }
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('meetings.updateAgendaPoint', { id, title: value }))) setEditing(false);
  };
  return (
    <form className="input-row" onSubmit={save}>
      <label className="sr-only" htmlFor={`meetings-rename-${id}`}>
        Intitulé du point
      </label>
      <input id={`meetings-rename-${id}`} value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} />
      <Button size="sm" variant="primary" type="submit" disabled={!value.trim()}>
        Enregistrer
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
        Annuler
      </Button>
      <ErrorBanner error={error} />
    </form>
  );
}

export function PreparationPanel({ detail, ctx }: { detail: MeetingDetail; ctx: ProjectContext }) {
  const meetingId = detail.meeting.id;
  const prep = useQuery(() => call('meetings.preparation', { meetingId }), [meetingId], concernsProject(ctx.project.id));
  const [title, setTitle] = useState('');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.agenda;
  const byId = new Map(ctx.items.map((i) => [i.id, i]));

  const addFree = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('meetings.addAgendaPoint', { meetingId, title }), 'Point ajouté à l’ordre du jour')) setTitle('');
  };
  const addEntry = (entry: PreparationEntry) =>
    run(
      () =>
        entry.itemId
          ? call('meetings.addAgendaPoint', { meetingId, itemId: entry.itemId })
          : call('meetings.addAgendaPoint', { meetingId, title: `Examiner la proposition : ${entry.title}` }),
      'Point ajouté à l’ordre du jour',
    );

  return (
    <div className="meetings-prep">
      {/* Inviter avant la réunion (CH-53) : même section « Participants » qu'en tenue — la copie du membre
          invité est remise par le point à la prochaine synchronisation. */}
      <Participants detail={detail} />
      <section className="meetings-block" aria-labelledby="meetings-agenda-h">
        <h3 id="meetings-agenda-h">Ordre du jour</h3>
        <ErrorBanner error={error} />
        {detail.agenda.length === 0 ? (
          <p className="muted">Aucun point pour l’instant. Ajoutez des points libres ou reprenez des éléments du dossier ci-dessous.</p>
        ) : (
          <ol className="meetings-agenda">
            {detail.agenda.map((p, i) => {
              const linked = p.itemId ? byId.get(p.itemId) : undefined;
              return (
                <li key={p.id} data-agenda-title={p.title}>
                  <AgendaTitle id={p.id} title={p.title} editable={editable} />
                  {linked && (
                    <Button size="sm" variant="ghost" onClick={() => ctx.openItem(linked.id)} aria-label={`Ouvrir ${linked.ref}`}>
                      Ouvrir {linked.ref}
                    </Button>
                  )}
                  {p.uncertain && <Badge tone="warning">Point incertain</Badge>}
                  {editable && (
                    <span className="meetings-agenda-tools">
                      <Button size="sm" disabled={busy || i === 0} onClick={() => void run(() => call('meetings.moveAgendaPoint', { id: p.id, direction: 'up' }))} aria-label={`Monter le point « ${p.title} »`}>
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        disabled={busy || i === detail.agenda.length - 1}
                        onClick={() => void run(() => call('meetings.moveAgendaPoint', { id: p.id, direction: 'down' }))}
                        aria-label={`Descendre le point « ${p.title} »`}
                      >
                        ↓
                      </Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => void run(() => call('meetings.removeAgendaPoint', { id: p.id }), 'Point retiré')} aria-label={`Retirer le point « ${p.title} »`}>
                        Retirer
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {editable && (
          <form className="input-row meetings-add-point" onSubmit={addFree}>
            <label htmlFor="meetings-new-point">Nouveau point</label>
            <input id="meetings-new-point" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} placeholder="Intitulé du point" />
            <Button type="submit" disabled={busy || !title.trim()}>
              Ajouter le point
            </Button>
          </form>
        )}
      </section>

      <section className="meetings-block" aria-labelledby="meetings-dossier-h">
        <h3 id="meetings-dossier-h">Dossier de préparation</h3>
        {prep.error && <ErrorBanner error={prep.error} />}
        {!prep.data ? (
          <Spinner />
        ) : (
          <>
            <p className="muted small">
              Calculé à partir des données du projet au {formatDateFr(prep.data.referenceDate)}
              {prep.data.previousMeeting ? ` ; réunion précédente : ${prep.data.previousMeeting.ref} « ${prep.data.previousMeeting.title} »` : ''}.
            </p>
            {prep.data.sections.map((s) => (
              <div key={s.key} className="meetings-dossier-section" data-section={s.key}>
                <h4>
                  {s.title} <span className="muted small">({s.entries.length})</span>
                </h4>
                {s.entries.length === 0 ? (
                  <p className="muted small">Aucun élément.</p>
                ) : (
                  <ul className="meetings-dossier">
                    {s.entries.map((e) => (
                      <li key={e.itemId ?? e.proposalId} data-item-ref={e.ref ?? undefined}>
                        <span>
                          {e.ref && e.itemId ? (
                            <button type="button" className="link-button" onClick={() => ctx.openItem(e.itemId!)}>
                              <span className="ref">{e.ref}</span> {e.title}
                            </button>
                          ) : (
                            e.title
                          )}
                          <span className="muted small"> — {e.detail}</span>
                        </span>
                        {e.inAgenda ? (
                          <Badge tone="info">À l’ordre du jour</Badge>
                        ) : (
                          editable && (
                            <Button size="sm" disabled={busy} onClick={() => void addEntry(e)} aria-label={`Ajouter ${e.ref ?? e.title} à l’ordre du jour`}>
                              Ajouter à l’ordre du jour
                            </Button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  );
}

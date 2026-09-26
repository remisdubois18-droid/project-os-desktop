/**
 * Compte rendu (UC-32) : brouillon généré par sections selon le type de réunion, corrigeable,
 * publié en version figée ; une correction publiée crée une nouvelle version motivée.
 */
import { useState } from 'react';
import type { MeetingDetail, MinutesDraft } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { useRunner } from './common';

function DraftEditor({ detail, draft }: { detail: MeetingDetail; draft: MinutesDraft }) {
  const meetingId = detail.meeting.id;
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [reason, setReason] = useState('');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  const body = (key: string) => bodies[key] ?? draft.sections.find((s) => s.key === key)?.body ?? '';
  const changed = draft.sections.filter((s) => bodies[s.key] !== undefined && bodies[s.key] !== s.body);
  const nextVersion = (detail.minutesVersions.at(-1)?.version ?? 0) + 1;
  const isCorrection = nextVersion > 1;

  const save = async () => {
    const r = await run(() => call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: changed.map((s) => ({ key: s.key, body: bodies[s.key]! })) }), 'Corrections enregistrées');
    if (r) setBodies({});
    return r;
  };
  const regenerate = async () => {
    if (await run(() => call('meetings.generateMinutes', { meetingId }), 'Brouillon régénéré à partir de la réunion')) {
      setBodies({});
      setConfirmRegen(false);
    }
  };
  const publish = async () => {
    if (changed.length > 0 && !(await save())) return;
    const r = await run(() => call('meetings.publishMinutes', { meetingId, ...(reason.trim() ? { reason } : {}) }), (v) => `Compte rendu publié : version ${v.version}`);
    if (r) setReason('');
  };

  return (
    <section className="meetings-block" aria-labelledby="meetings-draft-h">
      <h3 id="meetings-draft-h">Brouillon</h3>
      <p className="small muted">
        Généré le {formatDateTime(draft.generatedAt)} ; dernière modification par {draft.updatedBy} le {formatDateTime(draft.updatedAt)}. Le brouillon reste
        corrigeable jusqu’à sa publication.
      </p>
      <ErrorBanner error={error} />
      <div className="meetings-minutes-sections">
        {draft.sections.map((s) => (
          <FormField key={s.key} label={s.title} htmlFor={`meetings-min-${s.key}`}>
            <textarea
              id={`meetings-min-${s.key}`}
              data-section-kind={s.kind}
              rows={Math.min(14, Math.max(3, body(s.key).split('\n').length + 1))}
              value={body(s.key)}
              disabled={!editable}
              onChange={(e) => setBodies({ ...bodies, [s.key]: e.target.value })}
            />
          </FormField>
        ))}
      </div>
      {editable && (
        <>
          <div className="meetings-point-tools">
            <Button disabled={busy || changed.length === 0} onClick={() => void save()}>
              Enregistrer les corrections
            </Button>
            {!confirmRegen ? (
              <Button disabled={busy} onClick={() => setConfirmRegen(true)}>
                Régénérer à partir de la réunion
              </Button>
            ) : (
              <span className="meetings-confirm" role="alert">
                Les corrections faites dans le brouillon seront remplacées.{' '}
                <Button size="sm" variant="danger" disabled={busy} onClick={() => void regenerate()}>
                  Confirmer la régénération
                </Button>{' '}
                <Button size="sm" variant="ghost" onClick={() => setConfirmRegen(false)}>
                  Annuler
                </Button>
              </span>
            )}
            {changed.length > 0 && <span className="small meetings-dirty">Corrections non enregistrées</span>}
          </div>
          <div className="meetings-publish">
            {isCorrection && (
              <FormField label="Motif de la correction" htmlFor="meetings-min-reason" required hint={`La version ${nextVersion - 1} reste consultable telle quelle.`}>
                <input id="meetings-min-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
              </FormField>
            )}
            <Button variant="primary" disabled={busy || (isCorrection && !reason.trim())} onClick={() => void publish()}>
              Publier la version {nextVersion}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

export function MinutesPanel({ detail }: { detail: MeetingDetail }) {
  const { run, error, busy } = useRunner();
  const draft = detail.minutesDraft;
  const versions = [...detail.minutesVersions].reverse();
  return (
    <div className="meetings-minutes">
      {draft ? (
        <DraftEditor key={`${draft.rev}`} detail={detail} draft={draft} />
      ) : (
        <EmptyState
          title="Aucun brouillon de compte rendu"
          action={
            detail.editable.content && (
              <Button variant="primary" disabled={busy} onClick={() => void run(() => call('meetings.generateMinutes', { meetingId: detail.meeting.id }), 'Brouillon généré')}>
                Générer le brouillon
              </Button>
            )
          }
        >
          Le brouillon reprend, selon le type « {detail.meetingType.label} », les sections : {detail.meetingType.sections.map((s) => s.title).join(', ')}.
          <ErrorBanner error={error} />
        </EmptyState>
      )}
      <section className="meetings-block" aria-labelledby="meetings-versions-h">
        <h3 id="meetings-versions-h">Versions publiées ({versions.length})</h3>
        {versions.length === 0 ? (
          <p className="muted">Aucune version publiée.</p>
        ) : (
          versions.map((v, i) => (
            <details key={v.id} className="meetings-version" open={i === 0} data-version={v.version}>
              <summary>
                Version {v.version} — publiée le {formatDateTime(v.publishedAt)} par {v.publishedBy} <Badge tone="neutral">Figée</Badge>
                {v.reason && <span className="small"> — correction : {v.reason}</span>}
              </summary>
              {v.sections.map((s) => (
                <div key={s.key} className="meetings-version-section">
                  <h4>{s.title}</h4>
                  <p className="meetings-pre">{s.body}</p>
                </div>
              ))}
            </details>
          ))
        )}
      </section>
    </div>
  );
}

/** Tenue (UC-30) : participants et présence, notes par point et générales, points incertains, pièces jointes. */
import { useState, type FormEvent } from 'react';
import { ATTENDANCES, type AgendaPoint, type Attachment, type Attendance, type MeetingDetail } from '../../../core/contracts/api/meetings';
import { call, hasBridge } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ATTENDANCE_LABELS, formatSize, useRecoverableText, useRunner } from './common';
import { RecoveredBanner } from './RecoveredBanner';
import { ProposalDialog } from './ProposalDialog';

type ProposalSource = { agendaId?: string; label: string; excerpt: string };

function Participants({ detail }: { detail: MeetingDetail }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [attendance, setAttendance] = useState<Attendance>('present');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const r = await run(() => call('meetings.addParticipant', { meetingId: detail.meeting.id, name, attendance, ...(role.trim() ? { role } : {}) }));
    if (r) {
      setName('');
      setRole('');
    }
  };
  return (
    <section className="meetings-block" aria-labelledby="meetings-participants-h">
      <h3 id="meetings-participants-h">Participants</h3>
      <ErrorBanner error={error} />
      {detail.participants.length === 0 ? (
        <p className="muted">Aucun participant renseigné.</p>
      ) : (
        <table className="table meetings-participants">
          <thead>
            <tr>
              <th scope="col">Nom</th>
              <th scope="col">Rôle</th>
              <th scope="col">Présence</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {detail.participants.map((p) => (
              <tr key={p.id} data-participant={p.name}>
                <td>{p.name}</td>
                <td>{p.role ?? '—'}</td>
                <td>
                  <label className="sr-only" htmlFor={`meetings-att-${p.id}`}>
                    Présence de {p.name}
                  </label>
                  <select
                    id={`meetings-att-${p.id}`}
                    value={p.attendance}
                    disabled={!editable || busy}
                    onChange={(e) => void run(() => call('meetings.updateParticipant', { id: p.id, attendance: e.target.value as Attendance }))}
                  >
                    {ATTENDANCES.map((a) => (
                      <option key={a} value={a}>
                        {ATTENDANCE_LABELS[a]}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {editable && (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => call('meetings.removeParticipant', { id: p.id }))} aria-label={`Retirer ${p.name}`}>
                      Retirer
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editable && (
        <form className="meetings-inline-form" onSubmit={add}>
          <div>
            <label htmlFor="meetings-part-name">Nom du participant</label>
            <input id="meetings-part-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>
          <div>
            <label htmlFor="meetings-part-role">Rôle (facultatif)</label>
            <input id="meetings-part-role" value={role} onChange={(e) => setRole(e.target.value)} maxLength={200} />
          </div>
          <div>
            <label htmlFor="meetings-part-att">Présence</label>
            <select id="meetings-part-att" value={attendance} onChange={(e) => setAttendance(e.target.value as Attendance)}>
              {ATTENDANCES.map((a) => (
                <option key={a} value={a}>
                  {ATTENDANCE_LABELS[a]}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" disabled={busy || !name.trim()}>
            Ajouter le participant
          </Button>
        </form>
      )}
    </section>
  );
}

function PointNotes({ point, index, editable, onPropose }: { point: AgendaPoint; index: number; editable: boolean; onPropose: (s: ProposalSource) => void }) {
  const text = useRecoverableText(`notes:${point.id}`, point.notes);
  const { value: notes, setValue: setNotes, dirty } = text;
  const { run, error, busy } = useRunner();
  const id = `meetings-notes-${point.id}`;
  return (
    <li className="meetings-point" data-agenda-title={point.title}>
      <label htmlFor={id} className="meetings-point-title">
        {index + 1}. {point.title}
      </label>
      {text.recovered && editable && <RecoveredBanner what={`notes du point « ${point.title} »`} copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
      <textarea id={id} rows={3} value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)} />
      <ErrorBanner error={error} />
      <div className="meetings-point-tools">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={point.uncertain}
            disabled={!editable || busy}
            onChange={(e) => void run(() => call('meetings.updateAgendaPoint', { id: point.id, uncertain: e.target.checked }))}
          />
          Point incertain (à confirmer)
        </label>
        {editable && (
          <>
            <Button size="sm" disabled={!dirty || busy} onClick={() => void run(() => call('meetings.updateAgendaPoint', { id: point.id, notes }), 'Notes enregistrées').then((r) => r && text.markSaved())}>
              Enregistrer les notes
            </Button>
            <Button size="sm" onClick={() => onPropose({ agendaId: point.id, label: point.title, excerpt: notes })} aria-label={`Proposer une action ou une décision depuis « ${point.title} »`}>
              Proposer…
            </Button>
          </>
        )}
        {dirty && <span className="small meetings-dirty">Modifications non enregistrées</span>}
      </div>
    </li>
  );
}

function GeneralNotes({ detail, onPropose }: { detail: MeetingDetail; onPropose: (s: ProposalSource) => void }) {
  const text = useRecoverableText(`general:${detail.meeting.id}`, detail.generalNotes);
  const { value: notes, setValue: setNotes, dirty } = text;
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  return (
    <section className="meetings-block">
      <label htmlFor="meetings-general-notes" className="meetings-point-title">
        Notes générales
      </label>
      {text.recovered && editable && <RecoveredBanner what="notes générales" copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
      <textarea id="meetings-general-notes" rows={4} value={notes} disabled={!editable} onChange={(e) => setNotes(e.target.value)} />
      <ErrorBanner error={error} />
      {editable && (
        <div className="meetings-point-tools">
          <Button size="sm" disabled={!dirty || busy} onClick={() => void run(() => call('meetings.updateNotes', { meetingId: detail.meeting.id, generalNotes: notes }), 'Notes générales enregistrées').then((r) => r && text.markSaved())}>
            Enregistrer les notes générales
          </Button>
          <Button size="sm" onClick={() => onPropose({ label: 'Notes générales', excerpt: notes })} aria-label="Proposer une action ou une décision depuis les notes générales">
            Proposer…
          </Button>
          {dirty && <span className="small meetings-dirty">Modifications non enregistrées</span>}
        </div>
      )}
    </section>
  );
}

/**
 * État du fichier d'une pièce jointe (REP-20261009-2130) : la ligne seule ne dit pas que le fichier est sur
 * ce poste. « Ouvrir » n'est jamais une action active sans fichier ; l'état est relevé à chaque lecture et
 * une pièce manquante peut être reposée depuis le magasin de l'espace (`meetings.restoreAttachmentFile`).
 */

/** Message de l'état, tel qu'arrêté par la décision (un seul par ligne). `pointConfigured` n'est demandé que si besoin. */
function attachmentFileMessage(a: Attachment, pointConfigured: boolean): string | null {
  switch (a.file.state) {
    case 'modified':
      return 'Le fichier a été modifié depuis son ajout ; les autres postes gardent la version jointe.';
    case 'missing':
      if (a.file.restorable) return 'Fichier supprimé du dossier de l’espace ; son contenu est conservé par Project OS.';
      return pointConfigured
        ? 'Pas encore reçu sur ce poste : il sera récupéré à la prochaine synchronisation.'
        : 'Fichier introuvable : il a été supprimé du dossier de l’espace et son contenu n’est plus sur ce poste.';
    case 'inaccessible':
      return a.file.detail ? `Fichier inaccessible : ${a.file.detail}.` : 'Fichier inaccessible.';
    default:
      return null;
  }
}

function Attachments({ detail, onRefresh }: { detail: MeetingDetail; onRefresh?: () => void }) {
  const [path, setPath] = useState('');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  const browse = async () => {
    const chosen = await run(() => call('shell.chooseFile', { title: 'Joindre un fichier à la réunion' }));
    if (chosen) setPath(chosen);
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (await run(() => call('meetings.addAttachment', { meetingId: detail.meeting.id, sourcePath: path }), (a) => `Pièce jointe copiée dans l’espace : ${a.fileName}`)) setPath('');
  };
  const restore = async (a: Attachment) => {
    if (await run(() => call('meetings.restoreAttachmentFile', { id: a.id }), `Fichier rétabli : ${a.fileName}`)) onRefresh?.();
  };
  const missingCount = detail.attachments.filter((a) => a.file.state === 'missing' || a.file.state === 'inaccessible').length;
  // « Point configuré » n'est demandé que si une pièce manque sans contenu local (décision : appelé seulement
  // si besoin ; une erreur de l'appel laisse le texte « sans point »).
  const needsSyncCheck = detail.attachments.some((a) => a.file.state === 'missing' && !a.file.restorable);
  const sync = useQuery(() => (needsSyncCheck ? call('sync.status') : Promise.resolve(null)), [needsSyncCheck]);
  const pointConfigured = !!sync.data && sync.data.available && sync.data.point !== null && sync.data.node.state === 'registered';
  return (
    <section className="meetings-block" aria-labelledby="meetings-att-h">
      <h3 id="meetings-att-h">
        Pièces jointes ({detail.attachments.length}
        {missingCount > 0 ? `, dont ${plural(missingCount, 'indisponible', 'indisponibles')}` : ''})
      </h3>
      <ErrorBanner error={error} />
      {detail.attachments.length === 0 ? (
        <p className="muted">Aucune pièce jointe.</p>
      ) : (
        <ul className="meetings-attachments">
          {detail.attachments.map((a) => {
            const openable = a.file.state === 'available' || a.file.state === 'modified';
            const message = attachmentFileMessage(a, pointConfigured);
            return (
              <li key={a.id} data-attachment={a.fileName} data-file-state={a.file.state}>
                <span className="meetings-attachment-info">
                  <span>
                    {a.fileName} <span className="muted small">({formatSize(a.size)}, ajoutée par {a.addedBy} le {formatDateTime(a.addedAt)})</span>
                  </span>
                  {a.file.state === 'modified' && <Badge tone="warning">Modifié sur ce poste</Badge>}
                  {a.file.state === 'missing' && <Badge tone="danger">Fichier indisponible</Badge>}
                  {a.file.state === 'inaccessible' && <Badge tone="danger">Fichier inaccessible</Badge>}
                  {message && <span className="small meetings-attachment-detail">{message}</span>}
                </span>
                <span className="meetings-attachment-actions">
                  {a.file.state === 'missing' && a.file.restorable && (
                    <Button size="sm" disabled={busy} onClick={() => void restore(a)} aria-label={`Rétablir le fichier ${a.fileName}`}>
                      Rétablir le fichier
                    </Button>
                  )}
                  {a.file.state === 'inaccessible' && (
                    <Button size="sm" disabled={busy} onClick={() => onRefresh?.()} aria-label={`Relire l’état du fichier ${a.fileName}`}>
                      Réessayer
                    </Button>
                  )}
                  {openable ? (
                    <Button size="sm" onClick={() => void run(() => call('shell.openPath', { path: a.absolutePath }))} aria-label={`Ouvrir ${a.fileName}`}>
                      Ouvrir
                    </Button>
                  ) : (
                    <Button size="sm" disabled aria-disabled="true" title="Le fichier n’est pas disponible sur ce poste." aria-label={`Ouvrir ${a.fileName}`}>
                      Ouvrir
                    </Button>
                  )}
                  {editable && (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => call('meetings.removeAttachment', { id: a.id }), 'Pièce jointe retirée')} aria-label={`Retirer ${a.fileName}`}>
                      Retirer
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {editable && (
        <form className="input-row" onSubmit={add}>
          <label className="sr-only" htmlFor="meetings-att-path">
            Chemin du fichier à joindre
          </label>
          <input id="meetings-att-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="Chemin du fichier à joindre" />
          {hasBridge() && (
            <Button onClick={() => void browse()} disabled={busy}>
              Parcourir…
            </Button>
          )}
          <Button type="submit" disabled={busy || !path.trim()}>
            Joindre
          </Button>
        </form>
      )}
      <p className="small muted">Le fichier est copié dans le dossier de l’espace : l’original n’est pas modifié.</p>
    </section>
  );
}

export function SessionPanel({ detail, ctx, onRefresh }: { detail: MeetingDetail; ctx: ProjectContext; onRefresh?: () => void }) {
  const [proposing, setProposing] = useState<ProposalSource | null>(null);
  const editable = detail.editable.content;
  return (
    <div className="meetings-session">
      <Participants detail={detail} />
      <section className="meetings-block" aria-labelledby="meetings-points-h">
        <h3 id="meetings-points-h">Notes par point</h3>
        {detail.agenda.length === 0 ? (
          <p className="muted">L’ordre du jour est vide : ajoutez des points dans l’étape « Préparation ».</p>
        ) : (
          <ol className="meetings-points">
            {detail.agenda.map((p, i) => (
              <PointNotes key={p.id} point={p} index={i} editable={editable} onPropose={setProposing} />
            ))}
          </ol>
        )}
      </section>
      <GeneralNotes detail={detail} onPropose={setProposing} />
      <Attachments detail={detail} onRefresh={onRefresh} />
      {proposing && (
        <ProposalDialog
          ctx={ctx}
          meetingId={detail.meeting.id}
          agendaId={proposing.agendaId}
          sourceLabel={proposing.label}
          excerpt={proposing.excerpt}
          onClose={() => setProposing(null)}
        />
      )}
    </div>
  );
}

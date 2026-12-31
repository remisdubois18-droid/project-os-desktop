/**
 * Tenue (UC-30) : participants et présence, notes par point et générales, points incertains, pièces jointes.
 * Mandat D-288, r3-avant (RD-2g, D-299) : sous les notes d'un point et sous les notes générales, une zone « Notes privées »
 * à part (`PrivateNotes.tsx`), propre au poste, jamais dans le compte rendu, sans « Proposer… ».
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import { type AgendaPoint, type Attachment, type MeetingDetail } from '../../../core/contracts/api/meetings';
import { photoPlaceRemoved } from '../../../core/documents/photo-place';
import { call, hasBridge } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, formatDateTime } from '../../components/ui';
import { unqualifiedAttendanceReason, unqualifiedAttendees } from '../../../core/meetings/closure';
import type { ProjectContext } from '../types';
import { naturesPhrase, offeredNatures, PROPOSAL_NATURES } from '../../../core/meetings/proposable';
import { NoteArea, SaveState } from './NoteArea';
import { useSelfSavingText } from './self-saving';
import { useToast } from '../../components/toast';
import { Participants } from './Participants';
import { SessionConsole } from './SessionConsole';
import { RecoveredBanner } from './RecoveredBanner';
import { ProposalDialog } from './ProposalDialog';
import { QuickObjectDialog } from './QuickObjectDialog';
import { PrivateNoteField, usePrivateNotes } from './PrivateNotes';
import type { MeetingPrivateNotes } from '../../../core/contracts/api/meetings';
import { FILE_TO_TRASH } from '../projects/card-notes-text';
import { keptInFolder, openReceivedFile, receivedOpenNotice } from '../../components/open-received';
import { DecideInSession } from './DecideInSession';
import { useRunner } from '../../components/use-runner';
import { AWAITED_LABELS, awaitedSentence, REFUSED_LABEL, REFUSED_SENTENCES } from '../../../core/domain/team-files';
import { formatSize } from '../../../core/domain/text';
import { projectWritable } from '../../../core/domain/project-writable';

/** Notes privées de la réunion, lues une fois pour toute la Tenue. */
type PrivateState = { notes: MeetingPrivateNotes | undefined; reload: () => void; editable: boolean };

type ProposalSource = { agendaId?: string; label: string; excerpt: string };

function PointNotes({ point, index, current, editable, onPropose, words, onCreate, priv, extra }: { point: AgendaPoint; index: number; current: boolean; editable: boolean; onPropose: (s: ProposalSource) => void; words: string; onCreate: ((label: string) => void) | null; priv: PrivateState; extra?: ReactNode }) {
  const text = useSelfSavingText(`notes:${point.id}`, point.notes, { editable, send: (value, notesBefore) => call('meetings.updateAgendaPoint', { id: point.id, notes: value, notesBefore }) });
  const { value: notes, setValue: setNotes, dirty } = text;
  const toast = useToast();
  const { run, error, busy } = useRunner();
  const id = `meetings-notes-${point.id}`;
  // La zone privée est un élément de liste voisin (classe à part), juste sous les notes du point : rien ne la confond avec la
  // note du point (sélecteurs, lecteurs d'écran), et elle suit le point courant.
  return (
    <>
      <li className="meetings-point" data-agenda-title={point.title} hidden={!current}>
        <label htmlFor={id} className="meetings-point-title">
          {index + 1}. {point.title}
        </label>
        {text.recovered && editable && <RecoveredBanner what={`notes du point « ${point.title} »`} copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
        <NoteArea id={id} rows={3} value={notes} editable={editable} what={point.title} onChange={setNotes} onLeave={() => void text.save()} />
        <ErrorBanner error={error ?? text.error} />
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
              <Button data-shortcut="save" data-note-save size="sm" disabled={!dirty} onClick={() => void text.save().then((ok) => ok && toast.success('Notes enregistrées'))}>
                Enregistrer les notes
              </Button>
              <Button size="sm" onClick={() => onPropose({ agendaId: point.id, label: point.title, excerpt: notes })} aria-label={`Proposer ${words} depuis « ${point.title} »`}>
                Proposer…
              </Button>
              {onCreate && (
                <Button size="sm" onClick={() => onCreate(point.title)} aria-label={`Saisir un élément depuis « ${point.title} »`}>
                  Saisir un élément…
                </Button>
              )}
            </>
          )}
          {extra}
          <SaveState dirty={dirty} state={text.state} joined={text.joined} />
        </div>
      </li>
      <li className="meetings-point-private" data-private-point={point.title} hidden={!current}>
        <PrivateNoteField meetingId={point.meetingId} agendaId={point.id} notes={priv.notes} editable={priv.editable} idSuffix={point.id} onSaved={priv.reload} />
      </li>
    </>
  );
}

function GeneralNotes({ detail, onPropose, words, onCreate, priv }: { detail: MeetingDetail; onPropose: (s: ProposalSource) => void; words: string; onCreate: ((label: string) => void) | null; priv: PrivateState }) {
  const editable = detail.editable.content;
  const meetingId = detail.meeting.id;
  const text = useSelfSavingText(`general:${meetingId}`, detail.generalNotes, { editable, send: (generalNotes, before) => call('meetings.updateNotes', { meetingId, generalNotes, before }) });
  const { value: notes, setValue: setNotes, dirty } = text;
  const toast = useToast();
  return (
    <section className="meetings-block">
      <label htmlFor="meetings-general-notes" className="meetings-point-title">
        Notes générales
      </label>
      {text.recovered && editable && <RecoveredBanner what="notes générales" copy={text.recovered} onRestore={text.restore} onDiscard={text.discard} />}
      <NoteArea id="meetings-general-notes" rows={4} value={notes} editable={editable} what="notes générales" onChange={setNotes} onLeave={() => void text.save()} />
      <ErrorBanner error={text.error} />
      {editable && (
        <div className="meetings-point-tools">
          <Button data-shortcut="save" data-note-save size="sm" disabled={!dirty} onClick={() => void text.save().then((ok) => ok && toast.success('Notes générales enregistrées'))}>
            Enregistrer les notes générales
          </Button>
          <Button size="sm" onClick={() => onPropose({ label: 'Notes générales', excerpt: notes })} aria-label={`Proposer ${words} depuis les notes générales`}>
            Proposer…
          </Button>
          {onCreate && (
            <Button size="sm" onClick={() => onCreate('Notes générales')} aria-label="Saisir un élément depuis les notes générales">
              Saisir un élément…
            </Button>
          )}
          <SaveState dirty={dirty} state={text.state} joined={text.joined} />
        </div>
      )}
      <PrivateNoteField meetingId={detail.meeting.id} agendaId={null} notes={priv.notes} editable={priv.editable} idSuffix={`general-${detail.meeting.id}`} onSaved={priv.reload} />
    </section>
  );
}

/**
 * État du fichier d'une pièce jointe (REP-20261009-2130) : la ligne seule ne dit pas que le fichier est sur
 * ce poste. « Ouvrir » n'est jamais une action active sans fichier ; l'état est relevé à chaque lecture et
 * une pièce manquante peut être reposée depuis le magasin de l'espace (`meetings.restoreAttachmentFile`).
 */

/** Fichier absent : en chemin, il n'y a rien à faire ; dans les autres cas, il ne viendra pas de lui-même. */
function absentBadge({ awaited, refused }: Pick<Attachment['file'], 'awaited' | 'refused'>) {
  if (refused) return <Badge tone="warning">{REFUSED_LABEL}</Badge>;
  return awaited ? <Badge tone={awaited === 'coming' ? 'info' : 'warning'}>{AWAITED_LABELS[awaited]}</Badge> : <Badge tone="danger">Fichier indisponible</Badge>;
}

/** Message de l'état, tel qu'arrêté par la décision (un seul par ligne). */
function attachmentFileMessage(a: Attachment): string | null {
  switch (a.file.state) {
    case 'modified':
      return 'Le fichier a été modifié depuis son ajout ; Project OS garde la version jointe.';
    case 'missing':
      if (a.file.refused) return REFUSED_SENTENCES[a.file.refused];
      if (a.file.awaited) return awaitedSentence('Le fichier', a.file.awaited);
      if (a.file.restorable) return 'Fichier supprimé du dossier de l’Espace de travail ; son contenu est conservé par Project OS.';
      return 'Fichier introuvable : il a été supprimé du dossier de l’Espace de travail et son contenu n’est plus sur ce poste.';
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
    if (await run(() => call('meetings.addAttachment', { meetingId: detail.meeting.id, sourcePath: path }), (a) => `Pièce jointe copiée dans l’Espace de travail : ${a.fileName}.${photoPlaceRemoved(a.placeRemoved ? 1 : 0)}`)) setPath('');
  };
  const restore = async (a: Attachment) => {
    if (await run(() => call('meetings.restoreAttachmentFile', { id: a.id }), `Fichier rétabli : ${a.fileName}`)) onRefresh?.();
  };
  const remove = async (a: Attachment) => {
    const kept = keptInFolder(a, a.file.state);
    const ok = await askConfirm({
      title: 'Retirer cette pièce jointe ?',
      message: `« ${a.fileName} » ne sera plus joint à la réunion.${a.file.restorable || a.file.state === 'available' ? ` ${FILE_TO_TRASH}` : ''}${kept || ' Le fichier d’origine n’est pas touché.'}`,
      confirmLabel: 'Retirer la pièce jointe',
      cancelLabel: 'Garder la pièce jointe',
    });
    if (ok) await run(() => call('meetings.removeAttachment', { id: a.id }), `Pièce jointe retirée.${kept}`);
  };
  const missingCount = detail.attachments.filter((a) => (a.file.state === 'missing' && a.file.awaited !== 'coming') || a.file.state === 'inaccessible').length;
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
            const message = attachmentFileMessage(a);
            return (
              <li key={a.id} data-attachment={a.fileName} data-file-state={a.file.state}>
                <span className="meetings-attachment-info">
                  <span>
                    {a.fileName} <span className="muted small">({formatSize(a.size)}, ajoutée par {a.addedBy} le {formatDateTime(a.addedAt)})</span>
                  </span>
                  {a.file.state === 'modified' && <Badge tone="warning">Modifié sur ce poste</Badge>}
                  {a.file.state === 'missing' && absentBadge(a.file)}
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
                    <Button size="sm" onClick={() => void run(() => openReceivedFile(a.absolutePath), receivedOpenNotice)} aria-label={`Ouvrir ${a.fileName}`}>
                      Ouvrir
                    </Button>
                  ) : (
                    <Button size="sm" disabled aria-disabled="true" title="Le fichier n’est pas disponible sur ce poste." aria-label={`Ouvrir ${a.fileName}`}>
                      Ouvrir
                    </Button>
                  )}
                  {editable && (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => void remove(a)} aria-label={`Retirer ${a.fileName}`}>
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
      <p className="small muted">Le fichier est copié dans le dossier de l’Espace de travail : l’original n’est pas modifié.</p>
    </section>
  );
}

export function SessionPanel({ detail, ctx, onRefresh }: { detail: MeetingDetail; ctx: ProjectContext; onRefresh?: () => void }) {
  const [proposing, setProposing] = useState<ProposalSource | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const editable = detail.editable.content;
  // La saisie d'un objet l'inscrit à l'ordre du jour : elle exige que l'ordre du jour soit modifiable (non figé).
  const startCreate = editable && detail.editable.agenda ? setCreating : null;
  // Une note privée ne sort pas de cet ordinateur : la Lecture du projet partagé suffit pour l'écrire.
  const privateEditable = editable || (detail.category !== 'cancelled' && projectWritable({ ...ctx.project, teamRights: undefined }) && !ctx.project.teamRights?.closed);
  const privQ = usePrivateNotes(detail.meeting.id);
  const priv: PrivateState = { notes: privQ.data, reload: privQ.reload, editable: privateEditable };
  // Tranche atelier-exigence : le nom du bouton suit les natures offertes par la méthode (« une action ou une décision », ou avec
  // « une exigence » quand le rôle « Exigences » est déclaré).
  const proposeWords = naturesPhrase(offeredNatures(ctx.method.definition, PROPOSAL_NATURES)) || 'un élément';
  const blocking = detail.category === 'done' ? null : unqualifiedAttendanceReason(unqualifiedAttendees(detail.participants));
  return (
    <div className="meetings-session">
      {blocking && (
        <div className="banner" role="status" data-closure-blocker>
          <strong>À faire avant de tenir la réunion.</strong> {blocking}
        </div>
      )}
      <Participants detail={detail} ctx={ctx} inSession />
      <section className="meetings-block" aria-labelledby="meetings-points-h">
        <h3 id="meetings-points-h">Notes par point</h3>
        <SessionConsole points={detail.agenda} meetingId={detail.meeting.id} projectId={detail.meeting.projectId} editable={editable} access={{ modality: detail.modality ?? null, accessLink: detail.accessLink ?? null }} schedule={{ date: detail.date, hours: detail.hours ?? null }}>
          {(p, i, current) => (
            <PointNotes
              key={p.id}
              point={p}
              index={i}
              current={current}
              editable={editable}
              onPropose={setProposing}
              words={proposeWords}
              onCreate={startCreate}
              priv={priv}
              extra={<DecideInSession point={p} ctx={ctx} meetingDate={detail.date} editable={editable} />}
            />
          )}
        </SessionConsole>
      </section>
      <ErrorBanner error={privQ.error} title={privQ.error ? 'Les notes privées n’ont pas pu être lues' : undefined} />
      <GeneralNotes detail={detail} onPropose={setProposing} words={proposeWords} onCreate={startCreate} priv={priv} />
      <Attachments detail={detail} onRefresh={onRefresh} />
      {creating !== null && (
        <QuickObjectDialog ctx={ctx} meetingId={detail.meeting.id} meetingTypeKey={detail.meeting.typeKey} sourceLabel={creating} onClose={() => setCreating(null)} />
      )}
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

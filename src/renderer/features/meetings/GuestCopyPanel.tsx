/**
 * Copie de réunion invitée remise à ce poste (R-48 ; REP-20261009-2230 point 4) : document en lecture seule,
 * calculé au moment de la remise. Les pièces jointes n'en portent que les métadonnées (contrat invité figé) ;
 * chaque fichier est récupéré à la demande par `sync.fetchCopyAttachment` (méthode de K, consommée
 * défensivement : réponse illisible ou méthode absente → message lisible à côté de la pièce), puis ouvert
 * depuis le cache propre au poste.
 */
import { useState } from 'react';
import type { GuestMeetingDocument, GuestMeetingSummary } from '../../../core/contracts/api/meetings';
import type { StateCategory } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { ApiError, bridge, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { formatSize, useRunner } from './common';

const CATEGORY_LABELS: Record<StateCategory, string> = { todo: 'À venir', active: 'En cours', done: 'Tenue', cancelled: 'Annulée' };

const ATTENDANCE: Record<string, string> = { unknown: '—', present: 'Présent', excused: 'Excusé', absent: 'Absent' };

/**
 * Récupération d'une pièce d'une copie invitée : méthode du module `sync` (K), appelée par le pont brut —
 * absente du contrat tant que K ne l'a pas branchée ; `UNSUPPORTED` ou tout refus rend un message lisible,
 * jamais d'exception perdue.
 */
async function fetchCopyAttachment(copyId: string, attachmentId: string): Promise<string> {
  let r;
  try {
    r = await bridge().invoke('sync.fetchCopyAttachment', { copyKind: 'meeting', copyId, attachmentId });
  } catch (e) {
    throw toApiError(e);
  }
  if (!r.ok) throw new ApiError(r.error.code, r.error.message, r.error.details);
  const path = (r.data as { absolutePath?: unknown } | null)?.absolutePath;
  if (typeof path !== 'string' || path === '') throw new ApiError('INTERNAL', 'La récupération de la pièce jointe a rendu une réponse illisible.');
  return path;
}

export function GuestAttachments({ doc }: { doc: GuestMeetingDocument }) {
  const { run, error, busy } = useRunner();
  /** Chemins en cache rendus par `sync.fetchCopyAttachment` — état local seulement, jamais stocké. */
  const [paths, setPaths] = useState<Record<string, string>>({});
  const [fetchErrors, setFetchErrors] = useState<Record<string, string | null>>({});
  const [fetchingId, setFetchingId] = useState<string | null>(null);
  const retrieve = async (attachmentId: string) => {
    setFetchingId(attachmentId);
    setFetchErrors((m) => ({ ...m, [attachmentId]: null }));
    try {
      const absolutePath = await fetchCopyAttachment(doc.meetingId, attachmentId);
      setPaths((m) => ({ ...m, [attachmentId]: absolutePath }));
    } catch (e) {
      setFetchErrors((m) => ({ ...m, [attachmentId]: toApiError(e).message }));
    } finally {
      setFetchingId(null);
    }
  };
  return (
    <section className="meetings-block" aria-labelledby="meetings-guest-att-h">
      <h3 id="meetings-guest-att-h">Pièces jointes ({doc.attachments.length})</h3>
      <ErrorBanner error={error} />
      {doc.attachments.length === 0 ? (
        <p className="muted">Aucune pièce jointe dans cette copie.</p>
      ) : (
        <ul className="meetings-attachments">
          {doc.attachments.map((a) => {
            const path = paths[a.id];
            const failure = fetchErrors[a.id];
            return (
              <li key={a.id} data-guest-attachment={a.fileName} data-fetched={path !== undefined}>
                <span className="meetings-attachment-info">
                  <span>
                    {a.fileName} <span className="muted small">({formatSize(a.size)})</span>
                  </span>
                  {failure && (
                    <span className="small meetings-attachment-detail" role="alert">
                      {failure}
                    </span>
                  )}
                </span>
                <span className="meetings-attachment-actions">
                  {path === undefined ? (
                    <Button size="sm" disabled={fetchingId !== null || busy} onClick={() => void retrieve(a.id)} aria-label={`Récupérer ${a.fileName}`}>
                      {fetchingId === a.id ? 'Récupération…' : 'Récupérer'}
                    </Button>
                  ) : (
                    <Button size="sm" disabled={busy} onClick={() => void run(() => call('shell.openPath', { path }))} aria-label={`Ouvrir ${a.fileName}`}>
                      Ouvrir
                    </Button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="small muted">Le fichier est téléchargé depuis le point de synchronisation dans un dossier propre à ce poste, puis ouvert.</p>
    </section>
  );
}

export function GuestCopyPanel({ invited, onClose }: { invited: GuestMeetingSummary; onClose: () => void }) {
  const doc = useQuery(() => call('meetings.getGuestCopy', { meetingId: invited.meetingId }), [invited.meetingId]);
  const d = doc.data;
  return (
    <Modal title={invited.title} onClose={onClose} wide>
      {doc.error && <ErrorBanner error={doc.error} />}
      {!d && !doc.error && <Spinner />}
      {d && (
        <div className="meetings-session" data-guest-copy={d.meetingId}>
          <div className="meetings-meeting-header">
            <div>
              <div className="project-meta">
                <Badge title="Projet de la réunion">{d.projectName}</Badge>
                <Badge title="Type de réunion">{d.meetingTypeLabel}</Badge>
                {d.date && <span>{formatDateFr(d.date)}</span>}
                {d.category && <Badge tone="neutral">{CATEGORY_LABELS[d.category as StateCategory] ?? d.category}</Badge>}
                {d.minutesVersions.length > 0 && <Badge tone="success">Compte rendu publié v{d.minutesVersions.at(-1)!.version}</Badge>}
              </div>
            </div>
          </div>
          <p className="muted small" role="note">
            Copie remise à ce poste le {formatDateTime(d.computedAt)} : lecture seule, elle ne remonte pas à la réunion vivante du projet.
          </p>
          <section className="meetings-block">
            <h3>Participants ({d.participants.length})</h3>
            {d.participants.length === 0 ? (
              <p className="muted">Aucun participant.</p>
            ) : (
              <ul className="meetings-dossier">
                {d.participants.map((p) => (
                  <li key={p.position}>
                    <span>
                      {p.name}
                      {p.role ? ` — ${p.role}` : ''}
                    </span>
                    <span className="muted small">{ATTENDANCE[p.attendance] ?? p.attendance}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="meetings-block">
            <h3>Ordre du jour ({d.agenda.length})</h3>
            {d.agenda.length === 0 ? (
              <p className="muted">Aucun point.</p>
            ) : (
              <ol className="meetings-dossier">
                {d.agenda.map((p) => (
                  <li key={p.position}>
                    <span>
                      {p.position}. {p.title}
                      {p.uncertain && <Badge tone="warning">Incertain</Badge>}
                    </span>
                    {p.notes && <span className="small muted meetings-guest-notes">{p.notes}</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>
          {d.generalNotes && (
            <section className="meetings-block">
              <h3>Notes générales</h3>
              <p className="meetings-pre">{d.generalNotes}</p>
            </section>
          )}
          {d.produced.length > 0 && (
            <section className="meetings-block">
              <h3>Éléments produits ({d.produced.length})</h3>
              <ul className="meetings-produced">
                {d.produced.map((item) => (
                  <li key={item.id}>
                    <span>
                      <span className="ref">{item.ref}</span> {item.title}
                    </span>
                    <span className="muted small">
                      {item.typeLabel}
                      {item.state ? ` · ${item.state}` : ''}
                      {item.keyFacts ? ` · ${item.keyFacts}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <GuestAttachments doc={d} />
        </div>
      )}
    </Modal>
  );
}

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
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, formatDateTime, Modal, Spinner } from '../../components/ui';
import { openReceivedFile, receivedOpenNotice } from '../../components/open-received';
import { useRunner } from '../../components/use-runner';
import { formatSize } from '../../../core/domain/text';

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
                    <Button size="sm" disabled={busy} onClick={() => void run(() => openReceivedFile(path), receivedOpenNotice)} aria-label={`Ouvrir ${a.fileName}`}>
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

/**
 * Document de la copie invitée, données chargées (UI-13, CH-74) : lecture seule, rangé en trois zones —
 * « avant » (participants, ordre du jour), « pendant » (notes générales, pièces jointes), « après »
 * (éléments produits, compte rendu). Le compte rendu remis dans la copie (brouillon partagé et versions
 * publiées, contrat invité Q-7/Q-21b) est affiché tel quel, sans retour possible vers la réunion vivante.
 * Exporté pour les essais statiques.
 */
export function GuestMeetingDoc({ doc: d }: { doc: GuestMeetingDocument }) {
  const hasPendant = d.generalNotes !== '' || d.attachments.length > 0;
  const hasApres = d.produced.length > 0 || d.minutesVersions.length > 0 || d.minutesDraft !== null;
  return (
    <div className="meetings-session" data-guest-copy={d.meetingId}>
      <div className="meetings-meeting-header">
        <div>
          <div className="project-meta">
            <Badge title="Projet de la réunion">{d.projectName}</Badge>
            <Badge title="Type de réunion">{d.meetingTypeLabel}</Badge>
            <span>{d.date ? formatDateFr(d.date) : 'Sans date'}</span>
            {d.category && <Badge tone="neutral">{CATEGORY_LABELS[d.category as StateCategory] ?? d.category}</Badge>}
            <Badge title="Participants inscrits à la réunion">{plural(d.participants.length, 'participant', 'participants', 'Aucun participant')}</Badge>
            <Badge tone="neutral" title="Copie remise à ce poste : lecture seule">
              Lecture seule
            </Badge>
            {d.minutesVersions.length > 0 && <Badge tone="success">Compte rendu publié v{d.minutesVersions.at(-1)!.version}</Badge>}
          </div>
        </div>
      </div>
      <p className="muted small" role="note">
        Copie remise à ce poste le {formatDateTime(d.computedAt)} : lecture seule, elle ne remonte pas à la réunion vivante du projet.
      </p>
      <section className="meetings-zone" aria-labelledby="meetings-guest-avant-h" data-guest-zone="avant">
        <h3 className="meetings-zone-title" id="meetings-guest-avant-h">
          Avant — préparation
        </h3>
        <section className="meetings-block" aria-labelledby="meetings-guest-part-h">
          <h3 id="meetings-guest-part-h">Participants ({d.participants.length})</h3>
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
        <section className="meetings-block" aria-labelledby="meetings-guest-agenda-h">
          <h3 id="meetings-guest-agenda-h">Ordre du jour ({d.agenda.length})</h3>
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
      </section>
      <section className="meetings-zone" aria-labelledby="meetings-guest-pendant-h" data-guest-zone="pendant">
        <h3 className="meetings-zone-title" id="meetings-guest-pendant-h">
          Pendant — notes
        </h3>
        {!hasPendant && <p className="muted small">Aucune note ni pièce jointe dans cette copie.</p>}
        {d.generalNotes && (
          <section className="meetings-block" aria-labelledby="meetings-guest-notes-h">
            <h3 id="meetings-guest-notes-h">Notes générales</h3>
            <p className="meetings-pre">{d.generalNotes}</p>
          </section>
        )}
        {d.attachments.length > 0 && <GuestAttachments doc={d} />}
      </section>
      <section className="meetings-zone" aria-labelledby="meetings-guest-apres-h" data-guest-zone="apres">
        <h3 className="meetings-zone-title" id="meetings-guest-apres-h">
          Après — compte rendu et suites
        </h3>
        {!hasApres && <p className="muted small">Aucun compte rendu ni élément produit dans cette copie.</p>}
        {d.produced.length > 0 && (
          <section className="meetings-block" aria-labelledby="meetings-guest-prod-h">
            <h3 id="meetings-guest-prod-h">Éléments produits ({d.produced.length})</h3>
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
            <p className="small muted">Ces éléments appartiennent au projet d’origine ; la copie ne permet pas de les ouvrir.</p>
          </section>
        )}
        {d.minutesDraft !== null && (
          <details className="meetings-version meetings-block" data-minutes="brouillon">
            <summary>
              Brouillon du compte rendu — remis non publié (mis à jour le {formatDateTime(d.minutesDraft.updatedAt)} par {d.minutesDraft.updatedBy})
            </summary>
            <p className="small muted">Brouillon tel que remis : il peut différer d’une version publiée ultérieure.</p>
            {d.minutesDraft.sections.map((s) => (
              <div key={s.key} className="meetings-version-section">
                <h4>{s.title}</h4>
                <p className="meetings-pre">{s.body}</p>
              </div>
            ))}
          </details>
        )}
        {d.minutesVersions.length > 0 && (
          <section className="meetings-block" aria-labelledby="meetings-guest-minutes-h">
            <h3 id="meetings-guest-minutes-h">Compte rendu publié ({d.minutesVersions.length} {d.minutesVersions.length > 1 ? 'versions' : 'version'})</h3>
            {[...d.minutesVersions].reverse().map((v, i) => (
              <details key={v.version} className="meetings-version" open={i === 0} data-version={v.version}>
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
            ))}
          </section>
        )}
      </section>
    </div>
  );
}

export function GuestCopyPanel({ invited, onClose }: { invited: GuestMeetingSummary; onClose: () => void }) {
  const doc = useQuery(() => call('meetings.getGuestCopy', { meetingId: invited.meetingId }), [invited.meetingId]);
  const d = doc.data;
  return (
    <Modal title={invited.title} onClose={onClose} wide>
      {doc.error && <ErrorBanner error={doc.error} />}
      {!d && !doc.error && <Spinner />}
      {d && <GuestMeetingDoc doc={d} />}
    </Modal>
  );
}

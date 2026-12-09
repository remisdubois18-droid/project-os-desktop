/**
 * Examen des propositions (UC-33, UC-34, UC-35) : accepter, modifier puis accepter, rejeter avec motif.
 * Rien n'entre au registre sans cette action humaine ; l'objet accepté garde sa provenance.
 *
 * Mandat D-288, tranche r2-source (RD-3c, point 3) : chaque proposition dit sa source exacte — heure, instant dans
 * l'enregistrement (jamais inventé : avant la capture, dans une pause, après une interruption, c'est dit tel quel), point, pièce
 * projetée, diapositive et version (empreinte) ; « Lire le passage » ouvre le texte parlé au passage autour de l'instant. Action
 * extraite par l'assistant : la citation retrouvée dans la version citée, sinon « passage non retrouvé ». Lecture seule.
 */
import { useState, type FormEvent } from 'react';
import type { MeetingDetail, MeetingProposal, SessionCaptureTiming, SessionLogEntry } from '../../../core/contracts/api/meetings';
import { findQuote, passageAround, pieceAt, pieceAtMs, proposalInstant, type CaptureWindow, type PassageRange, type PieceShown, type ProposalInstant, type Timed } from '../../../core/meetings/proposal-source';
import { durationClock, gapSentence, localClock } from '../../../core/recordings/collection-gaps';
import { callIfAllowed } from '../../components/permissions';
import { useQuery } from '../../api/hooks';
import type { FieldValue } from '../../../core/contracts/entities';
import { displayValue } from '../../../core/domain/fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { StateBadge } from '../projects/StateBadge';
import type { ProjectContext } from '../types';
import { AlertList } from '../projects/AlertList';
import { useRunner } from './common';
import { plural } from '../../components/text';
import { projectWritable } from '../../../core/domain/project-writable';

/* ----------------------------------------------------------------------------------------------- Source (RD-3c) */

/** Lectures qui servent à la source des propositions d'une réunion (toutes facultatives : sans droit, rien n'est dit). */
export interface SourceData {
  captures: CaptureWindow[];
  /** Journal de séance utile à l'enregistrement retenu (`meetings.minutesSource`), avec l'heure et les intervalles de sa capture. */
  entries: SessionLogEntry[];
  capture: SessionCaptureTiming | null;
  selectedRecordingId: string | null;
  /** Version retenue du texte (passages et citations propres au poste), `null` si aucune. */
  transcript: { version: number; segments: Timed[]; excerpts: { proposalId: string; excerpt: string }[]; hasTimings: boolean } | null;
}

export interface SourceView {
  sentence: string;
  /** Passage à ouvrir dans le texte parlé, ou la raison pour laquelle aucun ne l'est. */
  passage: { recordingId: string; range: PassageRange } | null;
  note: string | null;
}

/** Instant dit tel quel : jamais une heure inventée. */
export function instantText(i: ProposalInstant): string | null {
  switch (i.kind) {
    case 'at':
      return `à ${durationClock(i.ms)} de l’enregistrement`;
    case 'before_capture':
      return 'avant le début de l’enregistrement (instant inconnu)';
    case 'in_gap':
      return `instant inconnu — ${gapSentence(i.gap)}`;
    case 'after_interruption':
      return 'instant inconnu (après une interruption de l’enregistrement)';
    case 'after_end':
      return 'après la fin de l’enregistrement (instant inconnu)';
    case 'no_record':
      return 'instant inconnu (enregistrement sans relevé des pauses)';
    default:
      return null;
  }
}

/** « pendant « COPIL-v2.pdf », diapositive 4 (empreinte 3f2a1b2c3d4e) ». */
export function pieceText(p: PieceShown): string {
  const name = p.fileName ? `« ${p.fileName} »` : 'une pièce de la réunion';
  return `pendant ${name}${p.slide ? `, diapositive ${p.slide}` : ''}${p.sha256 ? ` (empreinte ${p.sha256.slice(0, 12)})` : ''}`;
}

export const PASSAGE_NOT_TRANSCRIBED = 'Texte de cet enregistrement non disponible ici : transcrivez-le, ou retenez-le dans « Compte rendu ».';
export const NO_PASSAGE_AT = 'Aucun passage du texte autour de cet instant.';

/** Source d'une proposition (pur) ; `null` si la réunion n'a rien qui la situe (ni capture, ni pièce, ni citation). */
export function proposalSourceView(mp: MeetingProposal, detail: Pick<MeetingDetail, 'agenda'>, data: SourceData): SourceView | null {
  const p = mp.proposal;
  const point = detail.agenda.find((a) => a.id === mp.agendaId);
  const pointText = point ? `point « ${point.title} »` : null;
  const excerpt = data.transcript?.excerpts.find((x) => x.proposalId === p.id);
  if (excerpt && data.transcript && data.selectedRecordingId) {
    const range = findQuote(data.transcript.segments, excerpt.excerpt);
    if (!range) return { sentence: `Source : citation de l’assistant — passage non retrouvé dans la version retenue du texte (version ${data.transcript.version}).`, passage: null, note: null };
    // Texte sans repère de temps : citation retrouvée, sans instant ni pièce (jamais « de 00:00:00 à 00:00:00 »).
    if (!data.transcript.hasTimings)
      return { sentence: `Source : citation retrouvée (texte sans repère de temps, version retenue ${data.transcript.version}).`, passage: { recordingId: data.selectedRecordingId, range }, note: null };
    const piece = data.capture ? pieceAtMs(data.entries, data.capture, range.startMs) : null;
    const parts = [`citation retrouvée de ${durationClock(range.startMs)} à ${durationClock(range.endMs)} de l’enregistrement (version retenue ${data.transcript.version})`, piece ? pieceText(piece) : null];
    return { sentence: `Source : ${parts.filter(Boolean).join(', ')}.`, passage: { recordingId: data.selectedRecordingId, range }, note: null };
  }
  if (p.sourceKind === 'ai') return null;
  const instant = proposalInstant(p.createdAt, data.captures);
  const piece = pieceAt(mp.presented, data.entries, p.createdAt);
  if (instant.kind === 'none' && !piece) return null;
  // Heure seule le jour d'une capture ; sinon la date aussi (proposition faite en préparation, des jours avant).
  const day = (iso: string) => new Date(iso).toDateString();
  const sameDay = data.captures.some((c) => day(c.startedAt) === day(p.createdAt));
  const parts = [sameDay ? `proposée à ${localClock(p.createdAt)}` : `proposée le ${formatDateTime(p.createdAt)}`, instantText(instant), pointText, piece ? pieceText(piece) : null];
  const sentence = `Source : ${parts.filter(Boolean).join(', ')}.`;
  if (instant.kind !== 'at') return { sentence, passage: null, note: null };
  if (instant.recordingId !== data.selectedRecordingId || !data.transcript) return { sentence, passage: null, note: PASSAGE_NOT_TRANSCRIBED };
  const range = passageAround(data.transcript.segments, instant.ms);
  return range ? { sentence, passage: { recordingId: instant.recordingId, range }, note: null } : { sentence, passage: null, note: NO_PASSAGE_AT };
}

/** Lit les captures, la source du compte rendu et la version retenue du texte, une fois pour toutes les propositions. */
export function useSourceData(detail: MeetingDetail, projectId: string): SourceData | null {
  const meetingId = detail.meeting.id;
  const any = detail.proposals.length > 0;
  const caps = useQuery(() => (any ? callIfAllowed('recordings.captures', { meetingId }, projectId) : Promise.resolve(null)), [meetingId, any]);
  const src = useQuery(() => (any ? callIfAllowed('meetings.minutesSource', { meetingId }, projectId) : Promise.resolve(null)), [meetingId, any]);
  const selected = src.data?.recordings.find((r) => r.recordingId === src.data?.selectedRecordingId) ?? null;
  const tr = useQuery(() => (selected ? callIfAllowed('recordings.transcript', { id: selected.transcriptId }, projectId) : Promise.resolve(null)), [selected?.transcriptId ?? '']);
  if (!any || (!caps.data && !src.data)) return null;
  const t = tr.data && !tr.data.deletedAt ? tr.data : null;
  return {
    captures: (caps.data ?? []).map((c) => ({ recordingId: c.recordingId, startedAt: c.startedAt, endedAt: c.endedAt, gaps: c.gaps ?? null })),
    entries: src.data?.session?.entries ?? [],
    capture: src.data?.session?.capture ?? null,
    selectedRecordingId: src.data?.selectedRecordingId ?? null,
    // Repères de temps : la règle du service (`hasTimings` de l'enregistrement retenu), jamais recalculée ici.
    transcript: t && selected ? { version: t.version, segments: t.segments, excerpts: t.excerpts, hasTimings: selected.hasTimings } : null,
  };
}

export function ProposalSourceLine({ view, onReadPassage }: { view: SourceView; onReadPassage?: (recordingId: string, range: PassageRange) => void }) {
  return (
    <p className="small meetings-proposal-source" data-proposal-source>
      {view.sentence}{' '}
      {view.passage && onReadPassage && (
        <Button size="sm" variant="ghost" onClick={() => onReadPassage(view.passage!.recordingId, view.passage!.range)}>
          Lire le passage
        </Button>
      )}
      {view.note && <span className="muted"> {view.note}</span>}
    </p>
  );
}

function AcceptDialog({ mp, ctx, onClose }: { mp: MeetingProposal; ctx: ProjectContext; onClose: () => void }) {
  const p = mp.proposal;
  const type = findType(ctx.method.definition, p.targetTypeKey);
  const [title, setTitle] = useState(p.payload.title);
  const [values, setValues] = useState<Record<string, FieldValue>>(p.payload.fields);
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(mp.alerts.length === 0);
  const { run, error, busy } = useRunner();
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fields: Record<string, FieldValue> = {};
    for (const f of type?.fields ?? []) {
      const before = p.payload.fields[f.key] ?? null;
      const after = values[f.key] ?? null;
      if (JSON.stringify(before) !== JSON.stringify(after)) fields[f.key] = after === '' ? null : after;
    }
    const r = await run(
      () =>
        call('meetings.acceptProposal', {
          id: p.id,
          overrides: { ...(title.trim() !== p.payload.title ? { title } : {}), fields },
          ...(note.trim() ? { note } : {}),
        }),
      (x) => `Proposition acceptée avec modifications : ${x.item.ref}`,
    );
    if (r) onClose();
  };

  return (
    <Modal
      title={`Modifier puis accepter — ${type?.label ?? p.targetTypeKey}`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-accept" disabled={busy || !title.trim() || !checked}>
            Accepter avec ces modifications
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <AlertList alerts={mp.alerts} ctx={ctx} />
      {mp.alerts.length > 0 && (
        <label className="checkbox">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          J’ai vérifié les alertes ci-dessus
        </label>
      )}
      <form id="meetings-accept" onSubmit={submit}>
        <FormField label={type?.titleLabel ?? 'Intitulé'} htmlFor="meetings-acc-title" required error={issues.get('title')}>
          <input id="meetings-acc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} />
        </FormField>
        <div className="form-grid">
          {(type?.fields ?? []).map((f) => (
            <div key={f.key} className={f.type === 'longtext' || f.type === 'multienum' ? 'span-2' : ''}>
              <FormField label={f.label} htmlFor={`meetings-acc-f-${f.key}`} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                <FieldInput
                  def={f}
                  id={`meetings-acc-f-${f.key}`}
                  value={values[f.key]}
                  onChange={(v) => setValues({ ...values, [f.key]: v })}
                  referenceOptions={ctx.items.filter((i) => i.typeKey === f.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
                />
              </FormField>
            </div>
          ))}
        </div>
        <FormField label="Note de validation (facultative)" htmlFor="meetings-acc-note">
          <input id="meetings-acc-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
        </FormField>
      </form>
    </Modal>
  );
}

function PendingCard({ mp, detail, ctx, source, onReadPassage }: { mp: MeetingProposal; detail: MeetingDetail; ctx: ProjectContext; source: SourceData | null; onReadPassage?: ((recordingId: string, range: PassageRange) => void) | undefined }) {
  const p = mp.proposal;
  const def = ctx.method.definition;
  const type = findType(def, p.targetTypeKey);
  const point = detail.agenda.find((a) => a.id === mp.agendaId);
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const { run, error, busy } = useRunner();
  const writable = projectWritable(ctx.project);
  const fields = (type?.fields ?? []).filter((f) => p.payload.fields[f.key] !== undefined && p.payload.fields[f.key] !== null);

  const reject = async (e: FormEvent) => {
    e.preventDefault();
    await run(() => call('meetings.rejectProposal', { id: p.id, reason }), 'Proposition rejetée');
  };

  return (
    <li className="meetings-proposal" data-proposal-title={p.payload.title}>
      <div className="meetings-proposal-head">
        <Badge tone="info">Proposition · {type?.label ?? p.targetTypeKey}</Badge>
        <strong>{p.payload.title}</strong>
      </div>
      {fields.length > 0 && (
        <dl className="meetings-fields small">
          {fields.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{displayValue(f, p.payload.fields[f.key])}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="small muted">
        Proposition de {p.createdBy} le {formatDateTime(p.createdAt)}
        {point ? ` depuis le point « ${point.title} »` : ''}
      </div>
      {p.sourceExcerpt && (
        <blockquote className="meetings-excerpt">
          <span className="sr-only">Extrait source : </span>
          {p.sourceExcerpt}
        </blockquote>
      )}
      {sourceLine(mp, detail, source, onReadPassage)}
      <AlertList alerts={mp.alerts} ctx={ctx} />
      <ErrorBanner error={error} />
      {writable && !rejecting && !confirming && (
        <div className="meetings-proposal-tools">
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() => (mp.alerts.length > 0 ? setConfirming(true) : void run(() => call('meetings.acceptProposal', { id: p.id }), (r) => `Proposition acceptée : ${r.item.ref}`))}
          >
            Accepter
          </Button>
          <Button size="sm" disabled={busy} onClick={() => setEditing(true)}>
            Modifier puis accepter
          </Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => setRejecting(true)}>
            Rejeter
          </Button>
        </div>
      )}
      {confirming && (
        <div className="comment-box" role="group" aria-label="Confirmation de l’acceptation">
          <p className="small">
            {plural(mp.alerts.length, 'alerte signalée', 'alertes signalées')} ci-dessus. L’acceptation créera l’élément officiel : confirmez que vous les avez vérifiées.
          </p>
          <Button
            size="sm"
            variant="primary"
            disabled={busy}
            onClick={() => void run(() => call('meetings.acceptProposal', { id: p.id, note: `Acceptée après vérification de ${plural(mp.alerts.length, 'alerte', 'alertes')}` }), (r) => `Proposition acceptée : ${r.item.ref}`)}
          >
            J’ai vérifié : accepter
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Annuler
          </Button>
        </div>
      )}
      {rejecting && (
        <form className="comment-box" onSubmit={reject}>
          <FormField label="Motif du rejet" htmlFor={`meetings-rej-${p.id}`} required>
            <textarea id={`meetings-rej-${p.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
          </FormField>
          <Button size="sm" variant="danger" type="submit" disabled={busy || !reason.trim()}>
            Confirmer le rejet
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>
            Annuler
          </Button>
        </form>
      )}
      {editing && <AcceptDialog mp={mp} ctx={ctx} onClose={() => setEditing(false)} />}
    </li>
  );
}

function sourceLine(mp: MeetingProposal, detail: MeetingDetail, source: SourceData | null, onReadPassage?: (recordingId: string, range: PassageRange) => void) {
  const view = source ? proposalSourceView(mp, detail, source) : null;
  return view ? <ProposalSourceLine view={view} {...(onReadPassage ? { onReadPassage } : {})} /> : null;
}

export function ReviewPanel({ detail, ctx, onReadPassage }: { detail: MeetingDetail; ctx: ProjectContext; onReadPassage?: (recordingId: string, range: PassageRange) => void }) {
  const def = ctx.method.definition;
  const source = useSourceData(detail, ctx.project.id);
  const pending = detail.proposals.filter((p) => p.proposal.status === 'pending');
  const processed = detail.proposals.filter((p) => p.proposal.status !== 'pending');
  return (
    <div className="meetings-review">
      <section className="meetings-block" aria-labelledby="meetings-pending-h">
        <h3 id="meetings-pending-h">Propositions en attente ({pending.length})</h3>
        {pending.length === 0 ? (
          <EmptyState title="Aucune proposition en attente">Les propositions se font depuis les notes, dans l’étape « Tenue ».</EmptyState>
        ) : (
          <ul className="meetings-proposals">
            {pending.map((mp) => (
              <PendingCard key={mp.proposal.id} mp={mp} detail={detail} ctx={ctx} source={source} onReadPassage={onReadPassage} />
            ))}
          </ul>
        )}
      </section>

      {processed.length > 0 && (
        <section className="meetings-block" aria-labelledby="meetings-processed-h">
          <h3 id="meetings-processed-h">Propositions examinées</h3>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Décision</th>
                <th scope="col">Proposition</th>
                <th scope="col">Examinée par</th>
                <th scope="col">Motif ou note</th>
              </tr>
            </thead>
            <tbody>
              {processed.map((mp) => {
                const { proposal: p, resultItem } = mp;
                return (
                <tr key={p.id} data-proposal-title={p.payload.title}>
                  <td>
                    {p.status === 'accepted' ? <Badge tone="success">Acceptée</Badge> : <Badge tone="warning">Rejetée</Badge>}
                    {resultItem && (
                      <>
                        {' '}
                        <button type="button" className="link-button" onClick={() => ctx.openItem(resultItem.id)}>
                          {resultItem.ref}
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    [{findType(def, p.targetTypeKey)?.label ?? p.targetTypeKey}] {p.payload.title}
                    {p.sourceExcerpt && <div className="small muted">Extrait source : « {p.sourceExcerpt} »</div>}
                    {sourceLine(mp, detail, source, onReadPassage)}
                  </td>
                  <td>
                    {p.decidedBy} {p.decidedAt ? `le ${formatDateTime(p.decidedAt)}` : ''}
                    {resultItem?.origin.kind === 'proposal' && resultItem.origin.modified && <div className="small">Modifiée avant validation</div>}
                  </td>
                  <td>{p.decisionNote ?? '—'}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      <section className="meetings-block" aria-labelledby="meetings-produced-h">
        <h3 id="meetings-produced-h">Éléments produits par cette réunion ({detail.produced.length})</h3>
        {/* UI-13 : les suites se retrouvent aussi dans « Travail » — même objet, même référence. */}
        <p className="small muted">
          Chaque proposition acceptée devient un élément du projet : on le retrouve dans les vues de la famille « Travail » (actions, décisions…).
        </p>
        {detail.produced.length === 0 ? (
          <p className="muted">Aucun élément accepté pour l’instant.</p>
        ) : (
          <ul className="meetings-produced">
            {detail.produced.map((i) => (
              <li key={i.id} data-item-ref={i.ref}>
                <button type="button" className="link-button" onClick={() => ctx.openItem(i.id)}>
                  <span className="ref">{i.ref}</span> {i.title}
                </button>{' '}
                <span className="muted small">{findType(def, i.typeKey)?.label}</span> <StateBadge workflow={findWorkflow(def, i.typeKey)} state={i.state} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

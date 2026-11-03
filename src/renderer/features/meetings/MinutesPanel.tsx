/**
 * Compte rendu (UC-32) : brouillon généré par sections selon le type de réunion, corrigeable,
 * publié en version figée ; une correction publiée crée une nouvelle version motivée.
 */
import { useState } from 'react';
import type { MeetingDetail, MinutesDraft, MinutesVersion } from '../../../core/contracts/api/meetings';
import { changedSections } from '../../../core/meetings/minutes';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import { clearLocalCopy, readLocalCopy, useRunner, writeLocalCopy, type LocalCopy } from './common';
import { RecoveredBanner } from './RecoveredBanner';
import { MinutesMode } from './MinutesMode';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';

const CHANGE_LABELS = { modified: 'modifiée', added: 'ajoutée', removed: 'retirée' } as const;

/** Corrections non enregistrées retrouvées pour ce brouillon (copie de secours locale). */
function recoveredBodies(key: string, draft: MinutesDraft): { copy: LocalCopy; bodies: Record<string, string> } | null {
  const copy = readLocalCopy(key);
  if (!copy) return null;
  try {
    const bodies = JSON.parse(copy.value) as Record<string, string>;
    const useful = Object.entries(bodies).filter(([k, v]) => typeof v === 'string' && draft.sections.some((s) => s.key === k && s.body !== v));
    if (useful.length === 0) {
      clearLocalCopy(key);
      return null;
    }
    return { copy, bodies: Object.fromEntries(useful) };
  } catch {
    clearLocalCopy(key);
    return null;
  }
}

function DraftEditor({ detail, draft }: { detail: MeetingDetail; draft: MinutesDraft }) {
  const meetingId = detail.meeting.id;
  const localKey = `minutes:${meetingId}`;
  const [bodies, setBodiesState] = useState<Record<string, string>>({});
  const [recovered, setRecovered] = useState(() => recoveredBodies(localKey, draft));
  const [confirmRegen, setConfirmRegen] = useState(false);
  const [reason, setReason] = useState('');
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  const body = (key: string) => bodies[key] ?? draft.sections.find((s) => s.key === key)?.body ?? '';
  const changed = draft.sections.filter((s) => bodies[s.key] !== undefined && bodies[s.key] !== s.body);
  const last = detail.minutesVersions.at(-1);
  const nextVersion = (last?.version ?? 0) + 1;
  const isCorrection = !!last;
  const current = draft.sections.map((s) => ({ ...s, body: body(s.key).replace(/\s+$/u, '') }));
  const diff = changedSections(last?.sections, current);
  const nothingToPublish = isCorrection && diff.length === 0;

  const setBodies = (next: Record<string, string>) => {
    setBodiesState(next);
    const pending = Object.fromEntries(Object.entries(next).filter(([k, v]) => draft.sections.find((s) => s.key === k)?.body !== v));
    if (Object.keys(pending).length) writeLocalCopy(localKey, JSON.stringify(pending));
    else clearLocalCopy(localKey);
  };
  const save = async () => {
    const r = await run(() => call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: changed.map((s) => ({ key: s.key, body: bodies[s.key]! })) }), 'Corrections enregistrées');
    if (r) {
      clearLocalCopy(localKey);
      setBodiesState({});
    }
    return r;
  };
  const regenerate = async () => {
    if (await run(() => call('meetings.generateMinutes', { meetingId }), 'Brouillon régénéré à partir de la réunion')) {
      clearLocalCopy(localKey);
      setBodiesState({});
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
        Généré le {formatDateTime(draft.generatedAt)} ; dernière modification par {draft.updatedBy} le {formatDateTime(draft.updatedAt)}. {' '}
        {!editable
          ? `Brouillon en lecture seule : ${detail.category === 'cancelled' ? 'la réunion est annulée' : 'le projet est clôturé, archivé ou rendu depuis ce poste'}.`
          : last
            ? 'Corriger le brouillon ne modifie aucune version publiée.'
            : 'Le brouillon reste corrigeable jusqu’à sa publication.'}
      </p>
      <ErrorBanner error={error} />
      {draft.sourceChanged === true && editable && (
        <div className="meetings-confirm" role="alert" data-source-changed>
          Données modifiées depuis la génération du brouillon : la publication est refusée tant que le compte rendu n’est pas régénéré. Utilisez « Régénérer à partir de la réunion »
          {last ? ` ; la version ${last.version} publiée reste conservée` : ''}.
        </div>
      )}
      {recovered && editable && (
        <RecoveredBanner
          what={`corrections du compte rendu (${plural(Object.keys(recovered.bodies).length, 'section', 'sections')})`}
          copy={recovered.copy}
          onRestore={() => {
            setBodies({ ...bodies, ...recovered.bodies });
            setRecovered(null);
          }}
          onDiscard={() => {
            clearLocalCopy(localKey);
            setRecovered(null);
          }}
        />
      )}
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
          <div className="meetings-publish-info small" role="status" data-publish-info>
            {last ? (
              <>
                La version {last.version} est publiée et figée ({formatDateTime(last.publishedAt)}, {last.publishedBy}) : corriger le brouillon ne la
                modifie pas. Publier crée la version {nextVersion} ; la version {last.version} reste consultable telle quelle.{' '}
                {nothingToPublish
                  ? `Aucune différence avec la version ${last.version} : rien à publier.`
                  : `Sections qui changeront : ${diff.map((d) => `${d.title} (${CHANGE_LABELS[d.change]})`).join(', ')}.`}
              </>
            ) : (
              <>Première publication : la version 1 sera figée ; toute correction ultérieure créera une nouvelle version.</>
            )}
          </div>
          <div className="meetings-publish">
            {isCorrection && !nothingToPublish && (
              <FormField label="Motif de la correction" htmlFor="meetings-min-reason" required hint={`La version ${nextVersion - 1} reste consultable telle quelle.`}>
                <input id="meetings-min-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
              </FormField>
            )}
            <Button variant="primary" disabled={busy || nothingToPublish || draft.sourceChanged === true || (isCorrection && !reason.trim())} onClick={() => void publish()}>
              Publier la version {nextVersion}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** Export d'une version publiée (SCR-A5) : copie rangée dans la réunion, ou fichier à un emplacement choisi hors de l'espace (R-41). */
function VersionExport({ detail, version }: { detail: MeetingDetail; version: MinutesVersion }) {
  const { run, error, busy } = useRunner();
  const toast = useToast();
  const meetingId = detail.meeting.id;
  const [format, setFormat] = useState<'html' | 'docx'>('html');
  const docx = format === 'docx';
  const store = () => run(() => call('meetings.exportMinutes', { meetingId, version: version.version, format }), (r) => `Copie rangée dans la réunion : ${r.fileName}`);
  const saveAs = async () => {
    const r = await run(
      async () => {
        const target = await call('shell.chooseSaveTarget', {
          title: `Enregistrer le compte rendu (version ${version.version})`,
          defaultPath: `CR-${detail.meeting.ref}-v${version.version}.${format}`,
          filters: [docx ? { name: 'Document Word (DOCX)', extensions: ['docx'] } : { name: 'Page web (HTML)', extensions: ['html'] }],
        });
        if (!target) return null;
        return call('meetings.exportMinutes', { meetingId, version: version.version, format, targetPath: target.path, overwrite: target.replaceConfirmed });
      },
    );
    if (r) toast.success(`Compte rendu enregistré : ${r.written?.path ?? r.fileName}`);
  };
  return (
    <div className="meetings-version-export">
      <label>
        Format{' '}
        <select value={format} onChange={(e) => setFormat(e.target.value === 'docx' ? 'docx' : 'html')} disabled={busy}>
          <option value="html">Page web (HTML)</option>
          <option value="docx">Document Word (DOCX)</option>
        </select>
      </label>{' '}
      <Button disabled={busy || !detail.editable.content} onClick={() => void store()}>
        Ranger dans la réunion
      </Button>{' '}
      <Button disabled={busy} onClick={() => void saveAs()}>
        Enregistrer sous…
      </Button>
      <ErrorBanner error={error} />
    </div>
  );
}

export function MinutesPanel({ detail: loaded }: { detail: MeetingDetail }) {
  const { run, error, busy } = useRunner();
  // Le choix du compte rendu et les repères sont propres au poste et sans événement : après un changement, le bandeau
  // « Données modifiées » est relu ici (même révision de brouillon seulement).
  const [stamp, setStamp] = useState(0);
  const fresh = useQuery(() => (stamp > 0 ? call('meetings.get', { meetingId: loaded.meeting.id }) : Promise.resolve(null)), [stamp, loaded.meeting.id]);
  const freshDraft = fresh.data?.minutesDraft;
  const detail: MeetingDetail =
    stamp > 0 && freshDraft && loaded.minutesDraft && freshDraft.rev === loaded.minutesDraft.rev ? { ...loaded, minutesDraft: { ...loaded.minutesDraft, sourceChanged: freshDraft.sourceChanged } } : loaded;
  const draft = detail.minutesDraft;
  const versions = [...detail.minutesVersions].reverse();
  // Le brouillon est généré à la clôture par le crochet du module (SCR-A2b) ; en cas d'échec, le bouton « Générer le
  // brouillon » ci-dessous relance.
  return (
    <div className="meetings-minutes">
      <MinutesMode detail={detail} onChanged={() => setStamp((n) => n + 1)} />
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
              <VersionExport detail={detail} version={v} />
            </details>
          ))
        )}
      </section>
    </div>
  );
}

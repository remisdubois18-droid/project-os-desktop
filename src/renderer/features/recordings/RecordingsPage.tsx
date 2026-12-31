/**
 * Section d'espace « Enregistrements » (UC-30, UC-31 ; R-31) : notice aux participants et conservation (audio,
 * transcription : règles séparées, 6 mois après le compte rendu proposés à la mise en route (D-1251), aperçu, application explicite) ; par réunion : accord
 * d'enregistrement, import d'un fichier audio, transcription (aperçu des données envoyées, accord pour chaque envoi),
 * extraction d'actions en propositions à valider. La capture du micro se fait dans le panneau de la réunion
 * (`MeetingRecordingPanel`).
 */
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { CaptureSummary, RecordingConsentState, RecordingNotice, RetentionRule, RecordingSummary, RetentionKind, RetentionPreview, RetentionStart, TranscriptDetail, TranscriptSummary, ExtractionPreview } from '../../../core/contracts/api/recordings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner, formatDateTime } from '../../components/ui';
import { LeftAfterWithdrawal, RecordingFiles } from './RemoveRecording';
import { VoicesStep } from './VoicesStep';
import { TranscriptExcerpts } from './TranscriptExcerpts';
import { DEFAULT_NOTICE, NoticeSummary, placeholdersSentence } from './NoticeStep';
import { AnonymizedPreview } from '../../components/ai-preview/AnonymizedPreview';
import { rubriqueLabel } from './transcription-rubrique';
import { takeFreshResult, TranscribeStep, type Access } from './TranscribeStep';
import { EMPTY_RESULT, REVIEW_SENTENCE } from './transcription-text';
import { partialView } from './transcription-progress';
import { plural } from '../../components/text';
import { DATA_KIND_LABELS, type DataKind } from '../../../core/providers/consent';
import { gapSentences } from '../../../core/recordings/collection-gaps';
import { formatDateFr } from '../../../core/domain/dates';
import { LEGAL_BASES, NOTICE_FIELD_LABELS, noticeToReview } from '../../../core/recordings/notice-default';
import { RECORDING_NOTICE_DAYS } from '../../../core/recordings/retention-notice';
import { RECORDING_NOTES, RETENTION_DEFAULT_DAYS, RETENTION_WITHOUT_MINUTES, noticeDurationSentence, retentionChoicePending, retentionDueSentence } from '../../../core/recordings/retention';
import { ErasedCopiesNotice } from '../../components/erased-copies';
import { RetentionFirstChoice } from './RetentionFirstChoice';
import { useRunner } from '../../components/use-runner';

function ConsentState({ st }: { st: RecordingConsentState }) {
  return st.inForce ? (
    <p className="small">
      Accord d’enregistrement de la réunion : <Badge tone="success">en vigueur</Badge> ({formatDateTime(st.at!)}, {st.by})
    </p>
  ) : (
    <p className="recordings-warning" role="alert">
      Accord d’enregistrement de la réunion {st.decision === 'withdrawn' ? 'retiré' : st.decision === 'refused' ? 'refusé' : 'absent'}
      {st.at ? ` (${formatDateTime(st.at)}, ${st.by})` : ''} : aucun envoi possible tant qu’il n’est pas de nouveau accordé.
    </p>
  );
}

const RETENTION_TITLES: Record<RetentionKind, string> = { audio: 'Audio des enregistrements', transcript: 'Transcriptions' };

/** `draft` : valeur de départ proposée quand aucune notice n'est enregistrée (brouillon de `notice-default.ts`). */
export function NoticeForm({ notice, draft, duration, onSaved }: { notice: RecordingNotice | null; draft?: RecordingNotice | undefined; duration?: string | undefined; onSaved: () => void }) {
  const uid = useId();
  const [n, setN] = useState<RecordingNotice>((notice && noticeToReview(notice)) ?? draft ?? { purpose: '', controller: '', recipients: '', contact: '', other: '' });
  // D-1523 : la base légale est à choisir ; vidée, elle l'est encore. Les phrases proposées restent là tant qu'aucune n'a été réécrite.
  const basis = n.legalBasis?.trim() || DEFAULT_NOTICE.legalBasis!;
  const todo = placeholdersSentence({ ...n, legalBasis: basis });
  const { busy, error, run } = useRunner();
  const field = (key: keyof RecordingNotice, label: string, rows = 2, hint?: string) => (
    <FormField label={label} htmlFor={`${uid}-${key}`} hint={hint}>
      <textarea id={`${uid}-${key}`} rows={rows} value={n[key] ?? ''} onChange={(e) => setN({ ...n, [key]: e.target.value })} />
    </FormField>
  );
  return (
    <fieldset className="recordings-box">
      <legend>Notice aux participants</legend>
      <p className="muted small">Rédigée par votre organisation (Project OS ne fournit aucun texte juridique) ; affichée avant chaque accord d’enregistrement.</p>
      <ErrorBanner error={error} />
      {field('purpose', 'Finalité')}
      {field('legalBasis', NOTICE_FIELD_LABELS.legalBasis, 2, 'À vérifier avec votre délégué à la protection des données. Entre une personne et son employeur ou son administration, l’accord est fragile : il doit pouvoir être refusé sans conséquence.')}
      {(basis === DEFAULT_NOTICE.legalBasis || LEGAL_BASES.some((b) => b.text === basis)) && (
        <div className="recordings-actions" role="group" aria-label="Choisir la base légale">
          {LEGAL_BASES.map((b) => (
            <Button
              key={b.label}
              size="sm"
              aria-pressed={basis === b.text}
              onClick={() => {
                setN({ ...n, legalBasis: b.text });
                document.getElementById(`${uid}-legalBasis`)?.focus();
              }}
            >
              {b.label}
            </Button>
          ))}
        </div>
      )}
      {field('controller', 'Responsable', 1)}
      {field('recipients', 'Destinataires (dont un moteur de transcription externe, s’il est utilisé)')}
      {duration && (
        <p className="small" data-notice-duration>
          <strong>Durée de conservation :</strong> {duration} Cette phrase suit vos règles de conservation et s’ajoute seule à la notice.
        </p>
      )}
      {field('contact', 'À qui s’adresser', 2)}
      {field('rights', NOTICE_FIELD_LABELS.rights, 3)}
      {field('other', 'Autres informations', 2)}
      {todo && (
        <p className="small transcription-warning" role="status">
          {todo}
        </p>
      )}
      <Button data-shortcut="save" disabled={busy || !!todo} onClick={() => run(async () => void (await call('recordings.setNotice', { notice: n }), onSaved()))}>
        Enregistrer la notice
      </Button>
    </fieldset>
  );
}

function RetentionBlock({ kind, rule, onSaved }: { kind: RetentionKind; rule: RetentionRule; onSaved: () => void }) {
  const { days, justification } = rule;
  const uid = useId();
  // D-421, D-1251 : règle jamais choisie → 6 mois (180 jours) après le compte rendu proposés dans le champ ; rien n'est enregistré sans « Enregistrer la règle ».
  const never = rule.setAt === null;
  const [d, setD] = useState(days === null ? (never ? String(RETENTION_DEFAULT_DAYS) : '') : String(days));
  const [from, setFrom] = useState(rule.from);
  const [j, setJ] = useState(justification ?? '');
  const [preview, setPreview] = useState<RetentionPreview | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [erasedAt, setErasedAt] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  return (
    <fieldset className="recordings-box" data-retention={kind}>
      <legend>Conservation — {RETENTION_TITLES[kind]}</legend>
      <p className="small">
        Règle en vigueur : <strong>{days === null ? 'aucune (rien n’est supprimé)' : `${plural(days, 'jour', 'jours')}${rule.from === 'minutes' ? ' après le compte rendu' : ''}`}</strong>
        {justification ? ` — « ${justification} »` : ''}
      </p>
      <ErrorBanner error={error} />
      <div className="recordings-row">
        <FormField label="Durée (jours) — vide : aucune règle" htmlFor={`${uid}-days`}>
          <input id={`${uid}-days`} type="number" min={1} value={d} onChange={(e) => setD(e.target.value)} />
        </FormField>
        <FormField label="Compter à partir de" htmlFor={`${uid}-from`} hint={from === 'minutes' ? RETENTION_WITHOUT_MINUTES : undefined}>
          <select id={`${uid}-from`} value={from} onChange={(e) => setFrom(e.target.value as RetentionStart)}>
            <option value="minutes">La publication du compte rendu</option>
            <option value="created">{kind === 'audio' ? 'L’enregistrement' : 'La transcription'}</option>
          </select>
        </FormField>
        <FormField label="Justification (finalité)" htmlFor={`${uid}-just`}>
          <input id={`${uid}-just`} value={j} onChange={(e) => setJ(e.target.value)} />
        </FormField>
      </div>
      <div className="recordings-actions">
        <Button
          disabled={busy}
          onClick={() =>
            run(async () => {
              await call('recordings.setRetention', { kind, days: d.trim() ? Number(d) : null, from, ...(j.trim() ? { justification: j.trim() } : {}) });
              setPreview(null);
              onSaved();
            })
          }
        >
          Enregistrer la règle
        </Button>
        <Button disabled={busy} onClick={() => run(async () => setPreview(await call('recordings.previewRetention', { kind })))}>
          Aperçu de ce qui serait supprimé
        </Button>
      </div>
      {preview && (
        <div className="recordings-preview" aria-label={`Aperçu de la conservation : ${RETENTION_TITLES[kind]}`}>
          {preview.held > 0 && (
            <p className="small" data-retention-held>
              {plural(preview.held, 'élément dépasse la durée et reste gardé', 'éléments dépassent la durée et restent gardés')} : le projet est gelé (rubrique « Durées de conservation »).
            </p>
          )}
          {preview.candidates.length === 0 ? (
            <>
              <p className="small">Rien ne serait supprimé maintenant. Les suppressions physiques déjà demandées et en attente peuvent être réessayées.</p>
              {kind === 'audio' && preview.rule.days !== null && <Button disabled={busy} onClick={() => run(async () => {
                const r = await call('recordings.applyRetention', { kind, fingerprint: preview.fingerprint });
                setDone(r.pending ? `${plural(r.pending, 'suppression physique encore en attente', 'suppressions physiques encore en attente')} sur ce poste.` : 'Aucune suppression physique en attente sur ce poste.');
                setPreview(null);
                onSaved();
              })}>Réessayer les suppressions en attente</Button>}
            </>
          ) : (
            <>
              <ul className="small">
                {preview.candidates.map((c) => (
                  <li key={c.id}>
                    {c.meetingTitle} — {c.label} ({formatDateTime(c.createdAt)})
                  </li>
                ))}
              </ul>
              <p className="small muted">
                Les sauvegardes déjà faites ne sont pas modifiées.{' '}
                {kind === 'audio'
                  ? 'Le fichier audio est supprimé par le système de fichiers, sans écrasement de ses octets sur le disque.'
                  : 'Le texte est effacé de la base de l’Espace de travail (effacement sécurisé).'}
              </p>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await call('recordings.applyRetention', { kind, fingerprint: preview.fingerprint });
                    if (r.deleted > 0) setErasedAt(r.at);
                    setDone(`${plural(r.deleted, 'élément supprimé', 'éléments supprimés')}.${r.pending ? ` ${plural(r.pending, 'suppression physique encore en attente', 'suppressions physiques encore en attente')} sur ce poste ; réessayez après avoir rétabli l’accès au fichier.` : ''}`);
                    setPreview(null);
                    onSaved();
                  })
                }
              >
                Appliquer la règle ({plural(preview.candidates.length, 'élément', 'éléments')})
              </Button>
            </>
          )}
        </div>
      )}
      {done && <p role="status">{done}</p>}
      {erasedAt && <ErasedCopiesNotice key={erasedAt} at={erasedAt} onClose={() => setErasedAt(null)} />}
      <div className="recordings-auto" data-auto={rule.auto ? 'oui' : 'non'}>
        {rule.auto ? (
          <>
            <p className="small">
              Application automatique <strong>activée</strong> par {rule.auto.enabledBy} le {formatDateTime(rule.auto.enabledAt)} : la règle s’applique à chaque ouverture de l’Espace de travail, après une annonce à l’écran au moins {RECORDING_NOTICE_DAYS} jours avant.
              {rule.lastAutoRun ? ` Dernière application : ${formatDateTime(rule.lastAutoRun.at)}, ${plural(rule.lastAutoRun.deleted, 'élément supprimé', 'éléments supprimés')}.` : ''}
            </p>
            <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('recordings.setAutoRetention', { kind, enabled: false }), onSaved()))}>
              Désactiver l’application automatique
            </Button>
          </>
        ) : (
          <>
            <p className="small muted">Application automatique : désactivée. Pour l’activer, revoyez d’abord l’aperçu ci-dessus.</p>
            {days !== null && preview && (
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await call('recordings.setAutoRetention', { kind, enabled: true, fingerprint: preview.fingerprint });
                    setPreview(null);
                    onSaved();
                  })
                }
              >
                Activer l’application automatique (à chaque ouverture de l’Espace de travail)
              </Button>
            )}
          </>
        )}
      </div>
    </fieldset>
  );
}

/** Projet clôturé ou archivé (UC-22) : les écritures d'enregistrement sont refusées, les boutons sont grisés. */
export function projectReadOnly(status: string | undefined): boolean {
  return status !== undefined && status !== 'active';
}

export function ReadOnlyNote() {
  return <p className="small muted" role="status" data-project-readonly>Projet clôturé : lecture seule.</p>;
}

/** Libellés courts des genres de données d'un écart d'accord (O-22) ; le reste reprend le libellé de l'accord. */
const GAP_LABELS: Partial<Record<DataKind, string>> = { 'meeting.transcription': 'la transcription d’une réunion' };

/**
 * Écarts entre l'accord de la connexion et la tâche « Réunion — actions » (`consentGaps` de l'aperçu, O-22) : l'envoi
 * serait refusé avant tout réseau ; l'aperçu le dit d'avance. Rien si l'accord couvre tout.
 */
export function ExtractionGapsNotice({ gaps }: { gaps: readonly DataKind[] }) {
  if (gaps.length === 0) return null;
  return (
    <div className="banner banner-warning" role="alert">
      Votre accord ne couvre pas : {gaps.map((k) => GAP_LABELS[k] ?? DATA_KIND_LABELS[k]).join(', ')}. L’envoi sera refusé tant que l’accord n’est pas renouvelé dans « {rubriqueLabel('providers', 'Services d’IA')} ».
    </div>
  );
}

/** Ce qui partira pour l'extraction : la liste dite par le serveur, puis le texte exact, comme dans l'onglet « Assistant IA ». */
export function ExtractionSent({ preview }: { preview: ExtractionPreview['assistant'] }) {
  return (
    <>
      <ul className="small">
        {preview.dataSent.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>
      <AnonymizedPreview preview={preview} />
    </>
  );
}

/**
 * Détail d'une transcription (texte, extraction d'actions). `afterText` : **point d'insertion unique** placé après le texte,
 * où C1 ou ORCH branche « Corriger le texte » à l'intégration (C2 n'ajoute aucun bouton de correction).
 */
export function TranscriptPanel({ transcriptId, projectId, recordingId, afterText }: { transcriptId: string; projectId: string; recordingId?: string; afterText?: ReactNode | ((t: TranscriptDetail) => ReactNode) }) {
  const uid = useId();
  const transcript = useQuery(() => call('recordings.transcript', { id: transcriptId }), [transcriptId]);
  const configs = useQuery(() => call('providers.list'), [], exceptProjectContent);
  const project = useQuery(() => call('projects.get', { id: projectId }), [projectId]);
  const assistants = (configs.data ?? []).filter((c) => c.enabled && c.capability === 'assistant');
  const types = (project.data?.method.definition.objectTypes ?? []).filter((t) => t.traits.includes('action'));
  const [configId, setConfigId] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const [preview, setPreview] = useState<ExtractionPreview | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  const t: TranscriptDetail | undefined = transcript.data;
  const textRef = useRef<HTMLParagraphElement>(null);
  // Intervenant montré seulement quand le fichier l'a marqué (r1-sources) ; un passage sans intervenant garde son texte seul.
  const withSpeakers = !!t && t.segments.some((x) => !!x.speaker);
  const [copied, setCopied] = useState<string | null>(null);
  // Résultat produit à l'écran à l'instant : le focus lui est rendu (lecteurs d'écran, clavier).
  useEffect(() => {
    if (t && recordingId && takeFreshResult(recordingId)) textRef.current?.focus();
  }, [t?.id]);
  if (!t) return transcript.failed ? null : <Spinner />;
  const readOnly = projectReadOnly(project.data?.project.status);
  const input = { transcriptId, configId: configId || assistants[0]?.id || '', targetTypeKey: typeKey || types[0]?.key || '' };
  // Mandat D-288, rd-4g (RD-4g) : une transcription partielle est toujours signalée, avec sa fin.
  const partial = partialView(t);
  return (
    <div className="recordings-transcript" data-transcript={t.version} {...(partial ? { 'data-partial': t.partialUntilMs } : {})}>
      <p className="small" data-transcript-header>
        Transcription n° {t.version} — {t.characters} caractères — {formatDateTime(t.createdAt)} par {t.createdBy}
        {t.deletedAt ? (t.deletedBy === 'by_hand' ? ' — supprimée à la main' : ' — supprimée (conservation)') : ''}
        {partial && (
          <>
            {' '}
            <Badge tone="warning">{partial.badge}</Badge>
          </>
        )}
      </p>
      {t.retention && (
        <p className="small" data-retention-due="transcript">
          Transcription : {retentionDueSentence(t.retention, new Date())}
        </p>
      )}
      {partial && (
        <p className="small" role="note" data-partial-sentence>
          {partial.sentence}
        </p>
      )}
      <details className="small">
        <summary>Détails techniques</summary>
        <p className="transcription-technical">
          Valeurs enregistrées avec cette transcription : {t.providerLabel}, modèle « {t.model} », {t.destination}.
        </p>
      </details>
      {!t.deletedAt &&
        (t.text.trim() ? (
          <>
            <p className="recordings-text" ref={textRef} tabIndex={-1} data-transcript-text>
              {withSpeakers
                ? t.segments.map((x, i) => (
                    <span key={i} data-passage={i}>
                      {x.speaker ? (
                        <>
                          <strong data-speaker>{x.speaker}</strong> :{' '}
                        </>
                      ) : null}
                      {x.text}
                      <br />
                    </span>
                  ))
                : t.text}
            </p>
            <p className="small muted">{REVIEW_SENTENCE}</p>
            <div className="recordings-actions">
              <Button
                size="sm"
                onClick={async () => {
                  const r = await call('communications.copy', { projectId, text: t.text }).catch(() => null);
                  setCopied(r ? 'Texte copié.' : 'La copie n’est pas disponible ici : sélectionnez le texte à la main.');
                }}
              >
                Copier le texte
              </Button>
              {copied && (
                <span className="small" role="status">
                  {copied}
                </span>
              )}
            </div>
            {typeof afterText === 'function' ? afterText(t) : afterText}
          </>
        ) : (
          <p className="small" role="status" ref={textRef} tabIndex={-1}>
            {EMPTY_RESULT}
          </p>
        ))}
      <TranscriptExcerpts transcript={t} />
      {!t.deletedAt && (
        <fieldset className="recordings-box">
          <legend>Extraire des actions (propositions à valider)</legend>
          {readOnly && <ReadOnlyNote />}
          {assistants.length === 0 && !configs.data ? null : assistants.length === 0 ? (
            <p className="small muted">Aucun assistant activé (rubrique « {rubriqueLabel('providers', 'Services d’IA')} »).</p>
          ) : (
            <>
              <ErrorBanner error={error} />
              <div className="recordings-row">
                <FormField label="Assistant" htmlFor={`${uid}-a`}>
                  <select id={`${uid}-a`} value={input.configId} onChange={(e) => (setConfigId(e.target.value), setPreview(null))}>
                    {assistants.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} — {c.destination}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Type des propositions" htmlFor={`${uid}-t`}>
                  <select id={`${uid}-t`} value={input.targetTypeKey} onChange={(e) => (setTypeKey(e.target.value), setPreview(null))}>
                    {types.map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
              <Button disabled={busy || readOnly || !input.configId || !input.targetTypeKey} onClick={() => run(async () => setPreview(await call('recordings.previewExtraction', input)))}>
                Voir les données envoyées à l’assistant
              </Button>
              {preview && (
                <div className="recordings-preview" aria-label="Données envoyées à l’assistant">
                  <ConsentState st={preview.recordingConsent} />
                  <ExtractionGapsNotice gaps={preview.assistant.consentGaps} />
                  <p className="small">
                    Destination : <strong>{preview.assistant.config.destination}</strong> — {preview.assistant.size} caractères
                    {preview.assistant.requests.length > 1 ? ` en ${preview.assistant.requests.length} parties` : ''}.
                  </p>
                  <ExtractionSent preview={preview.assistant} />
                  {preview.previous.length > 0 && (
                    <div className="banner banner-warning" role="alert">
                      Des actions ont déjà été extraites de cette version :{' '}
                      {preview.previous.map((x) => `${formatDateTime(x.at)} par ${x.by} (${plural(x.proposals, 'proposition', 'propositions')})`).join(' ; ')}.
                      <label className="recordings-check">
                        <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} /> Recommencer quand même (risque de doublons)
                      </label>
                    </div>
                  )}
                  <Button
                    variant="primary"
                    disabled={busy || readOnly || !preview.recordingConsent.inForce || (preview.previous.length > 0 && !repeat)}
                    onClick={() =>
                      run(async () => {
                        const r = await call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint, ...(repeat ? { confirmRepeat: true } : {}) });
                        setResult(
                          r.run.outcome === 'failed'
                            ? `Aucune proposition : ${r.run.error}`
                            : `${plural(r.proposals.length, 'proposition', 'propositions')} à valider (rubrique « Assistant IA » du projet). Aucun élément n’a été créé.`,
                        );
                        setPreview(null);
                        setRepeat(false);
                        transcript.reload();
                      })
                    }
                  >
                    Envoyer à {preview.assistant.config.label}
                  </Button>
                </div>
              )}
              {result && <p role="status">{result}</p>}
            </>
          )}
        </fieldset>
      )}
    </div>
  );
}

/** Durée du son capté par le micro pour cet enregistrement (secondes) ; `null` : fichier importé. */
export function captureSecondsOf(captures: readonly Pick<CaptureSummary, 'recordingId' | 'seconds'>[], recordingId: string): number | null {
  return captures.find((c) => c.recordingId === recordingId)?.seconds ?? null;
}

/** Version reprise par une plus récente : mêmes mots avec d'autres intervenants, ou correction à la main de celle-ci. */
export const isRevised = (t: Pick<TranscriptSummary, 'version' | 'textSha256'>, all: readonly Pick<TranscriptSummary, 'version' | 'textSha256' | 'correctedFrom' | 'deletedAt'>[]): boolean =>
  all.some((x) => x.version > t.version && !x.deletedAt && (x.textSha256 === t.textSha256 || x.correctedFrom === t.version));

export function RecordingCard({
  rec,
  onChanged,
  compact,
  access,
  captureSeconds,
  lost,
}: {
  rec: RecordingSummary;
  onChanged: () => void;
  /** Dans le panneau « Transcription » de la réunion : ni partage, ni ligne d'état du moteur (le panneau la montre). */
  compact?: boolean;
  access?: Access;
  /** `captureSecondsOf` : un son du micro est dit « enregistré », un fichier « importé » (G-reunions-14). */
  captureSeconds?: number | null;
  /** Ce que le disque n'a pas rendu de ce son, après une interruption. */
  lost?: string | null;
}) {
  const project = useQuery(() => call('projects.get', { id: rec.projectId }), [rec.projectId]);
  const own: Access = projectReadOnly(project.data?.project.status) ? 'project_closed' : 'ok';
  const imported = rec.source === 'transcript';
  const gaps = gapSentences(rec.gaps);
  const live = rec.transcripts.filter((t) => !t.replacedBy);
  const revised = live.filter((t) => isRevised(t, live));
  const current = live.filter((t) => !revised.includes(t));
  return (
    <li className="recordings-card" data-recording={rec.fileName} data-source={imported ? 'transcript' : 'audio'}>
      {imported ? (
        <>
          <p>
            <strong>{rec.fileName}</strong> — importée le {formatDateTime(rec.createdAt)} par {rec.createdBy} <Badge tone="info">Transcription importée (sans son)</Badge>
          </p>
          {rec.provenance && <p className="small" data-provenance>Provenance : {provenanceText(rec.provenance)}</p>}
        </>
      ) : (
        <p>
          <strong>{rec.fileName}</strong> — {Math.ceil(rec.size / 1024)} Ko — {captureSeconds == null ? 'importé' : 'enregistré'} le {formatDateTime(rec.createdAt)} par {rec.createdBy}{' '}
          {rec.audioDeletedAt && <AudioDeletedBadge rec={rec} />}
        </p>
      )}
      {gaps.length > 0 && (
        <ul className="small recordings-gaps" data-gaps>
          {gaps.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}
      {lost && (
        <p className="small" data-sound-lost>
          Attention : {lost}.
        </p>
      )}
      {rec.audioRetention && (
        <p className="small" data-retention-due="audio">
          Son : {retentionDueSentence(rec.audioRetention, new Date())}
        </p>
      )}
      {!imported && !rec.audioDeletedAt && <TranscribeStep rec={rec} access={access ?? own} captureSeconds={captureSeconds ?? null} showEngine={!compact} onChanged={onChanged} />}
      {current.map((t) => (
        <TranscriptPanel
          key={t.id}
          transcriptId={t.id}
          projectId={rec.projectId}
          recordingId={rec.id}
          afterText={(d) => <VoicesStep transcript={d} meetingId={rec.meetingId} hasSound={!imported && !rec.audioDeletedAt} readOnly={(access ?? own) !== 'ok'} onChanged={onChanged} />}
        />
      ))}
      {/* D-1073 : une version reprise depuis (texte corrigé, voix séparées, noms donnés) reste lisible, repliée. */}
      {revised.length > 0 && (
        <details className="small" data-revised>
          <summary>{plural(revised.length, 'version précédente', 'versions précédentes')}</summary>
          {revised.map((t) => (
            <TranscriptPanel key={t.id} transcriptId={t.id} projectId={rec.projectId} recordingId={rec.id} />
          ))}
        </details>
      )}
      {/* Mandat D-288, rd-4g : une partielle remplacée par une transcription complète reste lisible, repliée (aucun doublon affiché). */}
      {rec.transcripts.some((t) => t.replacedBy) && (
        <details className="small" data-replaced-partials>
          <summary>{plural(rec.transcripts.filter((t) => t.replacedBy).length, 'transcription partielle remplacée', 'transcriptions partielles remplacées')}</summary>
          {rec.transcripts
            .filter((t) => t.replacedBy)
            .map((t) => (
              <TranscriptPanel key={t.id} transcriptId={t.id} projectId={rec.projectId} recordingId={rec.id} />
            ))}
        </details>
      )}
      <RecordingFiles rec={rec} onChanged={onChanged} />
    </li>
  );
}

/** Provenance d'une transcription importée : « Teams — autorisée par Marie Martin (hôte) le 08/12/2026 ». */
export function provenanceText(p: NonNullable<RecordingSummary['provenance']>): string {
  const date = formatDateFr(p.authorizedOn);
  const on = date ? ` le ${date}` : '';
  return `${p.platform} — autorisée par ${p.authorizedBy}${on}`;
}

/** Badge du son supprimé : par la conservation, après la transcription (RD-4d), ou à la main (D-1246). */
function AudioDeletedBadge({ rec }: { rec: RecordingSummary }) {
  if (rec.audioPurgePending) return <Badge tone="warning">Audio inaccessible — suppression physique en attente</Badge>;
  return <Badge tone="neutral">{rec.audioDeletedBy === 'by_hand' ? 'Son supprimé à la main' : rec.audioDeletedBy === 'after_transcription' ? 'Son supprimé après la transcription' : 'Audio supprimé (conservation)'}</Badge>;
}

/**
 * Conservation du compte rendu publié (RD-4a, affichage seulement) : aucune méthode, aucun réglage, aucun effacement.
 * La question d'une durée est posée au propriétaire.
 */
export function PublishedMinutesRetention() {
  return (
    <p className="small recordings-published" data-retention="published-minutes">
      <strong>Compte rendu publié :</strong> conservé, jamais supprimé par Project OS. Ses versions publiées sont figées.
    </p>
  );
}

/**
 * Décisions sur l'accord d'enregistrement d'une réunion. RW3-M-1 (choix réversible de la coordination) : un accord en
 * vigueur se retire avant qu'un nouveau soit consigné ; « Accorder » n'est donc proposé que sans accord en vigueur (le
 * module refuse aussi le second). « Refuser » et « Retirer l'accord » restent.
 */
export function ConsentActions({ inForce, canGrant, busy, onDecide }: { inForce: boolean; canGrant: boolean; busy: boolean; onDecide: (d: 'granted' | 'refused' | 'withdrawn') => void }) {
  return (
    <div className="recordings-actions">
      {!inForce && (
        <Button variant="primary" disabled={!canGrant} onClick={() => onDecide('granted')}>
          Accorder l’enregistrement
        </Button>
      )}
      <Button disabled={busy} onClick={() => onDecide('refused')}>
        Refuser
      </Button>
      {inForce && (
        <Button disabled={busy} onClick={() => onDecide('withdrawn')}>
          Retirer l’accord
        </Button>
      )}
    </div>
  );
}

function MeetingPanel({ meetingId }: { meetingId: string }) {
  const uid = useId();
  const state = useQuery(() => call('recordings.meeting', { meetingId }), [meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const settings = useQuery(() => call('recordings.settings'), [], exceptProjectContent);
  const [informed, setInformed] = useState(false);
  const { busy, error, run } = useRunner();
  if (!state.data) return state.error ? <ErrorBanner error={state.error} /> : <Spinner />;
  const s = state.data;
  // MC83-M-3 : la case est remise à faux après chaque décision ; chaque décision suivante demande un nouveau geste.
  const decide = (decision: 'granted' | 'refused' | 'withdrawn') =>
    run(async () => {
      await call('recordings.recordConsent', { meetingId, decision, participantsInformed: informed });
      setInformed(false);
      state.reload();
    });
  return (
    <section className="card recordings-meeting" aria-labelledby={`${uid}-t`}>
      <h2 id={`${uid}-t`}>Réunion « {s.meeting.title} »</h2>
      <ErrorBanner error={error ?? state.error} />
      <fieldset className="recordings-box">
        <legend>Accord d’enregistrement</legend>
        {s.notice ? (
          <NoticeSummary notice={s.notice} duration={s.noticeDuration} />
        ) : (
          <p className="recordings-warning">Aucune notice : renseignez-la dans les réglages ci-dessus avant tout accord.</p>
        )}
        <p className="small">Participants : {s.participants.length ? s.participants.map((p) => p.name + (p.role ? ` (${p.role})` : '')).join(', ') : 'aucun inscrit'}.</p>
        <p>
          {s.recordingConsent ? (
            <Badge tone="success">Enregistrement accordé le {formatDateTime(s.recordingConsent.at)} par {s.recordingConsent.by}</Badge>
          ) : (
            <Badge tone="neutral">Aucun accord d’enregistrement en vigueur</Badge>
          )}
        </p>
        <label className="recordings-check">
          {/* MC81-M-1 : sans « Accorder » (accord en vigueur), la case ne sert plus qu'à la trace d'un retrait ou d'un refus. */}
          <input type="checkbox" checked={informed} onChange={(e) => setInformed(e.target.checked)} />{' '}
          {s.recordingConsent ? 'Les participants sont informés de ce retrait ou de ce refus' : 'Les participants ont reçu l’information ci-dessus'}
        </label>
        <LeftAfterWithdrawal state={s} onChanged={() => state.reload()} />
        <ConsentActions inForce={!!s.recordingConsent} canGrant={!busy && informed && !!s.notice} busy={busy} onDecide={decide} />
      </fieldset>
      <fieldset className="recordings-box">
        <legend>Audio</legend>
        <p className="small muted">
          Importez un fichier audio ou une vidéo .mp4 qui existe déjà{settings.data && ` (${settings.data.limits.extensions.join(', ')}), ${Math.round(settings.data.limits.maxBytes / 1024 / 1024)} Mo au plus`} ; la
          capture du micro se fait depuis la réunion (panneau « Transcription »).
        </p>
        <Button
          disabled={busy || !s.recordingConsent}
          onClick={() =>
            run(async () => {
              const path = await call('shell.chooseFile', { title: 'Choisir un fichier audio ou une vidéo', filters: [{ name: 'Audio et vidéo', extensions: (settings.data?.limits.extensions ?? []).map((x) => x.slice(1)) }] });
              if (!path) return;
              await call('recordings.importAudio', { meetingId, sourcePath: path });
              state.reload();
            })
          }
        >
          Importer un fichier audio ou vidéo…
        </Button>
        {s.recordings.length === 0 ? (
          <p className="small muted">Aucun enregistrement.</p>
        ) : (
          <ul className="recordings-list">
            {s.recordings.map((r) => (
              <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} captureSeconds={captureSecondsOf(s.captures, r.id)} />
            ))}
          </ul>
        )}
      </fieldset>
      <details>
        <summary>Historique des accords ({s.consents.length})</summary>
        <ul className="small">
          {s.consents.map((c) => (
            <li key={c.id}>
              {formatDateTime(c.at)} — {c.by} — {c.kind === 'recording' ? 'enregistrement' : `envoi vers ${c.destination}`} :{' '}
              {c.decision === 'granted' ? 'accordé' : c.decision === 'refused' ? 'refusé' : 'retiré'}
              {c.kind === 'external_send' ? (c.used ? ' (envoyé)' : ' (non utilisé)') : ''}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/**
 * Ce que les réglages font et ne font pas : une phrase visible, le reste sous « En savoir plus ». Un fichier dont la suppression
 * est en attente (ajouté par le service après les notes fixes) reste toujours en vue.
 */
export function SettingsNotes({ notes }: { notes: readonly string[] }) {
  const fixed = notes.filter((n) => RECORDING_NOTES.includes(n));
  const pending = notes.filter((n) => !RECORDING_NOTES.includes(n));
  const [first = '', ...others] = fixed;
  const end = first.indexOf('. ') + 1;
  const lead = end > 0 ? first.slice(0, end) : first;
  const rest = end > 0 ? first.slice(end + 1) : '';
  return (
    <>
      <MoreHelp lead={lead}>
        {[rest, ...others].filter(Boolean).map((n) => (
          <p key={n}>{n}</p>
        ))}
      </MoreHelp>
      {pending.map((n) => (
        <p key={n} className="small recordings-warning" role="status">
          {n}
        </p>
      ))}
    </>
  );
}

export function RecordingsPage() {
  const uid = useId();
  const settings = useQuery(() => call('recordings.settings'), [], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const [projectId, setProjectId] = useState('');
  const [meetingId, setMeetingId] = useState('');
  const detail = useQuery(() => (projectId ? call('projects.get', { id: projectId }) : Promise.resolve(null)), [projectId]);
  const items = useQuery(() => (projectId ? call('items.list', { projectId }) : Promise.resolve([])), [projectId]);
  const meetingTypes = new Set((detail.data?.method.definition.objectTypes ?? []).filter((t) => t.traits.includes('meeting')).map((t) => t.key));
  const meetings = (items.data ?? []).filter((i) => meetingTypes.has(i.typeKey));
  useEffect(() => {
    if (!projectId && projects.data?.length === 1) setProjectId(projects.data[0]!.id);
  }, [projects.data, projectId]);

  return (
    <div className="page recordings">
      <header className="page-header">
        <div>
          <h1>Enregistrements</h1>
          <MoreHelp lead="Choisissez une réunion pour retrouver ses enregistrements et transcriptions.">
            <p>
              Facultatifs. Rien n’est enregistré sans accord pour la réunion, rien n’est envoyé sans accord pour chaque envoi, et la durée de conservation se choisit à la
              mise en route (6 mois après le compte rendu proposés). Les actions tirées d’une transcription sont des propositions à valider.
            </p>
          </MoreHelp>
        </div>
      </header>
      <section className="card" aria-labelledby={`${uid}-m`}>
        <h2 id={`${uid}-m`}>Choisir une réunion</h2>
        <div className="recordings-row">
          <FormField label="Projet" htmlFor={`${uid}-p`}>
            <select id={`${uid}-p`} value={projectId} onChange={(e) => (setProjectId(e.target.value), setMeetingId(''))}>
              <option value="">— Choisir —</option>
              {(projects.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Réunion" htmlFor={`${uid}-r`}>
            <select id={`${uid}-r`} value={meetingId} onChange={(e) => setMeetingId(e.target.value)} disabled={!projectId}>
              <option value="">— Choisir —</option>
              {meetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.ref} — {m.title}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        {projectId && detail.data && items.data && !detail.failed && !items.failed && meetings.length === 0 && <EmptyState title="Aucune réunion dans ce projet" />}
      </section>
      {meetingId && <MeetingPanel key={meetingId} meetingId={meetingId} />}
      {/* Audit de simplicité (S3) : la liste d'abord ; notice et règles de conservation repliées dessous. */}
      {settings.data && (
        // D-421 : tant que la durée de conservation n'est pas choisie, la partie s'ouvre d'elle-même sur ce choix.
        <OtherActions label="Réglages : notice et conservation" testId="recordings-settings" openWhen={retentionChoicePending(settings.data.retention)}>
        <section className="card recordings-settings" aria-label="Réglages">
          <SettingsNotes notes={settings.data.notes} />
          <NoticeForm key={JSON.stringify(settings.data.notice)} notice={settings.data.notice} draft={DEFAULT_NOTICE} duration={noticeDurationSentence(settings.data.retention)} onSaved={() => settings.reload()} />
          <RetentionFirstChoice settings={settings.data} onSaved={() => settings.reload()} />
          {(['audio', 'transcript'] as const).map((k) => (
            <RetentionBlock
              key={`${k}-${settings.data!.retention[k].setAt ?? ''}-${settings.data!.retention[k].auto?.enabledAt ?? ''}`}
              kind={k}
              rule={settings.data!.retention[k]}
              onSaved={() => settings.reload()}
            />
          ))}
          <PublishedMinutesRetention />
        </section>
        </OtherActions>
      )}
    </div>
  );
}

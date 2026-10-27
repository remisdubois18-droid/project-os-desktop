/**
 * Section d'espace « Enregistrements » (UC-30, UC-31 ; R-31) : notice aux participants et conservation (audio,
 * transcription : règles séparées, sans durée par défaut, aperçu, application explicite) ; par réunion : accord
 * d'enregistrement, import d'un fichier audio, transcription (aperçu des données envoyées, accord pour chaque envoi),
 * extraction d'actions en propositions à valider. La capture du micro se fait dans le panneau de la réunion
 * (`MeetingRecordingPanel`).
 */
import { useEffect, useId, useState } from 'react';
import type { RecordingConsentState, RecordingNotice, RetentionRule, RecordingSummary, RetentionKind, RetentionPreview, SendPreview, TranscriptDetail, ExtractionPreview } from '../../../core/contracts/api/recordings';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner, formatDateTime } from '../../components/ui';
import { ShareBlock, SharesSection } from './RecordingShares';
import { TranscriptExcerpts } from './TranscriptExcerpts';
import { decodeAudioToWav } from './decodeAudio';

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

function useRunner() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function NoticeForm({ notice, onSaved }: { notice: RecordingNotice | null; onSaved: () => void }) {
  const uid = useId();
  const [n, setN] = useState<RecordingNotice>(notice ?? { purpose: '', controller: '', recipients: '', contact: '', other: '' });
  const { busy, error, run } = useRunner();
  const field = (key: keyof RecordingNotice, label: string, rows = 2) => (
    <FormField label={label} htmlFor={`${uid}-${key}`}>
      <textarea id={`${uid}-${key}`} rows={rows} value={n[key]} onChange={(e) => setN({ ...n, [key]: e.target.value })} />
    </FormField>
  );
  return (
    <fieldset className="recordings-box">
      <legend>Notice aux participants</legend>
      <p className="muted small">Rédigée par votre organisation (Project OS ne fournit aucun texte juridique) ; affichée avant chaque accord d’enregistrement.</p>
      <ErrorBanner error={error} />
      {field('purpose', 'Finalité')}
      {field('controller', 'Responsable', 1)}
      {field('recipients', 'Destinataires (dont un moteur de transcription externe, s’il est utilisé)')}
      {field('contact', 'À qui s’adresser', 1)}
      {field('other', 'Autres informations', 2)}
      <Button disabled={busy} onClick={() => run(async () => void (await call('recordings.setNotice', { notice: n }), onSaved()))}>
        Enregistrer la notice
      </Button>
    </fieldset>
  );
}

function RetentionBlock({ kind, rule, onSaved }: { kind: RetentionKind; rule: RetentionRule; onSaved: () => void }) {
  const { days, justification } = rule;
  const uid = useId();
  const [d, setD] = useState(days === null ? '' : String(days));
  const [j, setJ] = useState(justification ?? '');
  const [preview, setPreview] = useState<RetentionPreview | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const { busy, error, run } = useRunner();
  return (
    <fieldset className="recordings-box" data-retention={kind}>
      <legend>Conservation — {RETENTION_TITLES[kind]}</legend>
      <p className="small">
        Règle en vigueur : <strong>{days === null ? 'aucune (rien n’est supprimé)' : `${days} jour(s)`}</strong>
        {justification ? ` — « ${justification} »` : ''}
      </p>
      <ErrorBanner error={error} />
      <div className="recordings-row">
        <FormField label="Durée (jours) — vide : aucune règle" htmlFor={`${uid}-days`}>
          <input id={`${uid}-days`} type="number" min={1} value={d} onChange={(e) => setD(e.target.value)} />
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
              await call('recordings.setRetention', { kind, days: d.trim() ? Number(d) : null, ...(j.trim() ? { justification: j.trim() } : {}) });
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
          {preview.candidates.length === 0 ? (
            <>
              <p className="small">Rien ne serait supprimé maintenant. Les suppressions physiques déjà demandées et en attente peuvent être réessayées.</p>
              {kind === 'audio' && preview.rule.days !== null && <Button disabled={busy} onClick={() => run(async () => {
                const r = await call('recordings.applyRetention', { kind, fingerprint: preview.fingerprint });
                setDone(r.pending ? `${r.pending} suppression(s) physique(s) encore en attente sur ce poste.` : 'Aucune suppression physique en attente sur ce poste.');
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
                  : 'Le texte est effacé de la base de l’espace (effacement sécurisé).'}
              </p>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const r = await call('recordings.applyRetention', { kind, fingerprint: preview.fingerprint });
                    setDone(`${r.deleted} élément(s) supprimé(s).${r.pending ? ` ${r.pending} suppression(s) physique(s) encore en attente sur ce poste ; réessayez après avoir rétabli l’accès au fichier.` : ''}`);
                    setPreview(null);
                    onSaved();
                  })
                }
              >
                Appliquer la règle ({preview.candidates.length} élément(s))
              </Button>
            </>
          )}
        </div>
      )}
      {done && <p role="status">{done}</p>}
      <div className="recordings-auto" data-auto={rule.auto ? 'oui' : 'non'}>
        {rule.auto ? (
          <>
            <p className="small">
              Application automatique <strong>activée</strong> par {rule.auto.enabledBy} le {formatDateTime(rule.auto.enabledAt)} : la règle s’applique à chaque ouverture de l’espace.
              {rule.lastAutoRun ? ` Dernière application : ${formatDateTime(rule.lastAutoRun.at)}, ${rule.lastAutoRun.deleted} élément(s) supprimé(s).` : ''}
            </p>
            <Button size="sm" disabled={busy} onClick={() => run(async () => void (await call('recordings.setAutoRetention', { kind, enabled: false }), onSaved()))}>
              Désactiver l’application automatique
            </Button>
          </>
        ) : (
          <>
            <p className="small muted">Application automatique : désactivée (par défaut). Pour l’activer, revoyez d’abord l’aperçu ci-dessus.</p>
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
                Activer l’application automatique (à chaque ouverture de l’espace)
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

function TranscriptPanel({ transcriptId, projectId }: { transcriptId: string; projectId: string }) {
  const uid = useId();
  const transcript = useQuery(() => call('recordings.transcript', { id: transcriptId }), [transcriptId]);
  const configs = useQuery(() => call('providers.list'), []);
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
  if (!t) return <Spinner />;
  const readOnly = projectReadOnly(project.data?.project.status);
  const input = { transcriptId, configId: configId || assistants[0]?.id || '', targetTypeKey: typeKey || types[0]?.key || '' };
  return (
    <div className="recordings-transcript" data-transcript={t.version}>
      <p className="small">
        Transcription v{t.version} — {t.providerLabel}, modèle « {t.model} », {t.destination} — {t.characters} caractères — {formatDateTime(t.createdAt)} par {t.createdBy}
        {t.deletedAt ? ' — supprimée (conservation)' : ''}
      </p>
      {!t.deletedAt && (
        <details>
          <summary>Texte</summary>
          <p className="recordings-text">{t.text}</p>
        </details>
      )}
      <TranscriptExcerpts transcript={t} />
      {!t.deletedAt && (
        <fieldset className="recordings-box">
          <legend>Extraire des actions (propositions à valider)</legend>
          {readOnly && <ReadOnlyNote />}
          {assistants.length === 0 ? (
            <p className="small muted">Aucun assistant activé (section « Fournisseurs »).</p>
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
                  <p className="small">
                    Destination : <strong>{preview.assistant.config.destination}</strong> — {preview.assistant.size} caractères
                    {preview.assistant.requests.length > 1 ? ` en ${preview.assistant.requests.length} parties` : ''} (la transcription et des consignes fixes).
                  </p>
                  {preview.previous.length > 0 && (
                    <div className="banner banner-warning" role="alert">
                      Des actions ont déjà été extraites de cette version :{' '}
                      {preview.previous.map((x) => `${formatDateTime(x.at)} par ${x.by} (${x.proposals} proposition(s))`).join(' ; ')}.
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
                            : r.run.outcome === 'drafted'
                              ? `${r.drafts.length} proposition(s) présentée(s) ci-dessous : publiez-les dans l’équipe. Aucun objet ni proposition n’a été créé.`
                              : `${r.proposals.length} proposition(s) à valider (onglet « Assistants » du projet). Aucun objet n’a été créé.`,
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
      {t.extractions.some((x) => x.state === 'to_publish') && (
        <fieldset className="recordings-box">
          <legend>Propositions à publier dans l’équipe</legend>
          <p className="small muted">
            Ces propositions sont présentées sur ce poste seulement : aucun objet ni proposition n’existe encore dans l’équipe. La publication les crée pour tous les
            membres, en une seule opération ; la citation reste sur ce poste.
          </p>
          {t.extractions
            .filter((x) => x.state === 'to_publish')
            .map((x) => (
              <div key={x.id} className="recordings-draft">
                <p className="small">
                  Extraction du {formatDateTime(x.at)} par {x.by} — {x.drafts.length} proposition(s) :
                </p>
                <ul className="small">
                  {x.drafts.map((d) => (
                    <li key={d.proposalId}>{d.title}</li>
                  ))}
                </ul>
                <Button
                  variant="primary"
                  disabled={busy || readOnly}
                  onClick={() =>
                    run(async () => {
                      await call('recordingShares.publishProposals', {
                        extractionId: x.id,
                        projectId,
                        proposals: x.drafts.map((d) => ({ proposalId: d.proposalId, targetTypeKey: d.targetTypeKey, payload: { title: d.title, fields: d.fields } })),
                      });
                      setResult(`${x.drafts.length} proposition(s) publiée(s) dans l’équipe : à valider dans l’onglet « Assistants » du projet.`);
                      transcript.reload();
                    })
                  }
                >
                  Publier dans l’équipe
                </Button>
              </div>
            ))}
        </fieldset>
      )}
    </div>
  );
}

export function RecordingCard({ rec, onChanged }: { rec: RecordingSummary; onChanged: () => void }) {
  const uid = useId();
  const configs = useQuery(() => call('providers.list'), []);
  const project = useQuery(() => call('projects.get', { id: rec.projectId }), [rec.projectId]);
  const readOnly = projectReadOnly(project.data?.project.status);
  const engines = (configs.data ?? []).filter((c) => c.enabled && c.capability === 'transcription');
  const [configId, setConfigId] = useState('');
  const [language, setLanguage] = useState('fr');
  const [preview, setPreview] = useState<SendPreview | null>(null);
  const [ok, setOk] = useState(false);
  const { busy, error, run } = useRunner();
  const input = { recordingId: rec.id, configId: configId || engines[0]?.id || '', ...(language.trim() ? { language: language.trim() } : {}) };
  return (
    <li className="recordings-card" data-recording={rec.fileName}>
      <p>
        <strong>{rec.fileName}</strong> — {Math.ceil(rec.size / 1024)} Ko — importé le {formatDateTime(rec.createdAt)} par {rec.createdBy}{' '}
        {rec.audioDeletedAt && <Badge tone={rec.audioPurgePending ? "warning" : "neutral"}>{rec.audioPurgePending ? "Audio inaccessible — suppression physique en attente" : "Audio supprimé (conservation)"}</Badge>}
      </p>
      {!rec.audioDeletedAt && (
        <fieldset className="recordings-box">
          <legend>Transcrire</legend>
          {readOnly && <ReadOnlyNote />}
          {engines.length === 0 ? (
            <p className="small muted">Aucun moteur de transcription activé (section « Fournisseurs »). La transcription reste facultative.</p>
          ) : (
            <>
              <ErrorBanner error={error} />
              <div className="recordings-row">
                <FormField label="Moteur" htmlFor={`${uid}-e`}>
                  <select id={`${uid}-e`} value={input.configId} onChange={(e) => (setConfigId(e.target.value), setPreview(null))}>
                    {engines.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label} — {c.destination}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Langue (code à deux lettres, facultatif)" htmlFor={`${uid}-l`}>
                  <input id={`${uid}-l`} value={language} maxLength={2} onChange={(e) => (setLanguage(e.target.value), setPreview(null))} />
                </FormField>
              </div>
              <Button disabled={busy || readOnly} onClick={() => run(async () => (setOk(false), setPreview(await call('recordings.previewSend', input))))}>
                {engines.find((e) => e.id === input.configId)?.embedded ? 'Voir le traitement local' : 'Voir les données envoyées'}
              </Button>
              {preview && (
                <div className="recordings-preview" aria-label="Données envoyées au moteur de transcription">
                  <ConsentState st={preview.recordingConsent} />
                  <p className="small">
                    Destination : <strong>{preview.config.destination}</strong> — {preview.config.label}, modèle « {preview.config.model} » — {preview.url}
                  </p>
                  <ul className="small">
                    {preview.dataSent.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                  <label className="recordings-check">
                    <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />{' '}
                    {preview.config.embedded ? 'Je lance la transcription de cet audio sur ce poste, pour cette fois.' : 'J’accepte l’envoi de cet audio à cette destination, pour cet envoi.'}
                  </label>
                  <Button
                    variant="primary"
                    disabled={busy || readOnly || !ok || !preview.recordingConsent.inForce}
                    onClick={() =>
                      run(async () => {
                        if (preview.config.embedded) {
                          const audio = await call('recordings.audioData', { recordingId: rec.id });
                          const decodedWav = await decodeAudioToWav(audio.data, audio.fileName);
                          await call('recordings.transcribe', { ...input, fingerprint: preview.fingerprint, consent: true, decodedWav });
                        } else {
                          await call('recordings.transcribe', { ...input, fingerprint: preview.fingerprint, consent: true });
                        }
                        setPreview(null);
                        setOk(false);
                        onChanged();
                      })
                    }
                  >
                    {preview.config.embedded ? (busy ? 'Transcription locale en cours…' : 'Transcrire sur ce poste') : 'Envoyer et transcrire'}
                  </Button>
                </div>
              )}
            </>
          )}
        </fieldset>
      )}
      {rec.transcripts.map((t) => (
        <TranscriptPanel key={t.id} transcriptId={t.id} projectId={rec.projectId} />
      ))}
      <ShareBlock rec={rec} />
    </li>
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
  const settings = useQuery(() => call('recordings.settings'), []);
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
          <dl className="recordings-notice" aria-label="Notice aux participants">
            <dt>Finalité</dt>
            <dd>{s.notice.purpose}</dd>
            <dt>Responsable</dt>
            <dd>{s.notice.controller}</dd>
            <dt>Destinataires</dt>
            <dd>{s.notice.recipients || '—'}</dd>
            <dt>À qui s’adresser</dt>
            <dd>{s.notice.contact}</dd>
            {s.notice.other && (
              <>
                <dt>Autres informations</dt>
                <dd>{s.notice.other}</dd>
              </>
            )}
          </dl>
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
        <ConsentActions inForce={!!s.recordingConsent} canGrant={!busy && informed && !!s.notice} busy={busy} onDecide={decide} />
      </fieldset>
      <fieldset className="recordings-box">
        <legend>Audio</legend>
        <p className="small muted">
          Importez un fichier audio existant ({settings.data?.limits.extensions.join(', ')}), {Math.round((settings.data?.limits.maxBytes ?? 0) / 1024 / 1024)} Mo au plus ; la
          capture du micro se fait depuis la réunion (panneau « Enregistrement »).
        </p>
        <Button
          disabled={busy || !s.recordingConsent}
          onClick={() =>
            run(async () => {
              const path = await call('shell.chooseFile', { title: 'Choisir un fichier audio', filters: [{ name: 'Audio', extensions: (settings.data?.limits.extensions ?? []).map((x) => x.slice(1)) }] });
              if (!path) return;
              await call('recordings.importAudio', { meetingId, sourcePath: path });
              state.reload();
            })
          }
        >
          Importer un fichier audio…
        </Button>
        {s.recordings.length === 0 ? (
          <p className="small muted">Aucun enregistrement.</p>
        ) : (
          <ul className="recordings-list">
            {s.recordings.map((r) => (
              <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} />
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
          <p className="muted">
            Facultatifs. Rien n’est enregistré sans accord pour la réunion, rien n’est envoyé sans accord pour chaque envoi, et aucune durée de conservation n’est réglée par
            défaut. Les actions tirées d’une transcription sont des propositions à valider.
          </p>
        </div>
      </header>
      {settings.data && (
        <section className="card" aria-labelledby={`${uid}-s`}>
          <h2 id={`${uid}-s`}>Réglages</h2>
          <ul className="small recordings-notes">
            {settings.data.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <NoticeForm key={JSON.stringify(settings.data.notice)} notice={settings.data.notice} onSaved={() => settings.reload()} />
          {(['audio', 'transcript'] as const).map((k) => (
            <RetentionBlock
              key={`${k}-${settings.data!.retention[k].setAt ?? ''}-${settings.data!.retention[k].auto?.enabledAt ?? ''}`}
              kind={k}
              rule={settings.data!.retention[k]}
              onSaved={() => settings.reload()}
            />
          ))}
        </section>
      )}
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
        {projectId && meetings.length === 0 && <EmptyState title="Aucune réunion dans ce projet" />}
      </section>
      <SharesSection projectId={projectId} />
      {meetingId && <MeetingPanel key={meetingId} meetingId={meetingId} />}
    </div>
  );
}

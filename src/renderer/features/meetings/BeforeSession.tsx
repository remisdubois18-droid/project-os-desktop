/**
 * « Avant la séance » (mandat D-288, tranche r3-avant ; RD-1a, RD-1b ; UC-29) : préparer la séance à un seul endroit.
 *
 * - **Modalité et lien d'accès** (RD-1a) : En salle, À distance, Hybride ; lien Teams, Zoom ou Meet collé, jugé par la règle unique
 *   des liens (`meetingAccessLink` → `safeRichLink`). **Ouvrir le lien** passe par `shell.openExternal` : le processus principal
 *   rejuge l'adresse et demande confirmation. Le lien n'est jamais montré à l'écran public ni repris au compte rendu.
 * - **Rôles** : les participants et leur rôle (lecture) ; la reprise de la réunion précédente reste dans le « Dossier de séance ».
 * - **Tester le micro** : le composant de r3-micro, importé tel quel (D-304 : sans accord, rien d'enregistré ; l'état partagé garde
 *   « Démarrer l'enregistrement » indisponible pendant un test, où qu'il soit lancé).
 * - **Jouer un son d'essai** : un son court produit par le poste (aucun fichier, rien d'écrit).
 * - **Moteur de transcription** : la vue du panneau Transcription (`engineView`, une seule règle).
 * - **Accord d'enregistrement et notice**, **mode du compte rendu** : prêts ou non (lecture).
 * - **Répéter** et l'écran de projection : existants, dans le « Dossier de séance ».
 *
 * Le bloc **se lit sans écrire** : ses lectures passent par `callIfAllowed` ou `permissionFor` (aucun refus inscrit) ; seuls les gestes
 * de la personne écrivent (« Enregistrer » de la modalité et du lien) ou ouvrent le micro (test).
 */
import { useState, type FormEvent } from 'react';
import {
  MEETING_ACCESS_LINK_REFUSAL,
  MEETING_MODALITIES,
  MEETING_MODALITY_LABELS,
  meetingAccessLink,
  meetingModalityLabel,
  type MeetingDetail,
  type MeetingModality,
  type MinutesSourceInfo,
} from '../../../core/contracts/api/meetings';
import type { LocalEngineState } from '../../../core/contracts/api/providers';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { EngineStatusView } from '../recordings/EngineStatus';
import { MicrophoneTest } from '../recordings/MicrophoneTest';
import { meetingRecordingRead } from '../recordings/reads';
import { engineView } from '../recordings/transcription-model';
import type { ProjectContext } from '../types';
import { useRunner } from './common';
import './before-session.css';

/* ------------------------------------------------------------------ Textes (essais) */

export const BEFORE_SESSION_TEXTS = {
  title: 'Avant la séance',
  intro: 'Tout ce qu’il faut vérifier avant d’ouvrir la séance, à un seul endroit. Ouvrir ce bloc n’enregistre rien.',
  remote: 'La séance se tient dans l’outil du lien ; Project OS capte le micro de ce poste.',
  linkPrivate: 'Le lien n’est jamais repris au compte rendu ni montré à l’écran public.',
  noLink: 'Aucun lien d’accès.',
  open: 'Ouvrir le lien',
  copy: 'Copier le lien',
  copied: 'Lien copié.',
  copyFailed: 'Le lien n’a pas pu être copié : sélectionnez-le à la main.',
  toneButton: 'Jouer un son d’essai',
  tonePlayed: 'Son d’essai joué. Si vous ne l’avez pas entendu, vérifiez le volume et la sortie son du poste.',
  toneFailed: 'Le son d’essai n’a pas pu être joué : vérifiez la sortie son du poste.',
  rehearse: '« Répéter » et le choix de l’écran de projection sont dans le Dossier de séance, ci-dessous.',
  previousRoles: 'Pour reprendre les participants et leurs rôles de la réunion précédente : « Reprendre les participants et leurs rôles », dans le Dossier de séance, ci-dessous.',
} as const;

const MINUTES_MODE_WORDS: Record<MinutesSourceInfo['effectiveMode'], string> = { notes: 'Mes notes', transcription: 'Le texte parlé', ia: 'Un résumé rédigé par une IA' };

/* ------------------------------------------------------------------ Modalité et lien (aussi dans la console de la Tenue) */

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ligne « modalité et lien » : libellé (« Non précisé » sans modalité), hôte du lien, **Ouvrir le lien** (confirmation du processus
 * principal) et **Copier le lien**. Utilisée par « Avant la séance » et par l'en-tête de la console de la Tenue.
 */
export function AccessLine({ modality, accessLink }: { modality: MeetingModality | null | undefined; accessLink: string | null | undefined }) {
  const [said, setSaid] = useState<string | null>(null);
  const { run, error } = useRunner();
  const link = accessLink ? meetingAccessLink(accessLink) : null;
  const open = () =>
    void run(async () => {
      setSaid(null);
      await callIfAllowed('shell.openExternal', { url: link!.href });
    });
  const copy = () => void copyText(link!.href).then((ok) => setSaid(ok ? BEFORE_SESSION_TEXTS.copied : BEFORE_SESSION_TEXTS.copyFailed));
  return (
    <div className="before-session-access" data-meeting-access={modality ?? 'unset'}>
      <p className="before-session-row">
        <span>Modalité :</span> <Badge tone={modality ? 'info' : 'neutral'}>{meetingModalityLabel(modality)}</Badge>
        {link ? (
          <span className="small" data-access-host>
            Lien d’accès : {link.shown}
            {link.insecure ? ' (adresse non chiffrée)' : ''}
          </span>
        ) : (
          (modality === 'remote' || modality === 'hybrid') && <span className="small muted">{BEFORE_SESSION_TEXTS.noLink}</span>
        )}
        {link && (
          <>
            <Button size="sm" onClick={open} data-access-open>
              {BEFORE_SESSION_TEXTS.open}
            </Button>
            <Button size="sm" variant="ghost" onClick={copy} data-access-copy>
              {BEFORE_SESSION_TEXTS.copy}
            </Button>
          </>
        )}
      </p>
      {(modality === 'remote' || modality === 'hybrid') && <p className="small muted">{BEFORE_SESSION_TEXTS.remote}</p>}
      {said && (
        <p className="small" role="status">
          {said}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}

/** Lien saisi : vide → `null` ; sinon jugé par la règle unique (message de refus, ou `null` si accepté). */
export function accessLinkProblem(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  return meetingAccessLink(t) ? null : MEETING_ACCESS_LINK_REFUSAL;
}

/** Champs « Modalité » et « Lien d'accès » (dialogue « Planifier une réunion » et « Avant la séance »). */
export function AccessFields({ idPrefix, modality, link, onModality, onLink, problem }: { idPrefix: string; modality: MeetingModality | ''; link: string; onModality: (m: MeetingModality | '') => void; onLink: (l: string) => void; problem: string | null }) {
  return (
    <div className="before-session-fields">
      <label htmlFor={`${idPrefix}-modality`}>Modalité</label>
      <select id={`${idPrefix}-modality`} value={modality} onChange={(e) => onModality(e.target.value as MeetingModality | '')}>
        <option value="">Non précisé</option>
        {MEETING_MODALITIES.map((m) => (
          <option key={m} value={m}>
            {MEETING_MODALITY_LABELS[m]}
          </option>
        ))}
      </select>
      <label htmlFor={`${idPrefix}-link`}>Lien d’accès</label>
      <input
        id={`${idPrefix}-link`}
        type="url"
        value={link}
        onChange={(e) => onLink(e.target.value)}
        maxLength={2048}
        placeholder="https://… (lien Teams, Zoom ou Meet)"
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${idPrefix}-link-hint`}
      />
      <p id={`${idPrefix}-link-hint`} className={problem ? 'small before-session-problem' : 'small muted'} role={problem ? 'alert' : undefined}>
        {problem ?? BEFORE_SESSION_TEXTS.linkPrivate}
      </p>
    </div>
  );
}

function AccessEditor({ detail }: { detail: MeetingDetail }) {
  const [editing, setEditing] = useState(false);
  const [modality, setModality] = useState<MeetingModality | ''>(detail.modality ?? '');
  const [link, setLink] = useState(detail.accessLink ?? '');
  const { run, error, busy } = useRunner();
  const problem = accessLinkProblem(link);
  const start = () => {
    setModality(detail.modality ?? '');
    setLink(detail.accessLink ?? '');
    setEditing(true);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const done = await run(() => call('meetings.setAccess', { meetingId: detail.meeting.id, modality: modality || null, accessLink: link.trim() || null }), 'Modalité et lien d’accès enregistrés');
    if (done) setEditing(false);
  };
  return (
    <div data-before-access>
      <AccessLine modality={detail.modality} accessLink={detail.accessLink} />
      {detail.editable.content &&
        (editing ? (
          <form onSubmit={save} data-before-access-form>
            <AccessFields idPrefix={`before-${detail.meeting.id}`} modality={modality} link={link} onModality={setModality} onLink={setLink} problem={problem} />
            <ErrorBanner error={error} />
            <div className="before-session-row">
              <Button size="sm" variant="primary" type="submit" disabled={busy || !!problem}>
                Enregistrer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Annuler
              </Button>
            </div>
          </form>
        ) : (
          <Button size="sm" onClick={start} data-before-access-edit>
            Modifier la modalité et le lien
          </Button>
        ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Son d'essai */

/** Joue un son court (une seconde, 440 Hz, volume bas) sur la sortie son du poste ; aucun fichier, rien d'écrit. */
export async function playTestTone(): Promise<void> {
  const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!Ctx) throw new Error('AudioContext absent');
  const ctx = new Ctx();
  try {
    if (ctx.state === 'suspended') await ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 440;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1);
    osc.connect(gain).connect(ctx.destination);
    await new Promise<void>((resolve) => {
      osc.onended = () => resolve();
      osc.start();
      osc.stop(ctx.currentTime + 1);
    });
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function TestTone({ play = playTestTone }: { play?: () => Promise<void> }) {
  const [state, setState] = useState<'idle' | 'playing' | 'played' | 'failed'>('idle');
  const go = async () => {
    setState('playing');
    try {
      await play();
      setState('played');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="before-session-row" data-test-tone={state}>
      <Button size="sm" disabled={state === 'playing'} onClick={() => void go()} data-test-tone-play>
        {state === 'playing' ? 'Son d’essai en cours…' : BEFORE_SESSION_TEXTS.toneButton}
      </Button>
      <span className="small" role="status">
        {state === 'played' ? BEFORE_SESSION_TEXTS.tonePlayed : state === 'failed' ? BEFORE_SESSION_TEXTS.toneFailed : ''}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ Bloc */

type RecordingState = Awaited<ReturnType<typeof meetingRecordingRead>>;

/** Raison pour laquelle le test du micro est indisponible (mêmes cas et mots que le panneau Transcription). */
export function micTestReason(p: { projectClosed: boolean; editable: boolean; recording: RecordingState | undefined; canTest: boolean }): string | null {
  if (p.projectClosed) return 'Projet clôturé : le test du micro est indisponible.';
  if (!p.editable) return 'Réunion annulée : le test du micro est indisponible.';
  if (p.recording?.captures.some((c) => c.status === 'active' || c.status === 'paused')) return 'Une capture du micro est en cours : le test est indisponible pendant une capture.';
  if (!p.canTest) return 'Votre compte ne peut pas utiliser le micro pour cette réunion.';
  return null;
}

function ReadyLine({ ok, label, detail, testId }: { ok: boolean | null; label: string; detail: string; testId: string }) {
  return (
    <li data-before-ready={testId} data-ready={ok === null ? 'inconnu' : ok ? 'oui' : 'non'}>
      <Badge tone={ok === null ? 'neutral' : ok ? 'success' : 'warning'}>{ok === null ? 'Inconnu' : ok ? 'Prêt' : 'À faire'}</Badge> <strong>{label}</strong>
      <span className="small muted"> — {detail}</span>
    </li>
  );
}

export interface BeforeSessionData {
  recording: RecordingState | undefined;
  engine: LocalEngineState | null | undefined;
  canPrepareEngine: boolean;
  canTestMic: boolean;
  source: MinutesSourceInfo | null | undefined;
}

/** Vue du bloc (pure, essais) : toutes les lectures sont données. */
export function BeforeSessionView({ detail, projectClosed, data }: { detail: MeetingDetail; projectClosed: boolean; data: BeforeSessionData }) {
  const roles = detail.participants.filter((p) => p.role?.trim());
  const rec = data.recording;
  const noticeReady = rec === undefined || rec === null ? null : !!rec.notice;
  const consentReady = rec === undefined || rec === null ? null : !!rec.recordingConsent;
  const source = data.source;
  return (
    <section className="meetings-block before-session" aria-labelledby={`before-${detail.meeting.id}-h`} data-before-session>
      <h3 id={`before-${detail.meeting.id}-h`}>{BEFORE_SESSION_TEXTS.title}</h3>
      <p className="small muted">{BEFORE_SESSION_TEXTS.intro}</p>

      <h4>Modalité et lien d’accès</h4>
      <AccessEditor key={`${detail.modality ?? ''}|${detail.accessLink ?? ''}`} detail={detail} />

      <h4>Rôles</h4>
      <div data-before-roles>
        {detail.participants.length === 0 ? (
          <p className="small muted">Aucun participant inscrit.</p>
        ) : (
          <>
            <p className="small">
              {plural(detail.participants.length, 'participant inscrit', 'participants inscrits')}, dont {plural(roles.length, 'avec un rôle', 'avec un rôle', 'aucun avec un rôle')}.
            </p>
            {roles.length > 0 && (
              <ul className="small before-session-list">
                {roles.map((p) => (
                  <li key={p.id}>
                    {p.name} — {p.role}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <p className="small muted">{BEFORE_SESSION_TEXTS.previousRoles}</p>
      </div>

      <h4>Micro et son</h4>
      <div data-before-mic>
        <MicrophoneTest meetingId={detail.meeting.id} disabledReason={micTestReason({ projectClosed, editable: detail.editable.content, recording: rec, canTest: data.canTestMic })} />
      </div>
      <TestTone />

      <h4>Transcription</h4>
      <div data-before-engine>{data.engine === undefined ? <p className="small muted">Lecture de l’état du moteur…</p> : <EngineStatusView view={engineView(data.engine, data.canPrepareEngine)} />}</div>

      <h4>Accord et compte rendu</h4>
      <ul className="before-session-list">
        <ReadyLine
          testId="notice"
          ok={noticeReady}
          label="Notice d’information"
          detail={noticeReady === null ? 'votre compte ne peut pas lire l’état des enregistrements.' : noticeReady ? 'enregistrée : elle sera montrée aux participants.' : 'à enregistrer dans le panneau Transcription avant un enregistrement.'}
        />
        <ReadyLine
          testId="consent"
          ok={consentReady}
          label="Accord d’enregistrement"
          detail={consentReady === null ? 'état inconnu.' : consentReady ? 'en vigueur pour cette réunion.' : 'il sera demandé au premier enregistrement, après l’information des participants.'}
        />
        <ReadyLine
          testId="minutes-mode"
          ok={source === undefined || source === null ? null : source.chosenMode !== null}
          label="Préparation du compte rendu"
          detail={
            source === undefined || source === null
              ? 'état inconnu.'
              : source.chosenMode !== null
                ? `choisie : « ${MINUTES_MODE_WORDS[source.effectiveMode]} ».`
                : `pas encore choisie pour cette réunion (par défaut : « ${MINUTES_MODE_WORDS[source.effectiveMode]} ») ; à choisir dans l’étape « Compte rendu ».`
          }
        />
      </ul>

      <h4>Répéter</h4>
      <p className="small muted">{BEFORE_SESSION_TEXTS.rehearse}</p>
    </section>
  );
}

/** Bloc « Avant la séance » de l'étape Préparation : lectures seules (aucun refus inscrit), puis la vue. */
export function BeforeSession({ detail, ctx }: { detail: MeetingDetail; ctx: ProjectContext }) {
  const meetingId = detail.meeting.id;
  const projectId = ctx.project.id;
  const recording = useQuery(() => meetingRecordingRead(meetingId, projectId), [meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const engine = useQuery(() => callIfAllowed('providers.localEngine', {}), [], (n) => n.some((x) => x.entityKind.startsWith('provider')));
  const rights = useQuery(
    async () => ({
      prepare: (await permissionFor('providers.create')) === 'yes' && (await permissionFor('providers.enable')) === 'yes',
      micTest: (await permissionFor('recordings.testMicrophone', projectId)) !== 'no',
    }),
    [projectId],
  );
  const source = useQuery(() => callIfAllowed('meetings.minutesSource', { meetingId }, projectId), [meetingId]);
  return (
    <BeforeSessionView
      detail={detail}
      projectClosed={ctx.project.status !== 'active'}
      data={{
        recording: recording.data,
        engine: engine.data,
        canPrepareEngine: rights.data?.prepare ?? false,
        canTestMic: rights.data?.micTest ?? true,
        source: source.data,
      }}
    />
  );
}

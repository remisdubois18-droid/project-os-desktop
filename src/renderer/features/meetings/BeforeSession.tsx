/**
 * « Avant la séance » (mandat D-288, tranche r3-avant ; RD-1a, RD-1b ; UC-29) : préparer la séance à un seul endroit.
 *
 * - **Horaire** (mandat D-288, heures, L2bis-A4) : heure de début et de fin, facultatives (sans elles : journée entière) ; une fin
 *   qui n'est pas après le début est refusée par l'écran, en le disant, avant tout envoi. Le fuseau est celui du poste.
 * - **Lieu** : le champ « Lieu » de la fiche, s'il existe ; écrit par la même API (`items.update`).
 * - **Modalité et lien d'accès** (RD-1a) : En salle, À distance, Hybride ; lien Teams, Zoom ou Meet collé, jugé par la règle unique
 *   des liens (`meetingAccessLink` → `safeRichLink`). **Ouvrir le lien** passe par `shell.openExternal` : le processus principal
 *   rejuge l'adresse et demande confirmation. **Copier le lien** passe par le processus principal (`shell.copySecret` : le moteur de
 *   rendu n'a pas accès au presse-papiers ; la copie est effacée ensuite, le lien pouvant porter un code). Le lien n'est jamais montré
 *   à l'écran public ni repris au compte rendu.
 * - **Rôles** : les participants et leur rôle (lecture) ; la reprise de la réunion précédente reste dans le « Dossier de séance ».
 * - **Encarts des modules** (`meetingPreparationPanels()` du registre, relance 1, R0) : le module « recordings » y rend le test du
 *   micro (r3-micro, D-304), l'état du moteur de transcription, la notice et l'accord. Aucun import d'un autre module d'interface.
 * - **Jouer un son d'essai** : un son court produit par le poste (aucun fichier, rien d'écrit), borné dans le temps.
 * - **Mode du compte rendu** : choisi ou non (lecture) ; **Répéter** et l'écran de projection : existants, dans le « Dossier de séance ».
 *
 * Le bloc **se lit sans écrire** : ses lectures passent par `call` ; seuls les gestes de la personne
 * écrivent (« Enregistrer » de la modalité et du lien) ou ouvrent le micro (test).
 */
import { Fragment, useState, type FormEvent, type ReactNode } from 'react';
import {
  MEETING_ACCESS_LINK_REFUSAL,
  MEETING_HOURS_ORDER_REFUSAL,
  type MeetingHours,
  MEETING_MODALITIES,
  MEETING_MODALITY_LABELS,
  meetingAccessLink,
  meetingModalityLabel,
  type MeetingDetail,
  type MeetingModality,
  type MinutesSourceInfo,
} from '../../../core/contracts/api/meetings';
import type { FieldValue, Item } from '../../../core/contracts/entities';
import type { FieldDef } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { itemWritable } from '../../../core/domain/project-writable';
import { RICH_LINK_MAX } from '../../../core/domain/rich-text-links';
import { hoursWithHere } from '../../../core/meetings/here';
import { meetingPlaceField } from '../../../core/meetings/place';
import { besideBridge } from '../../api/beside';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { FieldInput } from '../../components/FieldInput';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import { meetingPreparationPanels } from '../registry';
import type { ProjectContext } from '../types';
import { ReadyLine, ReadyList } from '../../components/ready-line';
import { useStepGuard } from './common';
import { MODE_LABELS } from './MinutesMode';
import './before-session.css';
import { CAPABILITY_NOTE, CAPABILITY_STATE_LABELS, hostRequestMessage, MEETING_PLATFORM_LABELS, meetingPlatform, platformCapabilities, type MeetingPlatform } from '../../../core/meetings/invitation';
import { useRunner } from '../../components/use-runner';

/* ------------------------------------------------------------------ Textes (essais) */

export const BEFORE_SESSION_TEXTS = {
  title: 'Horaire et lieu',
  recordingTitle: 'Enregistrer le son de la réunion (facultatif)',
  intro: 'Seulement si vous enregistrez la séance ou la faites transcrire : micro, son, transcription, information des participants. Ouvrir ce bloc n’enregistre rien.',
  remote: 'La séance se tient dans l’outil du lien ; Project OS capte le micro de ce poste, et aussi le son du poste si vous choisissez « Micro et son du poste ».',
  linkPrivate: 'Le lien n’est jamais repris au compte rendu ni montré à l’écran public.',
  noLink: 'Aucun lien d’accès.',
  open: 'Ouvrir le lien',
  copy: 'Copier le lien',
  toneButton: 'Jouer un son d’essai',
  tonePlayed: 'Son d’essai joué. Si vous ne l’avez pas entendu, vérifiez le volume et la sortie son du poste.',
  toneFailed: 'Le son d’essai n’a pas pu être joué : vérifiez la sortie son du poste.',
} as const;

/** Phrase dite après « Copier le lien » (le presse-papiers est vidé ensuite : le lien peut porter un code de réunion). */
export const copiedSentence = (seconds: number): string =>
  `Lien copié. Le presse-papiers sera vidé dans ${plural(seconds, 'seconde', 'secondes')} : le lien peut porter le code de la réunion.`;

/* ------------------------------------------------------------------ Modalité et lien (aussi dans la console de la Tenue) */

/**
 * Ligne « modalité et lien » : libellé (« Non précisé » sans modalité), hôte du lien, **Ouvrir le lien** (confirmation du processus
 * principal) et **Copier le lien** (par le processus principal). Utilisée par « Avant la séance » et par l'en-tête de la console.
 * Dans la fenêtre « à côté » (D-1393), le lien se lit seulement.
 */
export function AccessLine({ modality, accessLink }: { modality: MeetingModality | null | undefined; accessLink: string | null | undefined }) {
  const [said, setSaid] = useState<string | null>(null);
  const { run, error } = useRunner();
  const link = accessLink ? meetingAccessLink(accessLink) : null;
  const open = () =>
    void run(async () => {
      setSaid(null);
      await call('shell.openExternal', { url: link!.href });
    });
  const copy = () =>
    void run(async () => {
      setSaid(null);
      const r = await call('shell.copySecret', { secret: link!.href });
      setSaid(copiedSentence(r.clearAfterSeconds));
    });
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
        {link && !besideBridge() && (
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
        <p className="small" role="status" data-access-copied>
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
        // Pas « url » : le navigateur refuserait un lien sans « https:// » avant que la règle commune ne l'ajoute (D-1502).
        type="text"
        inputMode="url"
        autoCapitalize="none"
        spellCheck={false}
        value={link}
        onChange={(e) => onLink(e.target.value)}
        maxLength={RICH_LINK_MAX}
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
  useStepGuard(editing && (modality !== (detail.modality ?? '') || link !== (detail.accessLink ?? '')));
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
              <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy || !!problem}>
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

/* ------------------------------------------------------------------ Horaire (mandat D-288, heures, L2bis-A4) */

export const HOURS_TEXTS = {
  title: 'Horaire',
  allDay: 'Journée entière : aucune heure de début ni de fin.',
  edit: 'Modifier l’horaire',
  saved: 'Horaire enregistré',
  both: 'Indiquez l’heure de début et l’heure de fin, ou aucune des deux (journée entière).',
  hint: 'Facultatif. L’agenda exporté reprend ces heures, dans le fuseau de ce poste.',
} as const;

/** Fuseau du poste, lu par le système (jamais supposé) : envoyé avec les heures, et sert à dire qu'une réunion a été réglée ailleurs. */
export function stationZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Heures saisies : aucune → `null` ; une seule → demandée ; fin pas après le début → refusée (même texte que la partie locale). */
export function hoursProblem(start: string, end: string): string | null {
  if (!start && !end) return null;
  if (!start || !end) return HOURS_TEXTS.both;
  return end > start ? null : MEETING_HOURS_ORDER_REFUSAL;
}

/** Heures à envoyer (`null` : journée entière), ou `undefined` si la saisie est refusée. */
export function hoursToSend(start: string, end: string): MeetingHours | null | undefined {
  if (hoursProblem(start, end)) return undefined;
  // Le fuseau du poste voyage avec les heures : un autre poste qui rejoue l'opération garde celui-ci.
  return start && end ? { start, end, timeZone: stationZone() } : null;
}

/** Libellé de l'horaire d'une réunion (« 14 h 00 – 15 h 30 », ou « Journée entière »). */
export function hoursText(h: MeetingHours | null | undefined, date?: string | null): string {
  return hoursWithHere(date, h, stationZone());
}

/** Champs « Début » et « Fin » (dialogue « Planifier une réunion » et « Avant la séance »). */
export function HoursFields({ idPrefix, start, end, onStart, onEnd, problem }: { idPrefix: string; start: string; end: string; onStart: (v: string) => void; onEnd: (v: string) => void; problem: string | null }) {
  return (
    <div className="form-field" data-hours-fields>
      <span className="before-session-row">
        <label htmlFor={`${idPrefix}-start`}>Heure de début</label>
        <input id={`${idPrefix}-start`} type="time" value={start} onChange={(e) => onStart(e.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={`${idPrefix}-hours-hint`} />
        <label htmlFor={`${idPrefix}-end`}>Heure de fin</label>
        <input id={`${idPrefix}-end`} type="time" value={end} onChange={(e) => onEnd(e.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={`${idPrefix}-hours-hint`} />
      </span>
      <p id={`${idPrefix}-hours-hint`} className={problem ? 'small before-session-problem' : 'small muted'} role={problem ? 'alert' : undefined} data-hours-problem={problem ? true : undefined}>
        {problem ?? HOURS_TEXTS.hint}
      </p>
    </div>
  );
}

function HoursEditor({ detail }: { detail: MeetingDetail }) {
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(detail.hours?.start ?? '');
  const [end, setEnd] = useState(detail.hours?.end ?? '');
  const { run, error, busy } = useRunner();
  const problem = hoursProblem(start, end);
  useStepGuard(editing && (start !== (detail.hours?.start ?? '') || end !== (detail.hours?.end ?? '')));
  const begin = () => {
    setStart(detail.hours?.start ?? '');
    setEnd(detail.hours?.end ?? '');
    setEditing(true);
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const hours = hoursToSend(start, end);
    if (hours === undefined) return;
    const done = await run(() => call('meetings.setAccess', { meetingId: detail.meeting.id, hours }), HOURS_TEXTS.saved);
    if (done) setEditing(false);
  };
  return (
    <div data-before-hours={detail.hours ? `${detail.hours.start}-${detail.hours.end}` : 'all-day'}>
      <p className="small" data-hours-line>
        {detail.hours ? hoursText(detail.hours, detail.date) : HOURS_TEXTS.allDay}
      </p>
      {detail.editable.content &&
        (editing ? (
          <form onSubmit={save} data-before-hours-form>
            <HoursFields idPrefix={`before-${detail.meeting.id}`} start={start} end={end} onStart={setStart} onEnd={setEnd} problem={problem} />
            <ErrorBanner error={error} />
            <div className="before-session-row">
              <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy || !!problem}>
                Enregistrer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Annuler
              </Button>
            </div>
          </form>
        ) : (
          <Button size="sm" onClick={begin} data-before-hours-edit>
            {HOURS_TEXTS.edit}
          </Button>
        ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Lieu (champ « Lieu » de la fiche, lu et écrit ici aussi) */

export function PlaceForm({ meeting, field, onDone }: { meeting: Item; field: FieldDef; onDone: () => void }) {
  const saved = meeting.fields[field.key] ?? null;
  const [value, setValue] = useState<FieldValue>(saved);
  const { run, error, busy } = useRunner();
  useStepGuard((value ?? '') !== (saved ?? ''));
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const text = typeof value === 'string' ? value.trim() : '';
    if (await run(() => call('items.update', { id: meeting.id, rev: meeting.rev, fields: { [field.key]: text || null } }), 'Lieu enregistré')) onDone();
  };
  const id = `before-${meeting.id}-place`;
  return (
    <form onSubmit={save}>
      <div className="before-session-fields">
        <label htmlFor={id}>{field.label}</label>
        <FieldInput def={field} id={id} value={value} onChange={setValue} />
      </div>
      <ErrorBanner error={error} />
      <div className="before-session-row">
        <Button data-shortcut="save" size="sm" variant="primary" type="submit" disabled={busy}>
          Enregistrer
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Annuler
        </Button>
      </div>
    </form>
  );
}

function PlaceEditor({ meeting, field, editable }: { meeting: Item; field: FieldDef; editable: boolean }) {
  const [editing, setEditing] = useState(false);
  const place = meeting.fields[field.key];
  return (
    <>
      <h4>{field.label}</h4>
      <div data-before-place>
        <p className="small">{typeof place === 'string' && place.trim() ? place : 'Aucun lieu indiqué.'}</p>
        {editable &&
          (editing ? (
            <PlaceForm meeting={meeting} field={field} onDone={() => setEditing(false)} />
          ) : (
            <Button size="sm" onClick={() => setEditing(true)}>
              Modifier le lieu
            </Button>
          ))}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ Plateforme de l'hôte (mandat D-288, ti-invitation ; TI-Autre, TI-5) */

export const HOST_TEXTS = {
  title: 'Plateforme et compte rendu de l’hôte',
  noWrite: 'Project OS n’écrit rien chez l’hôte : envoyez ce message depuis votre messagerie.',
  copy: 'Copier le message',
  messageLabel: 'Message pour demander le compte rendu à l’hôte',
} as const;

/** Plateforme dite d'après le lien. */
export function platformSentence(platform: MeetingPlatform | null): string {
  if (!platform) return 'Plateforme inconnue : aucun lien d’accès.';
  if (platform === 'other') return 'Plateforme non reconnue d’après le lien : Autre plateforme.';
  return `Plateforme reconnue d’après le lien : ${MEETING_PLATFORM_LABELS[platform]}.`;
}

export function PlatformLine({ link }: { link: string | null | undefined }) {
  const platform = meetingPlatform(link);
  return (
    <p className="small" data-platform={platform ?? 'none'}>
      {platformSentence(platform)}
    </p>
  );
}

export const messageCopiedSentence = (seconds: number): string => `Message copié. Le presse-papiers sera vidé dans ${plural(seconds, 'seconde', 'secondes')}.`;

/** Plateforme, ce qu'on peut en obtenir (capacités), et message à copier pour demander le compte rendu à l'hôte. */
export function HostPlatform({ detail }: { detail: MeetingDetail }) {
  const platform = meetingPlatform(detail.accessLink);
  const caps = platformCapabilities(platform);
  const message = hostRequestMessage({ title: detail.meeting.title, date: detail.date, platform });
  const [said, setSaid] = useState<string | null>(null);
  const { run, error } = useRunner();
  const copy = () =>
    void run(async () => {
      setSaid(null);
      const r = await call('shell.copySecret', { secret: message });
      setSaid(messageCopiedSentence(r.clearAfterSeconds));
    });
  return (
    <div data-host-platform={platform ?? 'none'}>
      <PlatformLine link={detail.accessLink} />
      <table aria-label="Ce que l’application de réunion permet" className="small" data-host-capabilities>
        <thead>
          <tr>
            <th scope="col">Ce qu’on peut obtenir</th>
            <th scope="col">État</th>
            <th scope="col">Précision</th>
          </tr>
        </thead>
        <tbody>
          {caps.map((c) => (
            <tr key={c.key} data-capability={c.key} data-capability-state={c.state}>
              <td>{c.label}</td>
              <td>
                <Badge tone={c.state === 'proven' ? 'success' : c.state === 'to_qualify' ? 'warning' : 'neutral'}>{CAPABILITY_STATE_LABELS[c.state]}</Badge>
              </td>
              <td>{c.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">{CAPABILITY_NOTE}</p>
      <label htmlFor={`host-message-${detail.meeting.id}`} className="small">
        {HOST_TEXTS.messageLabel}
      </label>
      <textarea id={`host-message-${detail.meeting.id}`} readOnly rows={8} value={message} data-host-message />
      <p className="before-session-row">
        <Button size="sm" onClick={copy} data-host-copy>
          {HOST_TEXTS.copy}
        </Button>
        <span className="small muted">{HOST_TEXTS.noWrite}</span>
      </p>
      {said && (
        <p className="small" role="status" data-host-copied>
          {said}
        </p>
      )}
      <ErrorBanner error={error} />
    </div>
  );
}

/* ------------------------------------------------------------------ Son d'essai */

/** Durée du son d'essai, et borne au-delà de laquelle le son est tenu pour non joué (poste sans sortie son : `onended` jamais reçu). */
export const TEST_TONE_SECONDS = 1;
export const TEST_TONE_TIMEOUT_MS = 4_000;

/** Joue un son court (440 Hz, volume bas) sur la sortie son du poste ; aucun fichier, rien d'écrit ; contexte audio toujours fermé. */
export async function playTestTone(timeoutMs: number = TEST_TONE_TIMEOUT_MS): Promise<void> {
  const Ctx = (globalThis as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
  if (!Ctx) throw new Error('AudioContext absent');
  const ctx = new Ctx();
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    if (ctx.state === 'suspended') await ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 440;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + TEST_TONE_SECONDS);
    osc.connect(gain).connect(ctx.destination);
    await new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Son d’essai sans fin : sortie son absente ou bloquée.')), timeoutMs);
      osc.onended = () => resolve();
      osc.start();
      osc.stop(ctx.currentTime + TEST_TONE_SECONDS);
    });
  } finally {
    if (timer) clearTimeout(timer);
    await ctx.close().catch(() => undefined);
  }
}

export function TestTone({ play = () => playTestTone() }: { play?: () => Promise<void> }) {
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

/**
 * Vue du bloc (pure, essais) : la lecture du mode du compte rendu et les encarts des modules sont donnés.
 *
 * Audit du 21/12/2026 (NOV-06, ERG-02) : seul ce qui sert à toute réunion reste visible — **Horaire et lieu** (horaire,
 * modalité, lien d'accès, plateforme). Le test du micro, le son d'essai, l'état du moteur de transcription, la notice et l'accord
 * d'enregistrement, et le mode du compte rendu sont rangés sous un seul bloc replié « Enregistrer la réunion (facultatif) »
 * (`data-before-recording`) : replié, son contenu reste monté (un test du micro en cours continue). Les rôles ne sont plus
 * répétés ici : ils sont dans « Participants », juste au-dessus.
 */
export function BeforeSessionView({ detail, source, panels, place }: { detail: MeetingDetail; source: MinutesSourceInfo | null | undefined; panels: ReactNode; place?: ReactNode }) {
  return (
    <>
      <section className="meetings-block before-session" aria-labelledby={`before-${detail.meeting.id}-h`} data-before-session>
        <h3 id={`before-${detail.meeting.id}-h`}>{BEFORE_SESSION_TEXTS.title}</h3>

        <h4>{HOURS_TEXTS.title}</h4>
        <HoursEditor key={detail.hours ? `${detail.hours.start}|${detail.hours.end}|${detail.hours.timeZone}` : 'all-day'} detail={detail} />

        {place}

        <h4>Modalité et lien d’accès</h4>
        <AccessEditor key={`${detail.modality ?? ''}|${detail.accessLink ?? ''}`} detail={detail} />

        {(detail.modality === 'remote' || detail.modality === 'hybrid' || !!detail.accessLink) && (
          <>
            <h4>{HOST_TEXTS.title}</h4>
            <HostPlatform detail={detail} />
          </>
        )}
      </section>

      <details className="meetings-block meetings-fold before-session" data-before-recording>
        <summary>
          <h3>{BEFORE_SESSION_TEXTS.recordingTitle}</h3>
        </summary>
        <p className="small muted">{BEFORE_SESSION_TEXTS.intro}</p>

        {panels}

        <h4>Son</h4>
        <TestTone />

        <h4>Compte rendu</h4>
        <ReadyList>
          <ReadyLine
            testId="minutes-mode"
            ok={source === undefined || source === null ? null : source.chosenMode !== null}
            label="Préparation du compte rendu"
            detail={
              source === undefined || source === null
                ? 'état inconnu.'
                : source.chosenMode !== null
                  ? `choisie : « ${MODE_LABELS[source.effectiveMode]} ».`
                  : `pas encore choisie pour cette réunion (par défaut : « ${MODE_LABELS[source.effectiveMode]} ») ; à choisir dans l’étape « Compte rendu ».`
            }
          />
        </ReadyList>
      </details>
    </>
  );
}

/** Bloc « Avant la séance » de l'étape Préparation : lecture seule du mode du compte rendu, encarts des modules, puis la vue. */
export function BeforeSession({ detail, ctx }: { detail: MeetingDetail; ctx: ProjectContext }) {
  const meetingId = detail.meeting.id;
  const source = useQuery(() => call('meetings.minutesSource', { meetingId }), [meetingId]);
  const panelCtx = { project: ctx, meetingId, category: detail.category, editable: detail.editable.content };
  const panels = (withPlace: boolean) => meetingPreparationPanels().flatMap((p) => ((p.withPlace ?? false) === withPlace ? [<Fragment key={p.key}>{p.render(panelCtx)}</Fragment>] : []));
  const type = findType(ctx.method.definition, detail.meeting.typeKey);
  const placeKey = meetingPlaceField(type);
  const placeField = type?.fields.find((f) => f.key === placeKey);
  const place = placeField && (
    <PlaceEditor meeting={detail.meeting} field={placeField} editable={detail.editable.content && !placeField.formula && itemWritable(ctx.project, ctx.method.definition, detail.meeting.typeKey)} />
  );
  return <BeforeSessionView detail={detail} source={source.data} panels={panels(false)} place={<>{place}{panels(true)}</>} />;
}

/**
 * Console de séance (UC-30) : le point courant et le suivant, un minuteur et Précédent / Suivant, dans l'étape
 * « Tenue » de la même fenêtre. Le point courant et le minuteur sont un état local de l'écran : aucune donnée
 * n'est enregistrée par la console. Les notes du point et les accès « Saisir un objet… » / « Proposer… » sont ceux
 * du point courant, fournis par l'appelant. « Projeter » ouvre l'écran public (SCR-E4) : la console n'envoie au
 * processus principal que le titre du point, l'état du minuteur et l'écran noir — jamais de notes ni de point suivant.
 * Diapositives (SCR-E5c) : le volet `SlidesPane` rend la diapositive courante ; son image (jetable) s'ajoute à l'état
 * relayé, les notes de l'orateur restent dans la console.
 *
 * Mandat D-288, tranche B-1 : touches de la séance (L2bis-D1, D7 : « B » ou « . » pour l'écran noir, depuis la console ou
 * la fenêtre publique) ; avis d'écran de projection débranché ou rebranché (L2bis-D8) ; reprise après interruption
 * (L2bis-D9) : le point courant, le minuteur et la position dans les diapositives sont gardés **sur ce poste** pour chaque
 * réunion (stockage local, jamais dans l'espace ni synchronisés ; ni notes, ni image) et proposés au retour dans la Tenue.
 *
 * Mandat D-288 point 4, tranche r1-public (D-296) : l'état de la collecte (enregistrement en cours, suspendu ou interrompu)
 * s'ajoute à l'état relayé ; il est lu (`recordings.captures`, sans refus inscrit) et relu à chaque changement des
 * enregistrements.
 *
 * Mandat D-288, tranche r2-seance (RD-2c) : la console **écrit** désormais le journal de séance de ce poste
 * (`meetings.logSession`) : passage à un point (et point courant à l'ouverture de la Tenue), diapositive affichée, fermeture
 * des diapositives. Rien d'autre (ni note, ni titre, ni image) ; nom et empreinte de la pièce sont relus par le service.
 * L'écriture part sans attendre, par `call` ; un échec n'interrompt ni la séance ni la
 * projection. La console ne distingue pas une répétition : la répétition se fait dans l'étape « Préparation ».
 *
 * Mandat D-288, tranche r3-avant (RD-1a) : l'en-tête dit la modalité de la réunion (« Non précisé » sans modalité) avec
 * **Ouvrir le lien** et **Copier le lien** (`AccessLine`, partagée avec « Avant la séance »). Le lien reste dans la console :
 * il n'entre jamais dans l'état relayé à l'écran public.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AgendaPoint } from '../../../core/contracts/api/meetings';
import { Button, ErrorBanner } from '../../components/ui';
import type { AppEventName } from '../../../core/contracts/bridge';
import { useQuery } from '../../api/hooks';
import { call } from '../../api/client';
import { COLLECTION_LABELS, collectionState, type CollectionState } from './collection-state';
import { consoleKeyCommand, slideKeyCommand } from '../../components/viewer/deck-session';
import { PUBLIC_KEY_EVENT, SlidesPane, type SlidePosition, type SlideResume } from './SlidesPane';
import { AGENDA_OUTCOME_LABELS, pointClock } from '../../../core/meetings/agenda-plan';
import { Sign } from '../../components/icons';
import { useRunner } from '../../components/use-runner';
import { plural } from '../../components/text';
import { toIsoDate } from '../../../core/domain/dates';
import './agenda.css';
import type { AgendaOutcome, MeetingHours, MeetingModality } from '../../../core/contracts/api/meetings';
import { AccessLine, stationZone } from './BeforeSession';

/** Durée écoulée en « mm:ss » (« h:mm:ss » au-delà d'une heure). */
export function formatElapsed(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(h > 0 ? 2 : 1, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Secondes réellement passées depuis l'ancre : compter les battements prendrait du retard (fenêtre réduite, poste occupé ou en veille). */
export function elapsedSince(anchor: { base: number; at: number }, running: boolean): number {
  return Math.floor(anchor.base + (running ? Math.max(0, Date.now() - anchor.at) / 1000 : 0));
}

/** Index du point courant : celui de l'identifiant retenu, sinon le premier (point retiré ou jamais choisi). */
export function currentIndex(points: AgendaPoint[], currentId: string | null): number {
  const i = currentId ? points.findIndex((p) => p.id === currentId) : -1;
  return i >= 0 ? i : 0;
}

/* ------------------------------------------------------------------ Reprise après interruption (L2bis-D9) */

/** Clé du stockage local du poste (même famille que les saisies non enregistrées des réunions). */
export const SEANCE_PREFIX = 'project-os.meetings.seance.';
const SECONDS_MAX = 366 * 24 * 3600;
const SOURCE_MAX = 200;

/** Position de la séance gardée sur ce poste : point, minuteur, diapositive ; rien d'autre (ni notes, ni image, ni titre). */
export interface SeanceMemory {
  pointId: string | null;
  secondes: number;
  diapo: SlidePosition | null;
  /** D-565 : secondes déjà passées sur les autres points de la séance ; absent : aucun autre point entamé. */
  passes?: Record<string, number>;
  /** Heure du dernier changement de la position (ISO) ; pas forcément celle de la coupure (minuteur en pause). */
  at: string;
}

/** Lecture tolérante : toute forme inattendue donne `null` (aucune reprise plutôt qu'une reprise fausse). */
export function parseSeanceMemory(raw: string | null): SeanceMemory | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const { pointId, secondes, diapo, passes, at } = v as Record<string, unknown>;
  if (pointId !== null && (typeof pointId !== 'string' || pointId.length === 0 || pointId.length > SOURCE_MAX)) return null;
  if (typeof secondes !== 'number' || !Number.isFinite(secondes) || secondes < 0 || secondes > SECONDS_MAX) return null;
  if (typeof at !== 'string' || Number.isNaN(Date.parse(at))) return null;
  let position: SlidePosition | null = null;
  if (diapo !== null && diapo !== undefined) {
    const d = diapo as Record<string, unknown>;
    if (typeof d !== 'object' || typeof d.source !== 'string' || !/^[ad]:/.test(d.source) || d.source.length > SOURCE_MAX || typeof d.page !== 'number' || !Number.isInteger(d.page) || d.page < 1) return null;
    position = { source: d.source, page: d.page };
  }
  // Temps des autres points : une valeur inattendue est laissée de côté, la position reste bonne.
  const kept =
    typeof passes === 'object' && passes !== null && !Array.isArray(passes)
      ? Object.entries(passes).filter((e): e is [string, number] => e[0].length <= SOURCE_MAX && typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0 && e[1] <= SECONDS_MAX)
      : [];
  return { pointId, secondes: Math.floor(secondes), diapo: position, ...(kept.length ? { passes: Object.fromEntries(kept) } : {}), at };
}

/** Une mémoire qui mérite une reprise : un point autre que le premier, un minuteur entamé ou une diapositive ouverte. */
export function worthResuming(memory: SeanceMemory | null, points: AgendaPoint[]): boolean {
  if (!memory) return false;
  return (memory.pointId !== null && currentIndex(points, memory.pointId) > 0) || memory.secondes > 0 || memory.diapo !== null;
}

export function readSeance(meetingId: string): SeanceMemory | null {
  try {
    return parseSeanceMemory(window.localStorage.getItem(SEANCE_PREFIX + meetingId));
  } catch {
    return null;
  }
}

/**
 * Écrit la position de la séance (ou l'efface quand rien n'a avancé). Position inchangée : rien n'est récrit, l'heure
 * gardée reste celle du dernier changement (rouvrir la Tenue ne la déplace pas).
 */
export function writeSeance(meetingId: string, memory: Omit<SeanceMemory, 'at'>): void {
  try {
    const key = SEANCE_PREFIX + meetingId;
    if (memory.pointId === null && memory.secondes === 0 && memory.diapo === null && !memory.passes) {
      window.localStorage.removeItem(key);
      return;
    }
    const prev = parseSeanceMemory(window.localStorage.getItem(key));
    const same = prev !== null && prev.pointId === memory.pointId && prev.secondes === memory.secondes && prev.diapo?.source === memory.diapo?.source && prev.diapo?.page === memory.diapo?.page && JSON.stringify(prev.passes) === JSON.stringify(memory.passes);
    if (!same) window.localStorage.setItem(key, JSON.stringify({ ...memory, at: new Date().toISOString() }));
  } catch {
    /* stockage local indisponible : la séance continue sans reprise possible */
  }
}

function clearSeance(meetingId: string): void {
  try {
    window.localStorage.removeItem(SEANCE_PREFIX + meetingId);
  } catch {
    /* sans effet */
  }
}

/** « le 07/12 à 10:42 » (heure locale du poste). */
function when(at: string): string {
  const d = new Date(at);
  const two = (n: number) => String(n).padStart(2, '0');
  return `le ${two(d.getDate())}/${two(d.getMonth() + 1)} à ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/* ------------------------------------------------------------------ État de la collecte (D-296) */

/**
 * État de la collecte de la réunion : `recordings.captures` par `call` ; aucune capture : `null` (rien n'est montré).
 * Lecture en échec : dite par l'encart de l'écran, jamais un état deviné.
 */
export async function readCollection(meetingId: string, _projectId: string | null | undefined): Promise<CollectionState | null> {
  return collectionState(await call('recordings.captures', { meetingId }));
}

/** État relayé à la fenêtre publique : titre, minuteur, noir, diapositive éventuelle, collecte éventuelle ; rien d'autre. */
export function buildPublicState(p: { titre: string; running: boolean; anchor: { base: number; at: number }; noir: boolean; slide: string | null; collecte: CollectionState | null; durationMin?: number | null | undefined }) {
  return {
    titre: p.titre,
    minuteur: { enMarche: p.running, secondesDeBase: p.anchor.base, horodatage: p.anchor.at, ...(p.durationMin ? { prevu: p.durationMin * 60 } : {}) },
    noir: p.noir,
    ...(p.slide ? { diapo: p.slide } : {}),
    ...(p.collecte ? { collecte: p.collecte } : {}),
  };
}

/* ------------------------------------------------------------------ Journal de séance (mandat D-288, r2-seance) */

type SessionLogParams = { kind: 'point'; agendaId: string } | { kind: 'slide'; attachmentId?: string; slide: number } | { kind: 'slides_closed' };

/** Entrée du journal pour une position des diapositives : pièce de la réunion (`a:`), document du projet (numéro seul), fermeture. */
export function slideLogEntry(position: SlidePosition | null): SessionLogParams {
  if (!position) return { kind: 'slides_closed' };
  return position.source.startsWith('a:') ? { kind: 'slide', attachmentId: position.source.slice(2), slide: position.page } : { kind: 'slide', slide: position.page };
}

/** Ce que la console a déjà noté des diapositives : dernière position notée et diapositive notée depuis la dernière fermeture. */
export interface SlideLogState {
  key: string | null;
  sent: boolean;
}
export const SLIDE_LOG_START: SlideLogState = { key: null, sent: false };

/**
 * Entrée à noter quand le volet des diapositives remet une position (relance 1, D3) : une diapositive nouvelle, y compris celle
 * d'une **reprise de la projection** ; la fermeture seulement après une diapositive notée ; rien pour une position déjà notée.
 */
export function nextSlideLog(state: SlideLogState, position: SlidePosition | null): { entry: SessionLogParams | null; state: SlideLogState } {
  const key = position ? `${position.source}#${position.page}` : null;
  if (key === state.key) return { entry: null, state };
  if (!position) return { entry: state.sent ? slideLogEntry(null) : null, state: SLIDE_LOG_START };
  return { entry: slideLogEntry(position), state: { key, sent: true } };
}

/** La console n'écrit le journal que pour une réunion dont le contenu est modifiable ici (relance 1, D2). */
export const sessionLogEnabled = (meetingId: string | undefined, editable: boolean): meetingId is string => !!meetingId && editable;

/** Écrit une entrée du journal sans attendre : refus ou panne, la séance continue (rien n'est montré). */
export function writeSessionLog(meetingId: string, _projectId: string | null | undefined, entry: SessionLogParams): void {
  try {
    void call('meetings.logSession', { meetingId, ...entry }).catch(() => undefined);
  } catch {
    /* sans effet sur la séance */
  }
}

/** Phrase discrète près de « Projeter » : ce que la salle lit. */
export function CollectionNotice({ collecte }: { collecte: CollectionState | null }) {
  if (!collecte) return null;
  return (
    <span className="small muted" role="status" data-public-collecte={collecte}>
      La salle voit : {COLLECTION_LABELS[collecte]}
    </span>
  );
}

/** Minutes entre `now` (heure du poste) et la fin de la réunion ; `null` hors du jour, sans heures, ou dans un autre fuseau. */
export function minutesToEnd(date: string | null, hours: MeetingHours | null, now: Date, zone: string): number | null {
  if (!hours || !date || date !== toIsoDate(now) || hours.timeZone !== zone) return null;
  const at = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const minute = now.getHours() * 60 + now.getMinutes();
  // Avant l'heure de début (préparation dans la salle), le compte n'aide pas encore.
  return minute < at(hours.start) ? null : at(hours.end) - minute;
}

/** « Fin prévue à 11:00, dans 12 minutes » : relu deux fois par minute, le jour de la réunion seulement. */
function SessionEnd({ date, hours }: { date: string | null; hours: MeetingHours | null }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const left = minutesToEnd(date, hours, now, stationZone());
  if (left === null) return null;
  return (
    <p className={left < 0 ? 'console-end small is-over' : 'console-end small muted'} data-session-end>
      Fin prévue à {hours!.end}
      {left > 0 ? `, dans ${plural(left, 'minute', 'minutes')}` : left === 0 ? ', maintenant' : `, dépassée de ${plural(-left, 'minute', 'minutes')}`}
    </p>
  );
}

/** État de l'écran public tel que le principal le dit (L2bis-D8 : `ecran`). */
type PublicMode = 'plein-ecran' | 'fenetre' | 'replie';

/**
 * `editable` (relance 1 de r2-seance, D2) : contenu de la réunion modifiable ici (`detail.editable.content`) ; faux, la console
 * n'écrit pas le journal. Absent : vrai (passage demandé pour que `SessionPanel.tsx` le transmette).
 */
export function SessionConsole({
  points,
  meetingId,
  projectId,
  editable = true,
  access,
  schedule,
  children,
}: {
  points: AgendaPoint[];
  meetingId?: string;
  projectId?: string;
  editable?: boolean;
  /** Mandat D-288, r3-avant : modalité et lien d'accès de la réunion, dits dans l'en-tête (absent : rien n'est dit). */
  access?: { modality: MeetingModality | null; accessLink: string | null };
  /** D-565 : jour et heures de la réunion, pour dire l'heure de fin pendant la séance. */
  schedule?: { date: string | null; hours: MeetingHours | null };
  children: (point: AgendaPoint, index: number, current: boolean) => ReactNode;
}) {
  // Mémoire de la séance sur ce poste, lue une fois à l'ouverture de la Tenue (L2bis-D9).
  const [memory] = useState<SeanceMemory | null>(() => (meetingId ? readSeance(meetingId) : null));
  const [currentId, setCurrentId] = useState<string | null>(() => memory?.pointId ?? null);
  const [seconds, setSeconds] = useState(() => memory?.secondes ?? 0);
  const [running, setRunning] = useState(false);
  // Relayée aussi à l'écran public, qui fait le même calcul.
  const [anchor, setAnchor] = useState(() => ({ base: memory?.secondes ?? 0, at: Date.now() }));
  const [reprise, setReprise] = useState<SeanceMemory | null>(() => (worthResuming(memory, points) ? memory : null));
  const [slidePos, setSlidePos] = useState<SlidePosition | null>(() => memory?.diapo ?? null);
  const [resume, setResume] = useState<SlideResume | null>(null);
  const [paneKey, setPaneKey] = useState(0);
  // D-565 : temps déjà passé sur chaque point de cette séance ; revenir à un point reprend son temps, sans le remettre à zéro.
  const spent = useRef(new Map<string, number>(Object.entries(memory?.passes ?? {})));
  const outcomes = useRunner();
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds(elapsedSince(anchor, true)), 500);
    return () => clearInterval(t);
  }, [running, anchor]);
  // Écrite à chaque changement (un plantage ne perd au plus qu'une seconde du minuteur) ; rien au montage sans changement.
  useEffect(() => {
    if (meetingId) {
      const passes = Object.fromEntries([...spent.current].filter(([id, s]) => s > 0 && id !== currentId));
      writeSeance(meetingId, { pointId: currentId, secondes: seconds, diapo: slidePos, ...(Object.keys(passes).length ? { passes } : {}) });
    }
  }, [meetingId, currentId, seconds, slidePos]);
  // Journal de séance (r2-seance) : point courant à l'ouverture de la Tenue puis à chaque changement ; diapositive à chaque
  // changement après l'ouverture (une position gardée mais pas encore reprise n'est pas une diapositive affichée).
  const shownPointId = points.length ? points[currentIndex(points, currentId)]!.id : null;
  const logging = sessionLogEnabled(meetingId, editable);
  useEffect(() => {
    if (logging && shownPointId) writeSessionLog(meetingId!, projectId, { kind: 'point', agendaId: shownPointId });
  }, [logging, meetingId, projectId, shownPointId]);
  // La position gardée sur ce poste (même objet qu'à l'ouverture) n'est pas une diapositive affichée ; toute position remise par
  // le volet (nouvel objet, reprise de la projection comprise) passe par `nextSlideLog`.
  const initialPos = useRef(slidePos);
  const slideLog = useRef<SlideLogState>(SLIDE_LOG_START);
  useEffect(() => {
    if (!logging || slidePos === initialPos.current) return;
    const next = nextSlideLog(slideLog.current, slidePos);
    slideLog.current = next.state;
    if (next.entry) writeSessionLog(meetingId!, projectId, next.entry);
  }, [logging, meetingId, projectId, slidePos]);
  // Quitter la Tenue ferme les diapositives : la fin de la projection est notée (seulement après une diapositive notée).
  const logTarget = useRef({ meetingId, projectId, logging });
  logTarget.current = { meetingId, projectId, logging };
  useEffect(
    () => () => {
      const t = logTarget.current;
      if (t.logging && t.meetingId && slideLog.current.sent) writeSessionLog(t.meetingId, t.projectId, { kind: 'slides_closed' });
      slideLog.current = SLIDE_LOG_START;
    },
    [],
  );

  // Écran public : le principal est l'unique relais ; la fenêtre publique calcule son chronomètre depuis l'ancre.
  const [projecting, setProjecting] = useState(false);
  const [noir, setNoir] = useState(false);
  const [mode, setMode] = useState<{ now: PublicMode; back: boolean }>({ now: 'fenetre', back: false });
  const projectingRef = useRef(false);
  projectingRef.current = projecting;
  const title = points[currentIndex(points, currentId)]?.title ?? '';
  const durationMin = points[currentIndex(points, currentId)]?.durationMin ?? null;
  const [slide, setSlide] = useState<string | null>(null);
  // État de la collecte (D-296) : relu à chaque changement des enregistrements, pendant la Tenue seulement (console montée).
  const collectionQ = useQuery(() => (meetingId ? readCollection(meetingId, projectId) : Promise.resolve(null)), [meetingId, projectId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  // Relecture en échec : l'ancien état (« en cours ») n'est pas gardé, il est relayé à la fenêtre publique.
  const collecte = collectionQ.failed ? null : (collectionQ.data ?? null);
  const publicState = buildPublicState({ titre: title, running, anchor, noir, slide, collecte, durationMin });
  const callPublic = (method: string, params?: unknown) => {
    window.projectOs?.invoke(method, params).catch(() => undefined);
  };
  useEffect(() => {
    const off = window.projectOs?.on('publicScreen.state' as AppEventName, ((p: { ouvert: boolean; noir: boolean; ecran?: PublicMode }) => {
      setProjecting(p.ouvert);
      setNoir(p.noir);
      const now = p.ecran === 'plein-ecran' || p.ecran === 'replie' ? p.ecran : 'fenetre';
      // « Rebranché » : passage de replié à plein écran, dit jusqu'au changement suivant.
      setMode((m) => ({ now, back: now === 'plein-ecran' && (m.now === 'replie' || (m.back && m.now === 'plein-ecran')) }));
    }) as never);
    return () => {
      off?.();
      // Quitter l'étape « Tenue » ou changer de réunion ferme l'écran public.
      if (projectingRef.current) callPublic('publicScreen.close');
    };
  }, []);
  useEffect(() => {
    if (projecting) callPublic('publicScreen.update', publicState);
  }, [projecting, title, running, anchor, noir, slide, collecte, durationMin]);

  // Écran noir au clavier ou à la télécommande (« B » ou « . », L2bis-D1 et D7) : seulement pendant une projection.
  const toggleBlackRef = useRef<() => boolean>(() => false);
  toggleBlackRef.current = () => {
    if (!projectingRef.current) return false;
    setNoir((n) => !n);
    return true;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (consoleKeyCommand(e) === 'noir' && toggleBlackRef.current()) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    const off = window.projectOs?.on(PUBLIC_KEY_EVENT as never, ((p: { touche?: unknown }) => {
      if (typeof p?.touche === 'string' && slideKeyCommand(p.touche) === 'noir') toggleBlackRef.current();
    }) as never);
    return () => {
      window.removeEventListener('keydown', onKey);
      off?.();
    };
  }, []);

  const resumeProjection = () => {
    if (reprise?.diapo) setResume((r) => ({ position: reprise.diapo!, n: (r?.n ?? 0) + 1 }));
    if (!projecting) callPublic('publicScreen.open', publicState);
    setReprise(null);
  };
  const restart = () => {
    if (meetingId) clearSeance(meetingId);
    spent.current.clear();
    setReprise(null);
    setResume(null);
    setRunning(false);
    setCurrentId(null);
    setSeconds(0);
    setAnchor({ base: 0, at: Date.now() });
    setSlidePos(null);
    setSlide(null);
    setPaneKey((k) => k + 1);
  };
  const repriseBanner = reprise && (
    <div className="banner" role="status" data-seance-reprise>
      <p>
        <strong>Position de la séance enregistrée {when(reprise.at)}.</strong> Reprise au point « {points[currentIndex(points, reprise.pointId)]?.title ?? ''} », minuteur à {formatElapsed(reprise.secondes)} (en pause)
        {reprise.diapo ? `, diapositive ${reprise.diapo.page}` : ''}.
      </p>
      <div>
        <Button size="sm" variant="primary" data-seance-reprendre onClick={resumeProjection}>
          Reprendre la projection
        </Button>{' '}
        <Button size="sm" variant="ghost" data-seance-recommencer onClick={restart}>
          Repartir du début
        </Button>{' '}
        <Button size="sm" variant="ghost" onClick={() => setReprise(null)}>
          Masquer
        </Button>
      </div>
    </div>
  );
  const displayNotice = projecting && (mode.now === 'replie' || mode.back || mode.now === 'fenetre') && (
    <p className={mode.now === 'replie' ? 'banner' : 'small muted'} role="status" data-public-display={mode.now === 'replie' ? 'replie' : mode.back ? 'rebranche' : 'fenetre'}>
      {mode.now === 'replie'
        ? 'L’écran de projection a été débranché : l’écran public est replié dans une fenêtre ordinaire sur cet écran. Rebranchez le câble : la projection y reviendra en plein écran.'
        : mode.back
          ? 'Écran de projection rebranché : la projection est revenue en plein écran.'
          : 'Aucun second écran détecté : l’écran public est une fenêtre ordinaire. Branchez le projecteur : elle s’y placera en plein écran.'}
    </p>
  );
  const accessLine = access && (
    <div className="meetings-console-access" data-console-access>
      <AccessLine modality={access.modality} accessLink={access.accessLink} />
    </div>
  );
  const pane = (id: string) => <SlidesPane key={paneKey} meetingId={id} onSlide={setSlide} onPosition={setSlidePos} resume={resume} />;

  if (points.length === 0) {
    return (
      <div className="meetings-console" data-console>
        {accessLine}
        <p className="muted">L’ordre du jour est vide : ajoutez des points dans l’étape « Préparation ».</p>
        {meetingId && (
          <>
            {repriseBanner}
            <div className="meetings-console-public" role="group" aria-label="Écran public">
              {projecting ? (
                <>
                  <Button size="sm" aria-pressed={noir} data-public-black onClick={() => setNoir(!noir)}>
                    Écran noir
                  </Button>
                  <Button size="sm" variant="ghost" data-public-stop onClick={() => callPublic('publicScreen.close')}>
                    Arrêter la projection
                  </Button>
                  {!noir && <CollectionNotice collecte={collecte} />}
                </>
              ) : (
                <Button size="sm" data-public-start onClick={() => callPublic('publicScreen.open', publicState)}>
                  Projeter
                </Button>
              )}
            </div>
            {displayNotice}
            {pane(meetingId)}
          </>
        )}
      </div>
    );
  }
  const index = currentIndex(points, currentId);
  const point = points[index]!;
  const next = points[index + 1];
  const go = (to: number) => {
    if (to === index) return;
    spent.current.set(point.id, elapsedSince(anchor, running));
    const base = spent.current.get(points[to]!.id) ?? 0;
    setCurrentId(points[to]!.id);
    setSeconds(base);
    setAnchor({ base, at: Date.now() });
  };
  const startOrPause = () => {
    const base = elapsedSince(anchor, running);
    setSeconds(base);
    setAnchor({ base, at: Date.now() });
    setRunning(!running);
  };
  const clock = pointClock(point.durationMin, seconds);
  const mark = (outcome: AgendaOutcome) => void outcomes.run(() => call('meetings.updateAgendaPoint', { id: point.id, outcome: point.outcome === outcome ? null : outcome }));
  return (
    <div className="meetings-console" data-console>
      {accessLine}
      {repriseBanner}
      <div className="meetings-console-bar">
        <div>
          <div className="small muted">
            Point {index + 1} sur {points.length}
          </div>
          <div className="meetings-console-current" data-console-current>
            {point.title}
          </div>
          <div className="small muted" data-console-next>
            {next ? `Suivant : ${next.title}` : 'Dernier point de l’ordre du jour'}
          </div>
        </div>
        <div className="meetings-console-timer" role="group" aria-label="Minuteur du point" data-clock={clock.tone}>
          <span className="console-clock">
            <output className="meetings-console-time" aria-live="off">
              {clock.remaining === null ? formatElapsed(seconds) : clock.remaining < 0 ? `+${formatElapsed(-clock.remaining)}` : formatElapsed(clock.remaining)}
            </output>
            {clock.remaining !== null && (
              <span className="console-clock-words" role="status">
                {clock.tone === 'over' ? 'Temps prévu dépassé' : clock.tone === 'soon' ? 'Bientôt la fin du temps prévu' : `sur ${point.durationMin} min`}
              </span>
            )}
          </span>
          <Button size="sm" onClick={startOrPause} aria-pressed={running}>
            {running ? 'Pause' : seconds > 0 ? 'Reprendre' : 'Démarrer'}
          </Button>
          <Button size="sm" variant="ghost" disabled={seconds === 0} onClick={() => { setRunning(false); setSeconds(0); setAnchor({ base: 0, at: Date.now() }); }}>
            Remettre à zéro
          </Button>
        </div>
        <div className="meetings-console-public" role="group" aria-label="Écran public">
          {projecting ? (
            <>
              <Button size="sm" aria-pressed={noir} data-public-black onClick={() => setNoir(!noir)}>
                Écran noir
              </Button>
              <Button size="sm" variant="ghost" data-public-stop onClick={() => callPublic('publicScreen.close')}>
                Arrêter la projection
              </Button>
              {!noir && <CollectionNotice collecte={collecte} />}
            </>
          ) : (
            <Button size="sm" data-public-start onClick={() => callPublic('publicScreen.open', publicState)}>
              Projeter
            </Button>
          )}
        </div>
        <div className="meetings-console-nav">
          <Button size="sm" disabled={index === 0} onClick={() => go(index - 1)}>
            Précédent
          </Button>
          <Button size="sm" variant="primary" disabled={!next} onClick={() => go(index + 1)}>
            Suivant
          </Button>
        </div>
      </div>
      {editable && (
        <div className="series-actions" role="group" aria-label="Où en est le point">
          {(['done', 'postponed'] as const).map((o) => (
            <Button key={o} size="sm" aria-pressed={point.outcome === o} disabled={outcomes.busy} onClick={() => mark(o)} data-point-outcome={o}>
              {point.outcome === o && <Sign kind="yes" />} {AGENDA_OUTCOME_LABELS[o]}
            </Button>
          ))}
        </div>
      )}
      <ErrorBanner error={outcomes.error} />
      <ol className="console-points" aria-label="Points de l’ordre du jour">
        {points.map((p, i) => (
          <li key={p.id}>
            <button type="button" className="console-point" aria-current={i === index ? 'step' : undefined} data-outcome={p.outcome ?? undefined} title={p.title} onClick={() => go(i)}>
              {p.outcome === 'done' ? <Sign kind="yes" /> : <span aria-hidden="true">{i + 1}</span>}
              <span>
                {p.title}
                {p.outcome && <span className="sr-only"> ({AGENDA_OUTCOME_LABELS[p.outcome]})</span>}
                {p.outcome === 'postponed' && <span aria-hidden="true"> (reporté)</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {schedule && <SessionEnd date={schedule.date} hours={schedule.hours} />}
      {displayNotice}
      {pane(point.meetingId)}
      {/* Tous les points restent montés (seul le courant est visible) : changer de point ne perd aucune saisie non enregistrée. */}
      <ol className="meetings-points">{points.map((p, i) => children(p, i, i === index))}</ol>
    </div>
  );
}

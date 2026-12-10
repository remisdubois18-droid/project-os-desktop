/**
 * Diapositives de la séance (SCR-E5c, UC-30, décision D-42) : dans l'étape « Tenue », on choisit une présentation
 * jointe à la réunion ; la console demande son PDF dérivé (`meetings.slideDeck`, convertisseur facultatif) et rend,
 * avec pdf.js, la diapositive courante et la suivante — **une page à la fois**, la suivante à l'avance, jamais tout le
 * document. La navigation entre diapositives est indépendante du point courant (D4 (a)). Les notes de l'orateur de la
 * diapositive courante restent dans la console ; seule l'image de la diapositive courante est remise à l'appelant pour
 * l'écran public. Images dérivées et jetables : rien n'est enregistré ni synchronisé. Sans convertisseur ou si le rendu
 * échoue : message clair et « Ouvrir le .pptx ».
 *
 * Mandat D-288, tranche B-1 :
 * - L2bis-D4 : on passe aussi aux **documents du projet** lisibles par le compte (`documents.list`, même filtrage d'accès
 *   que l'onglet Documents) : PDF rendus sans convertisseur, images (PNG, JPEG, GIF, WebP) réencodées en JPEG, fichiers
 *   Office convertis — la version courante, lue par `documents.viewVersion` (même lecture que la visionneuse). Le numéro de
 *   version présenté est affiché. Les schémas natifs ne sont pas proposés (pas encore projetables).
 * - L2bis-D1 : clavier et télécommande (Page suivante / précédente, flèches gauche et droite, Début, Fin), dans la console
 *   (jamais pendant une saisie) et relayés depuis la fenêtre publique ; table unique `slideKeyCommand`.
 * - L2bis-D9 : la position (source et page) est remise à la console, qui la garde sur le poste ; une reprise demandée par
 *   la console rouvre la même source à la même page.
 *
 * Mandat D-288, tranche B-4 :
 * - L2bis-D4 / C3 : les pièces **PDF et images** jointes à la réunion se projettent aussi (`meetings.slideDeck` les rend sans
 *   convertisseur) ; une version d'un document jointe au dossier de séance (« v2-… ») se projette comme pièce de la réunion.
 * - L2bis-D10 : effets non restitués (transition, animation, vidéo, son) signalés **dans la console** pour la diapositive
 *   courante (jamais à l'écran public).
 * - L2bis-E1 : la pièce projetée et la diapositive affichée sont tenues à jour sur ce poste (`presentedNow`) pour la
 *   provenance d'une proposition faite à ce moment (`meetings.createProposal`, champ `presented`).
 * - L2bis-D2 : `rehearseAttachment` (« Répéter », étape Préparation) ouvre chaque pièce comme en séance, sans rien projeter.
 *
 * Mandat D-288, tranche seance-points :
 * - L2bis-D4 : les **schémas natifs** du projet (`documents.listDiagrams`, mêmes droits) sont proposés sous « Schémas du projet » ;
 *   la version rangée est relue (`documents.readDiagram`), dessinée par le SVG **du noyau** (`diagramSvg`, le même que l'export
 *   PNG de `features/diagrams/png-export.ts`) et ouverte comme une image par la visionneuse de séance (`DeckSession.openImage`).
 * - L2bis-E1 : la pièce présentée garde aussi son nom et son empreinte (`presentedPiece`) pour la provenance d'un élément saisi
 *   pendant la projection (« Saisir un élément… », `presentedNote`) ; `presentedNow` garde la forme envoyée à « Proposer… ».
 */
import { useEffect, useRef, useState } from 'react';
import type { Attachment } from '../../../core/contracts/api/meetings';
import type { ConverterFamily, DocumentSummary } from '../../../core/contracts/api/documents';
import { diagramSvg } from '../../../core/diagrams';
import { viewKindOf } from '../../../core/documents/view-formats';
import type { ApiResult } from '../../../core/contracts/api';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { Button } from '../../components/ui';
import { consoleKeyCommand, DeckSession, pageAfter, slideKeyCommand, type SlideCommand } from '../../components/viewer/deck-session';
import { LibreOfficeHelp } from '../../components/viewer/LibreOfficeHelp';
import { evictExcept, slideWindow } from '../../components/viewer/deck-window';

/** Pièces jointes que le convertisseur sait rendre en PDF (famille « présentation »). */
export const isPresentationFile = (fileName: string): boolean => /\.(pptx|ppsx|ppt|pps|odp)$/i.test(fileName);

/**
 * Pièces jointes PDF ou image : projetées sans convertisseur depuis B-4 (`meetings.slideDeck`). Même liste que la
 * visionneuse (`viewKindOf`, `core/documents/view-formats.ts`) : aucune seconde liste d'extensions.
 */
export const isPdfOrImageFile = (fileName: string): boolean => {
  const kind = viewKindOf(fileName);
  return kind === 'pdf' || kind === 'image';
};

/** Pièce de la réunion projetable depuis la console : présentation (convertie), PDF ou image (B-4). */
export const isProjectableAttachment = (fileName: string): boolean => isPresentationFile(fileName) || isPdfOrImageFile(fileName);

/* ------------------------------------------------------------------ Version présentée (L2bis-E1) */

/** Pièce de la réunion projetée et diapositive affichée, sur ce poste ; rien pour un document du projet (choix B-4). */
export interface PresentedNow {
  attachmentId: string;
  slide: number;
}

/** Pièce présentée avec son nom et son empreinte (seance-points, provenance d'un élément saisi pendant la projection). */
export interface PresentedPiece extends PresentedNow {
  fileName: string;
  sha256: string;
}

const presentedByMeeting = new Map<string, PresentedPiece>();

/**
 * Ce qui est projeté maintenant dans la réunion (pièce et diapositive), pour la provenance d'une proposition
 * (`meetings.createProposal`, `presented`) ; `null` quand rien n'est projeté ou qu'un document du projet l'est.
 */
export function presentedNow(meetingId: string): PresentedNow | null {
  const p = presentedByMeeting.get(meetingId);
  return p ? { attachmentId: p.attachmentId, slide: p.slide } : null;
}

/** Même lecture que `presentedNow`, avec le nom et l'empreinte de la pièce (seance-points, L2bis-E1). */
export function presentedPiece(meetingId: string): PresentedPiece | null {
  const p = presentedByMeeting.get(meetingId);
  return p ? { ...p } : null;
}

/** Tient à jour la pièce projetée (ou l'oublie) pour la réunion : seule écriture de `presentedNow` et `presentedPiece`. */
export function rememberPresented(meetingId: string, shown: { id: string; fileName?: string; sha256?: string } | null, slide: number): void {
  if (shown) presentedByMeeting.set(meetingId, { attachmentId: shown.id, slide, fileName: shown.fileName ?? '', sha256: shown.sha256 ?? '' });
  else presentedByMeeting.delete(meetingId);
}

/**
 * Provenance d'un élément saisi pendant la projection (seance-points, L2bis-E1) : mêmes mots que la vue « Version présentée » des
 * propositions (B-4) — pièce, diapositive, empreinte courte.
 */
export function presentedNote(p: PresentedPiece): string {
  return `Saisi pendant la projection de « ${p.fileName} »${p.slide ? `, diapositive ${p.slide}` : ''}${p.sha256 ? ` — empreinte ${p.sha256.slice(0, 12)}` : ''}.`;
}

/** Libellés des effets non restitués (L2bis-D10). */
const EFFECT_LABELS: Record<SlideEffectKind, string> = { transition: 'transition', animation: 'animation', video: 'vidéo', audio: 'son' };
type SlideEffectKind = 'transition' | 'animation' | 'video' | 'audio';
export type SlideEffects = NonNullable<ApiResult<'meetings.slideDeck'>['effects']>;

/** « transition, animation » : effets d'une diapositive dits en mots. */
export const effectWords = (kinds: readonly SlideEffectKind[]): string => kinds.map((k) => EFFECT_LABELS[k]).join(', ');

/* ------------------------------------------------------------------ Répétition avant séance (L2bis-D2) */

/** Résultat de la répétition d'une pièce : pages, notes, effets non restitués, ou motif clair de l'échec. */
export interface Rehearsal {
  attachmentId: string;
  fileName: string;
  ok: boolean;
  pages: number;
  /** Diapositives qui portent des notes de l'orateur ; `null` : notes non lisibles pour ce format. */
  withNotes: number | null;
  effects: SlideEffects;
  /** Rendu sans convertisseur (PDF ou image) ou par le convertisseur nommé. */
  converter: string;
  message: string | null;
  /** LibreOffice absent ou incomplet (même aide qu'en séance). */
  help?: HelpNeeded;
  /** Image de la première diapositive (JPEG en `data:`) : essai de l'écran de projection. */
  firstSlide: string | null;
}

/**
 * Ouvre une pièce comme en séance (même lecture, même rendu), compte ses pages et ses notes, relève ses effets non
 * restitués et rend la première diapositive ; ne projette rien et n'écrit rien. Fichier absent, convertisseur manquant,
 * fichier abîmé : `ok` faux et motif lisible.
 */
export async function rehearseAttachment(attachment: Attachment, ask: typeof call = call, makeSession: () => DeckSession = () => new DeckSession()): Promise<Rehearsal> {
  const base = { attachmentId: attachment.id, fileName: attachment.fileName, pages: 0, withNotes: null, effects: [] as SlideEffects, converter: '', firstSlide: null };
  if (attachment.file.state !== 'available' && attachment.file.state !== 'modified') {
    return { ...base, ok: false, message: 'le fichier de la pièce n’est pas disponible sur ce poste ; rétablissez-le dans l’étape « Tenue ».' };
  }
  const deck = makeSession();
  try {
    const r = await ask('meetings.slideDeck', { id: attachment.id });
    const g = deck.begin();
    const opened = r.kind === 'image' ? await deck.openImage(g, `data:${r.imageType ?? 'image/png'};base64,${r.pdfBase64}`) : await deck.open(g, bytesOf(r.pdfBase64));
    if (!opened) return { ...base, ok: false, message: 'répétition interrompue.' };
    const pages = deck.pageCount;
    const firstSlide = pages > 0 ? await deck.render(g, 1, 1280) : null;
    return { ...base, ok: true, pages, withNotes: r.notes ? r.notes.filter((n) => n !== null && n.trim() !== '').length : null, effects: r.effects ?? [], converter: r.converter, message: null, firstSlide };
  } catch (e) {
    const help = helpOf(e, 'presentation');
    return { ...base, ok: false, message: messageOf(e), ...(help ? { help } : {}) };
  } finally {
    deck.close();
  }
}

/** Source projetable : présentation jointe à la réunion, document du projet (version courante) ou schéma natif (seance-points). */
export type SlideSource =
  | { key: string; kind: 'attachment'; attachment: Attachment; label: string }
  | { key: string; kind: 'document'; documentId: string; label: string }
  | { key: string; kind: 'diagram'; documentId: string; label: string };

/** Position dans la séance : source (`a:<pièce>`, `d:<document>` ou `s:<schéma>`) et page. Rien d'autre (ni notes, ni image). */
export interface SlidePosition {
  source: string;
  page: number;
}

/** Demande de reprise venue de la console (`n` change à chaque demande). */
export interface SlideResume {
  position: SlidePosition;
  n: number;
}

interface LoadedDeck {
  source: SlideSource;
}

/** Événement du principal : touche reçue par la fenêtre publique (relais, L2bis-D1 ; même nom que `src/main/public-screen.ts`). */
export const PUBLIC_KEY_EVENT = 'publicScreen.key';

function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

interface HelpNeeded {
  state: 'absent' | 'incomplete';
  family: ConverterFamily;
}

/** LibreOffice absent ou incomplet : l'aide remplace le message (`details` du refus `UNSUPPORTED`). */
function helpOf(e: unknown, fallback: ConverterFamily): HelpNeeded | undefined {
  if (!(e instanceof ApiError) || e.code !== 'UNSUPPORTED') return undefined;
  const d = e.details as { converter?: unknown; family?: unknown } | undefined;
  const c = d?.converter;
  if (c !== 'absent' && c !== 'incomplete') return undefined;
  const f = d?.family;
  return { state: c, family: f === 'text' || f === 'spreadsheet' || f === 'presentation' || f === 'drawing' ? f : fallback };
}

/** Lecture des droits puis appel (aide unique `callIfAllowed`) ; remplaçable par les essais. */
export type AskIfAllowed = typeof callIfAllowed;

/**
 * Documents du projet proposés à la projection : ceux que `documents.list` rend au compte (sans le droit : aucun), non
 * archivés, avec une version courante, hors schémas natifs (pas encore projetables). Sans la liste des schémas (droit
 * absent ou partiel, ou refus) : **aucun** document, plutôt que des schémas proposés qui échoueraient à l'ouverture.
 */
export async function projectDocuments(projectId: string, ask: AskIfAllowed = callIfAllowed): Promise<DocumentSummary[]> {
  return (await projectSlideDocuments(projectId, ask)).documents;
}

/**
 * Documents et schémas natifs du projet proposés à la projection (seance-points, L2bis-D4) : même lecture, mêmes droits que
 * `projectDocuments` ; les schémas sont ceux de `documents.listDiagrams`, non archivés, avec une version. Sans la liste des schémas :
 * ni documents ni schémas (règle B-1 inchangée).
 */
export async function projectSlideDocuments(projectId: string, ask: AskIfAllowed = callIfAllowed): Promise<{ documents: DocumentSummary[]; diagrams: DocumentSummary[] }> {
  const [all, diagrams] = await Promise.all([ask('documents.list', { projectId }, projectId), ask('documents.listDiagrams', { projectId }, projectId).catch(() => null)]);
  if (!all || !diagrams) return { documents: [], diagrams: [] };
  const skip = new Set(diagrams.map((d) => d.item.id));
  const usable = (d: DocumentSummary) => d.currentVersion !== null && !d.archived;
  return { documents: all.filter((d) => usable(d) && !skip.has(d.item.id)), diagrams: diagrams.filter(usable) };
}

/**
 * Image d'un schéma pour la séance : version rangée relue par le service (validée), dessinée par le SVG du noyau (texte échappé,
 * ni script ni lien), rendue en `data:` ; la visionneuse de séance la réencode en JPEG pour l'écran public.
 */
export async function loadDiagramImage(documentId: string, ask: typeof call = call): Promise<{ url: string; version: number }> {
  const read = await ask('documents.readDiagram', { documentId });
  const drawing = diagramSvg(read.content, { title: read.title });
  return { url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing.svg)}`, version: read.version };
}

/** Page de départ bornée au document ouvert. */
export const clampStartPage = (page: number, count: number): number => (count < 1 ? 1 : Math.min(count, Math.max(1, Math.floor(page) || 1)));

export function SlidesPane({
  meetingId,
  onSlide,
  onPosition,
  resume,
}: {
  meetingId: string;
  onSlide: (dataUrl: string | null) => void;
  /** Position courante (source et page) ; `null` quand la personne ferme les diapositives. */
  onPosition?: (position: SlidePosition | null) => void;
  resume?: SlideResume | null;
}) {
  const detail = useQuery(() => call('meetings.get', { meetingId }), [meetingId]);
  const projectId = detail.data?.meeting.projectId ?? null;
  // Documents du projet lisibles par le compte (filtrage d'accès de `documents.list`) ; sans le droit : aucun.
  const docs = useQuery(async () => (projectId ? projectSlideDocuments(projectId) : { documents: [], diagrams: [] }), [projectId]);
  const attachments = detail.data?.attachments ?? [];
  const sources: SlideSource[] = [
    ...attachments.filter((a) => isProjectableAttachment(a.fileName)).map<SlideSource>((a) => ({ key: `a:${a.id}`, kind: 'attachment', attachment: a, label: a.fileName })),
    ...(docs.data?.documents ?? []).map<SlideSource>((d) => ({ key: `d:${d.item.id}`, kind: 'document', documentId: d.item.id, label: `${d.item.title} (version ${d.currentVersion})` })),
    ...(docs.data?.diagrams ?? []).map<SlideSource>((d) => ({ key: `s:${d.item.id}`, kind: 'diagram', documentId: d.item.id, label: `${d.item.title} (version ${d.currentVersion})` })),
  ];
  const [choice, setChoice] = useState('');
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'loading' } | { kind: 'error'; message: string; source: SlideSource | null; help?: HelpNeeded } | { kind: 'ready' }>({ kind: 'idle' });
  const session = useRef(new DeckSession());
  const loaded = useRef<LoadedDeck | null>(null);
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);
  const [notes, setNotes] = useState<Array<string | null> | undefined>(undefined);
  const [version, setVersion] = useState<number | null>(null);
  const [effects, setEffects] = useState<SlideEffects>([]);
  const [images, setImages] = useState<Record<number, string>>({});
  const cache = useRef(new Map<number, string>());
  const token = useRef(0);
  const onSlideRef = useRef(onSlide);
  onSlideRef.current = onSlide;
  const onPositionRef = useRef(onPosition);
  onPositionRef.current = onPosition;

  const close = () => {
    session.current.close();
    loaded.current = null;
    cache.current.clear();
    setImages({});
    setCount(0);
    setNotes(undefined);
    setVersion(null);
    setEffects([]);
    setPage(1);
    setState({ kind: 'idle' });
    rememberPresented(meetingId, null, 0);
    onSlideRef.current(null);
  };
  // Quitter la console ou changer de réunion libère le document et retire l'image de l'écran public.
  useEffect(
    () => () => {
      session.current.close();
      loaded.current = null;
      rememberPresented(meetingId, null, 0);
    },
    [],
  );

  const open = async (source: SlideSource, startPage = 1) => {
    close();
    setChoice(source.key);
    const g = session.current.begin();
    token.current = g;
    setState({ kind: 'loading' });
    try {
      let notesOf: Array<string | null> | undefined;
      let versionOf: number | null = null;
      let effectsOf: SlideEffects = [];
      if (source.kind === 'attachment') {
        const r = await call('meetings.slideDeck', { id: source.attachment.id });
        // B-4 : pièce image (octets de l'image, sans convertisseur) ou PDF (pièce PDF, ou présentation convertie).
        const opened = r.kind === 'image' ? await session.current.openImage(g, `data:${r.imageType ?? 'image/png'};base64,${r.pdfBase64}`) : await session.current.open(g, bytesOf(r.pdfBase64));
        if (!opened) return;
        notesOf = r.notes;
        effectsOf = r.effects ?? [];
      } else if (source.kind === 'diagram') {
        // Schéma natif (seance-points) : version rangée, dessin du noyau, ouvert comme une image d'une page.
        const d = await loadDiagramImage(source.documentId);
        versionOf = d.version;
        if (!(await session.current.openImage(g, d.url))) return;
      } else {
        const v = await call('documents.viewVersion', { documentId: source.documentId });
        versionOf = v.version;
        if (v.kind === 'image') {
          if (!(await session.current.openImage(g, `data:${v.imageType ?? 'image/png'};base64,${v.dataBase64}`))) return;
        } else {
          if (!(await session.current.open(g, bytesOf(v.dataBase64)))) return;
          notesOf = v.notes;
        }
      }
      loaded.current = { source };
      setCount(session.current.pageCount);
      setPage(clampStartPage(startPage, session.current.pageCount));
      setNotes(notesOf);
      setVersion(versionOf);
      setEffects(effectsOf);
      setState({ kind: 'ready' });
    } catch (e) {
      if (session.current.isCurrent(g)) setState({ kind: 'error', message: messageOf(e), source, help: helpOf(e, source.kind === 'attachment' ? 'presentation' : source.kind === 'diagram' ? 'drawing' : 'text') });
    }
  };

  // Page courante d'abord, puis la suivante à l'avance (une seule page rendue à la fois) ; les pages hors fenêtre sont oubliées.
  useEffect(() => {
    const d = loaded.current;
    if (state.kind !== 'ready' || !d) return;
    const g = token.current;
    let live = true;
    const wanted = slideWindow(page, session.current.pageCount);
    evictExcept(cache.current, wanted);
    setImages(Object.fromEntries(cache.current));
    void (async () => {
      for (const n of wanted) {
        if (!cache.current.has(n)) {
          try {
            const url = await session.current.render(g, n, 1280);
            if (url === null) return;
            cache.current.set(n, url);
          } catch (e) {
            if (live && session.current.isCurrent(g) && n === page) setState({ kind: 'error', message: `la diapositive ${n} n’a pas pu être rendue : ${messageOf(e)}`, source: d.source });
            return;
          }
        }
        if (!live || !session.current.isCurrent(g)) return;
        setImages(Object.fromEntries(cache.current));
      }
    })();
    return () => {
      live = false;
    };
  }, [state.kind, page, count]);

  const current = images[page] ?? null;
  useEffect(() => {
    onSlideRef.current(state.kind === 'ready' ? current : null);
  }, [state.kind, current]);

  // Position remise à la console (reprise après interruption, L2bis-D9) : source et page seulement.
  useEffect(() => {
    if (state.kind === 'ready' && loaded.current) onPositionRef.current?.({ source: loaded.current.source.key, page });
  }, [state.kind, page]);
  // Version présentée (L2bis-E1) : pièce de la réunion projetée et diapositive affichée ; rien pour un document du projet.
  const shown = state.kind === 'ready' && loaded.current?.source.kind === 'attachment' ? loaded.current.source.attachment : null;
  useEffect(() => rememberPresented(meetingId, shown, page), [shown?.id, page, meetingId]);

  // Clavier et télécommande (L2bis-D1) : dans la console (jamais pendant une saisie) et relayés depuis la fenêtre publique.
  const commandRef = useRef<(c: SlideCommand) => boolean>(() => false);
  commandRef.current = (c) => {
    if (state.kind !== 'ready') return false;
    const to = pageAfter(c, page, count);
    if (to === null) return false;
    setPage(to);
    return true;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const c = consoleKeyCommand(e);
      if (c && commandRef.current(c)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    const off = window.projectOs?.on(PUBLIC_KEY_EVENT as never, ((p: { touche?: unknown }) => {
      const c = typeof p?.touche === 'string' ? slideKeyCommand(p.touche) : null;
      if (c) commandRef.current(c);
    }) as never);
    return () => {
      window.removeEventListener('keydown', onKey);
      off?.();
    };
  }, []);

  // Reprise demandée par la console : même source, même page ; source disparue ou devenue illisible → message clair.
  const sourcesReady = detail.data !== undefined && (docs.data !== undefined || docs.error !== null);
  const handledResume = useRef(0);
  useEffect(() => {
    if (!resume || handledResume.current === resume.n || !sourcesReady) return;
    handledResume.current = resume.n;
    const source = sources.find((s) => s.key === resume.position.source);
    if (source) void open(source, resume.position.page);
    else {
      close();
      setState({ kind: 'error', message: 'la présentation de la séance interrompue n’est plus disponible (pièce retirée, document archivé ou accès retiré). Choisissez-en une autre.', source: null });
    }
  }, [resume?.n, sourcesReady]);

  const selected = sources.find((s) => s.key === choice) ?? sources[0];
  if (sources.length === 0 && state.kind !== 'error') return null;
  const openable = (s: SlideSource | null | undefined): boolean => !!s && (s.kind !== 'attachment' || s.attachment.file.state === 'available' || s.attachment.file.state === 'modified');
  const note = notes?.[page - 1] ?? null;
  const pageEffects = effects.find((e) => e.slide === page)?.kinds ?? [];
  const pieces = sources.filter((s) => s.kind === 'attachment');
  const documents = sources.filter((s) => s.kind === 'document');
  const diagrams = sources.filter((s) => s.kind === 'diagram');
  const errorSource = state.kind === 'error' ? state.source : null;
  return (
    <section className="meetings-slides" aria-label="Diapositives" data-slides data-presented-attachment={shown?.id} data-presented-slide={shown ? page : undefined}>
      <div className="meetings-slides-bar">
        <label>
          Présentation{' '}
          <select value={selected?.key ?? ''} onChange={(e) => { setChoice(e.target.value); if (state.kind !== 'idle') close(); }}>
            {pieces.length > 0 && (
              <optgroup label="Pièces de la réunion">
                {pieces.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            )}
            {documents.length > 0 && (
              <optgroup label="Documents du projet">
                {documents.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            )}
            {diagrams.length > 0 && (
              <optgroup label="Schémas du projet">
                {diagrams.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        {state.kind === 'ready' ? (
          <Button size="sm" variant="ghost" data-slides-close onClick={() => { close(); onPositionRef.current?.(null); }}>
            Fermer les diapositives
          </Button>
        ) : (
          <Button size="sm" data-slides-open disabled={state.kind === 'loading' || !openable(selected)} onClick={() => selected && void open(selected)}>
            {state.kind === 'loading' ? 'Préparation des diapositives…' : 'Afficher les diapositives'}
          </Button>
        )}
      </div>
      {state.kind === 'error' && (
        <div className="banner" role="alert" data-slides-error>
          {state.help ? (
            <LibreOfficeHelp state={state.help.state} family={state.help.family} onFound={() => errorSource && void open(errorSource)} />
          ) : (
            <p>Les diapositives ne peuvent pas être affichées : {state.message}</p>
          )}
          {errorSource?.kind === 'attachment' && openable(errorSource) && (
            <Button size="sm" onClick={() => void call('shell.openPath', { path: errorSource.attachment.absolutePath }).catch(() => undefined)}>
              {isPresentationFile(errorSource.attachment.fileName) ? 'Ouvrir le .pptx' : 'Ouvrir le fichier'}
            </Button>
          )}
        </div>
      )}
      {state.kind === 'ready' && (
        <div className="meetings-slides-view">
          <div className="meetings-slides-nav" role="group" aria-label="Navigation des diapositives">
            <Button size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Diapositive précédente
            </Button>
            <output className="small" data-slide-number>
              Diapositive {page} sur {count}
            </output>
            <Button size="sm" variant="primary" disabled={page >= count} onClick={() => setPage(page + 1)}>
              Diapositive suivante
            </Button>
          </div>
          <p className="small muted" data-slides-keys>
            {version !== null ? `Version ${version} présentée. ` : shown ? `Pièce « ${shown.fileName} » présentée. ` : ''}Clavier ou
            télécommande : Page suivante ou flèche droite, Page précédente ou flèche gauche, B pour l’écran noir.
          </p>
          {pageEffects.length > 0 && (
            <p className="small" role="note" data-slide-effects>
              Diapositive {page} : {effectWords(pageEffects)} {pageEffects.length > 1 ? 'non restituées' : 'non restituée'} (image fixe à l’écran public ; si l’effet est indispensable, ouvrez le fichier dans l’éditeur du poste).
            </p>
          )}
          <div className="meetings-slides-images">
            <figure>
              {current ? <img src={current} alt={`Diapositive ${page}`} data-slide-current /> : <p className="muted">Rendu de la diapositive…</p>}
              <figcaption className="small muted">Diapositive courante</figcaption>
            </figure>
            <figure>
              {page < count ? (
                images[page + 1] ? <img src={images[page + 1]} alt={`Diapositive ${page + 1} (suivante)`} data-slide-next /> : <p className="muted">Préparation de la suivante…</p>
              ) : (
                <p className="muted">Dernière diapositive.</p>
              )}
              <figcaption className="small muted">Suivante</figcaption>
            </figure>
          </div>
          <div className="meetings-slides-notes" data-slide-notes>
            <strong className="small">Notes de l’orateur (visibles ici seulement)</strong>
            <p>{note ?? <span className="muted">{notes ? 'Aucune note pour cette diapositive.' : 'Notes non disponibles pour ce fichier.'}</span>}</p>
          </div>
        </div>
      )}
    </section>
  );
}

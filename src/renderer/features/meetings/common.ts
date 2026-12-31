/** Aides communes du module d'interface Réunions. */
import { useEffect, useRef, useState } from 'react';
import type { Participant } from '../../../core/contracts/api/meetings';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { mergeMinutesSections } from '../../../core/meetings/merge';
import { meetingPlaceField } from '../../../core/meetings/place';
import { missingParticipants } from '../../../core/meetings/participant-names';
import { directoryOf } from '../../../core/people';
import { besideBridge } from '../../api/beside';
import { atomicWhy, call, withBatch } from '../../api/client';
import { registerBeforeClose } from '../../components/before-close';
import { afterLeaveGuards, askLeaveForm, sendsDone, trackSend, useDirtyGuard } from '../../components/leave-guard';
import { allSettled, inOrder, readAndAdopt, type LocalCopy } from '../../components/old-meeting-notes';

export type { LocalCopy };

export { ATTENDANCE_LABELS } from '../../components/attendance';

export { ALERT_LABELS } from '../../../core/meetings/similarity';

/**
 * Types d'objets qu'une réunion peut proposer : actions, décisions et, si la méthode déclare le rôle « Exigences », exigences
 * (règle du noyau, `core/meetings/proposable.ts`, partagée avec la partie locale de l'application).
 */
export { proposableTypes } from '../../../core/meetings/proposable';
import { proposableTypes } from '../../../core/meetings/proposable';

/**
 * L'écran de la réunion offre-t-il « Proposer » aux panneaux ? Seulement sur une réunion modifiable, et si la méthode a au moins un
 * type proposable (chaque panneau cache ensuite son geste si aucune de ses natures n'est offerte).
 */
export function meetingProposeOffered(input: { editable: boolean; def: MethodDefinition }): boolean {
  return input.editable && proposableTypes(input.def).length > 0;
}

export const concernsProject = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);

/** Participant repris d'une autre source ; la présence n'est jamais reprise, elle se constate à la réunion. */
export interface ParticipantToTake {
  name: string;
  role?: string;
  email?: string;
}

/**
 * Inscrit ces personnes à la réunion, en un seul lot (DATA-01, D-351) : toutes ou aucune. Une personne déjà inscrite, ou citée deux fois sous
 * deux écritures de sa fiche, est passée. Rend le nombre de personnes ajoutées.
 */
export async function takeParticipants(meetingId: string, people: readonly ParticipantToTake[], current: readonly { name: string }[]): Promise<number> {
  if (people.length === 0) return 0;
  const missing = missingParticipants(directoryOf(await call('people.list')), people, current);
  if (missing.length > 0)
    await withBatch(async (c) => {
      for (const p of missing) await c('meetings.addParticipant', { meetingId, ...p });
    }).catch((e: unknown) => {
      throw new Error(`${atomicWhy(e).replace(/[.\s]+$/, '')}. Aucun participant n’a été repris.`);
    });
  return missing.length;
}

/** Inscrit ces personnes à des réunions qui viennent d'être créées (une série comprise) : toutes ou aucune (UX-07, D-642). */
export async function inviteToNew(meetingIds: readonly string[], names: readonly string[]): Promise<void> {
  if (names.length === 0) return;
  await withBatch(async (c) => {
    for (const meetingId of meetingIds) for (const name of names) await c('meetings.addParticipant', { meetingId, name });
  });
}

/**
 * Écrit la salle réservée dans le champ « Lieu » de ces réunions, s'il existe et s'il est vide (D-1070) : toutes ou aucune. Vrai aussi quand il
 * n'y a rien à écrire.
 */
export async function setMeetingPlaces(type: Pick<ObjectTypeDef, 'fields'> | undefined, meetingIds: readonly string[], room: { name: string; place: string }): Promise<boolean> {
  const key = meetingPlaceField(type);
  if (!key || meetingIds.length === 0 || type?.fields.find((f) => f.key === key)?.formula) return true;
  const items = await Promise.all(meetingIds.map((id) => call('items.get', { id })));
  await withBatch(async (c) => {
    for (const m of items) if (!m.fields[key]) await c('items.update', { id: m.id, rev: m.rev, fields: { [key]: [room.name, room.place].filter(Boolean).join(', ') } });
  });
  return true;
}

/** Note « présent » les personnes dont la présence manque encore, d'un seul geste : toutes ou aucune (UX-03, D-642). Rend leur nombre. */
export async function markAllPresent(participants: readonly Pick<Participant, 'id' | 'attendance'>[]): Promise<number> {
  const unknown = participants.filter((p) => p.attendance === 'unknown');
  if (unknown.length > 0)
    await withBatch(async (c) => {
      for (const p of unknown) await c('meetings.updateParticipant', { id: p.id, attendance: 'present' });
    });
  return unknown.length;
}

/**
 * Ajouts faits à la suite (« taper, Entrée, taper, Entrée ») : ils partent l'un après l'autre, dans l'ordre, sans attendre la réponse pour
 * continuer à taper. Le champ se vide dès l'envoi ; un texte refusé y revient s'il est libre, sinon il est rendu dans `refused`.
 */
export function useAddQueue<T extends { text: string }>(send: (sent: T) => Promise<boolean>, giveBack: (sent: T) => boolean): { add: (sent: T) => Promise<void>; refused: string[] } {
  const tail = useRef<Promise<void>>(Promise.resolve());
  const [refused, setRefused] = useState<string[]>([]);
  // Quitter l'étape avec un ajout parti ou refusé le ferait perdre sans le dire. La sortie attend d'abord la réponse (`trackSend`),
  // d'où un compte tenu hors de l'affichage : il est juste dès la réponse. `back` : texte rendu au champ, pas encore affiché.
  const held = useRef({ waiting: 0, back: false });
  const [, show] = useState(0);
  useEffect(() => void (held.current.back = false));
  const lost = useRef<string[]>([]);
  const refuse = (next: (r: string[]) => string[]) => setRefused((lost.current = next(lost.current)));
  useStepGuard(() => held.current.waiting > 0 || held.current.back || lost.current.length > 0);
  useEffect(() => registerBeforeClose(() => tail.current), []);
  const latest = useRef({ send, giveBack });
  latest.current = { send, giveBack };
  const add = (sent: T) => {
    refuse((r) => r.filter((t) => t !== sent.text));
    held.current.waiting += 1;
    tail.current = tail.current.then(async () => {
      try {
        if (await latest.current.send(sent)) return;
        if (latest.current.giveBack(sent)) held.current.back = true;
        else refuse((r) => [...r, sent.text]);
      } finally {
        held.current.waiting -= 1;
        show((n) => n + 1);
      }
    });
    trackSend(tail.current);
    return tail.current;
  };
  return { add, refused };
}

export const refusedWords = (refused: readonly string[]): string => `Pas ajouté : ${refused.map((t) => `« ${t} »`).join(', ')}. Saisissez de nouveau ce qui manque.`;

/* ------------------------------------------------------------------ Formulaires d'une étape */

/** Formulaires ouverts dans l'étape affichée : changer d'étape les referme, alors que les outils de la réunion restent ouverts. */
const stepForms = new Set<() => boolean>();

/** Garde de sortie d'un formulaire sans copie de secours : la question ordinaire (`useDirtyGuard`), posée aussi au changement d'étape. */
export function useStepGuard(dirty: boolean | (() => boolean)): void {
  useDirtyGuard(dirty);
  const now = useRef(dirty);
  now.current = dirty;
  useEffect(() => {
    const form = () => (typeof now.current === 'function' ? now.current() : now.current);
    stepForms.add(form);
    return () => void stepForms.delete(form);
  }, []);
}

/** Change d'étape ; la question n'est posée que si l'étape a une saisie à perdre (un enregistrement en cours, lui, continue). */
export function leaveStep(go: () => void): void {
  const dirty = () => [...stepForms].some((form) => form());
  if (!dirty()) return go();
  const sending = sendsDone();
  if (!sending) return afterLeaveGuards(go);
  // Déjà attendu une fois : la question vient tout de suite si l'espace n'a pas répondu.
  void sending.then(async () => {
    if (!dirty() || (await askLeaveForm())) go();
  });
}

/* ------------------------------------------------------------------ Saisies non enregistrées */

/**
 * Copie de secours d'une saisie pas encore enregistrée : si l'application est fermée au milieu d'une saisie, le texte est
 * proposé à la reprise. Rien n'est écrit dans la réunion sans action explicite « Enregistrer ».
 *
 * Constat SAP-01 (audit du 21/12/2026) : la copie est gardée dans la **base chiffrée de l'espace** (`meetings.saveRecovery`,
 * propre au poste, sans Journal), et plus dans le stockage du navigateur, fichier en clair du profil qui restait après la
 * fermeture. Écritures regroupées (une par pause de frappe) et passées dans l'ordre, clé par clé : une lecture ou un retrait ne
 * double jamais une écriture partie avant lui. Ancien emplacement en clair : `components/old-meeting-notes.ts`.
 */

/** Pause de frappe après laquelle la copie est écrite. */
export const RECOVERY_WRITE_DELAY_MS = 300;
/** Sans la moindre pause, la copie est écrite au moins aussi souvent : un arrêt brutal ne coûte que les derniers mots (D-1261). */
export const RECOVERY_WRITE_MAX_WAIT_MS = 2_000;

const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; value: string; /** Première frappe pas encore écrite. */ since: number }>();
let flushOnLeave = false;

function save(key: string, value: string | null): Promise<unknown> {
  if (besideBridge()) return Promise.resolve();
  return inOrder(key, () => call('meetings.saveRecovery', { key, value })).catch(() => undefined /* espace fermé ou écriture refusée : la saisie reste à l'écran */);
}

/** Écrit tout de suite la copie en attente de cette clé (fin de saisie, écran quitté). */
export function flushRecoveryCopy(key: string): void {
  const p = pending.get(key);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(key);
  void save(key, p.value);
}

/** Écrit toutes les copies en attente (fenêtre fermée ou masquée). */
export function flushRecoveryCopies(): void {
  for (const key of [...pending.keys()]) flushRecoveryCopy(key);
}

/**
 * Écrit toutes les copies en attente et attend que chaque écriture déjà lancée soit terminée : la fermeture de la fenêtre
 * attend cette réponse (`before-close.ts`, course du 22/12/2026 : la dernière copie se perdait si la fenêtre était détruite
 * avant son écriture).
 */
export async function flushRecoveryCopiesAndWait(): Promise<void> {
  flushRecoveryCopies();
  await allSettled();
}

registerBeforeClose(flushRecoveryCopiesAndWait);

/** Copie de secours de la saisie, écrite après une courte pause de frappe, ou sans pause au bout du délai le plus long. */
export function writeRecoveryCopy(key: string, value: string): void {
  const p = pending.get(key);
  if (p) clearTimeout(p.timer);
  const now = Date.now();
  // Heure du poste reculée entre-temps : l'attente reste bornée.
  const since = p && p.since <= now ? p.since : now;
  const wait = Math.max(0, Math.min(RECOVERY_WRITE_DELAY_MS, since + RECOVERY_WRITE_MAX_WAIT_MS - now));
  pending.set(key, { value, since, timer: setTimeout(() => flushRecoveryCopy(key), wait) });
  if (!flushOnLeave && typeof window !== 'undefined') {
    flushOnLeave = true;
    window.addEventListener('pagehide', flushRecoveryCopies);
    window.addEventListener('beforeunload', flushRecoveryCopies);
  }
}

/** Retire la copie de secours (saisie enregistrée, abandonnée ou revenue à la valeur enregistrée). */
export function clearRecoveryCopy(key: string): Promise<unknown> {
  const p = pending.get(key);
  if (p) {
    clearTimeout(p.timer);
    pending.delete(key);
  }
  return save(key, null);
}

/** Copie de secours de cette saisie, ou `null` ; reprend au passage celle qu'une version précédente a laissée en clair. */
export function readRecoveryCopy(key: string): Promise<LocalCopy | null> {
  flushRecoveryCopy(key);
  return inOrder(key, async () => (await readAndAdopt(key)).copy);
}

/**
 * Retire la copie gardée (lue identique à la valeur enregistrée), sans toucher à une frappe en attente : une saisie tapée
 * pendant la lecture est écrite après ce retrait (relecture indépendante, course au montage).
 */
export function dropStoredCopy(key: string): void {
  void save(key, null);
}

/**
 * Réunit une saisie retrouvée et ce qui a été tapé depuis sans répondre au bandeau, à partir du même texte enregistré. Changements faits
 * à des endroits différents : fusionnés (règle du compte rendu, `mergeMinutesSections`). Sinon la seconde suit la première, sans répéter
 * ni le texte enregistré, ni une saisie que l'autre ne fait que continuer. Dans le doute les deux restent : rien n'est jamais retiré.
 */
export function joinTyping(saved: string, first: string, next: string): string {
  const merged = mergeMinutesSections([{ key: '', body: saved }], [{ key: '', body: first }], [{ key: '', body: next }]);
  if ('text' in merged) return merged.text[0]!.body;
  const continues = (long: string, short: string) => long.startsWith(short.trimEnd()) && /^\s/u.test(long.slice(short.trimEnd().length));
  if (!next.trim() || continues(first, next)) return first;
  if (!first.trim() || continues(next, first)) return next;
  const repeats = first.includes(saved) && (saved === '' || /\s$/u.test(saved) ? next.startsWith(saved) : continues(next, saved));
  const added = repeats ? next.slice(saved.length).trim() : next;
  return added ? `${first.trimEnd()}\n${added}` : first;
}

/**
 * Texte modifiable adossé à une valeur enregistrée, avec copie de secours (base chiffrée de l'espace) et reprise. Tant que la personne n'a
 * pas répondu au bandeau, la copie garde la saisie retrouvée **et** ce qui est tapé depuis (`joinTyping`).
 */
export function useRecoverableText(key: string, saved: string) {
  const [value, setValueState] = useState(saved);
  const [recovered, setRecoveredState] = useState<LocalCopy | null>(null);
  // Derniers textes connus, pour ce qui répond après coup : lecture de la copie, enregistrement.
  const now = useRef({ saved, value, recovered, touched: false });
  now.current.saved = saved;
  const setRecovered = (copy: LocalCopy | null) => {
    now.current.recovered = copy;
    setRecoveredState(copy);
  };
  /** Écrit la copie de ce qui n'est pas enregistré ; plus rien à garder : elle est retirée. */
  const keep = () => {
    const at = now.current;
    at.touched = true;
    const text = at.recovered ? joinTyping(at.saved, at.recovered.value, at.value) : at.value;
    if (text === at.saved) void clearRecoveryCopy(key);
    else writeRecoveryCopy(key, text);
  };
  useEffect(() => {
    void readRecoveryCopy(key).then((copy) => {
      if (!copy) return;
      const at = now.current;
      // Une copie identique au texte enregistré est retirée sans bandeau.
      if (copy.value !== at.saved) setRecovered(copy);
      else if (!at.touched) dropStoredCopy(key);
      // Frappe commencée pendant la lecture : sa copie, partie seule, est refaite avec la saisie retrouvée, même si l'écran est déjà quitté.
      if (at.touched) {
        keep();
        flushRecoveryCopy(key);
      }
    });
    return () => flushRecoveryCopy(key);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- la copie est lue une fois par texte ; `keep` ne lit que la référence
  }, [key]);
  return {
    value,
    setValue: (v: string) => {
      now.current.value = v;
      setValueState(v);
      keep();
    },
    dirty: value !== saved,
    recovered,
    /** Reprend la saisie retrouvée ; ce qui a été tapé depuis reste, à sa suite. */
    restore: (): string | undefined => {
      if (!recovered) return undefined;
      const text = joinTyping(saved, recovered.value, now.current.value);
      now.current.value = text;
      setValueState(text);
      setRecovered(null);
      return text;
    },
    discard: () => {
      setRecovered(null);
      keep();
    },
    /** Autre texte enregistré (`next`) et ce que le champ montre désormais (D-1071). */
    rebase: (next: string, shown: string) => {
      now.current.saved = next;
      now.current.value = shown;
      setValueState(shown);
      keep();
    },
    /** `sent`, le texte envoyé, est enregistré : une saisie retrouvée sans réponse et ce qui a été tapé pendant l'envoi gardent leur copie. */
    markSaved: (sent: string = value) => {
      const left = now.current.recovered;
      if (left) {
        const text = joinTyping(now.current.saved, left.value, sent);
        setRecovered(text === sent ? null : { ...left, value: text });
      }
      now.current.saved = sent;
      keep();
    },
  };
}

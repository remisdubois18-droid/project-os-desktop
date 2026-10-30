/**
 * Notification de bureau des cartes du tableau (TL1B, UC-15 ; D-69) : après l'ouverture d'un espace, une lecture partagée avec
 * le centre « Rappels » (les nombres sont ceux du centre : même fonction, avec le délai « Me prévenir » du poste) puis, s'il y a
 * quelque chose à signaler, un appel `shell.notifyBoardCards` avec deux entiers — jamais de texte, jamais un titre de carte.
 * Le processus principal compose la phrase et garde « une fois par jour et par espace » : il répond `already` si la journée a
 * déjà été notifiée. L'interface relance un tour **au passage de minuit, application ouverte** (minuteur de la date) ; aucun
 * rappel application fermée. Ce déclencheur n'appelle jamais `shell.notifyDesktop` (la notification existante n'est pas la sienne).
 */
import { REMINDER_COUNT_MAX } from '../../core/contracts/api/shell';
import { computeBoardCardReminders, normalizeBoardLead } from '../../core/reminders/board-cards';
import { call } from '../api/client';
import { loadRemindersShared, localToday } from '../features/reminders/data';

/** `SupersededLoadError` de `components/permissions` (reconnue par son nom). */
const isSuperseded = (e: unknown): boolean => e instanceof Error && e.name === 'SupersededLoadError';

export interface BoardCounts {
  overdue: number;
  soon: number;
}

/** Nombres du centre bornés comme le contrat. */
export function boundedBoardCounts(c: BoardCounts): BoardCounts {
  const b = (n: number) => Math.min(REMINDER_COUNT_MAX, Math.max(0, n));
  return { overdue: b(c.overdue), soon: b(c.soon) };
}

export const BOARD_UNSUPPORTED_MESSAGE = 'La notification des cartes du tableau n’est pas prise en charge par ce poste : aucune notification n’a été affichée.';

export interface BoardReminderDeps {
  /** Nombres du centre (lecture partagée avec lui) ; une lecture dépassée lève `SupersededLoadError` (une reprise). */
  load: () => Promise<BoardCounts>;
  notify: (counts: BoardCounts) => Promise<{ shown: boolean; reason?: string }>;
  /** Message à l'écran (système sans notification), dit une seule fois par lancement. */
  say: (message: string) => void;
  /** Jour local (AAAA-MM-JJ). */
  today: () => string;
  /** Minuteur de la date : rend l'arrêt. */
  every?: (fn: () => void, ms: number) => () => void;
}

const everyMinute = (fn: () => void, ms: number): (() => void) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

/** Un tour : lecture (une reprise si dépassée), appel si quelque chose est à signaler. */
async function round(d: BoardReminderDeps, alive: () => boolean, said: { done: boolean }): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!alive()) return;
    let counts: BoardCounts;
    try {
      counts = await d.load();
    } catch (e) {
      if (isSuperseded(e)) continue;
      return; // lecture impossible : la notification est facultative, le centre dit lui-même ses erreurs
    }
    if (!alive()) return;
    const c = boundedBoardCounts(counts);
    if (c.overdue + c.soon === 0) return;
    try {
      const r = await d.notify(c);
      if (!r.shown && r.reason === 'unsupported' && !said.done) {
        said.done = true;
        d.say(BOARD_UNSUPPORTED_MESSAGE);
      }
    } catch {
      // Hors application desktop (`UNSUPPORTED`) ou refus : aucune notification, rien à dire.
    }
    return;
  }
}

/** Un seul déclencheur actif à la fois ; l'espace quitté l'arrête et en permet un nouveau. */
let started = false;

/** À appeler à l'ouverture d'un espace ; renvoie l'arrêt (démontage). */
export function startBoardReminder(d: BoardReminderDeps): () => void {
  if (started) return () => undefined;
  started = true;
  let alive = true;
  let lastDay = d.today();
  let busy = false;
  const said = { done: false };
  void round(d, () => alive, said);
  const stopTimer = (d.every ?? everyMinute)(() => {
    if (!alive || busy || d.today() === lastDay) return;
    lastDay = d.today();
    busy = true;
    void round(d, () => alive, said).finally(() => {
      busy = false;
    });
  }, 60_000);
  return () => {
    alive = false;
    stopTimer();
    started = false;
  };
}

/** Montage de l'espace : mêmes lectures que le centre, délai « Me prévenir » relu à chaque tour. */
export function startBoardCardsReminder(say: (message: string) => void): () => void {
  return startBoardReminder({
    load: async () => {
      const lead = await call('shell.getBoardReminderSettings').then(
        (s) => normalizeBoardLead(s.leadDays),
        () => normalizeBoardLead(undefined),
      );
      const d = await loadRemindersShared();
      return computeBoardCardReminders(d.boardProjects, d.today, lead).counts;
    },
    notify: (counts) => call('shell.notifyBoardCards', counts),
    say,
    today: localToday,
  });
}

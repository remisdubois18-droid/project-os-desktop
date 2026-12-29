/**
 * Rappel de bureau (P3a, RC-14/RC-15 ; A4 ; EP-14) : après l'ouverture d'un espace, une lecture partagée avec le centre de
 * rappels (les nombres sont ceux du centre : même fonction) puis, s'il y a quelque chose à signaler, un appel
 * `shell.notifyDesktop` avec cinq entiers — jamais de texte. Le processus principal compose la phrase et garde « une
 * fois par lancement » ou « une fois par jour et par espace » selon le réglage du poste.
 *
 * Mode « Chaque jour » (défaut, EP-14) : un tour par jour, dès que l'heure réglée est atteinte (9 h par défaut) ; lancé après
 * cette heure, le tour part aussitôt (le processus principal répond `already` si le jour est déjà notifié). Mode « au
 * lancement » : un tour au montage, la date n'y change rien. Application « fermée » en mode arrière-plan, la fenêtre est
 * seulement cachée : ce déclencheur continue de tourner.
 */
import type { ReminderCounts, ReminderFrequency } from '../../core/contracts/api/shell';
import { REMINDER_COUNT_MAX } from '../../core/contracts/api/shell';

/** `SupersededLoadError` de `api/load-generations` (reconnue par son nom : pas d'import du client d'API). */
const isSuperseded = (e: unknown): boolean => e instanceof Error && e.name === 'SupersededLoadError';

/** Nombres du centre bornés comme le contrat. */
export function boundedCounts(c: ReminderCounts): ReminderCounts {
  const b = (n: number) => Math.min(REMINDER_COUNT_MAX, Math.max(0, n));
  // `modules` (échéances des modules, BAO-11) : sixième nombre facultatif, recopié seulement s'il est donné.
  return { overdue: b(c.overdue), soon: b(c.soon), milestones: b(c.milestones), meetings: b(c.meetings), decisions: b(c.decisions), ...(c.modules === undefined ? {} : { modules: b(c.modules) }), ...(c.bookings === undefined ? {} : { bookings: b(c.bookings) }) };
}

export const UNSUPPORTED_MESSAGE = 'Les rappels de bureau ne sont pas pris en charge par ce poste : aucune notification n’a été affichée.';

export interface LaunchReminderDeps {
  /** Nombres du centre (lecture partagée avec lui) ; une lecture dépassée lève `SupersededLoadError` (une reprise). */
  load: () => Promise<ReminderCounts>;
  notify: (counts: ReminderCounts) => Promise<{ shown: boolean; reason?: string }>;
  /** Fréquence et heure du poste, relues tant que le tour du jour n'est pas fait. */
  settings: () => Promise<{ frequency: ReminderFrequency; hour: number }>;
  /** Message à l'écran (système sans notification). */
  say: (message: string) => void;
  /** Jour local (AAAA-MM-JJ). */
  today: () => string;
  /** Heure locale (0 à 23). */
  hour: () => number;
  /** Minuteur : rend l'arrêt. */
  every?: (fn: () => void, ms: number) => () => void;
}

const everyMinute = (fn: () => void, ms: number): (() => void) => {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
};

type Issue = 'notified' | 'nothing' | 'abandoned';

/** Un tour : lecture (une reprise si dépassée), appel si quelque chose est à signaler. */
async function round(d: LaunchReminderDeps, alive: () => boolean): Promise<Issue> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!alive()) return 'abandoned';
    let counts: ReminderCounts;
    try {
      counts = await d.load();
    } catch (e) {
      if (isSuperseded(e)) continue;
      return 'abandoned'; // lecture impossible : le rappel est facultatif, le centre dit lui-même ses erreurs
    }
    if (!alive()) return 'abandoned';
    const c = boundedCounts(counts);
    if (c.overdue + c.soon + c.milestones + c.meetings + c.decisions + (c.modules ?? 0) + (c.bookings ?? 0) === 0) return 'nothing';
    try {
      const r = await d.notify(c);
      if (!r.shown && r.reason === 'unsupported') d.say(UNSUPPORTED_MESSAGE);
    } catch {
      // Hors application desktop (`UNSUPPORTED`) ou refus : aucun rappel, rien à dire.
    }
    return 'notified';
  }
  return 'abandoned';
}

/**
 * Un seul déclencheur actif à la fois ; l'espace quitté l'arrête et en permet un nouveau pour l'espace suivant : les
 * gardes (« au lancement », « par jour et par espace ») sont dans le processus principal, qui répond `already`.
 */
let started = false;

/** À appeler à l'ouverture d'un espace ; renvoie l'arrêt (démontage). Le processus principal garde en plus sa propre garde. */
export function startLaunchReminder(d: LaunchReminderDeps): () => void {
  if (started) return () => undefined;
  started = true;
  let alive = true;
  let busy = false;
  /** Premier tour (celui du montage) déjà traité : en mode « au lancement », c'est le seul. */
  let mounted = false;
  /** Jour dont le tour est réglé (fait, ou sans objet en mode « au lancement ») : plus aucune lecture ce jour-là. */
  let settledDay: string | null = null;
  const tick = () => {
    if (!alive || busy) return;
    const day = d.today();
    if (mounted && settledDay === day) return;
    busy = true;
    void d
      .settings()
      .then(async (s) => {
        if (!alive) return;
        const first = !mounted;
        mounted = true;
        if (s.frequency === 'launch') {
          settledDay = day;
          if (first) await round(d, () => alive);
          return;
        }
        // « Chaque jour » : avant l'heure réglée, rien ; la minute suivante relit. Un tour abandonné (lecture impossible, par
        // exemple pendant la réouverture de l'espace) laisse le jour ouvert : la minute suivante réessaie.
        if (d.hour() < s.hour) return;
        if ((await round(d, () => alive)) !== 'abandoned') settledDay = day;
      })
      .catch(() => undefined)
      .finally(() => {
        busy = false;
      });
  };
  tick();
  const stopTimer = (d.every ?? everyMinute)(tick, 60_000);
  return () => {
    alive = false;
    stopTimer();
    started = false;
  };
}

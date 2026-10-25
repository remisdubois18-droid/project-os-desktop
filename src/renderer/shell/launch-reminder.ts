/**
 * Rappel de bureau au lancement (P3a, RC-14/RC-15) : après l'ouverture d'un espace, une seule lecture de « Mon travail »
 * (`loadMyWork`, import seul : retards et décisions calculés par le noyau, projets lisibles seulement, aucune règle
 * nouvelle) puis, s'il y a quelque chose à signaler, un appel `shell.notifyDesktop` avec deux entiers — jamais de texte.
 * Le processus principal compose la phrase et garde « une fois par lancement ».
 *
 * `loadMyWork` n'admet qu'un chargement actif à la fois : la lecture attend que l'écran d'arrivée ait fini la sienne et
 * recommence une fois si elle a été dépassée, sans jamais en lancer une pendant que « Mon travail » charge à vue.
 */
import { REMINDER_COUNT_MAX } from '../../core/contracts/api/shell';

/** Partie de `MyWork` lue ici (forme structurelle : ce fichier n'importe rien de l'interface, il reste testable sous Node). */
export interface ReminderWork {
  projects: { overdue: readonly unknown[]; decisions: readonly unknown[] }[];
}

/** `SupersededLoadError` de `components/permissions` (reconnue par son nom : pas d'import du client d'API). */
const isSuperseded = (e: unknown): boolean => e instanceof Error && e.name === 'SupersededLoadError';

/** Retards et décisions attendues de tous les projets lus, bornés comme le contrat. */
export function reminderCounts(work: ReminderWork): { overdue: number; decisions: number } {
  const sum = (pick: (p: ReminderWork['projects'][number]) => number) => Math.min(REMINDER_COUNT_MAX, work.projects.reduce((n, p) => n + pick(p), 0));
  return { overdue: sum((p) => p.overdue.length), decisions: sum((p) => p.decisions.length) };
}

export const UNSUPPORTED_MESSAGE = 'Les rappels de bureau ne sont pas pris en charge par ce poste : aucune notification n’a été affichée.';

export interface LaunchReminderDeps {
  load: () => Promise<ReminderWork>;
  notify: (counts: { overdue: number; decisions: number }) => Promise<{ shown: boolean; reason?: string }>;
  /** Message à l'écran (système sans notification). */
  say: (message: string) => void;
  wait: (ms: number) => Promise<void>;
  /** Faux : abandon (espace quitté), plus aucun appel. */
  alive: () => boolean;
  delayMs?: number;
  attempts?: number;
}

/** Issue : `notified` (appel fait, quel qu'en soit le résultat), `nothing` (rien à signaler), `abandoned` (espace quitté, lecture dépassée ou impossible). */
export async function runLaunchReminder(d: LaunchReminderDeps): Promise<'notified' | 'nothing' | 'abandoned'> {
  const delay = d.delayMs ?? 2500;
  for (let attempt = 0; attempt < (d.attempts ?? 2); attempt++) {
    await d.wait(delay);
    if (!d.alive()) return 'abandoned';
    let work: ReminderWork;
    try {
      work = await d.load();
    } catch (e) {
      if (isSuperseded(e)) continue;
      return 'abandoned'; // lecture impossible : le rappel est facultatif, « Mon travail » dit lui-même ses erreurs
    }
    if (!d.alive()) return 'abandoned';
    const counts = reminderCounts(work);
    if (counts.overdue + counts.decisions === 0) return 'nothing';
    try {
      const r = await d.notify(counts);
      if (!r.shown && r.reason === 'unsupported') d.say(UNSUPPORTED_MESSAGE);
    } catch {
      // Hors application desktop (`UNSUPPORTED`) ou refus : aucun rappel, rien à dire.
    }
    return 'notified';
  }
  return 'abandoned';
}

/** Un seul déclenchement par lancement de l'interface ; l'espace quitté avant la fin le rend de nouveau possible. */
let started = false;

/** À appeler à l'ouverture d'un espace ; renvoie l'arrêt (démontage). Le processus principal garde en plus « une fois par lancement ». */
export function startLaunchReminder(io: Pick<LaunchReminderDeps, 'load' | 'notify' | 'say'>): () => void {
  if (started) return () => undefined;
  started = true;
  let alive = true;
  let finished = false;
  void runLaunchReminder({
    ...io,
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    alive: () => alive,
  }).then(() => {
    finished = true;
  });
  return () => {
    alive = false;
    if (!finished) started = false;
  };
}

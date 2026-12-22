/** Emplacements des dossiers de projet, et accès au disque bornés par emplacement. */
import { win32 } from 'node:path';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

/** Disques et partages montés sous Linux et macOS : le dossier du disque lui-même. */
const POSIX_MOUNTS = [/^\/run\/media\/[^/]+\/[^/]+/, /^\/run\/user\/[^/]+\/gvfs\/[^/]+/, /^\/media\/[^/]+\/[^/]+/, /^\/mnt\/[^/]+/, /^\/Volumes\/[^/]+/];

/** Emplacement d'un dossier : lecteur (`Z:\`), partage (`\\serveur\partage\`), disque monté, sinon la racine. Texte seul. */
export function locationOf(folder: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return win32.parse(win32.normalize(folder)).root.toLowerCase();
  for (const re of POSIX_MOUNTS) {
    const found = re.exec(folder);
    if (found) return found[0];
  }
  return '/';
}

interface Slot {
  /** Début du travail en cours (ms) ; `null` : rien en cours. */
  since: number | null;
  /** Délai du travail en cours : au-delà, l'emplacement est tenu pour muet. */
  limit: number;
  queue: (() => void)[];
}
/** Un travail qui a eu presque tout son délai sans revenir : l'emplacement est muet (marge : précision des minuteurs). */
const silentFor = (slot: Slot): boolean => slot.since !== null && Date.now() - slot.since >= slot.limit * 0.9;

/**
 * Réponse d'un emplacement : le résultat, ou la raison pour laquelle on a cessé d'attendre. `noAnswer` : l'emplacement est muet ;
 * `notChecked` : le travail n'a pas eu le temps de se faire (attente derrière d'autres, ou trop d'emplacements muets).
 */
export type Answer<T> = { value: T } | { silent: 'noAnswer' | 'notChecked' };

/**
 * Accès au disque, un à la fois par emplacement. Le délai court depuis la demande, attente comprise. Un travail qui le dépasse n'est
 * plus attendu ; tant qu'il n'est pas revenu, une nouvelle demande au même emplacement a tout de suite sa réponse.
 */
export class LocationGate {
  private readonly slots = new Map<string, Slot>();

  /**
   * `location` : emplacement réel (`locationOf` du chemin réel), ou une clé propre au geste quand il n'est pas encore connu ; un lien
   * vers un serveur muet ne compte ainsi jamais pour le disque qui porte le lien. `own` : emplacement de l'Espace de travail, jamais
   * refusé à cause des autres. `task` reçoit `expired`, vrai dès que plus personne n'attend : un travail qui écrit le consulte avant
   * chaque écriture. Une erreur de `task` est rendue telle quelle.
   */
  run<T>(location: string, task: (expired: () => boolean) => Promise<T>, opts: { timeoutMs: number; own?: string | undefined }): Promise<Answer<T>> {
    const known = this.slots.get(location);
    if (known && silentFor(known)) return Promise.resolve({ silent: 'noAnswer' });
    if (!known && opts.own !== location && [...this.slots.values()].filter(silentFor).length >= SHARED_FOLDER_RULES.maxStuckLocations) return Promise.resolve({ silent: 'notChecked' });
    const slot: Slot = known ?? { since: null, limit: opts.timeoutMs, queue: [] };
    this.slots.set(location, slot);
    return new Promise<Answer<T>>((done, fail) => {
      let started = 0;
      let expired = false;
      const start = () => {
        started = slot.since = Date.now();
        slot.limit = opts.timeoutMs;
        task(() => expired)
          .then((value) => done({ value }), fail)
          .finally(() => {
            clearTimeout(timer);
            slot.since = null;
            const next = slot.queue.shift();
            if (next) next();
            else this.slots.delete(location);
          });
      };
      const timer = setTimeout(() => {
        expired = true;
        const waiting = slot.queue.indexOf(start);
        if (waiting >= 0) slot.queue.splice(waiting, 1);
        // Commencé tard, il n'a pas eu son temps : rien ne dit que l'emplacement est muet.
        done({ silent: started > 0 && Date.now() - started >= opts.timeoutMs / 2 ? 'noAnswer' : 'notChecked' });
      }, opts.timeoutMs);
      if (slot.since !== null) slot.queue.push(start);
      else start();
    });
  }
}

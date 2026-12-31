/**
 * Écritures à terminer avant la fermeture de la fenêtre (constat SAP-01, course relevée le 22/12/2026). Le processus principal
 * retient la fermeture réelle de la fenêtre et demande à l'écran de vider ses écritures en attente (`projectOsClose.onFlush`,
 * préchargement) ; il attend la réponse au plus 3 s. Chaque module inscrit ici ce qu'il doit écrire avant de partir (copie de
 * secours d'une saisie de réunion). Rien n'est demandé à la personne : la garde des saisies non enregistrées reste
 * `leave-guard.ts`.
 */

type Flusher = () => unknown;

interface FlushBridge {
  onFlush?(listener: () => unknown): () => void;
}

const flushers = new Set<Flusher>();
/** Ce qui arrête un travail de la personne (enregistrement au micro) : fait seulement quand la fenêtre se ferme pour de bon. */
const stoppers = new Set<Flusher>();
let listening = false;

/** Lance toutes les écritures inscrites et attend qu'elles soient terminées (réussies ou non). */
export async function runBeforeClose(): Promise<void> {
  await settleAll([...flushers, ...stoppers]);
}
/** Les écritures seules : la fenêtre peut encore rester ouverte, rien de ce que fait la personne n'est arrêté. */
export const runWrites = (): Promise<void> => settleAll([...flushers]);

async function settleAll(all: readonly Flusher[]): Promise<void> {
  await Promise.allSettled(all.map((f) => Promise.resolve().then(f)));
}

/** Inscrit une écriture à terminer avant la fermeture ; rend sa fonction de retrait. */
export function registerBeforeClose(flusher: Flusher, set: Set<Flusher> = flushers): () => void {
  set.add(flusher);
  if (!listening) {
    const bridge = (globalThis as { projectOsClose?: FlushBridge }).projectOsClose;
    if (bridge?.onFlush) {
      listening = true;
      bridge.onFlush(runBeforeClose);
    }
  }
  return () => {
    set.delete(flusher);
  };
}

/** Inscrit un arrêt à faire à la fermeture réelle seulement (`runWrites` ne le fait pas) ; rend sa fonction de retrait. */
export const registerStopOnClose = (stop: Flusher): (() => void) => registerBeforeClose(stop, stoppers);

/** Questions à poser avant de changer d'Espace de travail (enregistrement au micro en cours) ; `false` : la personne reste. */
const spaceExits = new Set<() => boolean | Promise<boolean>>();

/** Inscrit une question posée avant de changer d'Espace de travail ; rend sa fonction de retrait. */
export function registerSpaceExit(ask: () => boolean | Promise<boolean>): () => void {
  spaceExits.add(ask);
  return () => void spaceExits.delete(ask);
}

/** `true` : aucune question, ou toutes acceptées. */
export async function maySpaceExit(): Promise<boolean> {
  for (const ask of [...spaceExits]) if (!(await ask())) return false;
  return true;
}

/** Questions à poser avant qu'un écran ne couvre toute la fenêtre (urne d'un sondage), bandeau d'enregistrement compris. */
const covers = new Set<() => Promise<boolean>>();

/** Inscrit une question posée avant de couvrir la fenêtre ; rend son retrait. */
export function registerCover(ask: () => Promise<boolean>): () => void {
  covers.add(ask);
  return () => void covers.delete(ask);
}

/** `false` : la personne reste sur l'écran présent. */
export async function mayCoverWindow(): Promise<boolean> {
  for (const ask of [...covers]) if (!(await ask())) return false;
  return true;
}

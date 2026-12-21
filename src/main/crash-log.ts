/**
 * Journal technique du processus principal (OPS-N02, audit du 2026-12-16, chantier F4 du 17/12) : démarrage avec la
 * version et la construction, arrêt inattendu d'un processus (fenêtre, partie locale, processus Node séparés, GPU…) avec
 * la cause et le code de sortie donnés par Electron, erreur non rattrapée du processus principal (code système seulement).
 * Le processus principal écrit lui-même dans le journal du poste (`configureTechLog`, même dossier et même liste fermée
 * de champs que la partie locale), car la partie locale peut être justement celle qui s'est arrêtée.
 * Sans Electron ici : `main.ts` passe son objet `app`.
 *
 * Arrêt propre (audit du 21/12/2026, FSE-13) : au démarrage, une marque « en cours » est posée dans le dossier du journal ; une
 * fermeture normale écrit `APP_STOPPED` et retire la marque (`recordCleanStop`). Si la marque est encore là au démarrage
 * suivant, l'arrêt précédent n'a pas été propre (plantage, arrêt forcé, coupure) : `PREVIOUS_STOP_ABNORMAL` est écrit avant
 * `APP_STARTED`. La marque ne contient rien (fichier vide) ; elle ne sert qu'à ce constat.
 */
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { logTech, watchUncaught, type TechEvent } from '../backend/app/tech-log';

/** Nom de la marque « application en cours » dans le dossier du journal. */
export const RUNNING_MARK = 'running.mark';

/** Ce que le journal lit des détails d'Electron (`RenderProcessGoneDetails`, `Details` de `child-process-gone`). */
interface GoneDetails {
  reason: string;
  exitCode: number;
  type?: string;
  /** Nom de service d'un `utilityProcess` (fixé par le code, jamais par la personne). */
  name?: string;
}

/**
 * Processus nommés par l'application → code court écrit au journal (liste fermée ; un autre nom n'est jamais écrit, le
 * type d'Electron le remplace). Le premier est `BACKEND_SERVICE_NAME` de backend-host.ts (essai ops-n02).
 */
export const KNOWN_SERVICES: Readonly<Record<string, string>> = Object.freeze({
  'Project OS — partie locale': 'backend',
  'Transcription locale': 'transcription',
  'Export XLSB': 'xlsb',
  'Lecture des PDF': 'pdf',
  'Lecteur OneNote': 'onenote',
});

/** Partie de l'objet `app` d'Electron employée ici. */
export interface CrashLogApp {
  on(event: 'child-process-gone', listener: (event: unknown, details: GoneDetails) => void): unknown;
  on(event: 'render-process-gone', listener: (event: unknown, webContents: unknown, details: GoneDetails) => void): unknown;
}

/** Fermeture propre attendue : fonction d'écriture et marque posées au démarrage (`recordCleanStop`). */
let stop: { log: (event: TechEvent) => void; mark: string | null; done: boolean } | null = null;

/**
 * Démarrage et surveillance, à appeler juste après `configureTechLog` ; rend la fonction d'écriture. `log` remplaçable
 * pour les essais.
 */
export function startMainTechLog(
  app: CrashLogApp,
  opts: {
    version: string;
    build?: string | null;
    proc?: Pick<NodeJS.Process, 'on' | 'off'>;
    log?: (event: TechEvent) => void;
    /** Dossier du journal, où se pose la marque d'arrêt propre (FSE-13) ; absent : aucune marque. */
    markDir?: string | null;
  },
): (event: TechEvent) => void {
  const log = opts.log ?? logTech;
  const mark = opts.markDir ? join(opts.markDir, RUNNING_MARK) : null;
  if (mark) {
    try {
      if (existsSync(mark)) log({ code: 'PREVIOUS_STOP_ABNORMAL', process: 'main' });
      mkdirSync(opts.markDir!, { recursive: true, mode: 0o700 });
      writeFileSync(mark, '', { mode: 0o600 });
    } catch {
      /* Marque impossible : le journal reste utile, seul ce constat manque. */
    }
  }
  stop = { log, mark, done: false };
  log({ code: 'APP_STARTED', process: 'main', version: opts.version, build: opts.build ?? undefined });
  // Une sortie propre (fermeture normale d'un processus Node séparé, par exemple) n'est pas un incident.
  app.on('child-process-gone', (_e, d) => {
    const process = (d.name !== undefined && Object.hasOwn(KNOWN_SERVICES, d.name) ? KNOWN_SERVICES[d.name] : undefined) ?? d.type;
    if (d.reason !== 'clean-exit') log({ code: 'PROCESS_GONE', process, reason: d.reason, exitCode: d.exitCode });
  });
  app.on('render-process-gone', (_e, _wc, d) => {
    if (d.reason !== 'clean-exit') log({ code: 'PROCESS_GONE', process: 'renderer', reason: d.reason, exitCode: d.exitCode });
  });
  watchUncaught(log, opts.proc);
  return log;
}

/**
 * Fermeture normale de l'application (FSE-13) : `APP_STOPPED` au journal et marque retirée, une seule fois. `reason` dit
 * d'où vient la fermeture quand ce n'est pas la fermeture ordinaire (`session-end` : fin de session de Windows). Sans effet
 * avant `startMainTechLog` ; ne lève jamais.
 */
export function recordCleanStop(reason?: string): void {
  if (!stop || stop.done) return;
  stop.done = true;
  stop.log({ code: 'APP_STOPPED', process: 'main', ...(reason ? { reason } : {}) });
  try {
    if (stop.mark) rmSync(stop.mark, { force: true });
  } catch {
    /* Marque restée : le démarrage suivant dira un arrêt anormal ; rien d'autre n'est touché. */
  }
}

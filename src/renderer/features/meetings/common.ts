/** Aides communes du module d'interface Réunions. */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { call, toApiError, type ApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { registerBeforeClose } from '../../components/before-close';

export { ATTENDANCE_LABELS } from '../../components/attendance';

export { ALERT_LABELS } from '../../../core/meetings/similarity';

/**
 * Types d'objets qu'une réunion peut proposer : actions, décisions et, si la méthode déclare le rôle « Exigences », exigences
 * (règle du noyau, `core/meetings/proposable.ts`, partagée avec la partie locale de l'application).
 */
export { proposableTypes } from '../../../core/meetings/proposable';
import { proposableTypes } from '../../../core/meetings/proposable';

/**
 * Mandat D-288, atelier (S16) et atelier-exigence : l'écran de la réunion offre-t-il « Proposer » aux panneaux (synthèse d'un
 * sondage) ? Seulement avec le droit `meetings.createProposal` (réponse « yes »), sur une réunion modifiable, et si la méthode a
 * au moins un type proposable (chaque panneau cache ensuite son geste si aucune de ses natures n'est offerte).
 */
export function meetingProposeOffered(input: { permission: string | undefined; editable: boolean; def: MethodDefinition }): boolean {
  return input.permission === 'yes' && input.editable && proposableTypes(input.def).length > 0;
}

export const concernsProject = (projectId: string) => (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);

/** Exécute une écriture : état occupé, erreur affichable, notification de succès. */
export function useRunner() {
  const toast = useToast();
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string | ((r: T) => string)): Promise<T | undefined> => {
      setBusy(true);
      setError(null);
      try {
        const r = await fn();
        // Un message vide (rendu par une fonction) n'annonce rien.
        const message = success === undefined ? '' : typeof success === 'function' ? success(r) : success;
        if (message) toast.success(message);
        return r;
      } catch (e) {
        setError(toApiError(e));
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, error, setError, busy };
}

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

/* ------------------------------------------------------------------ Saisies non enregistrées */

/**
 * Copie de secours d'une saisie pas encore enregistrée : si l'application est fermée au milieu d'une saisie, le texte est
 * proposé à la reprise. Rien n'est écrit dans la réunion sans action explicite « Enregistrer ».
 *
 * Constat SAP-01 (audit du 21/12/2026) : la copie est gardée dans la **base chiffrée de l'espace** (`meetings.saveRecovery`,
 * propre au poste, sans Journal), et plus dans le stockage du navigateur, fichier en clair du profil qui restait après la
 * fermeture. Écritures regroupées (une par pause de frappe) et passées dans l'ordre, clé par clé : une lecture ou un retrait ne
 * double jamais une écriture partie avant lui.
 */
export interface LocalCopy {
  value: string;
  at: string;
}

/**
 * Ancien emplacement, en clair : lu une dernière fois pour reprendre la copie dans la base, puis retiré. Le texte ne quitte les
 * fichiers du poste qu'au lancement suivant, quand plus aucune copie n'attend (`main/interface-storage.ts`, V-01).
 */
export const LEGACY_LOCAL_PREFIX = 'project-os.meetings.unsaved.';
/** Pause de frappe après laquelle la copie est écrite. */
export const RECOVERY_WRITE_DELAY_MS = 300;

const queues = new Map<string, Promise<unknown>>();
const pending = new Map<string, { timer: ReturnType<typeof setTimeout>; value: string }>();
let flushOnLeave = false;

/** Passe `fn` après tout ce qui vise déjà cette clé (écriture, retrait, lecture), même si l'opération précédente a échoué. */
function inOrder<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const next = (queues.get(key) ?? Promise.resolve()).then(fn, fn);
  const settled = next.then(
    () => undefined,
    () => undefined,
  );
  queues.set(key, settled);
  void settled.then(() => {
    if (queues.get(key) === settled) queues.delete(key);
  });
  return next;
}

function save(key: string, value: string | null): Promise<unknown> {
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
  await Promise.all([...queues.values()]);
}

registerBeforeClose(flushRecoveryCopiesAndWait);

/** Copie de secours de la saisie, écrite après une courte pause de frappe. */
export function writeRecoveryCopy(key: string, value: string): void {
  const p = pending.get(key);
  if (p) clearTimeout(p.timer);
  pending.set(key, { value, timer: setTimeout(() => flushRecoveryCopy(key), RECOVERY_WRITE_DELAY_MS) });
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
  removeLegacyCopy(key);
  return save(key, null);
}

function readLegacyCopy(key: string): LocalCopy | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_LOCAL_PREFIX + key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LocalCopy>;
    return typeof v.value === 'string' && typeof v.at === 'string' ? { value: v.value, at: v.at } : null;
  } catch {
    return null;
  }
}

function removeLegacyCopy(key: string): void {
  try {
    window.localStorage.removeItem(LEGACY_LOCAL_PREFIX + key);
  } catch {
    /* sans effet */
  }
}

/** Clés des copies laissées en clair par une version précédente (stockage du navigateur). */
function legacyKeys(): string[] {
  try {
    const store = window.localStorage;
    const out: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k?.startsWith(LEGACY_LOCAL_PREFIX)) out.push(k.slice(LEGACY_LOCAL_PREFIX.length));
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Lit la copie de la base ; une copie laissée en clair est reprise : la plus récente des deux est gardée dans la base
 * chiffrée, puis l'ancienne est effacée — seulement une fois la copie écrite dans la base (aucune saisie perdue si
 * l'écriture est refusée : projet clôturé, réunion annulée, autre espace).
 */
async function readAndAdopt(key: string): Promise<LocalCopy | null> {
  const legacy = readLegacyCopy(key);
  let stored: LocalCopy | null;
  try {
    stored = await call('meetings.recovery', { key });
  } catch {
    return legacy;
  }
  if (!legacy) {
    // Clé restée avec une valeur qu'aucune version n'a pu écrire ni proposer : retirée, elle retiendrait le nettoyage du poste (V-01).
    removeLegacyCopy(key);
    return stored;
  }
  if (stored && stored.at >= legacy.at) {
    removeLegacyCopy(key);
    return stored;
  }
  try {
    const written = await call('meetings.saveRecovery', { key, value: legacy.value });
    removeLegacyCopy(key);
    return written ? { value: written.value, at: legacy.at } : legacy;
  } catch {
    return legacy;
  }
}

/** Anciennes copies déjà essayées dans cette session de l'écran (une copie d'un autre espace n'est pas relue à chaque fois). */
const legacyTried = new Set<string>();

/**
 * Reprend dans la base chiffrée **toutes** les anciennes copies en clair qui appartiennent à l'espace ouvert (la base refuse
 * celles d'un autre espace, qui restent pour lui), dès qu'une saisie de réunion est affichée.
 */
function adoptLegacyCopies(except: string): void {
  for (const key of legacyKeys()) {
    if (key === except || legacyTried.has(key)) continue;
    legacyTried.add(key);
    void inOrder(key, () => readAndAdopt(key)).catch(() => undefined);
  }
}

/** Copie de secours de cette saisie, ou `null` ; reprend au passage les anciennes copies en clair de l'espace ouvert. */
export function readRecoveryCopy(key: string): Promise<LocalCopy | null> {
  flushRecoveryCopy(key);
  const read = inOrder(key, () => readAndAdopt(key));
  adoptLegacyCopies(key);
  return read;
}

/**
 * Retire la copie gardée (lue identique à la valeur enregistrée), sans toucher à une frappe en attente : une saisie tapée
 * pendant la lecture est écrite après ce retrait (relecture indépendante, course au montage).
 */
export function dropStoredCopy(key: string): void {
  removeLegacyCopy(key);
  void save(key, null);
}

/** Texte modifiable adossé à une valeur enregistrée, avec copie de secours (base chiffrée de l'espace) et reprise. */
export function useRecoverableText(key: string, saved: string) {
  const [value, setValueState] = useState(saved);
  const [recovered, setRecovered] = useState<LocalCopy | null>(null);
  // Valeur enregistrée au montage : une copie identique est retirée sans bandeau (même règle qu'avant SAP-01).
  const savedAtMount = useRef(saved);
  useEffect(() => {
    let live = true;
    void readRecoveryCopy(key).then((copy) => {
      if (!live || !copy) return;
      if (copy.value === savedAtMount.current) dropStoredCopy(key);
      else setRecovered(copy);
    });
    return () => {
      live = false;
      flushRecoveryCopy(key);
    };
  }, [key]);
  const setValue = useCallback(
    (v: string) => {
      setValueState(v);
      if (v === saved) void clearRecoveryCopy(key);
      else writeRecoveryCopy(key, v);
    },
    [key, saved],
  );
  return {
    value,
    setValue,
    dirty: value !== saved,
    recovered,
    restore: () => {
      if (recovered) setValueState(recovered.value);
      setRecovered(null);
    },
    discard: () => {
      void clearRecoveryCopy(key);
      setRecovered(null);
    },
    markSaved: () => void clearRecoveryCopy(key),
  };
}

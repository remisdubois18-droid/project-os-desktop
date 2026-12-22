/**
 * Notes de réunion laissées en clair sur le poste par une version précédente (SAP-01, V-01) : lues une dernière fois, reprises dans la
 * base chiffrée de l'espace, puis retirées. Le texte ne quitte les fichiers du poste qu'au lancement suivant, quand plus aucune
 * n'attend (`main/interface-storage.ts`).
 *
 * `takeOldNotes` les reprend toutes à l'ouverture d'un espace. Celles que la base refuse (réunion annulée ou supprimée, projet clôturé,
 * autre espace) restent où elles sont et sont montrées à la personne (`features/locking/LockingBanner.tsx`) : elle seule les retire.
 */
import { ApiError, call } from '../api/client';

export interface LocalCopy {
  value: string;
  at: string;
}

export const LEGACY_LOCAL_PREFIX = 'project-os.meetings.unsaved.';

const queues = new Map<string, Promise<unknown>>();

/** Passe `fn` après tout ce qui vise déjà cette clé (écriture, retrait, lecture), même si l'opération précédente a échoué. */
export function inOrder<T>(key: string, fn: () => Promise<T>): Promise<T> {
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

/** Attend la fin de tout ce qui est déjà lancé. */
export const allSettled = async (): Promise<void> => void (await Promise.all([...queues.values()]));

function rawNote(key: string): string | null {
  try {
    return window.localStorage.getItem(LEGACY_LOCAL_PREFIX + key);
  } catch {
    return null;
  }
}

function parsed(raw: string | null): LocalCopy | null {
  try {
    const v = JSON.parse(raw ?? '') as Partial<LocalCopy> | null;
    return typeof v?.value === 'string' && typeof v.at === 'string' ? { value: v.value, at: v.at } : null;
  } catch {
    return null;
  }
}

export function removeOldNote(key: string): void {
  try {
    window.localStorage.removeItem(LEGACY_LOCAL_PREFIX + key);
  } catch {
    /* sans effet */
  }
}

function oldKeys(): string[] {
  try {
    const store = window.localStorage;
    return Array.from({ length: store.length }, (_, i) => store.key(i))
      .filter((k): k is string => !!k?.startsWith(LEGACY_LOCAL_PREFIX))
      .map((k) => k.slice(LEGACY_LOCAL_PREFIX.length));
  } catch {
    return [];
  }
}

/**
 * Lit la copie de la base ; une copie laissée en clair est reprise : la plus récente des deux est gardée dans la base chiffrée, puis
 * l'ancienne est retirée, seulement une fois la copie écrite dans la base. `refused` : la base ne l'a pas prise, elle reste en clair.
 */
export async function readAndAdopt(key: string): Promise<{ copy: LocalCopy | null; refused?: unknown }> {
  const raw = rawNote(key);
  const old = parsed(raw);
  let stored: LocalCopy | null;
  try {
    stored = await call('meetings.recovery', { key });
  } catch (refused) {
    return { copy: old, refused };
  }
  if (!old) {
    // Clé vide : rien à perdre. Valeur illisible : gardée, la personne la verra telle quelle.
    if (raw === '') removeOldNote(key);
    return { copy: stored };
  }
  if (stored && stored.at >= old.at) {
    removeOldNote(key);
    return { copy: stored };
  }
  try {
    const written = await call('meetings.saveRecovery', { key, value: old.value });
    removeOldNote(key);
    return { copy: written ? { value: written.value, at: old.at } : old };
  } catch (refused) {
    return { copy: old, refused };
  }
}

/** Ancienne note que l'espace ouvert ne peut pas reprendre. */
export interface OldNote {
  key: string;
  /** Date de la saisie ; `null` : valeur ou date abîmée. */
  at: string | null;
  fields: { label: string; value: string }[];
  why: string;
}

const UNREADABLE = 'Elle est abîmée : elle est montrée telle quelle.';
/** Refus qui tiennent à la note elle-même ; tout autre échec (espace fermé ou repris) ne dit rien d'elle : elle n'est pas montrée. */
const REASONS: Record<string, string> = {
  IMMUTABLE: 'Sa réunion est annulée ou supprimée.',
  FORBIDDEN: 'Son projet est clôturé, archivé ou supprimé.',
  NOT_FOUND: 'Sa réunion n’est pas dans cet espace : elle a été supprimée, ou elle est dans un autre espace. Ouvrez alors cet autre espace : la note y sera reprise.',
  VALIDATION: 'Elle n’a pas la forme attendue.',
};

const LABELS: Record<string, string> = { general: 'Notes générales de la réunion', notes: 'Notes d’un point de l’ordre du jour' };

function fieldsOf(key: string, value: string): OldNote['fields'] {
  const kind = key.split(':')[0]!;
  if (kind !== 'minutes') return [{ label: LABELS[kind] ?? 'Note', value }];
  try {
    const parts = Object.values(JSON.parse(value) as Record<string, unknown>).filter((v): v is string => typeof v === 'string');
    if (parts.length > 0) return parts.map((v, i) => ({ label: `Correction du compte rendu${parts.length > 1 ? `, partie ${i + 1}` : ''}`, value: v }));
  } catch {
    /* montrée telle quelle */
  }
  return [{ label: 'Correction du compte rendu', value }];
}

/** Reprend dans l'espace ouvert toutes les anciennes notes qui lui appartiennent ; rend celles qui restent, les plus anciennes d'abord. */
export async function takeOldNotes(): Promise<OldNote[]> {
  const left: OldNote[] = [];
  for (const key of oldKeys()) {
    const { refused } = await inOrder(key, () => readAndAdopt(key));
    const raw = rawNote(key);
    if (raw === null) continue;
    const old = parsed(raw);
    if (!old) {
      left.push({ key, at: null, fields: [{ label: 'Note', value: raw }], why: UNREADABLE });
      continue;
    }
    const why = refused instanceof ApiError ? REASONS[refused.code] : undefined;
    if (why) left.push({ key, at: Number.isNaN(Date.parse(old.at)) ? null : old.at, fields: fieldsOf(key, old.value), why });
  }
  return left.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
}

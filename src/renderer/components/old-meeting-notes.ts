/**
 * Notes de réunion laissées en clair sur le poste par une version précédente (SAP-01, V-01) : lues une dernière fois, reprises dans la
 * base chiffrée de l'espace, puis retirées. Le texte ne quitte les fichiers du poste qu'au lancement suivant, quand plus aucune
 * n'attend (`main/interface-storage.ts`).
 *
 * `takeOldNotes` les reprend toutes à l'ouverture d'un espace. Celles que la base refuse (réunion annulée ou supprimée, projet clôturé,
 * autre espace) restent où elles sont et sont montrées à la personne (`features/locking/LockingBanner.tsx`) : elle seule les retire.
 */
import { besideBridge } from '../api/beside';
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

const watchers = new Set<(key: string) => void>();

/** Prévient quand une ancienne note quitte le poste (reprise par l'écran de sa réunion, ou supprimée) ; rend l'arrêt. */
export function onOldNoteRemoved(fn: (key: string) => void): () => void {
  watchers.add(fn);
  return () => void watchers.delete(fn);
}

export function removeOldNote(key: string): void {
  try {
    window.localStorage.removeItem(LEGACY_LOCAL_PREFIX + key);
  } catch {
    return;
  }
  for (const fn of watchers) fn(key);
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

/** Corrections d'un compte rendu : vrai si chacune est un texte et vise une partie qu'il a encore ; sinon l'écran ne pourrait pas les proposer. */
async function sectionsKnown(meetingId: string, value: string): Promise<boolean> {
  let parts: [string, unknown][];
  try {
    parts = Object.entries(JSON.parse(value) as object);
  } catch {
    return false;
  }
  const sections = (await call('meetings.get', { meetingId })).minutesDraft?.sections ?? [];
  return parts.every(([k, v]) => typeof v === 'string' && sections.some((x) => x.key === k));
}

const codeOf = (e: unknown): string => (e instanceof ApiError ? e.code : 'INTERNAL');

/**
 * Lit la copie de la base ; une copie laissée en clair est reprise à sa date dans la base chiffrée, puis retirée du poste, seulement une
 * fois la copie écrite (ou déjà là, identique). `refused` : elle reste en clair, et dit pourquoi (code du refus, ou un des deux d'ici).
 * Rien d'autre ne la retire que cette reprise et le geste de la personne. La fenêtre « à côté » (D-1393) ne tape rien : aucune copie n'y est lue ni reprise.
 */
export async function readAndAdopt(key: string): Promise<{ copy: LocalCopy | null; refused?: string }> {
  if (besideBridge()) return { copy: null };
  const raw = rawNote(key);
  const old = parsed(raw);
  let stored: LocalCopy | null;
  try {
    stored = await call('meetings.recovery', { key });
  } catch (e) {
    return { copy: old, refused: codeOf(e) };
  }
  if (!old) {
    // Clé vide : rien à perdre. Valeur illisible : gardée, la personne la verra telle quelle.
    if (raw === '') removeOldNote(key);
    return { copy: stored };
  }
  if (stored) {
    // La réunion propose celle de la base, l'encadré montre l'ancienne : écarter l'une ne touche jamais l'autre.
    if (stored.value !== old.value) return { copy: stored, refused: 'OTHER_COPY' };
    removeOldNote(key);
    return { copy: stored };
  }
  try {
    const [kind, id] = key.split(':');
    // Pas rendue à l'écran de la réunion : il ne saurait pas la montrer, et elle bloquerait la rédaction d'un nouveau compte rendu.
    if (kind === 'minutes' && !(await sectionsKnown(id!, old.value))) return { copy: null, refused: 'UNKNOWN_SECTION' };
    const at = isDate(old.at) ? new Date(old.at).toISOString() : undefined;
    const written = await call('meetings.saveRecovery', { key, value: old.value, ...(at ? { at } : {}) });
    removeOldNote(key);
    return { copy: written ?? old };
  } catch (e) {
    return { copy: old, refused: codeOf(e) };
  }
}

const isDate = (at: string): boolean => !Number.isNaN(Date.parse(at));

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
  IMMUTABLE: 'Sa réunion est annulée ou supprimée. Si vous la rétablissez, la note sera reprise à la prochaine ouverture de l’Espace de travail.',
  FORBIDDEN: 'Son projet n’est plus modifiable ici : clôturé, archivé, supprimé ou rendu. S’il le redevient, la note sera reprise à la prochaine ouverture de l’Espace de travail.',
  NOT_FOUND: 'Sa réunion n’est pas dans cet Espace de travail. Si vous avez un autre Espace de travail, ouvrez-le d’abord : la note y sera peut-être reprise.',
  POINT_NOT_FOUND: 'Son point de l’ordre du jour n’est pas dans cet Espace de travail. Si vous avez un autre Espace de travail, ouvrez-le d’abord : la note y sera peut-être reprise.',
  VALIDATION: 'Elle n’a pas la forme attendue.',
  OTHER_COPY: 'L’Espace de travail garde déjà un autre texte non enregistré au même endroit : ouvrez la réunion pour comparer.',
  UNKNOWN_SECTION: 'Le compte rendu de sa réunion n’a plus, ou pas encore, les parties que vous aviez corrigées.',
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
    const why = REASONS[refused === 'NOT_FOUND' && key.startsWith('notes:') ? 'POINT_NOT_FOUND' : (refused ?? '')];
    if (why) left.push({ key, at: isDate(old.at) ? old.at : null, fields: fieldsOf(key, old.value), why });
  }
  return left.sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
}

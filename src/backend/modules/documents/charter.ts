/**
 * Charte de l'Espace de travail (D-690) : une seule ligne, écrite et relue ici ; les autres modules la reçoivent par `charterOf`,
 * `charterDeck` et `charterPrint`. En équipe, elle est commune et seul un administrateur la change (`core/team/rights/tables.ts`). Le
 * contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import { charterSchema, type Charter, type CharterRead, type NativePicture } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { inspectWhiteboardImage, whiteboardImageBytes } from '../../../core/diagrams/whiteboard-image';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { charteredHtml, charterLook, charterRuns, charterSummary, type CharterPrintOptions, type CharterValues } from '../../../core/documents/charter';
import type { DeckLook } from '../../../core/presentations/deck-build';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

const CHARTER_ID = 'charte';
const ENTITY = 'document_charter';

interface Row {
  content: string;
  logo: string | null;
  removed_at: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}
/** Logo contrôlé : ses octets, et son écriture pour l'écran. */
export interface CharterLogo {
  bytes: Uint8Array;
  picture: NativePicture;
}
export interface StoredCharter {
  charter: Charter;
  logo: CharterLogo | null;
}

const rowOf = (s: WorkspaceSession): Row | undefined => s.db.get<Row>('SELECT content, logo, removed_at, updated_at, updated_by, rev FROM document_charter WHERE id = ?', CHARTER_ID);

function logoOf(data: string): CharterLogo | string {
  const read = whiteboardImageBytes(data);
  if (!read.ok) return read.problem;
  const verdict = inspectWhiteboardImage(read.bytes, 'stored');
  return verdict.ok ? { bytes: read.bytes, picture: { mime: verdict.mime, data } } : verdict.problem;
}

function contentOf(row: Row | undefined): Charter | null {
  if (!row || row.removed_at !== null) return null;
  const read = charterSchema.safeParse(parseJson<unknown>(row.content, null));
  return read.success ? read.data : null;
}

/** Charte à appliquer ; `null` : aucune. Un logo illisible est laissé de côté : un document sort toujours. */
export function charterOf(s: WorkspaceSession): StoredCharter | null {
  const row = rowOf(s);
  const charter = contentOf(row);
  if (!charter) return null;
  const logo = row!.logo === null ? null : logoOf(row!.logo);
  return { charter, logo: typeof logo === 'string' ? null : logo };
}

export function readCharter(s: WorkspaceSession): CharterRead {
  const row = rowOf(s);
  const found = charterOf(s);
  return { charter: found?.charter ?? null, logo: found?.logo?.picture ?? null, rev: row?.rev ?? 0, updatedAt: found ? row!.updated_at : null, updatedBy: found ? row!.updated_by : null };
}

const changed = (rev: number) => new PosError('CONFLICT', 'La charte a été modifiée entre-temps. Rien n’a été enregistré : rouvrez cette page, puis recommencez.', { currentRev: rev });
const said = (row: Row | undefined): string | null => {
  const c = contentOf(row);
  return c && `${charterSummary(c)}${row!.logo === null ? '' : ' ; avec un logo'}`;
};

export function saveCharter(s: WorkspaceSession, p: { charter: Charter; logo?: string | null | undefined; rev: number }): CharterRead {
  const refused = p.logo ? logoOf(p.logo) : null;
  if (typeof refused === 'string') throw new PosError('VALIDATION', `Le logo n’est pas accepté : ${refused} Rien n’a été enregistré.`);
  return s.tx(() => {
    const before = rowOf(s);
    if ((before?.rev ?? 0) !== p.rev) throw changed(before?.rev ?? 0);
    const content = JSON.stringify(p.charter);
    // Une charte retirée ne rend pas son ancien logo.
    const logo = p.logo === undefined ? (before?.removed_at === null ? before.logo : null) : p.logo;
    if (before && before.removed_at === null && before.content === content && before.logo === logo) return readCharter(s);
    const values = [content, logo, s.now(), s.actor.name] as const;
    if (before) s.db.run('UPDATE document_charter SET content = ?, logo = ?, updated_at = ?, updated_by = ?, removed_at = NULL, rev = rev + 1 WHERE id = ?', ...values, CHARTER_ID);
    else s.db.run('INSERT INTO document_charter (content, logo, updated_at, updated_by, id, rev) VALUES (?, ?, ?, ?, ?, 1)', ...values, CHARTER_ID);
    note(s, 'saved', 'Charte des documents enregistrée', said(before), said(rowOf(s)));
    return readCharter(s);
  });
}

export function removeCharter(s: WorkspaceSession, rev: number): CharterRead {
  return s.tx(() => {
    const before = rowOf(s);
    if ((before?.rev ?? 0) !== rev) throw changed(before?.rev ?? 0);
    if (!before || before.removed_at !== null) return readCharter(s);
    const now = s.now();
    s.db.run('UPDATE document_charter SET removed_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', now, now, s.actor.name, CHARTER_ID);
    note(s, 'removed', 'Charte des documents retirée', said(before), null);
    return readCharter(s);
  });
}

function note(s: WorkspaceSession, action: string, summary: string, before: string | null, after: string | null): void {
  s.record({ projectId: null, entityKind: ENTITY, entityId: CHARTER_ID, action: `documents.charter_${action}`, changes: before === after ? [] : [{ field: 'charter', before, after }], data: { summary } });
}

/** À l'entrée dans une équipe, la charte d'ici est retirée, que l'équipe en ait une ou non ; le Journal en garde les réglages, pas l'image du logo. */
export function dropCharter(s: WorkspaceSession): void {
  const before = said(rowOf(s));
  s.db.run('DELETE FROM document_charter');
  if (before !== null) note(s, 'aside', 'Entrée dans l’équipe : la charte réglée ici est retirée, seule celle de l’équipe s’applique', before, null);
}

/* ------------------------------------------------------------------ Documents produits */

/** Projet d'un document ; `null` : un document de tout l'espace. */
type Subject = { name: string; code: string | null } | null;
const valuesOf = (s: WorkspaceSession, project: Subject): CharterValues => ({ project: project?.name ?? '', code: project?.code ?? '', date: formatDateFr(toIsoDate(new Date(s.now()))) });

/** Projet d'un document rangé dans l'espace. */
export function projectOfDocument(s: WorkspaceSession, documentId: string): Subject {
  return s.db.get<{ name: string; code: string | null }>('SELECT p.name, p.code FROM projects p JOIN items i ON i.project_id = p.id WHERE i.id = ?', documentId) ?? null;
}

/** Aspect d'un diaporama ; `undefined` : celui de Project OS. */
export function charterDeck(s: WorkspaceSession, project: Subject): DeckLook | undefined {
  const c = charterOf(s);
  return c ? charterLook(c.charter, c.logo?.bytes ?? null, valuesOf(s, project)) : undefined;
}

/** Document imprimable à la charte ; inchangé sans charte. */
export function charterPrint(s: WorkspaceSession, html: string, project: Subject, opts?: CharterPrintOptions): string {
  const c = charterOf(s);
  return c ? charteredHtml(html, c.charter, c.logo && `data:${c.logo.picture.mime};base64,${c.logo.picture.data}`, valuesOf(s, project), opts) : html;
}

/** Vrai si la charte écrit déjà un en-tête ou un pied sur chaque page. */
export function charterHeads(s: WorkspaceSession): boolean {
  const c = charterOf(s);
  return c !== null && charterRuns(c.charter, c.logo);
}

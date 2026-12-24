/**
 * Forme exacte du chemin d'un fichier rangé par Project OS, table par table : ses identifiants, son numéro et son nom le donnent en entier. Un
 * chemin venu d'un autre ordinateur (fichier de projet, envoi d'une équipe) qui s'en écarte n'est jamais suivi.
 */
import { isPortableSegment, isSafeArchivePath, windowsReservedSegment } from '../../core/domain/archive-paths';
import { hasDirectionControl } from '../../core/domain/card-notes';

export const PATH_COLUMNS: ReadonlySet<string> = new Set(['relative_path', 'working_path', 'stored_path', 'file_path']);

const safeSegment = (s: string): boolean => isSafeArchivePath(s, 255) && !s.includes('/') && windowsReservedSegment(s) === null && isPortableSegment(s);

/**
 * ATQ-03 (audit du 21/12/2026) : un nom qui inverse son affichage (« Compte-rendu‮fdp.chm »). Une pièce de carte n'en porte jamais ; un document
 * rangé par une ancienne version peut en porter un, et seule son extension réelle dit s'il s'ouvre.
 */
export const hasMisleadingPath = (row: Readonly<Record<string, unknown>>): boolean => [...PATH_COLUMNS].some((c) => hasDirectionControl(String(row[c] ?? '')));

/** Faux aussi pour un chemin rempli dans une table sans règle : une table nouvelle demande la sienne. */
export function hasManagedPath(table: string, row: Readonly<Record<string, unknown>>): boolean {
  const s = (c: string): string => String(row[c] ?? '');
  // Un identifiant nomme un dossier ou commence un nom : il ne contient jamais de quoi en sortir.
  const ids = ['id', 'document_id', 'template_id', 'meeting_id', 'item_id'];
  if (ids.some((c) => row[c] != null && !safeSegment(s(c)))) return false;
  switch (table) {
    case 'document_versions':
      return s('relative_path') === `files/documents/${s('document_id')}/versions/${s('file_name')}` && s('file_name').startsWith(`v${s('version')}-`) && safeSegment(s('file_name'));
    case 'document_template_versions': {
      const prefix = `files/documents/modeles/${s('template_id')}/`;
      const name = s('relative_path').slice(prefix.length);
      return s('relative_path').startsWith(prefix) && name.startsWith(`v${s('version')}-`) && safeSegment(name);
    }
    case 'document_details': {
      const prefix = `files/documents/${s('document_id')}/`;
      const rest = s('working_path').slice(prefix.length);
      return s('working_path').startsWith(prefix) && safeSegment(rest) && rest !== 'versions';
    }
    case 'meeting_attachments':
      return s('relative_path') === `files/meetings/${s('meeting_id')}/${s('id')}-${s('file_name')}` && safeSegment(s('file_name'));
    case 'card_files':
      return s('relative_path') === `files/cards/${s('item_id')}/${s('id')}-${s('file_name')}` && safeSegment(s('file_name')) && !hasDirectionControl(s('file_name'));
    default:
      return [...PATH_COLUMNS].every((c) => (row[c] ?? null) === null);
  }
}

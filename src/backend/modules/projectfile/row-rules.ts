/**
 * Règles de ligne du fichier du projet, les mêmes à l'écriture et à la lecture : ce que le lecteur refuserait ne s'écrit pas. Identifiants,
 * chemins, et références : une ligne n'en désigne jamais une autre absente du fichier, sauf les renvois de `references.ts` qu'il excuse.
 */
import { isSafeArchivePath, windowsReservedSegment } from '../../../core/domain/archive-paths';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { hasManagedPath, hasMisleadingPath, PATH_COLUMNS } from '../../util/managed-paths';
import { LOOSE_REFERENCES, NOT_A_ROW } from './references';

type Row = Readonly<Record<string, unknown>>;

const pathIsSafe = (p: string): boolean => isSafeArchivePath(p, 1024) && windowsReservedSegment(p) === null && !p.split('/').includes('.contents');

/**
 * Paires enfant → parent dont les deux lignes portent chacune `card` et doivent désigner la MÊME carte. Un fichier signé falsifié
 * ne peut pas ranger les cases d'une carte dans la liste d'une autre. Les autres paires relevées (modèles de carte, boutons, séries et
 * occurrences d'automatisation) n'ont pas de colonne carte des deux côtés : voir le journal de CORR-PROJETFILE-LISTES.
 */
const SAME_CARD_PAIRS: readonly { child: string; ref: string; parent: string; card: string }[] = [{ child: 'checklist_items', ref: 'list_id', parent: 'checklist_lists', card: 'item_id' }];

/** Forme d'un événement : son objet, son groupe et sa date se lisent, et il ne parle pas d'une arrivée dans un autre projet. */
function eventReads(row: Row, projectId: string): boolean {
  if (row.project_id !== projectId || !UUID_PATTERN.test(String(row.entity_id)) || !Number.isFinite(Date.parse(String(row.at)))) return false;
  if (row.correlation_id !== null && !UUID_PATTERN.test(String(row.correlation_id))) return false;
  if (typeof row.data !== 'string') return true;
  try {
    const data = JSON.parse(row.data) as { toProjectId?: unknown } | null;
    return data === null || typeof data !== 'object' || !('toProjectId' in data) || data.toProjectId === projectId;
  } catch {
    return false;
  }
}

/** Colonnes d'une table que les règles regardent, relevées une fois : un grand projet s'écrit aussi pendant une fermeture. */
interface Watched {
  ids: string[];
  paths: string[];
  /** Un chemin, ou un identifiant dont la forme n'est pas jugée ici et qui nomme un dossier. */
  managed: boolean;
}
const watchedOf = (row: Row): Watched => {
  const columns = Object.keys(row);
  const paths = columns.filter((c) => PATH_COLUMNS.has(c));
  return { ids: columns.filter((c) => (c === 'id' || c.endsWith('_id')) && !(c in NOT_A_ROW)), paths, managed: paths.length > 0 || columns.includes('template_id') };
};

export class RowRules {
  /** Lignes du fichier, et son projet. */
  readonly owned: Set<string>;
  private readonly watched = new Map<string, Watched>();
  private readonly cited = new Map<string, string>();
  private readonly excused = new Map<string, string>();
  private readonly cardOf = new Map<string, unknown>();
  private readonly paired: { table: string; parent: string; card: unknown }[] = [];

  constructor(private readonly projectId: string) {
    this.owned = new Set([projectId]);
  }

  /** Vrai : la ligne se lira. Ses références se jugent à la fin (`broken`, `gone`). */
  accepts(table: string, row: Row): boolean {
    let watched = this.watched.get(table);
    if (!watched) this.watched.set(table, (watched = watchedOf(row)));
    if (watched.paths.some((c) => typeof row[c] === 'string' && !pathIsSafe(row[c]))) return false;
    for (const c of watched.ids) {
      const v = row[c];
      if (typeof v !== 'string') continue;
      if (!UUID_PATTERN.test(v)) return false;
      if (c === 'id') {
        if (table !== 'events') this.owned.add(v);
        continue;
      }
      const loose = LOOSE_REFERENCES[`${table}.${c}`];
      if (loose?.mayBeGone === undefined) this.cited.set(v, table);
      else this.excused.set(v, loose.target);
    }
    for (const pair of SAME_CARD_PAIRS) {
      if (table === pair.parent) this.cardOf.set(String(row.id), row[pair.card]);
      else if (table === pair.child && row[pair.ref] != null) this.paired.push({ table, parent: String(row[pair.ref]), card: row[pair.card] });
    }
    if (watched.managed && (!hasManagedPath(table, row) || hasMisleadingPath(row))) return false;
    return table !== 'events' || eventReads(row, this.projectId);
  }

  /** Toutes les lignes vues : table d'une ligne qui en désigne une absente du fichier, ou un parent d'une autre carte ; `null` s'il n'y en a pas. */
  broken(): string | null {
    for (const [id, table] of this.cited) if (!this.owned.has(id)) return table;
    return this.paired.find((p) => this.cardOf.get(p.parent) !== p.card)?.table ?? null;
  }

  /** Renvois excusés vers une ligne absente du fichier : le lecteur vérifie que ce n'est pas celle d'un autre projet de chez lui. */
  gone(): { target: string; id: string }[] {
    return [...this.excused].filter(([id]) => !this.owned.has(id)).map(([id, target]) => ({ target, id }));
  }
}

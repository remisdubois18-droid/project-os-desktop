/**
 * Texte des scans pour la recherche (D-1084) : images et PDF sans texte, joints à une carte, à une réunion ou gardés comme documents.
 *
 * Lus en tâche de fond, un fichier à la fois avec une pause entre deux, quand l'application en a le lecteur (`util/scan-text.ts`). Le texte
 * est gardé dans l'espace (`search_scans`, propre au poste, chiffré avec lui), par empreinte. Les déclencheurs de l'index
 * (`text-index.ts`) relisent alors les documents et les pièces de cette empreinte. Aucun document n'est changé : une version garde son
 * texte d'origine, vide.
 */
import { scanKindOf } from '../../../core/documents/scan-text';
import type { Db } from '../../db/sqlite';
import { dbStamp } from '../../db/sqlite';
import { canReadScans, readScan } from '../../util/scan-text';
import type { WorkspaceSession } from '../../workspace/session';
import { derivedPath, readVerified, type AttachmentSpace, type AttachmentTexts } from './attachment-text';

/** Pause entre deux fichiers : la lecture ne doit pas se sentir. */
const PAUSE_MS = 1000;
/** Entre deux recherches de fichiers nouveaux ; rien n'est lu si rien n'a été écrit entre-temps. */
const WATCH_MS = 20_000;

interface ScanRow {
  source: 'version' | 'cardfile' | 'meetingfile';
  id: string;
  item_id: string;
  file_name: string;
  relative_path: string;
  sha256: string;
}

const NAMED = "(lower(x.file_name) LIKE '%.pdf' OR lower(x.file_name) LIKE '%.png' OR lower(x.file_name) LIKE '%.jpg' OR lower(x.file_name) LIKE '%.jpeg' OR lower(x.file_name) LIKE '%.webp' OR lower(x.file_name) LIKE '%.bmp')";
const from = (source: ScanRow['source'], table: string, item: string, more = ''): string =>
  `SELECT '${source}' AS source, x.id AS id, x.${item} AS item_id, x.file_name AS file_name, x.relative_path AS relative_path, x.sha256 AS sha256, i.updated_at AS at ` +
  `FROM ${table} x JOIN items i ON i.id = x.${item} JOIN projects p ON p.id = i.project_id ` +
  `WHERE i.deleted_at IS NULL AND p.deleted_at IS NULL AND ${NAMED} AND x.sha256 NOT IN (SELECT sha256 FROM search_scans)${more}`;
/** Fichiers à lire, les éléments touchés récemment d'abord. */
const TO_READ = `${from('version', 'document_versions', 'document_id', " AND x.content_text = ''")} UNION ALL ${from('cardfile', 'card_files', 'item_id')} UNION ALL ${from('meetingfile', 'meeting_attachments', 'meeting_id')} ORDER BY at DESC, id`;

/** Une empreinte encore portée par un document ou une pièce jointe, hors du projet donné. */
const USED = `SELECT v.sha256 FROM document_versions v WHERE v.project_id <> ?1
  UNION SELECT f.sha256 FROM card_files f WHERE f.project_id <> ?1
  UNION SELECT a.sha256 FROM meeting_attachments a JOIN items i ON i.id = a.meeting_id WHERE i.project_id <> ?1`;

/** Retire le texte des contenus qui ne sont plus nulle part ; `leaving` : projet en cours d'effacement, compté comme parti. */
export function dropUnusedScans(db: Db, leaving = ''): number {
  return db.run(`DELETE FROM search_scans WHERE sha256 NOT IN (${USED})`, leaving).changes;
}

export class ScanTexts {
  private running: Promise<void> | null = null;
  private stamp = '';
  /** Fichiers sans contenu lisible ici (pas encore reçus de l'équipe, déplacés) ou coupés : pas redemandés avant la prochaine ouverture. */
  private readonly skipped = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly files: AttachmentTexts,
    private readonly space: () => AttachmentSpace,
    private readonly pauseMs = PAUSE_MS,
  ) {}

  /** Texte reconnu de ce contenu ; `''` s'il n'y en a pas, ou pas encore. */
  text(sha256: string): string {
    return this.s.db.get<{ text: string }>('SELECT text FROM search_scans WHERE sha256 = ?', sha256)?.text ?? '';
  }

  /** Le texte de ce fichier, qui n'en porte pas, reste à reconnaître. */
  waiting(ref: { fileName: string; sha256: string }): boolean {
    return canReadScans() && scanKindOf(ref.fileName) !== null && !this.s.db.get('SELECT 1 AS x FROM search_scans WHERE sha256 = ?', ref.sha256);
  }

  /** Lit les scans présents puis ceux qui arrivent, jusqu'à la fermeture de l'espace. */
  watch(): void {
    if (!canReadScans()) return;
    const timer = setInterval(() => {
      if (this.s.isClosed) clearInterval(timer);
      else if (dbStamp(this.s.db) !== this.stamp) void this.readAll();
    }, WATCH_MS);
    timer.unref();
    void this.readAll();
  }

  /** Lit tout ce qui reste à lire ; un seul passage à la fois. Jamais d'erreur rendue. */
  readAll(): Promise<void> {
    this.running ??= this.drain()
      .catch(() => undefined) // espace fermé ou en lecture seule : repris à l'ouverture suivante
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  private next(): ScanRow | null {
    for (const r of this.s.db.all<ScanRow>(TO_READ)) {
      if (this.skipped.has(r.sha256)) continue;
      // Une pièce PDF peut porter du texte : la recherche la lit d'abord, seule celle qui n'en a pas est un scan.
      if (r.source !== 'version' && scanKindOf(r.file_name) === 'pdf' && this.files.text(r.sha256) !== '') continue;
      return r;
    }
    return null;
  }

  private async drain(): Promise<void> {
    if (this.s.isClosed) return;
    dropUnusedScans(this.s.db);
    while (!this.s.isClosed && canReadScans()) {
      this.stamp = dbStamp(this.s.db);
      const row = this.next();
      if (!row) return;
      await this.readOne(row);
      await new Promise<void>((resolve) => setTimeout(resolve, this.pauseMs).unref());
    }
  }

  private async readOne(row: ScanRow): Promise<void> {
    const kind = scanKindOf(row.file_name);
    const own = row.source === 'version' ? row.relative_path : derivedPath({ kind: row.source, id: row.id, itemId: row.item_id, fileName: row.file_name, relativePath: row.relative_path, sha256: row.sha256 });
    const bytes = kind && own ? readVerified(this.space(), own, row.sha256) : null;
    const result = kind && bytes ? await readScan({ kind, bytes: new Uint8Array(bytes) }) : null;
    if (this.s.isClosed) return;
    if (!result || (!result.ok && result.error === 'stopped')) {
      this.skipped.add(row.sha256);
      return;
    }
    const text = result.ok ? result.pages.filter((p) => p !== '').join('\n\n') : '';
    // Rien n'est gardé d'un fichier supprimé pour de bon pendant sa lecture.
    this.s.db.run(
      `INSERT OR REPLACE INTO search_scans (sha256, state, text, read_at) SELECT ?2, ?3, ?4, ?5 WHERE ?2 IN (${USED})`,
      '',
      row.sha256,
      !result.ok ? 'failed' : result.cut ? 'cut' : 'read',
      text,
      this.s.now(),
    );
  }
}

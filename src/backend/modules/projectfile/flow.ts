/**
 * Même fichier que `fabricateProjectFile`, fabriqué par petites tranches : la partie locale répond entre deux, et les lignes déjà écrites
 * sont oubliées. Sert à la copie déposée toute seule dans le dossier d'un projet, pendant que la personne travaille.
 *
 * Tout est fait par cette connexion, tranche après tranche : une seconde, même en lecture, bloquerait les enregistrements de la personne
 * (journal classique). La base est donc comparée après chaque pause ; si elle a changé, la fabrication s'arrête (`changed`) et l'appelant
 * recommence plus tard. Un fichier ne mêle jamais deux états.
 *
 * Le contenu est rendu déjà compressé : en-tête et corps sont deux membres gzip à la suite, l'en-tête (qui porte l'empreinte du corps)
 * n'étant connu qu'à la fin. Pour la même raison, le corps commence par ses tables et finit par `meta`.
 */
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { createGzip, gzip } from 'node:zlib';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import type { ProjectFileBody, ProjectFileHeader, ProjectFileInventoryEntry, ProjectFileLimits } from '../../../core/contracts/project-file';
import { isCleanRow, parseProjectFileBody } from '../../../core/domain/project-file';
import { dbStamp } from '../../db/sqlite';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { RowRules } from './row-rules';
import { LENT_COPY_TABLES, orderOf, planProject, ident, readingRows, type PlannedTable } from './select';
import { fileOfRow, headerFor, metaOf, requireMethod, requireProject, tooBig, unwritable } from './service';
import { applySigning, type Signing } from './signature';

/** Travail d'affilée au plus, avant de laisser passer les demandes de l'écran. */
const SLICE_MS = 10;
const TEXT_CHUNK = 256 * 1024;
const MAX_BATCH = 256;

export interface FlowInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  profile: Actor;
  projectId: string;
  signing: Signing;
  /** Appelé après chaque pause ; lève pour abandonner. */
  check?: () => void;
}

export interface FlowedProjectFile {
  header: ProjectFileHeader;
  /** Contenu du fichier, compressé (gzip, deux membres). */
  packed: Buffer[];
  /** Taille du contenu, une fois décompressé. */
  contentBytes: number;
}

export const projectChanged = (): PosError => new PosError('CONFLICT', 'Le projet a changé pendant la copie.', { reason: 'changed' });

/** Texte du corps, compressé au fil de l'eau hors du fil principal. */
class PackedBody {
  readonly parts: Buffer[] = [];
  bytes = 0;
  private readonly hash = createHash('sha256');
  private readonly gz = createGzip();
  private readonly ended: Promise<void>;
  private text: string[] = [];
  private length = 0;

  constructor(private readonly maxBytes: number) {
    this.gz.on('data', (part: Buffer) => this.parts.push(part));
    this.ended = new Promise((done, fail) => this.gz.once('end', done).once('error', fail));
    this.ended.catch(() => undefined);
  }

  /** Ajoute du texte ; `true` : il est temps de le compresser. */
  add(text: string): boolean {
    this.text.push(text);
    this.length += text.length;
    return this.length >= TEXT_CHUNK;
  }

  async flush(): Promise<void> {
    const chunk = Buffer.from(this.text.join(''), 'utf8');
    this.text = [];
    this.length = 0;
    this.bytes += chunk.length;
    if (this.bytes > this.maxBytes) throw tooBig('octets', this.bytes, this.maxBytes);
    this.hash.update(chunk);
    await new Promise<void>((done, fail) => this.gz.write(chunk, (e) => (e ? fail(e) : done())));
  }

  async end(): Promise<string> {
    await this.flush();
    this.gz.end();
    await this.ended;
    return this.hash.digest('hex');
  }

  drop(): void {
    this.gz.destroy();
  }
}

/** @throws `changed` si la base a changé en cours de route ; `too_big` au-delà des bornes : rien n'est coupé. */
export async function flowProjectFile(input: FlowInput, limits: ProjectFileLimits): Promise<FlowedProjectFile> {
  const { session, modules } = input;
  const { db } = session;
  const stamp = dbStamp(db);
  const check = () => {
    input.check?.();
    if (session.isClosed || dbStamp(db) !== stamp) throw projectChanged();
  };
  let since = performance.now();
  const breathe = async () => {
    if (performance.now() - since < SLICE_MS) return;
    await new Promise((next) => setImmediate(next));
    check();
    since = performance.now();
  };
  const body = new PackedBody(limits.fileBytes);
  const flush = async () => {
    await body.flush();
    check();
    since = performance.now();
  };
  try {
    const project = requireProject(session, input.projectId);
    const method = requireMethod(session, project);
    const plan = planProject(db, modules, project.id);
    if (plan.tables.length > limits.tables) throw tooBig('tables', plan.tables.length, limits.tables);
    const managed = modules.flatMap((m) => m.replication?.managedFiles ?? []);
    const files: { entry: ProjectFileInventoryEntry; owner: string | null }[] = [];
    const counts: Record<string, number> = {};
    let head: ProjectFileHeader['history']['head'] = null;
    let rowsTotal = 0;
    const rules = new RowRules(project.id);

    const useRow = (t: PlannedTable, row: Record<string, unknown>): string | null => {
      const values = plan.values(t, row);
      if (values === null) return null;
      if (!isCleanRow(values, t.columns.length) || !rules.accepts(t.name, Object.fromEntries(t.columns.map((c, i) => [c, values[i]])))) throw unwritable(project.id, t.name);
      if (t.name === 'events') head = { eventId: String(row.id), at: String(row.at) };
      for (const d of managed) {
        if (d.table !== t.name) continue;
        const { entry, owner } = fileOfRow(session, d, t.columns, values);
        files.push({ entry, owner });
        if (files.length > limits.inventoryEntries) throw tooBig('fichiers', files.length, limits.inventoryEntries);
      }
      return JSON.stringify(values);
    };

    for (const [i, t] of plan.tables.entries()) {
      if (t.columns.length > limits.columnsPerTable) throw tooBig('colonnes', t.columns.length, limits.columnsPerTable);
      body.add(`${i === 0 ? '{"tables":[' : ','}{"name":${JSON.stringify(t.name)},"columns":${JSON.stringify(t.columns)},"rows":[`);
      let kept = 0;
      // Jours de travail portés par un prêt : la table est là, vide, comme dans tout fichier qui n'est pas un prêt.
      if (!(t.name in LENT_COPY_TABLES)) {
        for (const read of readers(session, t)) {
          for (const row of readingRows(t.name, read)) {
            const text = useRow(t, row);
            if (text === null) continue;
            if (++kept > limits.rowsPerTable) throw tooBig('lignes dans une même table', kept, limits.rowsPerTable);
            if (++rowsTotal > limits.rowsTotal) throw tooBig('lignes', rowsTotal, limits.rowsTotal);
            if (body.add(kept === 1 ? text : `,${text}`)) await flush();
          }
          await breathe();
        }
      }
      body.add(']}');
      counts[t.name] = kept;
      // Même vide, une table a pu demander de parcourir tout le projet.
      await breathe();
    }

    const broken = rules.broken();
    if (broken !== null) throw unwritable(project.id, broken);

    for (const f of files) {
      if (f.owner !== null) f.entry.itemRef = db.get<{ ref: string }>('SELECT ref FROM items WHERE id = ? AND project_id = ?', f.owner, project.id)?.ref ?? null;
      await breathe();
    }
    const meta = metaOf(session, project, { events: counts.events ?? 0, head }, counts);
    if (meta.migrations.length > limits.migrationIds) throw tooBig('versions de structure', meta.migrations.length, limits.migrationIds);
    const rest = { method, files: files.map((f) => f.entry), notCarried: plan.leftOut(), meta };
    // Ce que l'on écrit doit pouvoir être relu par le lecteur du même logiciel ; chaque ligne l'a déjà été.
    const judged = parseProjectFileBody({ ...rest, tables: plan.tables.map(({ name, columns }) => ({ name, columns, rows: [] })) } satisfies ProjectFileBody, limits);
    if (!judged.ok) throw unwritable(project.id);
    body.add(`${plan.tables.length === 0 ? '{"tables":[' : ''}],${JSON.stringify(rest).slice(1)}`);
    const sha256 = await body.end();
    input.check?.();

    const header = headerFor(input, meta, { bytes: body.bytes, sha256 });
    applySigning(header, input.signing);
    const line = Buffer.from(`${JSON.stringify(header)}\n`, 'utf8');
    if (line.length - 1 > limits.headerBytes) throw tooBig('octets d’en-tête', line.length - 1, limits.headerBytes);
    const contentBytes = line.length + body.bytes;
    if (contentBytes > limits.fileBytes) throw tooBig('octets', contentBytes, limits.fileBytes);
    return { header, packed: [await promisify(gzip)(line), ...body.parts], contentBytes };
  } catch (e) {
    body.drop();
    throw e;
  }
}

/**
 * Lectures successives des lignes d'une table, dans l'ordre de sa clé, chacune courte. Clé entière (l'historique) : par plages, de taille
 * ajustée à leur durée. Autre clé : les clés d'abord, puis une ligne à la fois ; une plage de textes ferait relire et trier tout le projet.
 */
function* readers(session: WorkspaceSession, t: PlannedTable): Generator<() => Record<string, unknown>[]> {
  const { db } = session;
  if (t.byRange) {
    const key = t.key[0]!;
    const sql = `SELECT ${t.select} FROM ${t.from} AND t.${ident(key)} > ? ORDER BY ${orderOf(t)} LIMIT ?`;
    let after: number | null = Number.MIN_SAFE_INTEGER;
    let size = 32;
    while (after !== null) {
      const from: number = after;
      yield () => {
        const t0 = performance.now();
        const rows = db.all<Record<string, unknown>>(sql, ...t.params, from, size);
        const took = performance.now() - t0;
        after = rows.length < size ? null : Number(rows[rows.length - 1]![key]);
        size = took > SLICE_MS / 2 ? Math.max(1, size >> 2) : took < SLICE_MS / 5 ? Math.min(MAX_BATCH, size * 2) : size;
        return rows;
      };
    }
    return;
  }
  const columns = t.key.length > 0 ? t.key : ['rowid'];
  const names = columns.map((c) => `t.${ident(c)}`);
  const keys = db.all<Record<string, unknown>>(`SELECT ${names.map((n, i) => `${n} AS k${i}`).join(', ')} FROM ${t.from} ORDER BY ${orderOf(t)}`, ...t.params);
  const sql = `SELECT ${t.select} FROM ${ident(t.name)} t WHERE ${names.map((n) => `${n} IS ?`).join(' AND ')}`;
  for (const key of keys) {
    yield () => {
      const row = db.get<Record<string, unknown>>(sql, ...columns.map((_, i) => key[`k${i}`]));
      if (row === undefined) throw projectChanged();
      return [row];
    };
  }
}

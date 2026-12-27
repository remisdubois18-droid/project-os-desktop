/**
 * Projet entier : au moins une ligne dans chaque table que le fichier du projet reprend, et chaque colonne `*_id` remplie au moins une fois.
 * Les lignes manquantes sont tirées du schéma ; une table nouvelle y entre donc seule. Si l'une de ses contraintes refuse la ligne tirée, sa
 * valeur se donne dans `GIVEN`.
 */
import type { BackendApp } from '../../src/backend/app/backend-app';
import { LOOSE_REFERENCES, NOT_A_ROW } from '../../src/backend/modules/projectfile/references';
import { classifyTables, collectProject, orderByDependencies, planProject } from '../../src/backend/modules/projectfile/select';
import { primaryKeyOf, readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { newId } from '../../src/core/domain/ids';
import { sha } from './f1a-montage';

type Value = string | number | null;
const AT = '2026-10-21T10:00:00.000Z';

/** Valeurs qu'une contrainte ou une règle de fichier impose ; le reste se tire du schéma. */
const GIVEN: Readonly<Record<string, (ids: { row: string }) => Record<string, Value>>> = {
  board_card_covers: () => ({ color: null }),
  document_template_versions: () => ({ file_name: 'v1-Modele.txt' }),
  import_batches: () => ({ stored_path: null }),
  survey_defs: () => ({ threshold: 5, deleted_at: null }),
  progress_reports: () => ({ deleted_at: null }),
  workcal_project_copies: () => ({ kind: 'person', name: 'Marie', data: '{}' }),
};
/** Colonnes qui citent une ligne d'un genre précis : l'élément pris est le bon. */
const KIND_OF: Readonly<Record<string, string>> = { meeting_id: 'meeting_details', document_id: 'document_details' };

/** Valeur permise la plus simple d'une colonne sans référence. */
function plain(ddl: string, column: string, type: string): Value {
  const listed = new RegExp(`\\b${column}\\b[^,]*?\\bIN \\(([^)]*)\\)`).exec(ddl)?.[1]?.split(',')[0]?.trim();
  if (listed !== undefined) return listed.startsWith("'") ? listed.slice(1, -1) : Number(listed);
  if (/INT|REAL|NUM/i.test(type)) return 1;
  if (/_at$|^at$/.test(column)) return AT;
  if (/_on$|_date$|_end$/.test(column)) return '2026-11-05';
  if (column === 'sha256') return sha('contenu');
  return '{}';
}

export function fillProject(app: BackendApp, projectId: string): void {
  const session = app.requireSession();
  const { db } = session;
  const schema = readSchema(db);
  const { classes } = classifyTables(app.modules, schema);
  const ddlOf = (table: string) => db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?", table)!.sql.replace(/--[^\n]*/g, '');
  const from = new Map(planProject(db, app.modules, projectId).tables.map((t) => [t.name, t]));

  /** Identifiant d'une ligne du projet (ou de l'Espace de travail) dans `table` ; elle est ajoutée s'il n'y en a pas. */
  const rowIn = (table: string, column: string, except: Value = null): Value => {
    const kind = table === 'items' ? KIND_OF[column] : undefined;
    if (kind !== undefined) return db.get<Record<string, string>>(`SELECT ${column} AS id FROM ${kind} d JOIN items i ON i.id = d.${column} WHERE i.project_id = ? LIMIT 1`, projectId)!.id!;
    const place = from.get(table);
    const found = () =>
      place ? db.get<{ id: string }>(`SELECT t.id AS id FROM ${place.from} AND t.id IS NOT ? LIMIT 1`, ...place.params, except)?.id : db.get<{ id: string }>(`SELECT id FROM "${table}" LIMIT 1`)?.id;
    if (found() === undefined) add(table);
    return found()!;
  };
  const idValue = (table: string, column: string, self: Value): Value => {
    const declared = schema.get(table)!.foreignKeys.find((fk) => fk.from === column)?.table;
    const target = declared ?? LOOSE_REFERENCES[`${table}.${column}`]?.target;
    if (target === 'projects') return projectId;
    if (target === table) return db.get<{ id: string }>(`SELECT t.id AS id FROM ${from.get(table)!.from} AND t.id IS NOT ? LIMIT 1`, projectId, self)?.id ?? null;
    if (target !== undefined) return rowIn(target, column);
    if (column in NOT_A_ROW) return newId();
    throw new Error(`Que désigne ${table}.${column} ? À dire dans projectfile/references.ts.`);
  };
  /** Une ligne dont toutes les colonnes sont remplies. */
  const add = (table: string): void => {
    const info = schema.get(table)!;
    const ddl = ddlOf(table);
    const id = newId();
    const given = GIVEN[table]?.({ row: id }) ?? {};
    const row = Object.fromEntries(info.columns.map((c) => [c.name, c.name in given ? given[c.name]! : c.name === 'id' ? id : c.name.endsWith('_id') ? idValue(table, c.name, id) : plain(ddl, c.name, c.type)]));
    if (table === 'meeting_attachments') row.relative_path = `files/meetings/${row.meeting_id}/${id}-${row.file_name}`;
    if (table === 'document_template_versions') row.relative_path = `files/documents/modeles/${row.template_id}/${row.file_name}`;
    db.run(`INSERT INTO "${table}" (${info.columns.map((c) => `"${c.name}"`).join(', ')}) VALUES (${info.columns.map(() => '?').join(', ')})`, ...info.columns.map((c) => row[c.name]!));
  };

  session.tx(() =>
    withProtectionsLifted(db, () => {
      session.record({ projectId, entityKind: 'project', entityId: projectId, action: 'updated', correlationId: newId(), data: { summary: 'Un geste de plusieurs lignes' } });
      const carried = orderByDependencies([...classes].filter(([, c]) => c.kind === 'carried').map(([t]) => t), schema);
      for (const table of carried) {
        const place = from.get(table)!;
        if (!db.get(`SELECT 1 AS x FROM ${place.from} LIMIT 1`, ...place.params)) add(table);
      }
      for (const table of carried) {
        const place = from.get(table)!;
        const info = schema.get(table)!;
        for (const c of info.columns) {
          if (!c.name.endsWith('_id') || db.get(`SELECT 1 AS x FROM ${place.from} AND t."${c.name}" IS NOT NULL LIMIT 1`, ...place.params)) continue;
          // D-726 : un endroit commenté s'écrit en entier, à la création ; un commentaire ordinaire n'en reçoit pas un morceau.
          if (table === 'card_comments' && c.name === 'version_id') {
            add(table);
            continue;
          }
          const key = primaryKeyOf(info);
          const row = db.get<Record<string, Value>>(`SELECT ${key.map((k) => `t."${k}" AS "${k}"`).join(', ')} FROM ${place.from} ORDER BY t.rowid LIMIT 1`, ...place.params)!;
          const self = row[key[0]!]!;
          if (idValue(table, c.name, self) === null) add(table); // une ligne qui en désigne une autre de sa table : il en faut deux
          db.run(`UPDATE "${table}" SET "${c.name}" = ? WHERE ${key.map((k) => `"${k}" = ?`).join(' AND ')}`, idValue(table, c.name, self), ...key.map((k) => row[k]!));
        }
      }
    }),
  );
}

/** Ce qui manque encore pour que le projet soit entier : `table` sans ligne, `table.colonne` d'identifiant jamais remplie. */
export function emptyPlaces(app: BackendApp, projectId: string): string[] {
  return collectProject(app.requireSession().db, app.modules, projectId).tables.flatMap((t) =>
    t.rows.length === 0 ? [t.name] : t.columns.filter((c) => c.endsWith('_id') && t.rows.every((r) => r[t.columns.indexOf(c)] === null)).map((c) => `${t.name}.${c}`),
  );
}

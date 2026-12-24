/**
 * Deux personnes ont une méthode de même nom court et de même version, au contenu différent (D-532). L'équipe garde la première publiée. Celle d'ici
 * prend alors un autre nom court, tiré de son contenu : le même partout. Les projets qui la suivaient la suivent toujours, avec tous leurs champs.
 */
import type { TeamCell } from '../../../../core/contracts/team';
import { twinKey } from '../../../../core/domain/method-twin';
import { checksumOf } from '../../../util/hash';
import type { WorkspaceSession } from '../../../workspace/session';
import { insertRow } from './arrange';
import type { Catalog, Row } from './catalog';
import { foldRow } from './fold';
import { keyText, keyValues, type Register } from './register';

const TEAM = 'team';
const OTHER = ' (autre contenu)';
const NAME_MAX = 120;

/** `share` écrit une saisie d'ici, qui part, et ne fait rien si la personne n'en a pas le droit ; `locally`, un rangement qui ne part pas. */
export interface TwinPort {
  s: WorkspaceSession;
  catalog: Catalog;
  register: Register;
  /** Contenu qu'avait la méthode pour la personne qui l'a donnée à ce projet partagé ; `null` : inconnu. */
  chosenBy: (scope: string, project: string, method: string) => Row | null;
  locally: (fn: () => void) => void;
  share: (fn: () => void) => void;
}

/** Avant de ranger ce qui est reçu : une méthode qui arrive va prendre la place de celle d'ici. */
export function keepTwinMethods(port: TwinPort): void {
  const { s, register, locally, share } = port;
  for (const row of replacedSoon(port)) {
    const method = keyText([String(row.method_key), String(row.version)]);
    const own: string[] = [];
    const shared: string[] = [];
    for (const id of followers(s, row)) {
      const scope = register.scopesOf('projects', keyText([id]))[0]?.key;
      if (scope === undefined) own.push(id);
      else if (port.chosenBy(scope, id, method)?.checksum === row.checksum) shared.push(id);
    }
    const me = register.writer()?.memberId;
    const births = register.writes(TEAM, 'method_versions', method).filter((w) => w.kind === 'insert');
    const isMine = births.length === 0 || births.some((w) => register.op(TEAM, w)?.memberId === me);
    if (!isMine && own.length + shared.length === 0) continue;
    const key = twinKey(String(row.method_key), String(row.checksum));
    locally(() => {
      // Avec les autres versions d'ici : le projet pourra toujours passer de l'une à l'autre.
      for (const version of s.db.all<Row>("SELECT * FROM method_versions WHERE method_key = ? AND status <> 'draft' ORDER BY version = ? DESC, version", row.method_key, row.version))
        copyMethod(s, version, key);
      markMigrations(s, row);
      for (const id of own) follow(s, id, key);
    });
    // Le nouveau nom part avec la méthode, qui voyage parce qu'un projet partagé la suit.
    for (const id of shared) share(() => follow(s, id, key));
  }
}

/**
 * Après : un projet partagé suit encore la première publiée alors que la personne qui lui a donné sa méthode avait l'autre. Son ordinateur est perdu ou
 * restauré, ou elle ne dirige plus le projet : toute personne qui en a le droit le remet sur la bonne.
 */
export function mendTwinMethods({ s, catalog, register, chosenBy, share }: TwinPort): void {
  const table = catalog.byName.get('method_versions')!;
  for (const { key: method } of s.db.all<{ key: string }>(
    "SELECT key FROM team_rows WHERE scope = 'team' AND tbl = 'method_versions' AND kind = 'insert' GROUP BY key HAVING count(*) > 1 ORDER BY key",
  )) {
    const [method_key, version] = keyValues(method);
    const first = foldRow(table, register.writes(TEAM, table.name, method), register.text).values.checksum;
    if (first === undefined) continue;
    for (const id of followers(s, { method_key: method_key!, version: version! })) {
      const scope = register.scopesOf('projects', keyText([id]))[0]?.key;
      const chosen = scope === undefined ? null : chosenBy(scope, id, method);
      if (!chosen || chosen.checksum === first) continue;
      const key = twinKey(String(method_key), String(chosen.checksum));
      share(() => {
        copyMethod(s, chosen, key);
        follow(s, id, key);
      });
    }
  }
}

/** Un changement de version fait avant que Project OS n'en garde l'empreinte : son retour en arrière doit retrouver le contenu d'ici. */
function markMigrations(s: WorkspaceSession, { method_key, version, checksum }: Row): void {
  s.db.run(
    `UPDATE project_migrations SET snapshot = json_set(snapshot, '$.project.method_checksum', ?)
      WHERE from_key = ? AND from_version = ? AND reverted_at IS NULL AND json_extract(snapshot, '$.project.method_checksum') IS NULL`,
    checksum,
    method_key,
    version,
  );
}

const followers = (s: WorkspaceSession, method: Row): string[] =>
  s.db.all<{ id: string }>('SELECT id FROM projects WHERE method_key = ? AND method_version = ? ORDER BY id', method.method_key, method.version).map((p) => p.id);

function follow(s: WorkspaceSession, id: string, key: string): void {
  s.db.run('UPDATE projects SET method_key = ?, rev = rev + 1 WHERE id = ?', key, id);
  s.notify({ entityKind: 'project', entityId: id, projectId: id, action: 'updated' });
}

/** Méthodes d'ici dont un lot en attente apporte un autre contenu, publié avant, ou que l'équipe ne connaissait pas. */
function replacedSoon({ s, catalog, register }: TwinPort): Row[] {
  const table = catalog.byName.get('method_versions')!;
  const coming = s.db.all<{ key: string; stamp: string; cells: string }>(
    `SELECT r.key, min(o.stamp) AS stamp, r.cells FROM team_ops o JOIN team_rows r ON r.scope = o.scope AND r.device_id = o.device_id AND r.seq = o.seq
      WHERE o.scope = 'team' AND o.state = 'waiting' AND r.tbl = 'method_versions' AND r.kind = 'insert' GROUP BY r.key ORDER BY r.key`,
  );
  return coming.flatMap(({ key, stamp, cells }) => {
    const row = s.db.get<Row>("SELECT * FROM method_versions WHERE method_key = ? AND version = ? AND status <> 'draft' AND origin <> 'builtin'", ...keyValues(key));
    const sum = (JSON.parse(cells) as TeamCell[]).find((c) => c.column === 'checksum');
    if (!row || !sum || !('value' in sum) || sum.value === row.checksum) return [];
    // La première publiée reste.
    const { born } = foldRow(table, register.writes(TEAM, table.name, key), register.text);
    return born !== '' && born < stamp ? [] : [row];
  });
}

/** Copiée de l'ancien nom court : ses modèles de document servent toujours. */
function copyMethod(s: WorkspaceSession, row: Row, key: string): void {
  if (s.db.get('SELECT 1 AS x FROM method_versions WHERE method_key = ? AND version = ?', key, row.version)) return;
  const name = `${String(row.name).slice(0, NAME_MAX - OTHER.length)}${OTHER}`;
  const definition = { ...(JSON.parse(String(row.definition)) as Record<string, unknown>), key, name };
  const copy = {
    ...row,
    method_key: key,
    name,
    definition: JSON.stringify(definition),
    checksum: checksumOf(definition),
    method_uid: null,
    derived_from_key: row.method_key!,
    derived_from_version: row.version!,
  };
  insertRow(s.db, 'method_versions', copy);
  // Les modèles de document rattachés à la méthode : un lien propre à cet ordinateur.
  if (s.db.get("SELECT 1 AS x FROM sqlite_master WHERE name = 'document_template_links'")) {
    s.db.run(
      `INSERT OR IGNORE INTO document_template_links (method_key, deliverable_id, template_id, linked_at, linked_by)
       SELECT ?, deliverable_id, template_id, linked_at, linked_by FROM document_template_links WHERE method_key = ?`,
      key,
      row.method_key,
    );
  }
  s.record({ projectId: null, entityKind: 'method', entityId: `${key}@${String(row.version)}`, action: 'kept_aside', data: { from: `${String(row.method_key)}@${String(row.version)}`, to: name } });
}

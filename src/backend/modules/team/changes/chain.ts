/**
 * Suite des lots reçus de chaque ordinateur (D-532) : signature et enchaînement contrôlés, avant toute lecture. Un administrateur la tient aussi pour
 * les projets qu'il ne lit pas : un retrait doit citer le dernier lot de la personne écartée.
 */
import type { TeamHeader, TeamHeads } from '../../../../core/contracts/team';
import type { Db } from '../../../db/sqlite';
import type { ReadEnvelope } from '../keys/envelope';

export interface Link {
  seq: number;
  sha256: string;
}
export interface ClosedLot extends Link {
  deviceId: string;
  envelope: string;
}

/**
 * Valeurs différentes d'une portée, dans l'ordre, en sautant de l'une à l'autre dans l'index : un `DISTINCT` ou un `GROUP BY` relirait tout l'historique, à
 * chaque passage.
 */
function distinct(db: Db, table: 'team_links' | 'team_ops', value: 'device_id' | "json_extract(seal, '$.header.keyId')", scope: string): string[] {
  return db
    .all<{ v: string }>(
      `WITH RECURSIVE found (v) AS (SELECT min(${value}) FROM ${table} WHERE scope = ?1
       UNION ALL SELECT (SELECT min(${value}) FROM ${table} WHERE scope = ?1 AND ${value} > found.v) FROM found WHERE found.v IS NOT NULL)
       SELECT v FROM found WHERE v IS NOT NULL`,
      scope,
    )
    .map((r) => r.v);
}

export class Chain {
  /** Change quand des lots sont retirés : ce qui en a été lu est à relire. */
  drops = 0;
  constructor(private readonly db: Db) {}

  /** Dernier lot connu de cet ordinateur : ici, ou au registre (ses propres lots d'avant une restauration n'ont pas de scellé). */
  last(scope: string, deviceId: string): Link | null {
    return (
      this.db.get<Link>(
        `SELECT seq, sha256 FROM (SELECT seq, sha256 FROM team_links WHERE scope = ?1 AND device_id = ?2
         UNION ALL SELECT seq, sha256 FROM team_ops WHERE scope = ?1 AND device_id = ?2 AND sha256 IS NOT NULL) ORDER BY seq DESC LIMIT 1`,
        scope,
        deviceId,
      ) ?? null
    );
  }
  digest(scope: string, deviceId: string, seq: number): string | null {
    return (
      this.db.get<{ sha256: string }>('SELECT sha256 FROM team_links WHERE scope = ?1 AND device_id = ?2 AND seq = ?3 UNION ALL SELECT sha256 FROM team_ops WHERE scope = ?1 AND device_id = ?2 AND seq = ?3 AND sha256 IS NOT NULL LIMIT 1', scope, deviceId, seq)?.sha256 ?? null
    );
  }
  /** Dernier lot d'un ordinateur, portée par portée. */
  headsFrom(deviceId: string): Record<string, TeamHeads> {
    const rows = this.db.all<Link & { scope: string }>('SELECT scope, max(seq) AS seq, sha256 FROM team_links WHERE device_id = ? GROUP BY scope', deviceId);
    return Object.fromEntries(rows.map(({ scope, seq, sha256 }) => [scope, { [deviceId]: { seq, sha256 } }]));
  }
  /** Derniers lots de tous dans une portée, ceux d'ici compris une fois fermés. */
  heads(scope: string): TeamHeads {
    const heads: TeamHeads = {};
    for (const d of new Set([...distinct(this.db, 'team_links', 'device_id', scope), ...distinct(this.db, 'team_ops', 'device_id', scope)].sort())) {
      const last = this.last(scope, d);
      if (last) heads[d] = last;
    }
    return heads;
  }
  /** Clés qui ont fermé les lots de cette portée. */
  keys(scope: string): string[] {
    return distinct(this.db, 'team_links', "json_extract(seal, '$.header.keyId')", scope);
  }

  add(scope: string, { envelope, seal, sha256 }: ReadEnvelope, bytes: Uint8Array | null): void {
    const { deviceId, seq } = envelope.header;
    this.db.run('INSERT INTO team_links (scope, device_id, seq, sha256, seal, envelope) VALUES (?, ?, ?, ?, ?, ?)', scope, deviceId, seq, sha256, JSON.stringify(seal), bytes && Buffer.from(bytes).toString('utf8'));
  }
  seal(scope: string, deviceId: string, seq: number): string | null {
    return this.db.get<{ seal: string }>('SELECT seal FROM team_links WHERE scope = ? AND device_id = ? AND seq = ?', scope, deviceId, seq)?.seal ?? null;
  }

  /** Ce qui est gardé des lots d'un ordinateur, le sien compris, à partir de ce numéro : l'enveloppe entière (`isWhole`), ou son seul scellé. */
  kept(scope: string, deviceId: string, from: number, limit: number): (Link & { text: string; isWhole: 0 | 1 })[] {
    return this.db.all(
      `SELECT seq, sha256, coalesce(envelope, seal) AS text, envelope IS NOT NULL AS isWhole FROM team_links WHERE scope = ?1 AND device_id = ?2 AND seq >= ?3
       UNION ALL SELECT seq, sha256, envelope, json_extract(envelope, '$.data') <> '' FROM team_ops WHERE scope = ?1 AND device_id = ?2 AND seq >= ?3 AND envelope IS NOT NULL
       ORDER BY seq LIMIT ?4`,
      scope,
      deviceId,
      from,
      limit,
    );
  }

  /** En-têtes des lots d'un ordinateur, entre deux numéros. */
  headers(scope: string, deviceId: string, from: number, to: number): TeamHeader[] {
    return this.db.all<{ seal: string }>('SELECT seal FROM team_links WHERE scope = ? AND device_id = ? AND seq BETWEEN ? AND ? ORDER BY seq', scope, deviceId, from, to).map((l) => (JSON.parse(l.seal) as ReadEnvelope['seal']).header);
  }
  /** Lots pas encore ouverts, dans l'ordre de leur ordinateur. */
  closed(scope: string, deviceId: string, limit: number): ClosedLot[] {
    return this.db.all('SELECT device_id AS deviceId, seq, sha256, envelope FROM team_links INDEXED BY team_links_closed WHERE scope = ? AND device_id = ? AND envelope IS NOT NULL ORDER BY seq LIMIT ?', scope, deviceId, limit);
  }
  closedDevices(scope: string): string[] {
    return this.db.all<{ d: string }>('SELECT DISTINCT device_id AS d FROM team_links INDEXED BY team_links_closed WHERE scope = ? AND envelope IS NOT NULL ORDER BY device_id', scope).map((r) => r.d);
  }
  /** Clés des lots pas encore ouverts, et ces lots, quel que soit leur nombre : la clé des premiers est parfois dans les derniers. */
  closedKeys(scope: string): string[] {
    return this.db.all<{ k: string }>("SELECT DISTINCT json_extract(seal, '$.header.keyId') AS k FROM team_links INDEXED BY team_links_closed WHERE scope = ? AND envelope IS NOT NULL ORDER BY k", scope).map((r) => r.k);
  }
  closedWith(scope: string, keyId: string): Link[] {
    return this.db.all("SELECT rowid, seq, sha256 FROM team_links INDEXED BY team_links_closed WHERE scope = ? AND envelope IS NOT NULL AND json_extract(seal, '$.header.keyId') = ? ORDER BY rowid", scope, keyId);
  }
  envelope(scope: string, sha256: string): string | null {
    return this.db.get<{ envelope: string | null }>('SELECT envelope FROM team_links INDEXED BY team_links_closed WHERE scope = ? AND sha256 = ? AND envelope IS NOT NULL', scope, sha256)?.envelope ?? null;
  }
  /** Lots fermés de chaque ordinateur, sans ceux d'une portée qui n'est plus partagée ici, ni de `lost` : plus rien ne les ouvrira. */
  countClosed(lost: string): { scope: string; deviceId: string; n: number }[] {
    return this.db.all('SELECT scope, device_id AS deviceId, count(*) AS n FROM team_links l WHERE envelope IS NOT NULL AND scope <> ? AND NOT EXISTS (SELECT 1 FROM team_scopes s WHERE s.scope = l.scope AND s.closed_at IS NOT NULL) GROUP BY scope, device_id', lost);
  }
  /** Le lot est au registre. Son enveloppe reste, à part : un autre peut avoir à la recevoir d'ici (`relay.ts`). */
  opened(scope: string, deviceId: string, seq: number): void {
    this.db.run(
      'INSERT OR REPLACE INTO team_kept (scope, device_id, seq, sha256, envelope) SELECT scope, device_id, seq, sha256, envelope FROM team_links WHERE scope = ? AND device_id = ? AND seq = ? AND envelope IS NOT NULL',
      scope,
      deviceId,
      seq,
    );
    this.db.run('UPDATE team_links SET envelope = NULL WHERE scope = ? AND device_id = ? AND seq = ?', scope, deviceId, seq);
  }

  dropFrom(scope: string, deviceId: string, seq: number): void {
    for (const t of ['team_links', 'team_kept']) this.db.run(`DELETE FROM ${t} WHERE scope = ? AND device_id = ? AND seq >= ?`, scope, deviceId, seq);
    this.drops += 1;
  }
  dropScope(scope: string): void {
    for (const t of ['team_links', 'team_kept']) this.db.run(`DELETE FROM ${t} WHERE scope = ?`, scope);
    this.drops += 1;
    this.unlook(scope);
  }
  /** Le droit de lire vient d'arriver : ce qui n'a été que contrôlé est à reprendre, contenu compris. À appeler avant de ranger la suite, sinon le trou resterait. */
  dropUnread(scope: string, deviceId: string): void {
    const { changes } = this.db.run(
      `DELETE FROM team_links WHERE scope = ?1 AND device_id = ?2 AND envelope IS NULL
       AND seq > coalesce((SELECT max(seq) FROM team_ops WHERE scope = ?1 AND device_id = ?2), 0)`,
      scope,
      deviceId,
    );
    if (changes > 0) this.drops += 1;
  }
  /** De même pour tous les ordinateurs, dont ceux que le dossier ne montre plus. */
  dropAllUnread(scope: string): void {
    const { changes } = this.db.run(
      `DELETE FROM team_links WHERE scope = ?1 AND envelope IS NULL
       AND seq > coalesce((SELECT max(seq) FROM team_ops o WHERE o.scope = ?1 AND o.device_id = team_links.device_id), 0)`,
      scope,
    );
    if (changes > 0) this.drops += 1;
  }
  isLooked(scope: string): boolean {
    return this.db.get('SELECT 1 AS x FROM team_looked WHERE scope = ?', scope) !== undefined;
  }
  look(scope: string): void {
    if (!this.isLooked(scope)) this.db.run('INSERT INTO team_looked (scope) VALUES (?)', scope);
  }
  unlook(scope: string): void {
    this.db.run('DELETE FROM team_looked WHERE scope = ?', scope);
  }
  clear(): void {
    for (const t of ['team_links', 'team_kept', 'team_given', 'team_looked']) this.db.run(`DELETE FROM ${t}`);
    this.drops += 1;
  }
}

/**
 * Concordance d'un poste d'origine avec l'état initial du point, **fondée sur les écritures répliquées** (revue LK3-3) :
 * empreinte du contenu de chaque table `replicatedTables` déclarée par les modules. Les écritures propres au poste
 * (export, secrets, choix du compte, sauvegardes…) ne touchent aucune de ces tables : elles ne font plus refuser
 * l'inscription. L'empreinte ne dépend pas de l'ordre physique des lignes (une restauration peut renuméroter `rowid`).
 *
 * Variante bornée à la portée du compte (R-48, lot L2-g, arbitrage 5) : `replicatedFingerprintsInScope` ne hache
 * que les lignes **remises** au compte (même verdict que l'état réduit et l'audit du réalignement, `scopes.ts`) —
 * une copie réduite et le point concordent ainsi sans fausse divergence sur les lignes hors de sa portée. La
 * concordance plein tableau ne joue qu'à l'inscription d'un poste d'origine (`last_seq === null`) ; jamais après
 * un réalignement.
 */
import { createHash } from 'node:crypto';
import { quoteIdent, type Db } from '../../db/sqlite';
import type { BackendModule } from '../types';
import { linkEndStatus, linkServedWithEnd, rowVerdict, scopedTables, type ScopeView, type ViaCache } from './scopes';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Tables répliquées déclarées par les modules (dédoublonnées). */
export function replicatedTablesOf(modules: readonly BackendModule[]): string[] {
  return [...new Set(modules.flatMap((m) => m.replication?.replicatedTables ?? []))].filter((t) => IDENT.test(t));
}

const cell = (_k: string, v: unknown) => (v instanceof Uint8Array ? `octets:${Buffer.from(v).toString('base64')}` : typeof v === 'bigint' ? `entier:${v}` : v);

/** Empreinte d'un ensemble de lignes : sérialisation stable (colonnes triées), lignes triées. */
function rowsFingerprint(rows: Record<string, unknown>[]): string {
  const lines = rows.map((r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]), cell));
  lines.sort();
  const h = createHash('sha256');
  for (const r of lines) h.update(r).update('\n');
  return h.digest('hex');
}

/** Empreinte SHA-256 du contenu de chaque table répliquée présente (lignes triées, colonnes par nom). */
export function replicatedFingerprints(db: Db, modules: readonly BackendModule[]): Record<string, string> {
  const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
  const out: Record<string, string> = {};
  for (const t of replicatedTablesOf(modules)) {
    if (!present.has(t)) continue;
    out[t] = rowsFingerprint(db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t)}`));
  }
  return out;
}

/**
 * Empreintes bornées à la portée de `view` (R-48, lot L2-g) : pour chaque table répliquée à portée réductible
 * (`project`, `link`, `account`), seules les lignes que `rowVerdict` remet au compte entrent dans l'empreinte —
 * les lignes d'autres projets ou d'autres comptes ne créent pas de fausse divergence entre une copie réduite et
 * le point. Une table répliquée sans portée réductible (déclaration `workspace`, ou portée absente) est hachée
 * entière, comme `replicatedFingerprints`. Verdicts non remis exclus des deux côtés : `origin-only` et
 * `no-account` restent au point sans jamais diverger.
 *
 * Lot L5-2 (« remis avec extrémité », gel §D1) : une ligne `links` entre aussi quand elle est servie avec son
 * extrémité de remplacement — au point quand sa cible vit dans un projet hors vue (l'extrémité est posée à la
 * réduction, `linkServedWithEnd`), dans la copie quand la cible est non jointe et sa ligne `link_ends` posée
 * (`linkEndStatus` = `with-end`) ; un lien incomplet (cible non jointe, extrémité absente) reste exclu — la copie
 * qui le porte est de toute façon refusée par l'audit. `link_ends` elle-même n'est pas répliquée et n'entre
 * jamais dans les empreintes.
 */
export function replicatedFingerprintsInScope(db: Db, modules: readonly BackendModule[], view: ScopeView): Record<string, string> {
  const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
  const scoped = scopedTables(modules);
  const replicated = new Set(replicatedTablesOf(modules));
  const out: Record<string, string> = {};
  const cache: ViaCache = new Map();
  const hasEnd = present.has('link_ends')
    ? (linkId: unknown) => db.get<{ x: number }>(`SELECT 1 AS x FROM link_ends WHERE link_id = ?`, linkId) !== undefined
    : () => false;
  for (const t of replicated) {
    if (!present.has(t)) continue;
    const scope = scoped.get(t)?.scope;
    if (!scope) {
      out[t] = rowsFingerprint(db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t)}`));
      continue;
    }
    const rows = db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t)}`).filter((r) => {
      if (rowVerdict(db, scope, r, view, cache) === 'delivered') return true;
      if (t === 'links' && scope.kind === 'link') {
        return linkServedWithEnd(db, scope, r, view, cache) || linkEndStatus(db, scope, r, view, hasEnd, cache) === 'with-end';
      }
      return false;
    });
    out[t] = rowsFingerprint(rows);
  }
  return out;
}

/** Tables dont le contenu diffère (ou manque d'un côté). */
export function differingTables(local: Record<string, string>, point: Record<string, string>): string[] {
  const names = new Set([...Object.keys(local), ...Object.keys(point)]);
  return [...names].filter((t) => local[t] !== point[t]).sort();
}

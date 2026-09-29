/**
 * Concordance d'un poste d'origine avec l'état initial du point, **fondée sur les écritures répliquées** (revue LK3-3) :
 * empreinte du contenu de chaque table `replicatedTables` déclarée par les modules. Les écritures propres au poste
 * (export, secrets, choix du compte, sauvegardes…) ne touchent aucune de ces tables : elles ne font plus refuser
 * l'inscription. L'empreinte ne dépend pas de l'ordre physique des lignes (une restauration peut renuméroter `rowid`).
 */
import { createHash } from 'node:crypto';
import type { Db } from '../../db/sqlite';
import type { BackendModule } from '../types';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Tables répliquées déclarées par les modules (dédoublonnées). */
export function replicatedTablesOf(modules: readonly BackendModule[]): string[] {
  return [...new Set(modules.flatMap((m) => m.replication?.replicatedTables ?? []))].filter((t) => IDENT.test(t));
}

const cell = (_k: string, v: unknown) => (v instanceof Uint8Array ? `octets:${Buffer.from(v).toString('base64')}` : typeof v === 'bigint' ? `entier:${v}` : v);

/** Empreinte SHA-256 du contenu de chaque table répliquée présente (lignes triées, colonnes par nom). */
export function replicatedFingerprints(db: Db, modules: readonly BackendModule[]): Record<string, string> {
  const present = new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));
  const out: Record<string, string> = {};
  for (const t of replicatedTablesOf(modules)) {
    if (!present.has(t)) continue;
    const rows = db.all<Record<string, unknown>>(`SELECT * FROM ${t}`).map((r) => JSON.stringify(Object.keys(r).sort().map((k) => [k, r[k]]), cell));
    rows.sort();
    const h = createHash('sha256');
    for (const r of rows) h.update(r).update('\n');
    out[t] = h.digest('hex');
  }
  return out;
}

/** Tables dont le contenu diffère (ou manque d'un côté). */
export function differingTables(local: Record<string, string>, point: Record<string, string>): string[] {
  const names = new Set([...Object.keys(local), ...Object.keys(point)]);
  return [...names].filter((t) => local[t] !== point[t]).sort();
}

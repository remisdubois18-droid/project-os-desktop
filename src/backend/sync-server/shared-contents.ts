/**
 * Lecture générique des déclarations de contenus (lot K-14, `docs/CONTRACTS.md` §9.1 points 3 et 6) par le point :
 * `sharedContent` (table répliquée des partages) et `managedFiles` (fichiers gérés, C5), **un seul magasin**.
 * - un couple (empreinte, projet) est **référencé** tant qu'une ligne `active` d'un `sharesTable` ou une ligne d'une
 *   table `managedFiles` le désigne (sans `projectColumn` : pour tout projet **et pour l'espace**) ; il n'est retiré du point
 *   que sinon ;
 * - un contenu d'**espace** (DOC-2, `projectId` `null`) n'est désigné que par une table `managedFiles` **sans**
 *   `projectColumn` — la déclaration d'un fichier de portée espace (version de modèle) — ; jamais par un partage ;
 * - un couple non référencé que désigne une ligne non active d'un `sharesTable` est **retiré** (`410`) : code d'après
 *   l'état de la ligne dont le changement d'état est le plus récent (choix réversible de K, R-42) ;
 * - le balayage vise les couples désignés par une déclaration non active et les couples du magasin que l'appelant
 *   lui soumet (`stored`, lot L5-3b : orphelins de toute déclaration — jamais retirés avant un délai de grâce tenu
 *   par l'appelant).
 * Noms de tables et de colonnes : identifiants SQL simples (contrôlés ici avant toute requête).
 */
import type { Db } from '../db/sqlite';
import type { BackendModule, ManagedFilesDeclaration, SharedContentDeclaration } from '../modules/types';
import { SHARED_CONTENT_STATES, type SharedContentState } from '../../core/contracts/capture';
import { CONTENT_GONE_CODES } from '../../core/sync';

/** Clé d'un contenu du magasin : (empreinte, projet) ; `projectId` `null` : contenu d'**espace** (DOC-2), clé = empreinte seule. */
export type ContentKey = { sha256: string; projectId: string | null };
export type GoneCode = (typeof CONTENT_GONE_CODES)[keyof typeof CONTENT_GONE_CODES];

const SQL_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** Identifiant SQL simple entre guillemets ; tout autre nom est refusé (déclaration invalide, jamais interpolée). */
function q(name: string): string {
  if (!SQL_NAME.test(name)) throw new Error(`Nom SQL de déclaration refusé : « ${name} ».`);
  return `"${name}"`;
}

export function sharedDeclarations(modules: readonly BackendModule[]): SharedContentDeclaration[] {
  return modules.flatMap((m) => (m.replication?.sharedContent ? [m.replication.sharedContent] : []));
}

export function managedDeclarations(modules: readonly BackendModule[]): ManagedFilesDeclaration[] {
  return modules.flatMap((m) => m.replication?.managedFiles ?? []);
}

/** Vrai si une ligne `active` d'un partage ou une ligne d'un fichier géré désigne le couple (§9.1 point 3). */
export function contentReferenced(db: Db, modules: readonly BackendModule[], key: ContentKey): boolean {
  if (key.projectId === null) {
    // Contenu d'espace : désigné par une ligne d'une table déclarée sans colonne de projet (table absente : sautée).
    for (const f of managedDeclarations(modules)) {
      if (f.projectColumn || !db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, f.table)) continue;
      if (db.get(`SELECT 1 AS x FROM ${q(f.table)} WHERE ${q(f.sha256Column)} = ? LIMIT 1`, key.sha256)) return true;
    }
    return false;
  }
  for (const d of sharedDeclarations(modules)) {
    if (db.get(`SELECT 1 AS x FROM ${q(d.sharesTable)} WHERE sha256 = ? AND project_id = ? AND state = 'active' LIMIT 1`, key.sha256, key.projectId)) return true;
  }
  for (const f of managedDeclarations(modules)) {
    const sql = f.projectColumn
      ? `SELECT 1 AS x FROM ${q(f.table)} WHERE ${q(f.sha256Column)} = ? AND ${q(f.projectColumn)} = ? LIMIT 1`
      : `SELECT 1 AS x FROM ${q(f.table)} WHERE ${q(f.sha256Column)} = ? LIMIT 1`;
    if (f.projectColumn ? db.get(sql, key.sha256, key.projectId) : db.get(sql, key.sha256)) return true;
  }
  return false;
}

/**
 * Code du retrait (`410`) d'après les lignes de partage (§9.1 point 6) : `null` si le couple est encore référencé ou si
 * aucune ligne de partage ne le désigne (contenu non déclaré, ou fichier géré seul).
 */
export function goneCode(db: Db, modules: readonly BackendModule[], key: ContentKey): GoneCode | null {
  // Un contenu d'espace n'a pas de ligne de partage : jamais « retiré » d'après un état de partage.
  if (key.projectId === null || contentReferenced(db, modules, key)) return null;
  let latest: { state: string; at: string } | null = null;
  for (const d of sharedDeclarations(modules)) {
    const r = db.get<{ state: string; state_at: string | null }>(
      `SELECT state, state_at FROM ${q(d.sharesTable)} WHERE sha256 = ? AND project_id = ? AND state <> 'active' ORDER BY state_at DESC LIMIT 1`,
      key.sha256,
      key.projectId,
    );
    if (r && (!latest || (r.state_at ?? '') > latest.at)) latest = { state: r.state, at: r.state_at ?? '' };
  }
  if (!latest) return null;
  // État inconnu (ajout futur) : lu comme une purge, le plus prudent (le contenu n'est plus servi).
  return (SHARED_CONTENT_STATES as readonly string[]).includes(latest.state) && latest.state !== 'active'
    ? CONTENT_GONE_CODES[latest.state as Exclude<SharedContentState, 'active'>]
    : CONTENT_GONE_CODES.purged;
}

/**
 * Lignes de fichiers gérés qui désignent cette empreinte (L4.7) : identifiant de la ligne et projet déclaré —
 * lus par la décision de lecture du point (un invité actif de la réunion lit la pièce jointe). Une table absente
 * (migrations non jouées) est sautée, jamais fautive.
 */
export function managedRowsOf(db: Db, modules: readonly BackendModule[], sha256: string): { table: string; id: string; projectId: string | null }[] {
  const out: { table: string; id: string; projectId: string | null }[] = [];
  for (const f of managedDeclarations(modules)) {
    if (!db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, f.table)) continue;
    const sql = f.projectColumn
      ? `SELECT id, ${q(f.projectColumn)} AS project_id FROM ${q(f.table)} WHERE ${q(f.sha256Column)} = ?`
      : `SELECT id, NULL AS project_id FROM ${q(f.table)} WHERE ${q(f.sha256Column)} = ?`;
    for (const r of db.all<{ id: string; project_id: string | null }>(sql, sha256)) out.push({ table: f.table, id: r.id, projectId: r.project_id });
  }
  return out;
}

/** Projets dont une ligne de partage (tout état) désigne cette empreinte. */
export function sharedProjectsOf(db: Db, modules: readonly BackendModule[], sha256: string): string[] {
  const out = new Set<string>();
  for (const d of sharedDeclarations(modules)) {
    for (const r of db.all<{ project_id: string }>(`SELECT DISTINCT project_id FROM ${q(d.sharesTable)} WHERE sha256 = ?`, sha256)) out.add(r.project_id);
  }
  return [...out];
}

/** Couple visé par une méthode `stop` ou `purge` déclarée (paramètre `shareId`), ou `null` pour toute autre méthode. */
export function shareKeyOfStopOrPurge(db: Db, modules: readonly BackendModule[], method: string, params: unknown): ContentKey | null {
  const shareId = params && typeof params === 'object' ? (params as { shareId?: unknown }).shareId : undefined;
  if (typeof shareId !== 'string') return null;
  for (const d of sharedDeclarations(modules)) {
    if (!d.methods.stop.includes(method) && !d.methods.purge.includes(method)) continue;
    const r = db.get<{ sha256: string; project_id: string }>(`SELECT sha256, project_id FROM ${q(d.sharesTable)} WHERE id = ?`, shareId);
    if (r) return { sha256: r.sha256, projectId: r.project_id };
  }
  return null;
}

/** Clé textuelle d'un couple (marques d'orphelins du balayage, doublons) ; un contenu d'espace porte un marqueur que nul identifiant de projet ne peut égaler. */
export function markKey(key: ContentKey): string {
  return `${key.sha256}\u0000${key.projectId ?? '\u0000espace'}`;
}

/**
 * Couples que plus rien ne référence (`contentReferenced` — partage `active` ou fichier géré présent) : candidats
 * au retrait du magasin du point. Domaine des désignés : lignes non actives des `sharesTable` (règle existante),
 * lignes des `managedFiles` (lot L5-3b — une ligne présente référence toujours son propre couple, jamais
 * candidate ; son relevé couvre les formes où la référence ne se forme pas, colonne projet absente ou NULL) ; et
 * `stored` — couples du magasin soumis par l'appelant (orphelins de toute déclaration, M114-1 : un contenu déposé
 * dont la ligne gérée a disparu, ou dont l'opération déclarante a été refusée, devient candidat selon la même
 * règle — une table `managedFiles` absente est sautée, jamais fautive). Un contenu d'espace (`projectId` `null`) ne
 * devient candidat que par `stored` : une ligne gérée d'espace référence son propre contenu.
 */
export function sweepCandidates(db: Db, modules: readonly BackendModule[], stored: readonly ContentKey[] = []): ContentKey[] {
  const out: ContentKey[] = [];
  const seen = new Set<string>();
  const push = (sha256: string, projectId: string | null) => {
    const k = markKey({ sha256, projectId });
    if (seen.has(k)) return;
    seen.add(k);
    const key = { sha256, projectId };
    if (!contentReferenced(db, modules, key)) out.push(key);
  };
  for (const d of sharedDeclarations(modules)) {
    for (const r of db.all<{ sha256: string; project_id: string }>(`SELECT DISTINCT sha256, project_id FROM ${q(d.sharesTable)} WHERE state <> 'active'`)) {
      push(r.sha256, r.project_id);
    }
  }
  for (const f of managedDeclarations(modules)) {
    if (!f.projectColumn || !db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, f.table)) continue;
    for (const r of db.all<{ sha256: string; project_id: string }>(`SELECT DISTINCT ${q(f.sha256Column)} AS sha256, ${q(f.projectColumn)} AS project_id FROM ${q(f.table)} WHERE ${q(f.projectColumn)} IS NOT NULL`)) {
      push(r.sha256, r.project_id);
    }
  }
  for (const key of stored) push(key.sha256, key.projectId);
  return out;
}

/**
 * Couples désignés par les paramètres d'une méthode `publish` déclarée (revue MC38-K37-1, choix R-42) : `projectId` et
 * chaque valeur de premier niveau qui a la forme d'une empreinte. Vide pour toute autre méthode.
 */
export function publishKeys(modules: readonly BackendModule[], method: string, params: unknown): ContentKey[] {
  if (!sharedDeclarations(modules).some((d) => d.methods.publish.includes(method))) return [];
  if (!params || typeof params !== 'object') return [];
  const p = params as Record<string, unknown>;
  if (typeof p.projectId !== 'string') return [];
  return Object.values(p)
    .filter((v): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v))
    .map((sha256) => ({ sha256, projectId: p.projectId as string }));
}

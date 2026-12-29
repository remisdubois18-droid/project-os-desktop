/**
 * Dernière lecture réussie, dernière erreur et avis de changement d'une connexion (D-1020, D-1023), dans `connector_checks`, table
 * propre au poste. Une écriture ici ne fait jamais échouer la lecture qu'elle raconte.
 */
import type { ConnectionFamily } from '../../../../core/contracts/api/connectors-sante';
import { failureCause } from '../../../../core/connectors/failure-cause';
import { newMarks } from '../../../../core/connectors/health';
import { PosError, errorMessages } from '../../../../core/contracts/errors';
import { isVaultLockedError, vaultLockedError } from '../../../app/secrets';
import { parseJson } from '../../../util/json';
import type { WorkspaceSession } from '../../../workspace/session';

/** `seen` après une écriture de Project OS : le prochain relevé est un départ, même si un état appliqué existe. */
const RESTART = '"repartir"';
export const CHECK_ENTITY = 'connector_check';
const MESSAGE_MAX = 600;
/** Une lecture de fichier distant rend cette erreur en texte (`service-base.ts`, `snapshot`). */
const VAULT_LOCKED = vaultLockedError().message;

export interface CheckRow {
  family: ConnectionFamily;
  target_id: string;
  project_id: string | null;
  last_ok_at: string | null;
  last_error_at: string | null;
  last_error: string | null;
  /** Fin du mot de passe ou du jeton, saisie par la personne. */
  ends_on: string | null;
  watch: number;
  looked_at: string | null;
  /** Marques vues (JSON) ; `NULL` : aucun relevé de départ. */
  seen: string | null;
  /** Marques annoncées (JSON) ; `NULL` : aucun avis. */
  fresh: string | null;
  changed_at: string | null;
  changed_count: number | null;
}

export const checkRow = (s: WorkspaceSession, family: ConnectionFamily, id: string): CheckRow | undefined =>
  s.db.get<CheckRow>('SELECT * FROM connector_checks WHERE family = ? AND target_id = ?', family, id);

export const checkRows = (s: WorkspaceSession): CheckRow[] => s.db.all<CheckRow>('SELECT * FROM connector_checks');

/** Table où se lit le projet d'une connexion ; les autres familles sont communes à tous les projets. */
const TABLES: Readonly<Partial<Record<ConnectionFamily, string>>> = { connection: 'connector_connections', agenda: 'connector_agenda_connections', mail: 'connector_mail_accounts', channel: 'connector_channels' };

/** Ligne de la connexion, créée au besoin avec son projet : l'effacement du projet l'emporte. */
function ensure(s: WorkspaceSession, family: ConnectionFamily, id: string): CheckRow {
  const table = TABLES[family];
  const projectId = table ? (s.db.get<{ project_id: string }>(`SELECT project_id FROM ${table} WHERE id = ?`, id)?.project_id ?? null) : null;
  s.db.run('INSERT OR IGNORE INTO connector_checks (family, target_id, project_id) VALUES (?, ?, ?)', family, id, projectId);
  return checkRow(s, family, id)!;
}

function write(s: WorkspaceSession, family: ConnectionFamily, id: string, change: (before: CheckRow) => { tell: boolean }): void {
  if (s.isClosed) return;
  try {
    s.tx(() => {
      const { tell } = change(ensure(s, family, id));
      // Un avis seulement quand l'état change : un écran qui relit à chaque avis ne tourne pas en rond.
      if (tell) s.notify({ entityKind: CHECK_ENTITY, entityId: id, projectId: null, action: 'connector_check.changed' });
    });
  } catch (e) {
    if (!s.isClosed) console.error('[connectors] état d’une connexion', e instanceof Error ? e.message : e);
  }
}

const failing = (r: CheckRow) => !!r.last_error_at && (!r.last_ok_at || r.last_error_at > r.last_ok_at);

export function noteOk(s: WorkspaceSession, family: ConnectionFamily, id: string): void {
  write(s, family, id, (before) => {
    s.db.run('UPDATE connector_checks SET last_ok_at = ? WHERE family = ? AND target_id = ?', s.now(), family, id);
    return { tell: !before.last_ok_at || failing(before) };
  });
}

/** `message` : déjà sans secret. Un coffre verrouillé n'est pas une panne de la connexion. */
export function noteFailure(s: WorkspaceSession, family: ConnectionFamily, id: string, message: string): void {
  if (message.includes(VAULT_LOCKED)) return;
  write(s, family, id, (before) => {
    s.db.run('UPDATE connector_checks SET last_error_at = ?, last_error = ? WHERE family = ? AND target_id = ?', s.now(), message.slice(0, MESSAGE_MAX), family, id);
    return { tell: !failing(before) || before.last_error !== message.slice(0, MESSAGE_MAX) };
  });
}

/**
 * Erreur levée par un geste : gardée si elle parle de la connexion (réseau, accès refusé), pas d'une saisie, d'un élément
 * introuvable ou d'un coffre verrouillé.
 */
export function noteThrown(s: WorkspaceSession, family: ConnectionFamily, id: string, e: unknown): void {
  if (isVaultLockedError(e)) return;
  const message = errorMessages(e).join(' ');
  const { kind } = failureCause(message, null);
  if (kind === 'connection' || kind === 'rights' || (kind !== 'concurrent' && PosError.is(e) && e.code === 'CONFLICT')) noteFailure(s, family, id, message);
}

export function setEnd(s: WorkspaceSession, family: ConnectionFamily, id: string, endsOn: string | null): void {
  s.tx(() => {
    ensure(s, family, id);
    s.db.run('UPDATE connector_checks SET ends_on = ? WHERE family = ? AND target_id = ?', endsOn, family, id);
    s.notify({ entityKind: CHECK_ENTITY, entityId: id, projectId: null, action: 'connector_check.changed' });
  });
}

/* ------------------------------------------------------------------------------------ Surveillance */

export function setWatch(s: WorkspaceSession, family: ConnectionFamily, id: string, watch: boolean): void {
  s.tx(() => {
    ensure(s, family, id);
    // Arrêtée : l'avis en cours part. Reprise : le prochain relevé sert de départ.
    s.db.run(`UPDATE connector_checks SET watch = ?, looked_at = NULL${watch ? '' : ', seen = NULL, fresh = NULL, changed_at = NULL, changed_count = NULL'} WHERE family = ? AND target_id = ?`, watch ? 1 : 0, family, id);
    s.notify({ entityKind: CHECK_ENTITY, entityId: id, projectId: null, action: 'connector_check.changed' });
  });
}

/**
 * Relevé fait sans la personne. `counted` : chaque marque est un événement ; sinon, une seule marque pour le tout.
 * `start` : `earlier` quand un état appliqué plus ancien sert déjà de départ, la première différence est alors annoncée.
 */
export function noteLook(s: WorkspaceSession, family: ConnectionFamily, id: string, marks: readonly string[], counted: boolean, start: 'now' | 'earlier' = 'now'): void {
  write(s, family, id, (before) => {
    const kept = parseJson<unknown>(before.seen ?? 'null', null);
    const next = newMarks(marks, Array.isArray(kept) ? (kept as string[]) : kept === null && start === 'earlier' ? [] : null);
    const fresh = next.fresh.length ? JSON.stringify(next.fresh) : null;
    const same = fresh === before.fresh;
    s.db.run(
      'UPDATE connector_checks SET looked_at = ?, seen = ?, fresh = ?, changed_at = ?, changed_count = ? WHERE family = ? AND target_id = ?',
      s.now(), JSON.stringify(next.seen), fresh, fresh === null ? null : same ? before.changed_at : s.now(), fresh === null || !counted ? null : next.fresh.length, family, id,
    );
    return { tell: !same };
  });
}

export const noteLookedAt = (s: WorkspaceSession, family: ConnectionFamily, id: string): void =>
  write(s, family, id, () => {
    s.db.run('UPDATE connector_checks SET looked_at = ? WHERE family = ? AND target_id = ?', s.now(), family, id);
    return { tell: false };
  });

/** La personne vient de voir cet état (comparaison ouverte) : plus rien à annoncer. Sans effet sur une connexion non surveillée. */
export function noteSeen(s: WorkspaceSession, family: ConnectionFamily, id: string, marks: readonly string[]): void {
  if (!checkRow(s, family, id)?.watch) return;
  write(s, family, id, (before) => {
    s.db.run('UPDATE connector_checks SET seen = ?, fresh = NULL, changed_at = NULL, changed_count = NULL WHERE family = ? AND target_id = ?', JSON.stringify(marks), family, id);
    return { tell: before.fresh !== null };
  });
}

/** « J'ai vu », sans relire l'outil. Rend vrai s'il y avait un avis. */
export function dismissChange(s: WorkspaceSession, family: ConnectionFamily, id: string): boolean {
  const r = checkRow(s, family, id);
  if (!r || r.fresh === null) return false;
  noteSeen(s, family, id, [...parseJson<string[]>(r.seen ?? '[]', []), ...parseJson<string[]>(r.fresh, [])]);
  return true;
}

/** Project OS vient d'écrire dans l'outil : le prochain relevé sert de départ, ce changement est le sien. */
export function restartWatch(s: WorkspaceSession, family: ConnectionFamily, id: string): void {
  if (!checkRow(s, family, id)?.watch) return;
  write(s, family, id, () => {
    s.db.run('UPDATE connector_checks SET seen = ?, fresh = NULL, changed_at = NULL, changed_count = NULL WHERE family = ? AND target_id = ?', RESTART, family, id);
    return { tell: true };
  });
}

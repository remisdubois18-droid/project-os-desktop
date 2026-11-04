/**
 * Garde de service d'un projet donné (F3B, UC-42 partiel ; D-87 (2), D-91). Avant chaque écriture dans un projet que ce poste
 * a donné (prêt ou don définitif), le noyau appelle `lentWriteGate` (via `Projects.assertLentConfirmed`) : sans l'accord de la
 * personne, l'écriture est **refusée en entier** (`FORBIDDEN`, `details.reason = 'lent_confirmation_required'`, rien d'écrit).
 *
 * L'accord vaut **2 minutes pour ce projet** (D-91, précision du 2026-11-01 : pour la personne une « modification » est un
 * geste, pas une écriture). Le refus rend un jeton (en mémoire) qui porte la méthode et l'empreinte des paramètres ;
 * `projectfile.confirmLentWrite { projectId, token }` ne vaut que pour un refus réel de ce projet, puis ouvre une fenêtre de
 * 2 minutes pour **ce projet seulement** : les écritures des gestes de la personne qui suivent passent sans nouvelle fenêtre.
 * La fenêtre s'éteint à l'expiration (horloge du poste, injectée dans les essais), au rendu ou à la reprise du prêt (la ligne
 * de relais n'est plus la même), si l'état du projet change (clôture, archivage, suppression), si le compte du poste change,
 * et avec la session (fermeture de l'application ou de l'espace : rien n'est conservé). Une écriture de fond ou d'un appelant
 * automatique n'ouvre jamais de fenêtre et reste refusée même pendant l'accord. Il est **tracé** : si la trace ne peut pas
 * s'écrire, aucun accord n'est donné (échec fermé).
 *
 * Limite écrite : ce n'est pas une frontière de sécurité contre un code qui tient déjà l'interface ou le fichier de l'espace ;
 * c'est une protection contre la modification par mégarde et par un appelant automatique.
 */
import { PosError } from '../../../core/contracts/errors';
import { canonicalJson } from '../../../core/domain/canonical';
import { newId } from '../../../core/domain/ids';
import { LENT_WINDOW_MINUTES, handedBackVerdict, lentVerdict, type LentVerdict } from '../../../core/domain/relay-guard';
import { handedBackRefusalText, lentFallbackText } from '../../../core/domain/relay-text';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import type { HandedBackInfo } from '../types';
import { RELAY_TABLE, todayOf, type RelayRow } from './relay';
import { isTeamSpace, refusal } from './service';

/** Durée de l'accord donné par la confirmation, pour un projet (horloge du poste, injectée dans les essais). */
export const LENT_WINDOW_MS = LENT_WINDOW_MINUTES * 60_000;
/** Durée d'un refus en attente de réponse (la personne a ce temps pour répondre à la fenêtre). */
export const LENT_CONFIRM_TTL_MS = 60_000;
/** Refus en attente gardés par projet (les plus récents). */
const MAX_PENDING_PER_PROJECT = 20;
export const LENT_CONFIRMATION_REQUIRED = 'lent_confirmation_required';
/** Raison du refus d'une écriture sur une copie rendue (F3D) : volontairement **hors** de `PROJECT_FILE_REASONS`, pour que l'écran montre la phrase du service (à qui, quand). */
export const HANDED_BACK_READ_ONLY = 'handed_back_read_only';

const CONFIRMED_SUMMARY_LEND = 'Modification confirmée sur un projet prêté';
const CONFIRMED_SUMMARY_GIVEN = 'Modification confirmée sur un projet donné';

interface Pending {
  projectId: string;
  method: string;
  paramsHash: string;
  at: number;
}
/** Accord de 2 minutes pour un projet : lié à la ligne de relais, au compte et à l'état du projet au moment de la confirmation. */
interface Window {
  relayId: string;
  actorId: string | null;
  projectState: string;
  expiresAt: number;
}
interface GuardState {
  tableKnown: boolean | null;
  refusals: Map<string, Pending>;
  windows: Map<string, Window>;
}

const states = new WeakMap<WorkspaceSession, GuardState>();

function stateOf(session: WorkspaceSession): GuardState {
  let s = states.get(session);
  if (!s) {
    s = { tableKnown: null, refusals: new Map(), windows: new Map() };
    states.set(session, s);
  }
  return s;
}

const nowMs = (session: WorkspaceSession): number => Date.parse(session.now());

function paramsHashOf(params: unknown): string {
  try {
    return sha256(canonicalJson(params ?? null));
  } catch {
    return sha256('?');
  }
}

/** Aucune requête superflue : la table du relais n'existe peut-être pas (très ancien espace) ; on ne plante jamais. */
function hasRelayTable(session: WorkspaceSession, st: GuardState): boolean {
  if (st.tableKnown === null) st.tableKnown = !!session.db.get(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, RELAY_TABLE);
  return st.tableKnown;
}

function openGaveRelay(session: WorkspaceSession, st: GuardState, projectId: string): RelayRow | null {
  if (!hasRelayTable(session, st)) return null;
  try {
    return session.db.get<RelayRow>(`SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? AND state = 'open' AND role = 'gave'`, projectId) ?? null;
  } catch {
    // Table disparue après l'ouverture : le garde ne plante jamais et ne devine rien (aucune ligne, aucun garde).
    st.tableKnown = false;
    return null;
  }
}

/** Ligne la plus récente d'un projet sur ce poste : ouverte d'abord, puis `opened_at DESC, rowid DESC` (comme `relay.ts`). */
const LATEST_SQL = `SELECT * FROM ${RELAY_TABLE} WHERE project_id = ? ORDER BY (state = 'open') DESC, opened_at DESC, rowid DESC LIMIT 1`;

function toHandedBack(row: RelayRow): HandedBackInfo | null {
  const v = handedBackVerdict({ role: row.role, kind: row.kind, state: row.state, closedReason: row.closed_reason, counterpartName: row.counterpart_name, closedAt: row.closed_at, fileWritten: row.file_name !== null });
  return v.kind === 'readOnly' ? { to: row.counterpart_name === null ? null : v.counterpartName, at: v.handedBackAt, fileWritten: v.fileWritten } : null;
}

/**
 * Copies rendues de ce poste (F3D, C4) : fonction fournie au noyau (`BackendModule.handedBackOf`) et à la session. Avec
 * `projectId`, au plus une entrée ; sans, **une seule requête** pour tous les projets. Vide en espace d'équipe (C6) ou sans table.
 */
export function handedBackOf(session: WorkspaceSession, projectId?: string): Map<string, HandedBackInfo> {
  const out = new Map<string, HandedBackInfo>();
  const st = stateOf(session);
  if (!hasRelayTable(session, st) || isTeamSpace(session)) return out;
  try {
    const rows =
      projectId === undefined
        ? session.db.all<RelayRow>(
            `SELECT r.* FROM ${RELAY_TABLE} r WHERE r.state = 'closed' AND r.role = 'holds' AND r.kind = 'lend' AND r.closed_reason = 'handed_back'
             AND r.rowid = (SELECT r2.rowid FROM ${RELAY_TABLE} r2 WHERE r2.project_id = r.project_id ORDER BY (r2.state = 'open') DESC, r2.opened_at DESC, r2.rowid DESC LIMIT 1)`,
          )
        : [session.db.get<RelayRow>(LATEST_SQL, projectId)].filter((r): r is RelayRow => !!r);
    for (const r of rows) {
      const info = toHandedBack(r);
      if (info) out.set(r.project_id, info);
    }
  } catch {
    st.tableKnown = false;
  }
  return out;
}

function verdictOf(session: WorkspaceSession, row: RelayRow): LentVerdict {
  return lentVerdict(
    { role: row.role, kind: row.kind, state: row.state, counterpartName: row.counterpart_name, until: row.until_date, openedAt: row.opened_at },
    todayOf(session),
  );
}

/** État du projet au moment de la confirmation : un changement (clôture, archivage, suppression, restauration) éteint l'accord. */
function projectStateOf(session: WorkspaceSession, projectId: string): string {
  const p = session.db.get<{ status: string; deleted_at: string | null }>('SELECT status, deleted_at FROM projects WHERE id = ?', projectId);
  return p ? `${p.status}/${p.deleted_at ? 'supprimé' : 'présent'}` : 'absent';
}

/** Compte du poste : l'accord ne passe pas à un autre compte. */
const actorIdOf = (session: WorkspaceSession): string | null => session.actor?.id ?? null;

/** Éteint ce qui a expiré (refus en attente et accords de 2 minutes). */
function purge(session: WorkspaceSession, st: GuardState): void {
  const now = nowMs(session);
  for (const [token, r] of st.refusals) if (now - r.at > LENT_CONFIRM_TTL_MS) st.refusals.delete(token);
  for (const [projectId, w] of st.windows) if (now >= w.expiresAt) st.windows.delete(projectId);
}

/**
 * Fonction de rappel donnée au noyau (`BackendModule.lentWriteGate`). Ne fait rien pour un projet non donné depuis ce poste, pour
 * celui qui tient le projet, pour une ligne fermée, en espace d'équipe, ni pour une opération rejouée.
 */
export function lentWriteGate(session: WorkspaceSession, projectId: string): void {
  const st = stateOf(session);
  const row = openGaveRelay(session, st, projectId);
  if (!row) {
    handedBackGate(session, projectId);
    return;
  }
  if (isTeamSpace(session)) return;
  const verdict = verdictOf(session, row);
  if (verdict.kind !== 'ask') return;
  const call = session.lentCallInfo();
  const op = call.handle;
  if (call.replayed) return;
  purge(session, st);
  const automatic = !op || call.service;
  const win = st.windows.get(projectId);
  if (win) {
    // L'accord ne vaut que pour la ligne de relais, le compte et l'état du projet de la confirmation ; sinon il est éteint.
    if (win.relayId !== row.id || win.actorId !== actorIdOf(session) || win.projectState !== projectStateOf(session, projectId)) st.windows.delete(projectId);
    else if (!automatic) return;
  }
  // Refus : jamais de jeton pour une écriture de fond ou un appelant automatique (ils n'ouvrent aucune fenêtre).
  let token: string | null = null;
  if (!automatic) {
    // Plusieurs refus peuvent attendre pour un projet (gestes enchaînés pendant qu'une fenêtre est ouverte) : on garde les plus récents.
    const mine = [...st.refusals].filter(([, r]) => r.projectId === projectId);
    for (const [t] of mine.slice(0, Math.max(0, mine.length - (MAX_PENDING_PER_PROJECT - 1)))) st.refusals.delete(t);
    token = newId();
    st.refusals.set(token, { projectId, method: call.method, paramsHash: paramsHashOf(call.params), at: nowMs(session) });
  }
  throw new PosError('FORBIDDEN', lentFallbackText(verdict), {
    reason: LENT_CONFIRMATION_REQUIRED,
    projectId,
    token,
    relayKind: verdict.relayKind,
    counterpartName: verdict.counterpartName,
    since: verdict.since,
    until: verdict.until,
    overdueDays: verdict.overdueDays,
  });
}

/**
 * Copie rendue (F3D, C3) : refus **en entier** pour tout appelant, sans jeton ni fenêtre, sans ligne au Journal (C2). Rien au rejeu
 * ni en espace d'équipe (comme F3B).
 */
function handedBackGate(session: WorkspaceSession, projectId: string): void {
  if (isTeamSpace(session) || session.lentCallInfo().replayed) return;
  const info = handedBackOf(session, projectId).get(projectId);
  if (!info) return;
  const name = info.to ?? 'une autre personne';
  throw new PosError('FORBIDDEN', handedBackRefusalText({ counterpartName: name, handedBackAt: info.at }), { reason: HANDED_BACK_READ_ONLY, projectId, counterpartName: name, handedBackAt: info.at });
}

export interface LentConfirmed {
  projectId: string;
  /** Secondes pendant lesquelles l'accord reste valable pour ce projet. */
  validForSeconds: number;
}

const STALE = 'Cette confirmation n’est plus valable : refaites la modification.';

/**
 * `projectfile.confirmLentWrite` : pose l'accord de la personne pour le rejeu de l'appel refusé. Refusée hors d'un appel de
 * premier niveau (une extension, un connecteur ou un import ne peuvent pas s'accorder l'autorisation), en espace d'équipe, et
 * pour tout jeton inconnu, éteint ou d'un autre projet : refus **en entier**, rien d'écrit.
 */
export function confirmLentWrite(session: WorkspaceSession, input: { projectId: string; token: string }): LentConfirmed {
  const st = stateOf(session);
  const call = session.lentCallInfo();
  if (!call.handle || call.depth !== 0 || call.service || call.replayed) {
    throw new PosError('FORBIDDEN', 'Seule la personne devant l’application peut confirmer une modification.');
  }
  if (isTeamSpace(session)) throw refusal('UNSUPPORTED', 'team_space', PROJECT_FILE_PHRASES.team_space);
  purge(session, st);
  const pending = st.refusals.get(input.token);
  if (!pending || pending.projectId !== input.projectId) throw new PosError('VALIDATION', STALE);
  const row = openGaveRelay(session, st, input.projectId);
  if (!row) throw new PosError('VALIDATION', STALE);
  // Un projet supprimé peut avoir un refus en attente : sa restauration est une écriture gardée. Le jeton, lui, prouve le refus.
  if (!session.db.get('SELECT 1 AS x FROM projects WHERE id = ?', input.projectId)) throw new PosError('VALIDATION', STALE);
  const verdict = verdictOf(session, row);
  if (verdict.kind !== 'ask') throw new PosError('VALIDATION', STALE);
  // Déjà d'accord pour ce projet (gestes enchaînés pendant que la fenêtre était ouverte) : une seule trace par accord.
  const open = st.windows.get(input.projectId);
  if (open && open.relayId === row.id && open.actorId === actorIdOf(session) && open.projectState === projectStateOf(session, input.projectId)) {
    st.refusals.delete(input.token);
    return { projectId: input.projectId, validForSeconds: Math.max(1, Math.ceil((open.expiresAt - nowMs(session)) / 1000)) };
  }
  // La trace d'abord : si elle ne s'écrit pas, aucun accord n'est donné (échec fermé).
  session.tx(() =>
    session.record({
      projectId: input.projectId,
      entityKind: 'project_relay_out',
      entityId: row.id,
      action: 'relay_write_confirmed',
      data: { summary: verdict.relayKind === 'transfer' ? CONFIRMED_SUMMARY_GIVEN : CONFIRMED_SUMMARY_LEND },
      changes: [{ field: 'counterpart', before: null, after: verdict.counterpartName }],
    }),
  );
  st.refusals.delete(input.token);
  st.windows.set(input.projectId, {
    relayId: row.id,
    actorId: actorIdOf(session),
    projectState: projectStateOf(session, input.projectId),
    expiresAt: nowMs(session) + LENT_WINDOW_MS,
  });
  return { projectId: input.projectId, validForSeconds: LENT_WINDOW_MS / 1000 };
}

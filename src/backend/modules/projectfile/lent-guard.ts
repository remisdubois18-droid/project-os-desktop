/**
 * Garde de service d'un projet donné (F3B, UC-42 partiel ; D-87 (2), D-91). Avant chaque écriture dans un projet que ce poste
 * a donné (prêt ou don définitif), le noyau appelle `lentWriteGate` (via `Projects.assertLentConfirmed`) : sans l'accord de la
 * personne, l'écriture est **refusée en entier** (`FORBIDDEN`, `details.reason = 'lent_confirmation_required'`, rien d'écrit).
 *
 * L'accord est **à usage unique, lié à l'appel refusé** : le refus rend un jeton (en mémoire) qui porte la méthode et
 * l'empreinte des paramètres validés ; `projectfile.confirmLentWrite { projectId, token }` pose un accord valable pour **ce
 * rejeu seulement** (même méthode, mêmes paramètres), consommé par l'appel de premier niveau qui le rencontre — les autres
 * écritures du même appel passent (un appel est un geste). L'accord vit **en mémoire de la session** (jamais en base, jamais
 * dans un fichier) et s'éteint après 60 secondes (horloge du poste) ou avec la session. Il est **tracé** : si la trace ne peut
 * pas s'écrire, aucun accord n'est donné (échec fermé).
 *
 * Limite écrite : ce n'est pas une frontière de sécurité contre un code qui tient déjà l'interface ou le fichier de l'espace ;
 * c'est une protection contre la modification par mégarde et par un appelant automatique.
 */
import { PosError } from '../../../core/contracts/errors';
import { canonicalJson } from '../../../core/domain/canonical';
import { newId } from '../../../core/domain/ids';
import { lentVerdict, type LentVerdict } from '../../../core/domain/relay-guard';
import { lentFallbackText } from '../../../core/domain/relay-text';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';
import { sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { RELAY_TABLE, todayOf, type RelayRow } from './relay';
import { isTeamSpace, refusal } from './service';

/** Durée d'un accord non consommé (horloge du poste, injectée dans les essais). */
export const LENT_CONFIRM_TTL_MS = 60_000;
/** Refus en attente gardés par projet (les plus récents). */
const MAX_PENDING_PER_PROJECT = 20;
export const LENT_CONFIRMATION_REQUIRED = 'lent_confirmation_required';

const CONFIRMED_SUMMARY_LEND = 'Modification confirmée sur un projet prêté';
const CONFIRMED_SUMMARY_GIVEN = 'Modification confirmée sur un projet donné';

interface Pending {
  projectId: string;
  method: string;
  paramsHash: string;
  at: number;
}
interface Grant extends Pending {
  expiresAt: number;
}
interface GuardState {
  tableKnown: boolean | null;
  refusals: Map<string, Pending>;
  grants: Map<string, Grant>;
  consumed: WeakMap<object, Set<string>>;
}

const states = new WeakMap<WorkspaceSession, GuardState>();

function stateOf(session: WorkspaceSession): GuardState {
  let s = states.get(session);
  if (!s) {
    s = { tableKnown: null, refusals: new Map(), grants: new Map(), consumed: new WeakMap() };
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

function verdictOf(session: WorkspaceSession, row: RelayRow): LentVerdict {
  return lentVerdict(
    { role: row.role, kind: row.kind, state: row.state, counterpartName: row.counterpart_name, until: row.until_date, openedAt: row.opened_at },
    todayOf(session),
  );
}

/** Éteint ce qui a expiré (refus en attente et accords non consommés). */
function purge(session: WorkspaceSession, st: GuardState): void {
  const now = nowMs(session);
  for (const [token, r] of st.refusals) if (now - r.at > LENT_CONFIRM_TTL_MS) st.refusals.delete(token);
  for (const [token, g] of st.grants) if (now > g.expiresAt) st.grants.delete(token);
}

/**
 * Fonction de rappel donnée au noyau (`BackendModule.lentWriteGate`). Ne fait rien pour un projet non donné depuis ce poste, pour
 * celui qui tient le projet, pour une ligne fermée, en espace d'équipe, ni pour une opération rejouée.
 */
export function lentWriteGate(session: WorkspaceSession, projectId: string): void {
  const st = stateOf(session);
  const row = openGaveRelay(session, st, projectId);
  if (!row) return;
  if (isTeamSpace(session)) return;
  const verdict = verdictOf(session, row);
  if (verdict.kind !== 'ask') return;
  const call = session.lentCallInfo();
  const op = call.handle;
  if (call.replayed) return;
  purge(session, st);
  if (op && st.consumed.get(op)?.has(projectId)) return;
  const automatic = !op || call.service;
  if (!automatic) {
    const hash = paramsHashOf(call.params);
    for (const [token, g] of st.grants) {
      if (g.projectId === projectId && g.method === call.method && g.paramsHash === hash) {
        st.grants.delete(token);
        const set = st.consumed.get(op) ?? new Set<string>();
        set.add(projectId);
        st.consumed.set(op, set);
        return;
      }
    }
  }
  // Refus : un seul refus en attente par projet ; jamais de jeton pour une écriture de fond ou un appelant automatique.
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

export interface LentConfirmed {
  projectId: string;
  /** Secondes pendant lesquelles l'accord reste valable s'il n'est pas utilisé. */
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
  st.grants.set(input.token, { ...pending, expiresAt: nowMs(session) + LENT_CONFIRM_TTL_MS });
  return { projectId: input.projectId, validForSeconds: LENT_CONFIRM_TTL_MS / 1000 };
}

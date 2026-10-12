/**
 * Journal d'opérations d'un poste (chantier K, mission 3, point 1 ; contrat de capture P3-1, `COLLABORATION.md` §5.1).
 * Logique pure : état d'une opération capturée à la fin de son appel, révisions de base, libellés présentés.
 */
import type { UncapturedReason } from '../contracts/capture';

/**
 * États d'une opération du journal :
 * - `open` : appel en cours (au moins une transaction validée, fin d'appel non reçue) ; trouvé à l'ouverture d'un
 *   espace (poste arrêté) → `interrupted` (revue P31-6) ;
 * - `pending` : à envoyer au point ; `applied` : acceptée par le point (numéro d'ordre connu) ;
 * - `refused` : refusée par le point (droit retiré, conflit…) : conservée et présentée, jamais perdue ;
 * - `local` : écrite localement, jamais synchronisée (méthode non capturable, plusieurs transactions) ;
 * - `interrupted` : appel interrompu entre deux transactions ou poste arrêté : jamais envoyée ni rejouée en silence.
 */
export type JournalState = 'open' | 'pending' | 'applied' | 'refused' | 'local' | 'interrupted';

/** Raisons propres au journal, en plus des raisons du contrat (`UncapturedReason`). « out-of-scope » : écriture hors
 *  de la portée du compte au réalignement (R-48 §B.1, jamais envoyée) ; « at-return » : opération en attente non
 *  réappliquée au réalignement — gardée à envoyer, effet à appliquer à son retour du point (marque sur `reason`). */
export type JournalReason = UncapturedReason | 'multi-transaction' | 'interrupted' | 'stopped' | 'old-node' | 'too-large' | 'not-registered' | 'in-point-state' | 'out-of-scope' | 'at-return' | null;

export interface CallEndFacts {
  uncaptured: UncapturedReason | null;
  ok: boolean;
  transactions: number;
}

/**
 * État final d'une opération à la fin de son appel (décision sur la fin d'appel seulement, jamais sur la raison d'une
 * transaction isolée ; consigne de la levée LP31-12). `null` : rien à garder (méthode du poste, écriture hors appel).
 */
export function finalState(end: CallEndFacts): { state: JournalState; reason: JournalReason } | null {
  if (end.uncaptured === 'station' || end.uncaptured === 'outside-call') return null;
  if (!end.ok) return { state: 'interrupted', reason: 'interrupted' };
  if (end.uncaptured) return { state: 'local', reason: end.uncaptured };
  // Revue P31-6 : en C3, seules les opérations d'une transaction sont rejouées (rejeu non atomique sinon).
  if (end.transactions !== 1) return { state: 'local', reason: 'multi-transaction' };
  return { state: 'pending', reason: null };
}

/**
 * Révisions de base lues dans les paramètres validés : `{ id, rev }` (modification d'un objet, d'un projet…) et
 * `{ itemId, baseRev }` (proposition de modification ou de transition). Détection des conflits : C4 (ADR-0013).
 */
export function baseRevsOf(params: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (params === null || typeof params !== 'object' || Array.isArray(params)) return out;
  const p = params as Record<string, unknown>;
  if (typeof p.id === 'string' && typeof p.rev === 'number') out[p.id] = p.rev;
  if (typeof p.itemId === 'string' && typeof p.baseRev === 'number') out[p.itemId] = p.baseRev;
  return out;
}

export const JOURNAL_STATE_LABELS: Record<JournalState, string> = {
  open: 'en cours',
  pending: 'à envoyer au point',
  applied: 'synchronisée',
  refused: 'refusée par le point (conservée ici, non synchronisée)',
  local: 'écrite localement, non synchronisée',
  interrupted: 'interrompue (écrite en partie ici, jamais envoyée)',
};

export const JOURNAL_REASON_LABELS: Record<Exclude<JournalReason, null>, string> = {
  station: 'méthode du poste',
  declared: 'méthode déclarée non synchronisée par son module',
  undeclared: 'module sans synchronisation déclarée',
  external: 'effet hors de l’espace (assistant, service distant, extension)',
  secret: 'secret du poste',
  binary: 'données binaires (fichier, audio)',
  'local-path': 'fichier ou dossier de ce poste (synchronisation des fichiers : C5)',
  'outside-call': 'écriture hors d’un appel',
  'multi-transaction': 'opération en plusieurs transactions (non rejouée en C3)',
  interrupted: 'appel interrompu entre deux transactions',
  stopped: 'poste arrêté pendant l’appel',
  'old-node': 'saisie sous un autre nœud (poste réinscrit, ou copie de cet espace dans un autre dossier) : jamais renvoyée en silence',
  'too-large': 'opération trop volumineuse pour un envoi au point',
  // Revue MC30-K-3 : aussi les opérations écrites pendant l'inscription puis gardées à la sortie de l'équipe (`sync.leave`).
  'not-registered': 'poste non inscrit au point (à l’écriture, ou sorti de l’équipe avant l’envoi)',
  'in-point-state': 'déjà dans l’état initial du point (inscription concordante) : rien à renvoyer',
  'out-of-scope': 'hors de votre portée (accès retiré)',
  'at-return': 'non réappliquée au réalignement : son effet s’appliquera à son retour du point',
};

/**
 * Événement d'historique propre au poste (choix du compte, refus tracé, point, sauvegardes, espace) : ignoré pour la
 * concordance d'un espace avec l'état du point (revue M3-K-6).
 */
export function isStationEvent(action: string): boolean {
  return (
    // `security.` (coffre CH-87, ACL NTFS CH-102, PIN CH-96) : événements du journal de sécurité propres au poste —
    // un `security.acl.hardened` posé à l'ouverture porte un identifiant unique par poste ; compté comme contenu,
    // il faisait refuser l'inscription et devenait « dernier événement du point » à tort.
    ['sync.', 'backup.', 'workspace.', 'app.', 'profile.', 'shell.', 'security.'].some((p) => action.startsWith(p)) ||
    // CH-96 (SEC-B-15) : code local des comptes et politique du poste — données du coffre et réglage du poste,
    // jamais répliqués ; leurs événements d'historique restent propres au poste comme le choix du compte.
    ['access.account_selected', 'access.account_left', 'access.denied', 'access.account_code_set', 'access.account_code_cleared', 'access.station_policy_set'].includes(action)
  );
}

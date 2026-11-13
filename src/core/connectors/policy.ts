/**
 * Politique d'écriture d'une connexion (RC-01, RC-04 ; règle 5 de `docs/CONTRACTS.md`, régime « application par
 * politique ») : décide, sur une analyse déjà calculée, si la synchronisation peut s'appliquer **sans confirmation** ;
 * sinon rend les raisons, lisibles. Fonction pure : aucune écriture ici ; l'application passe par le même chemin que
 * l'application confirmée (services du noyau, trace, version précédente du fichier conservée).
 *
 * Opérations sensibles toujours confirmées (minimum de la règle 5 et de `conception/FOURNISSEURS.md` §3.1, valeurs
 * prudentes et réversibles) : suppression ou retrait (objet ou ligne), écrasement d'une valeur modifiée des deux côtés
 * (tout conflit), décision arrivant dans un état terminé, première synchronisation (premier envoi hors du poste pour une
 * connexion réseau, premier rapprochement), périmètre de la connexion modifié depuis la politique.
 *
 * Rapprochement sûr (tranche CF-E1a, fiche `connecteurs-familles` §2.11) : une ligne reliée à un objet par sa référence,
 * hors première synchronisation, compte comme premier rapprochement ; une création pour une référence de la forme des
 * références Project OS, ou qui remplacerait un identifiant non vide, est toujours à confirmer ; quand rien n'est écrit,
 * la raison compte les lignes signalées ou en erreur, sans les citer.
 */
import type { ConnectorAnalysis, ConnectorPolicyInput } from '../contracts/api/connectors';
import type { SensitiveOperationCategoryId } from '../contracts/sensitive-operations';
import { plural } from '../domain/text';

export interface PolicyVerdict {
  allowed: boolean;
  reasons: string[];
}

const SENSITIVE_DECISIONS = new Set(['delete_item', 'remove_row', 'unlink']);

type VerdictAnalysis = Pick<ConnectorAnalysis, 'first' | 'rows' | 'counts' | 'decisionsTaken' | 'problems' | 'nothingToDo'>;
/**
 * Contexte du verdict. Champs facultatifs (tranche CF-E1a), calculés par le service sur les lignes internes du plan,
 * que l'analyse publique ne porte pas :
 * - `replacingCreations` : créations qui remplaceraient dans le fichier un identifiant non vide (R3 h) ; absent : 0 ;
 * - `writes` : lignes qui écriraient quelque chose (objet, fichier ou lien nouveau) ; absent : la règle d'avant
 *   (`nothingToDo` seul décide de « Rien à synchroniser »).
 */
type VerdictContext = { network: boolean; scopeCurrent: boolean; replacingCreations?: number; writes?: number };

/**
 * Correspondance des opérations d'une synchronisation vers la **liste commune** des catégories d'opérations sensibles
 * (`src/core/contracts/sensitive-operations.ts`, D3-4, tenue par la coordination) : pour chaque catégorie, la raison
 * lisible si l'analyse en contient, sinon `null`. Les identifiants et libellés des catégories ne sont pas recopiés ici.
 */
const CONNECTOR_SENSITIVE: Record<SensitiveOperationCategoryId, (a: VerdictAnalysis, o: VerdictContext) => string | null> = {
  scope_changed: (_a, o) =>
    o.scopeCurrent ? null : 'Le périmètre de la connexion (fichier, type, correspondances ou serveur) a changé depuis la politique : reconfirmez la politique ou confirmez cette synchronisation.',
  first_synchronisation: (a, o) => {
    if (a.first) return o.network ? 'Première synchronisation : premier envoi de données hors du poste, à confirmer.' : 'Première synchronisation : premier rapprochement du fichier et des objets, à confirmer.';
    // CF-E1a (R3 c) : une ligne sans lien reliée à un objet par sa référence, sur choix, est un premier rapprochement.
    const n = a.rows.filter((r) => r.kind === 'matched' && r.decision === 'link').length;
    return n ? `${plural(n, 'ligne sans lien reliée à un objet par sa référence', 'lignes sans lien reliées à un objet par leur référence')} : premier rapprochement, à confirmer.` : null;
  },
  overwrite_both_sides: (a) => (a.counts.conflicts > 0 ? `${plural(a.counts.conflicts, 'conflit', 'conflits')} : une valeur modifiée des deux côtés n’est jamais écrasée sans votre choix.` : null),
  terminal_state_decision: (a) => (a.decisionsTaken > 0 ? `${plural(a.decisionsTaken, 'décision arrive', 'décisions arrivent')} dans un état terminé : confirmation distincte nécessaire.` : null),
  deletion: (a) => {
    const n = a.rows.filter((r) => r.status === 'remove' || (r.decision !== null && SENSITIVE_DECISIONS.has(r.decision))).length;
    return n ? `${plural(n, 'suppression ou retrait', 'suppressions ou retraits')} : à confirmer.` : null;
  },
};

/**
 * Ordre d'affichage des raisons (inchangé). La table ci-dessus est typée sur toute la liste commune : une catégorie
 * ajoutée par la coordination sans correspondance ici fait échouer la compilation ; l'ordre les couvre toutes (test).
 */
export const CONNECTOR_SENSITIVE_ORDER: readonly SensitiveOperationCategoryId[] = ['scope_changed', 'first_synchronisation', 'overwrite_both_sides', 'terminal_state_decision', 'deletion'];

/** Catégories sensibles présentes dans une analyse, avec leur raison (toujours confirmées). */
export function sensitiveOperationsOf(analysis: VerdictAnalysis, opts: VerdictContext): { category: SensitiveOperationCategoryId; reason: string }[] {
  return CONNECTOR_SENSITIVE_ORDER.flatMap((category) => {
    const reason = CONNECTOR_SENSITIVE[category](analysis, opts);
    return reason ? [{ category, reason }] : [];
  });
}

export function policyVerdict(analysis: VerdictAnalysis, policy: ConnectorPolicyInput, opts: VerdictContext): PolicyVerdict {
  if (policy.mode !== 'policy') return { allowed: false, reasons: ['Aucune politique d’application : chaque synchronisation est confirmée après analyse.'] };
  if (analysis.problems.length) return { allowed: false, reasons: analysis.problems };
  const reasons = sensitiveOperationsOf(analysis, opts).map((x) => x.reason);
  const toProject = analysis.rows.filter((r) => r.status === 'update' && r.changes.some((c) => c.direction === 'to_project')).length;
  const creations = analysis.rows.filter((r) => r.status === 'create' && r.kind === 'new_in_file').length;
  const toFile = analysis.counts.toFile;
  if (!policy.toProject && (toProject > 0 || creations > 0)) reasons.push(`${plural(toProject + creations, 'ligne modifierait', 'lignes modifieraient')} le projet : la politique ne l’autorise pas.`);
  if (policy.toProject && !policy.createItems && creations > 0) reasons.push(`${plural(creations, 'création d’objet', 'créations d’objet')} : la politique ne ${creations > 1 ? 'les autorise' : 'l’autorise'} pas.`);
  if (!policy.toFile && toFile > 0) reasons.push(`${plural(toFile, 'ligne réécrirait', 'lignes réécriraient')} le fichier : la politique ne l’autorise pas.`);
  // CF-E1a (R3 d, filet) : une création choisie pour une référence inconnue ici, de la forme des références Project OS.
  const foreign = analysis.rows.filter((r) => r.kind === 'new_in_file' && r.decision === 'create' && r.allowed.includes('keep')).length;
  if (foreign) reasons.push(`${plural(foreign, 'création pour une référence inconnue ici', 'créations pour une référence inconnue ici')}, de la forme des références Project OS : à confirmer.`);
  // CF-E1a (R3 h) : une création qui remplacerait un identifiant non vide (autre outil ou autre méthode) n'est jamais
  // appliquée par politique.
  const replacing = opts.replacingCreations ?? 0;
  if (replacing > 0) reasons.push(`${plural(replacing, 'création avec un identifiant d’un autre outil ou d’une autre méthode, qui serait remplacé', 'créations avec un identifiant d’un autre outil ou d’une autre méthode, qui seraient remplacés')} dans le fichier : à confirmer.`);
  if (reasons.length) return { allowed: false, reasons };
  if (opts.writes === undefined) return analysis.nothingToDo ? { allowed: false, reasons: ['Rien à synchroniser.'] } : { allowed: true, reasons: [] };
  if (opts.writes > 0) return { allowed: true, reasons: [] };
  // Rien n'est écrit (CF-E1a, R2 g) : les lignes signalées ou en erreur sont comptées, jamais citées (règle R9 : une
  // raison ne cite ni numéro de ligne, ni objet ; l'écran les cite à partir des lignes rendues, filtrées).
  const pending = analysis.rows.filter((r) => r.status === 'signal' || r.status === 'error').length;
  if (!pending) return { allowed: false, reasons: ['Rien à synchroniser.'] };
  return { allowed: false, reasons: [`Rien n’est écrit : ${plural(pending, 'ligne signalée ou en erreur attend', 'lignes signalées ou en erreur attendent')} votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.`] };
}

/**
 * Rappel avant confirmation de l'envoi d'un fichier vers un serveur (revue du moment C, m3 et R1-M-6) : à la première
 * synchronisation d'une connexion réseau, et quand le serveur a changé depuis la dernière synchronisation appliquée.
 * `null` : rien à rappeler.
 */
export function serverNotice(input: {
  host: string;
  loopback: boolean;
  insecure: boolean;
  first: boolean;
  /** Origine de la dernière synchronisation appliquée (`null` : inconnue) et origine actuelle. */
  lastOrigin: string | null;
  origin: string | null;
}): string | null {
  const changed = !input.first && !!input.lastOrigin && !!input.origin && input.lastOrigin !== input.origin;
  if (!input.first && !changed) return null;
  const why = input.first ? 'Première synchronisation' : 'Serveur changé depuis la dernière synchronisation';
  if (input.loopback) return `${why} avec le serveur ${input.host} (sur ce poste).`;
  // Serveur changé : premier envoi vers CE serveur (l'ancien pouvait déjà être hors du poste, R2-M-4).
  const what = input.first ? 'premier envoi de données hors du poste vers le serveur' : 'premier envoi de données vers ce nouveau serveur, hors du poste :';
  return `${why} : ${what} ${input.host}${input.insecure ? ' par une liaison non chiffrée' : ''} ; la confirmation y écrira le fichier.`;
}

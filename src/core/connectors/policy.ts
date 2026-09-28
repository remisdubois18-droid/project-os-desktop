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
 */
import type { ConnectorAnalysis, ConnectorPolicyInput } from '../contracts/api/connectors';

export interface PolicyVerdict {
  allowed: boolean;
  reasons: string[];
}

const SENSITIVE_DECISIONS = new Set(['delete_item', 'remove_row', 'unlink']);

export function policyVerdict(
  analysis: Pick<ConnectorAnalysis, 'first' | 'rows' | 'counts' | 'decisionsTaken' | 'problems' | 'nothingToDo'>,
  policy: ConnectorPolicyInput,
  opts: { network: boolean; scopeCurrent: boolean },
): PolicyVerdict {
  const reasons: string[] = [];
  if (policy.mode !== 'policy') return { allowed: false, reasons: ['Aucune politique d’application : chaque synchronisation est confirmée après analyse.'] };
  if (analysis.problems.length) return { allowed: false, reasons: analysis.problems };
  if (!opts.scopeCurrent) reasons.push('Le périmètre de la connexion (fichier, type, correspondances ou serveur) a changé depuis la politique : reconfirmez la politique ou confirmez cette synchronisation.');
  if (analysis.first) {
    reasons.push(
      opts.network
        ? 'Première synchronisation : premier envoi de données hors du poste, à confirmer.'
        : 'Première synchronisation : premier rapprochement du fichier et des objets, à confirmer.',
    );
  }
  if (analysis.counts.conflicts > 0) reasons.push(`${analysis.counts.conflicts} conflit(s) : une valeur modifiée des deux côtés n’est jamais écrasée sans votre choix.`);
  if (analysis.decisionsTaken > 0) reasons.push(`${analysis.decisionsTaken} décision(s) arrivant dans un état terminé : confirmation distincte nécessaire.`);
  const removals = analysis.rows.filter((r) => r.status === 'remove' || (r.decision !== null && SENSITIVE_DECISIONS.has(r.decision)));
  if (removals.length) reasons.push(`${removals.length} suppression(s) ou retrait(s) : à confirmer.`);
  const toProject = analysis.rows.filter((r) => r.status === 'update' && r.changes.some((c) => c.direction === 'to_project')).length;
  const creations = analysis.rows.filter((r) => r.status === 'create' && r.kind === 'new_in_file').length;
  const toFile = analysis.counts.toFile;
  if (!policy.toProject && (toProject > 0 || creations > 0)) reasons.push(`${toProject + creations} ligne(s) modifieraient le projet : la politique ne l’autorise pas.`);
  if (policy.toProject && !policy.createItems && creations > 0) reasons.push(`${creations} création(s) d’objet : la politique ne les autorise pas.`);
  if (!policy.toFile && toFile > 0) reasons.push(`${toFile} ligne(s) réécriraient le fichier : la politique ne l’autorise pas.`);
  if (!reasons.length && analysis.nothingToDo) return { allowed: false, reasons: ['Rien à synchroniser.'] };
  return { allowed: reasons.length === 0, reasons };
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

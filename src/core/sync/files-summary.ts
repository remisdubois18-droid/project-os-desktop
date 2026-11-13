import type { SyncFilesSummary } from '../contracts/api/sync';

const fichiers = (n: number, forms: [string, string]): string => `${n} ${n === 1 ? forms[0] : forms[1]}`;

/**
 * Compteurs du dernier cycle (AUD-7) : un fichier refusé au dépôt n'est dit que « refusé » (jamais aussi « en attente ») ;
 * les modèles de document refusés sont comptés à part des fichiers joints d'un projet.
 */
export function summarizeFiles(
  c: { deposited: number; received: number; materialized: number; pending: ReadonlySet<string>; missing: ReadonlySet<string>; denied?: ReadonlySet<string>; spaceDenied?: ReadonlySet<string>; altered?: ReadonlySet<string> },
  at: string,
): SyncFilesSummary {
  const denied = c.denied ?? new Set<string>();
  const templates = [...denied].filter((sha) => c.spaceDenied?.has(sha)).length;
  return {
    at,
    deposited: c.deposited,
    received: c.received,
    materialized: c.materialized,
    pending: [...c.pending].filter((sha) => !denied.has(sha)).length,
    missing: c.missing.size,
    denied: denied.size - templates,
    altered: c.altered?.size ?? 0,
    deniedTemplates: templates,
  };
}

/**
 * Phrases (sans « (s) ») des fichiers joints du dernier cycle, pour l'écran Synchronisation (FIN-A, F1) : une phrase par
 * compteur non nul, ou une seule phrase quand rien n'a été échangé.
 */
export function describeFiles(s: SyncFilesSummary): string[] {
  const out: string[] = [];
  if (s.deposited) out.push(`${fichiers(s.deposited, ['fichier joint déposé', 'fichiers joints déposés'])} au point.`);
  if (s.received) out.push(`${fichiers(s.received, ['fichier joint reçu', 'fichiers joints reçus'])} du point.`);
  if (s.materialized) out.push(`${fichiers(s.materialized, ['pièce jointe posée', 'pièces jointes posées'])} dans l’espace.`);
  if (s.pending) out.push(`${fichiers(s.pending, ['fichier joint en attente', 'fichiers joints en attente'])} : nouvel essai à la prochaine synchronisation.`);
  if (s.missing) out.push(`${fichiers(s.missing, ['fichier joint introuvable', 'fichiers joints introuvables'])} au point et sur ce poste : les écritures sont synchronisées sans le fichier.`);
  if (s.deniedTemplates) out.push(`${fichiers(s.deniedTemplates, ['modèle de document refusé', 'modèles de document refusés'])} : le compte de ce poste ne peut pas déposer de modèle dans l’espace de l’équipe au point.`);
  if (s.denied) out.push(`${fichiers(s.denied, ['fichier joint refusé', 'fichiers joints refusés'])} : le compte de ce poste n’écrit pas dans le projet au point.`);
  if (s.altered) out.push(`${fichiers(s.altered, ['fichier d’un autre contenu', 'fichiers d’un autre contenu'])} que la version reçue : gardé${s.altered === 1 ? '' : 's'} tel${s.altered === 1 ? '' : 's'} quel${s.altered === 1 ? '' : 's'}, jamais écrasé${s.altered === 1 ? '' : 's'}.`);
  return out.length ? out : ['Aucun fichier joint échangé au dernier cycle.'];
}

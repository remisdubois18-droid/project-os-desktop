import type { SyncFilesSummary } from '../contracts/api/sync';
import { plural } from '../domain/text';

const fichiers = (n: number, forms: [string, string]): string => `${n} ${n === 1 ? forms[0] : forms[1]}`;

/**
 * Compteurs du dernier cycle (AUD-7) : un fichier refusé au dépôt n'est dit que « refusé » (jamais aussi « en attente ») ;
 * les modèles de document refusés sont comptés à part des fichiers joints d'un projet.
 */
export function summarizeFiles(
  c: { deposited: number; received: number; materialized: number; pending: ReadonlySet<string>; missing: ReadonlySet<string>; denied?: ReadonlySet<string>; spaceDenied?: ReadonlySet<string>; altered?: ReadonlySet<string>; notPlaced?: ReadonlySet<string>; notPlacedUnlettered?: ReadonlySet<string>; unverified?: ReadonlySet<string> },
  at: string,
): SyncFilesSummary {
  const denied = c.denied ?? new Set<string>();
  const templates = [...denied].filter((sha) => c.spaceDenied?.has(sha)).length;
  // Partie de `notPlaced` (D233-DISQUE-SANS-LETTRE, étape 2) : seuls les chemins présents aussi dans `notPlaced` sont comptés.
  const unlettered = [...(c.notPlacedUnlettered ?? [])].filter((path) => c.notPlaced?.has(path)).length;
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
    // Absents quand rien n'est compté (jamais `0` écrit : D233-RECEPTION-SIGNAL).
    ...(c.notPlaced?.size ? { notPlaced: c.notPlaced.size } : {}),
    ...(unlettered ? { notPlacedUnlettered: unlettered } : {}),
    ...(c.unverified?.size ? { unverified: c.unverified.size } : {}),
  };
}

/**
 * Fin de la phrase du disque monté sans lettre : ce qu'il faut faire, et où. **Copie** de `MOUNT_ADVICE`
 * (`src/backend/workspace/mount-port.ts`), que le noyau ne peut pas importer : l'égalité des deux textes est gardée par
 * `tests/unit/d233-disque-sans-lettre-reception-phrases.test.ts` (un seul texte de référence, jamais deux rédactions).
 */
const MOUNT_ADVICE_COPY =
  'Retirez ce point de montage et remettez à sa place un dossier ordinaire avec son contenu, ou autorisez ce dossier sur ce poste (Toutes les rubriques > Disques montés dans un dossier)';

/**
 * Lignes du bandeau « versions non posées ou non vérifiées » de la carte Fichiers (D233-RECEPTION-SIGNAL) : aucune ligne
 * quand rien n'est compté. Signal seulement : la modification est gardée, aucune phrase ne promet la pose. Textes neutres,
 * vrais pour une version reçue comme pour une version née sur ce poste.
 * D233-DISQUE-SANS-LETTRE, étape 2 : les versions dont un dossier du chemin est un disque monté sans lettre de lecteur
 * (`notPlacedUnlettered`, une partie de `notPlaced`, bornée à lui) ont leur phrase ; la phrase générique ne compte que les autres
 * (jamais de double compte) et reste en tête.
 */
export function describeNotPlaced(s: SyncFilesSummary): string[] {
  const out: string[] = [];
  const total = s.notPlaced ?? 0;
  const m = Math.min(Math.max(s.notPlacedUnlettered ?? 0, 0), Math.max(total, 0));
  const n = total - m;
  const u = s.unverified ?? 0;
  if (n > 0) {
    const one = n === 1;
    out.push(
      `${plural(n, 'version', 'versions')} (document ou modèle) ${one ? 'n’est pas posée à sa place : un dossier de son chemin' : 'ne sont pas posées à leur place : un dossier de leur chemin'} est un lien ou n’est plus à sa place, ou la pose a échoué (dossier ou disque inaccessible). Si un dossier a été remplacé, remettez-le à sa place ; une nouvelle tentative a lieu à chaque synchronisation. Project OS n’a rien lu, écrit ni retiré à travers un lien, et ${one ? 'la modification est gardée' : 'les modifications sont gardées'} : le point fait foi.`,
    );
  }
  if (m > 0) {
    const one = m === 1;
    out.push(
      `${plural(m, 'version', 'versions')} ${one ? 'n’est pas posée : un dossier de son chemin' : 'ne sont pas posées : un dossier de leur chemin'} est un disque monté sans lettre de lecteur, que Project OS ne peut pas vérifier. ${one ? 'La modification est gardée' : 'Les modifications sont gardées'}. ${MOUNT_ADVICE_COPY}, puis synchronisez de nouveau.`,
    );
  }
  if (u > 0) {
    const one = u === 1;
    out.push(
      `${plural(u, 'version', 'versions')} ${one ? 'n’a pas pu être vérifiée à sa place (fichier occupé ou illisible' : 'n’ont pas pu être vérifiées à leur place (fichiers occupés ou illisibles'} pour ce poste, par exemple ${one ? 'ouvert' : 'ouverts'} dans une autre application) : rien n’a été écrasé ; nouvel essai à la prochaine synchronisation.`,
    );
  }
  return out;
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

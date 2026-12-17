/**
 * Liens entre tâches d'un planning importé (D-411, constat DATA-N08 ; UC-06, UC-16) : création par le noyau (`links.create`, genre
 * `depends_on`, type et décalage), dans la transaction de l'import, après les lignes. Même chemin pour l'aperçu (transaction annulée :
 * le bilan dit ce qui sera créé) et pour l'exécution (le bilan dit ce qui a été créé). Chaque création est isolée (transaction
 * imbriquée) : un lien refusé (dépendance circulaire, contrôlée ici en mémoire ; refus du noyau) est écarté et compté, jamais l'import entier.
 */
import { IMPORT_LINK_DETAILS_MAX, type ImportApplyParams, type ImportLinksSummary } from '../../../core/contracts/api/imports';
import { errorMessages } from '../../../core/contracts/errors';
import { isDependencyType } from '../../../core/domain/link-timing';
import type { WorkspaceSession } from '../../workspace/session';

export type ImportLinksParams = NonNullable<ImportApplyParams['links']>;

/** Bilan et identifiants des liens créés (gardés avec le lot : « Annuler le lot » les retire). */
export interface ImportLinksWritten {
  summary: ImportLinksSummary;
  createdIds: string[];
}

/** Ajoute une phrase au détail, dans la limite du contrat (le nombre reste juste au-delà). */
export function pushDetail(details: string[], message: string): void {
  if (details.length < IMPORT_LINK_DETAILS_MAX) details.push(message.slice(0, 500));
}

/**
 * Graphe des dépendances (`depends_on`) en mémoire, pour le contrôle de boucle de l'import (D-411, relecture) : une seule lecture de la base
 * avant toute écriture, au lieu des requêtes répétées du noyau à chaque lien (temps au carré du nombre de liens). Tous les liens `depends_on`
 * de l'espace sont lus, comme le contrôle du noyau (`LinksService.wouldCycle`, qui suit aussi un lien vers un autre projet).
 */
class DependencyGraph {
  private readonly next = new Map<string, string[]>();
  /** Type et décalage des liens déjà présents, par paire « source>cible ». */
  readonly existing = new Map<string, { dep_type: string | null; lag_days: number | null }>();

  constructor(s: WorkspaceSession) {
    for (const r of s.db.all<{ from_id: string; to_id: string; dep_type: string | null; lag_days: number | null }>(
      'SELECT from_id, to_id, dep_type, lag_days FROM links WHERE kind = ?',
      'depends_on',
    )) {
      this.add(r.from_id, r.to_id);
      this.existing.set(`${r.from_id}>${r.to_id}`, { dep_type: r.dep_type, lag_days: r.lag_days });
    }
  }

  add(fromId: string, toId: string): void {
    const list = this.next.get(fromId);
    if (list) list.push(toId);
    else this.next.set(fromId, [toId]);
  }

  /** Vrai si `toId` dépend déjà, directement ou non, de `fromId` (même règle que le noyau). */
  wouldCycle(fromId: string, toId: string): boolean {
    const seen = new Set<string>();
    const stack = [toId];
    while (stack.length) {
      const id = stack.pop()!;
      if (id === fromId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const n of this.next.get(id) ?? []) stack.push(n);
    }
    return false;
  }
}

/**
 * Crée les liens prévus entre les éléments des lignes (`itemOf(index)` : élément écrit ou rapproché de la ligne, `null` si la ligne
 * n'a pas d'élément ici). À appeler dans la transaction de l'import (opération de service `import`). Contrôle de boucle fait ici, en mémoire
 * (`DependencyGraph`), sur les liens de la base et ceux créés au fil du lot ; le noyau ne le rejoue pas (`cycleChecked`) et reçoit les heures
 * de retrait des paires lues une fois (`lastDeletes`) ; il fait tous ses autres contrôles (droits, projet, éléments, type, décalage).
 */
export function writeImportLinks(s: WorkspaceSession, projectId: string, links: ImportLinksParams, itemOf: (index: number) => string | null): ImportLinksWritten {
  const details = [...links.details];
  const summary: ImportLinksSummary = { created: 0, existing: 0, ignored: links.ignored, adjusted: 0, details };
  const createdIds: string[] = [];
  const graph = links.create.length > 0 ? new DependencyGraph(s) : null;
  // Heures des retraits de paires du projet, lues une fois (le noyau relirait l'historique du projet à chaque lien).
  const lastDeletes = links.create.length > 0 ? s.links.lastDeletesOf(projectId) : undefined;
  for (const c of links.create) {
    const fromId = itemOf(c.from);
    const toId = itemOf(c.to);
    if (!fromId || !toId || !graph) {
      summary.ignored++;
      pushDetail(details, `Ligne ${c.line} : une des deux tâches du lien n’est pas importée ; lien non créé.`);
      continue;
    }
    // Réimportation : la même paire déjà liée n'est pas recréée ; un autre type ou décalage est laissé tel quel (jamais changé en silence).
    const existing = graph.existing.get(`${fromId}>${toId}`);
    if (existing) {
      const type = isDependencyType(existing.dep_type) ? existing.dep_type : 'fs';
      const lag = typeof existing.lag_days === 'number' ? existing.lag_days : 0;
      if (type === c.type && lag === c.lagDays) summary.existing++;
      else {
        summary.ignored++;
        pushDetail(details, `Ligne ${c.line} : ce lien existe déjà dans le projet avec un autre type ou un autre décalage ; il est laissé tel quel.`);
      }
      continue;
    }
    if (fromId !== toId && graph.wouldCycle(fromId, toId)) {
      summary.ignored++;
      pushDetail(details, `Ligne ${c.line} : lien non créé (Dépendance circulaire : ${refOf(s, toId)} dépend déjà, directement ou non, de ${refOf(s, fromId)}).`);
      continue;
    }
    try {
      const link = s.tx(() =>
        s.links.create(
          { projectId, fromId, toId, kind: 'depends_on', ...(c.type !== 'fs' ? { dependencyType: c.type } : {}), ...(c.lagDays !== 0 ? { lagDays: c.lagDays } : {}) },
          { cycleChecked: true, ...(lastDeletes ? { lastDeletes } : {}) },
        ),
      );
      graph.add(fromId, toId);
      graph.existing.set(`${fromId}>${toId}`, { dep_type: c.type === 'fs' ? null : c.type, lag_days: c.lagDays === 0 ? null : c.lagDays });
      summary.created++;
      createdIds.push(link.id);
      if (c.adjusted) {
        summary.adjusted++;
        pushDetail(details, c.adjusted);
      }
    } catch (e) {
      summary.ignored++;
      pushDetail(details, `Ligne ${c.line} : lien non créé (${errorMessages(e).join(' ; ')}).`);
    }
  }
  return { summary, createdIds };
}

/** Référence lisible d'un élément pour un message (identifiant si l'élément n'est pas lisible). */
function refOf(s: WorkspaceSession, id: string): string {
  try {
    return s.items.get(id).ref;
  } catch {
    return id;
  }
}

/** « 3 liens créés, 1 ignoré » : texte de l'historique du lot. */
export function linksText(l: ImportLinksSummary): string {
  const n = (k: number, one: string, many: string) => `${k} ${k > 1 ? many : one}`;
  return [
    n(l.created, 'lien créé', 'liens créés'),
    ...(l.existing ? [n(l.existing, 'lien déjà présent', 'liens déjà présents')] : []),
    n(l.ignored, 'lien ignoré', 'liens ignorés'),
  ].join(', ');
}

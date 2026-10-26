/**
 * Profils d'export d'outils de gestion de projet (UC-06, CONN-S1a, D-39, D-40) : constantes livrées avec l'application,
 * qui produisent le **même** `settings.mapping` (et les mêmes `valueMappings`) que les correspondances enregistrées.
 * Aucun stockage, aucune migration, aucun contrat. Lecture de fichier uniquement : rien n'est renvoyé à l'outil.
 *
 * **Honnêteté des sources (D-40).** Aucune page de documentation n'a pu être ouverte depuis la session de
 * construction (accès web refusé, 2026-10-26) : toutes les listes de colonnes ci-dessous sont **[N] — non établies à la
 * source**, écrites de mémoire et de façon tolérante. Les noms de colonnes sont à confirmer sur un export réel lors
 * d'une recette du propriétaire. Un nom erroné dégrade en « colonne non reconnue », jamais en donnée fausse ; les
 * fichiers d'essai sont fabriqués (`tests/fixtures/imports/<outil>/`).
 *
 * Un profil ne vise que `title`, `ref`, `state`, `phase` et les champs `field:*` que la méthode du projet possède ;
 * une cible absente de la méthode n'est pas proposée. La clé de ticket de l'outil (« Issue key »…) n'est volontairement
 * **pas** rapprochée de la référence ProjectOS (risque de collision avec une référence existante) : elle alimente la
 * cible « Clé externe » (CONN-S1b, D-41), gardée dans la provenance de l'objet créé et utilisée en premier au
 * rapprochement ; seule une colonne « Référence ProjectOS » ajoutée à l'export alimente `ref`. La clé n'est comparée
 * qu'aux objets importés par le même profil. Microsoft Project : seul « Unique ID » est une clé stable (« ID » n'est que
 * le numéro de ligne, qui change quand on insère une tâche) ; il n'est donc pas pris pour clé.
 */
import type { ImportSettings, ImportTargetOption } from '../contracts/api/imports';
import { normalizeLabel } from '../domain/text';

type StatusCategory = 'todo' | 'active' | 'blocked' | 'done' | 'cancelled';

export interface ToolProfile {
  key: 'jira' | 'microsoft-project' | 'smartsheet' | 'asana' | 'monday';
  /** Nom descriptif de l'outil (aucun logo). */
  label: string;
  /** Sources : `[N]` = liste de colonnes non établie à la source (aucune page de l'outil lue). */
  sources: '[N]';
  /** Colonnes connues : en-têtes (comparés sans accents ni casse) → cible (`title`, `ref`, `state`, `phase`, `field:<clé>`). */
  columns: { headers: string[]; target: string }[];
  /** Valeurs de statut de l'outil (telles qu'écrites dans le fichier) par catégorie. */
  statuses: Partial<Record<StatusCategory, string[]>>;
}

/** Libellés (sans accents ni casse) d'un état de la méthode, par catégorie : génériques, sans règle d'organisation. */
const STATE_LABELS: Record<StatusCategory, string[]> = {
  todo: ['a faire', 'a demarrer', 'non demarre', 'nouveau', 'ouvert', 'planifie', 'planifiee', 'todo'],
  active: ['en cours', 'in progress'],
  blocked: ['bloque', 'bloquee', 'en attente', 'blocked'],
  done: ['termine', 'terminee', 'fait', 'faite', 'clos', 'close', 'resolu', 'done'],
  cancelled: ['annule', 'annulee', 'abandonne', 'abandonnee', 'cancelled'],
};

const REF_PROJECTOS = ['reference projectos', 'ref projectos', 'projectos ref', 'projectos reference'];

export const TOOL_PROFILES: ToolProfile[] = [
  {
    key: 'jira',
    label: 'Jira (Cloud ou Data Center : même export)',
    sources: '[N]',
    columns: [
      { headers: ['Summary', 'Résumé'], target: 'title' },
      { headers: ['Issue key', 'Key', 'Clé de ticket', 'Clé'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Assignee', 'Responsable', 'Personne assignée'], target: 'field:responsable' },
      { headers: ['Due date', 'Date d’échéance', 'Échéance'], target: 'field:echeance' },
      { headers: ['Start date', 'Date de début'], target: 'field:debut' },
      { headers: ['Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['To Do', 'Open', 'Backlog', 'Reopened', 'Selected for Development', 'À faire', 'Ouvert'],
      active: ['In Progress', 'In Review', 'En cours'],
      blocked: ['Blocked', 'Bloqué'],
      done: ['Done', 'Closed', 'Resolved', 'Terminé', 'Fermé', 'Résolu'],
      cancelled: ['Won’t Do', 'Won\'t Do', 'Cancelled', 'Annulé'],
    },
  },
  {
    key: 'microsoft-project',
    label: 'Microsoft Project (export CSV ou Excel de la liste des tâches)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Task Name', 'Nom', 'Nom de la tâche'], target: 'title' },
      { headers: ['Unique ID', 'Identifiant unique'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Start', 'Début'], target: 'field:debut' },
      { headers: ['Finish', 'Fin'], target: 'field:echeance' },
      { headers: ['Resource Names', 'Noms des ressources'], target: 'field:responsable' },
      { headers: ['Notes'], target: 'field:description' },
    ],
    statuses: {},
  },
  {
    key: 'smartsheet',
    label: 'Smartsheet (export CSV ou Excel d’une feuille)',
    sources: '[N]',
    columns: [
      { headers: ['Task Name', 'Primary', 'Nom de la tâche'], target: 'title' },
      { headers: ['Row ID', 'RowId', 'ID de ligne'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Assigned To', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start Date', 'Start', 'Date de début'], target: 'field:debut' },
      { headers: ['End Date', 'Finish', 'Due Date', 'Date de fin'], target: 'field:echeance' },
      { headers: ['Comments', 'Notes', 'Commentaires'], target: 'field:description' },
    ],
    statuses: {
      todo: ['Not Started', 'Non démarré'],
      active: ['In Progress', 'En cours'],
      blocked: ['On Hold', 'En attente'],
      done: ['Complete', 'Completed', 'Terminé'],
      cancelled: ['Cancelled', 'Annulé'],
    },
  },
  {
    key: 'asana',
    label: 'Asana (export CSV d’un projet)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Nom'], target: 'title' },
      { headers: ['Task ID', 'ID de la tâche'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      // La section (ou colonne de tableau) tient lieu de statut : valeurs libres, à vérifier dans l'assistant.
      { headers: ['Section/Column', 'Section', 'Column'], target: 'state' },
      { headers: ['Assignee', 'Assigné à'], target: 'field:responsable' },
      { headers: ['Start Date', 'Date de début'], target: 'field:debut' },
      { headers: ['Due Date', 'Date d’échéance'], target: 'field:echeance' },
      { headers: ['Notes', 'Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['To do', 'To Do', 'Backlog', 'À faire'],
      active: ['Doing', 'In progress', 'In Progress', 'En cours'],
      done: ['Done', 'Complete', 'Completed', 'Terminé'],
    },
  },
  {
    key: 'monday',
    label: 'monday.com (export Excel d’un tableau)',
    sources: '[N]',
    columns: [
      { headers: ['Name', 'Item', 'Nom'], target: 'title' },
      { headers: ['ID', 'Item ID', 'Pulse ID'], target: 'externalKey' },
      { headers: REF_PROJECTOS, target: 'ref' },
      { headers: ['Status', 'Statut'], target: 'state' },
      { headers: ['Person', 'People', 'Owner', 'Personne'], target: 'field:responsable' },
      { headers: ['Date', 'Due date', 'Échéance'], target: 'field:echeance' },
      { headers: ['Timeline - Start', 'Start'], target: 'field:debut' },
      { headers: ['Notes', 'Text', 'Description'], target: 'field:description' },
    ],
    statuses: {
      todo: ['Not started', 'Pas commencé'],
      active: ['Working on it', 'En cours'],
      blocked: ['Stuck', 'Bloqué'],
      done: ['Done', 'Terminé'],
    },
  },
];

export interface AppliedToolProfile {
  /** Clé du profil, gardée avec la clé externe pour ne pas confondre les numéros de deux outils. */
  source: ToolProfile['key'];
  /** Cible de chaque colonne du fichier, par index (`''` : non importée). */
  mapping: string[];
  /** Correspondances de valeurs de statut proposées (`{ state: { valeur de l'outil: clé d'état } }`), sinon vide. */
  valueMappings: NonNullable<ImportSettings['valueMappings']>;
  /** En-têtes non reconnus par le profil (ou dont la cible n'existe pas pour ce type) : non importés. */
  unrecognized: string[];
}

/** Clé de l'état unique de la méthode dont le libellé ou la clé figure parmi `labels`, sinon `null` (jamais deviné). */
function stateFor(values: { key: string; label: string }[], labels: string[]): string | null {
  const wanted = new Set(labels);
  const hits = values.filter((v) => wanted.has(normalizeLabel(v.label)) || wanted.has(normalizeLabel(v.key)));
  return hits.length === 1 ? hits[0]!.key : null;
}

/**
 * Applique un profil aux en-têtes d'un fichier : suggestion seulement, modifiable dans l'assistant. Une cible n'est
 * alimentée que par une colonne (la première) ; un en-tête inconnu reste non importé.
 */
export function applyToolProfile(profile: ToolProfile, headers: readonly string[], targets: readonly ImportTargetOption[]): AppliedToolProfile {
  const valid = new Set(targets.map((t) => t.key));
  const byHeader = new Map<string, string>();
  for (const c of profile.columns) for (const h of c.headers) byHeader.set(normalizeLabel(h), c.target);
  const used = new Set<string>();
  const unrecognized: string[] = [];
  const mapping = headers.map((h) => {
    const key = normalizeLabel(h);
    const target = key ? byHeader.get(key) : undefined;
    if (!target || !valid.has(target) || used.has(target)) {
      if (key) unrecognized.push(h);
      return '';
    }
    used.add(target);
    return target;
  });
  const valueMappings: AppliedToolProfile['valueMappings'] = {};
  const stateValues = targets.find((t) => t.key === 'state')?.values ?? [];
  if (used.has('state')) {
    const state: Record<string, string> = {};
    for (const category of Object.keys(profile.statuses) as StatusCategory[]) {
      const key = stateFor(stateValues, STATE_LABELS[category]);
      if (key) for (const raw of profile.statuses[category]!) state[raw] = key;
    }
    if (Object.keys(state).length) valueMappings.state = state;
  }
  return { source: profile.key, mapping, valueMappings, unrecognized };
}

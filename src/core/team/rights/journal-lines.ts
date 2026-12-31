/**
 * Ce que demande une ligne du Journal d'un projet partagé (D-1208). L'application relit son Journal : dates de clôture, statuts passés, liens retirés,
 * versions vues. Une ligne demande donc le droit du geste qu'elle raconte, selon ce dont elle parle. Une personne en Lecture n'y laisse que des traces
 * qui ne disent rien du projet lui-même : un commentaire, un fichier exporté, une sauvegarde, une copie ouverte.
 */
import { TRANSITION_ACTION } from '../../changes/actual-ends';
import { AMOUNT_AGREED } from '../../procurement/agreement';

export type JournalPlace = 'item' | 'link' | 'pilotage' | 'documents' | 'reunions' | 'emptied' | 'owner' | 'station' | 'trace';

interface KindRule {
  place: JournalPlace;
  /** Actions qui demandent autre chose que le reste de cette sorte. `trace` : écrite sans changer ce que l'équipe voit. */
  but?: Readonly<Record<string, JournalPlace>>;
}

const KINDS: Readonly<Record<string, KindRule>> = {
  // Automatismes : l'élément qui a déclenché, pas celui qui change. « À vérifier » : chacun y range ses propres saisies.
  item: { place: 'item', but: { 'flows.fired': 'trace', 'flows.failed': 'trace', 'flows.undone': 'trace', 'team.settled': 'trace' } },
  project: {
    place: 'pilotage',
    but: {
      ...Object.fromEntries(['created', 'closed', 'reopened', 'archived', 'unarchived', 'deleted', 'restored', 'migrated', 'migration_reverted', 'left_behind_decided'].map((a) => [a, 'owner' as const])),
      // La corbeille vidée.
      purged: 'emptied',
      'team.settled': 'trace',
      // Les éléments confiés portent leur propre ligne.
      'people.profile_filled': 'trace',
    },
  },
  link: { place: 'link' },
  // Faites à l'ouverture ou à la relecture du dossier, sans rien changer au document.
  document: { place: 'documents', but: { 'documents.copy_recreated': 'trace', 'projectfolder.file_found': 'trace' } },
  document_review: { place: 'documents' },
  meeting: { place: 'reunions' },
  runsheet: { place: 'pilotage' },
  // Sauvegardes, clés, dossiers : l'histoire d'un ordinateur, jamais celle d'un projet.
  workspace: { place: 'station' },
};
/** Relues d'après leur seule action, quelle que soit la sorte écrite sur la ligne. */
export const BY_ACTION: Readonly<Record<string, JournalPlace>> = {
  [TRANSITION_ACTION]: 'item',
  [AMOUNT_AGREED]: 'item',
  'documents.imported': 'documents',
  'documents.version_imported': 'documents',
  'documents.versions_seen': 'documents',
};
/** Édition 1 (D-856) : seules ces deux actions se jugeaient, sur l'élément cité. */
const FIRST_RULED: ReadonlySet<string> = new Set([TRANSITION_ACTION, AMOUNT_AGREED]);

/** Actions dont dépend le jugement : une ligne effacée les garde, pour se juger toujours de même. */
export const isRuledAction = (action: string): boolean => Object.hasOwn(BY_ACTION, action) || Object.values(KINDS).some((k) => k.but !== undefined && Object.hasOwn(k.but, action));

export const journalPlace = (kind: string, action: string, edition: number): JournalPlace => {
  if (edition < 2) return FIRST_RULED.has(action) ? 'item' : 'trace';
  if (Object.hasOwn(BY_ACTION, action)) return BY_ACTION[action]!;
  const rule = Object.hasOwn(KINDS, kind) ? KINDS[kind]! : null;
  if (!rule) return 'trace';
  return rule.but && Object.hasOwn(rule.but, action) ? rule.but[action]! : rule.place;
};

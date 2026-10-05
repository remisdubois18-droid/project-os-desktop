/**
 * Modèle de menu tenu par U (chantier U, lot U3 ; ADR-U1 v3 §6, §8) : entrées propres au cadre de l'espace et capacité
 * témoin de chaque rubrique connue (méthode de lecture principale de l'écran), pour le masquage par défaut des rubriques
 * refusées. Ce tableau ne crée aucun droit ; une rubrique sans témoin (module nouveau, extension) n'est jamais masquée.
 */
import { SHELL_KEYS } from '../../../core/ui/templates';
import type { Route } from '../navigation';

/** Entrées du cadre de l'espace, avec leur libellé et leur écran. */
export const SHELL_ENTRIES: { key: string; label: string; route: Route }[] = [
  { key: SHELL_KEYS.myWork, label: 'Mon travail', route: { kind: 'my-work' } },
  { key: SHELL_KEYS.projects, label: 'Projets', route: { kind: 'projects' } },
  { key: SHELL_KEYS.meetings, label: 'Réunions', route: { kind: 'meetings' } },
  { key: SHELL_KEYS.all, label: 'Toutes les rubriques', route: { kind: 'all-sections' } },
  { key: SHELL_KEYS.help, label: 'Aide', route: { kind: 'help' } },
];

/**
 * Capacité témoin des rubriques connues (clé de rubrique → méthode d'API lue par l'écran). « Membres et rôles »
 * (`access`) n'en a pas : elle porte « Choisir mon compte », jamais masqué (R-51 ; ADR-U1 §9, point 1).
 */
export const WITNESS: Readonly<Record<string, string>> = {
  portfolio: 'portfolio.overview',
  imports: 'imports.list',
  connectors: 'connectors.list',
  studio: 'methods.list',
  packs: 'packs.list',
  extensions: 'extensions.list',
  providers: 'providers.list',
  recordings: 'recordings.list',
  documents: 'documents.listTemplates',
  sync: 'sync.status',
  hosting: 'hosting.localStatus',
  journal: 'history.list',
  backup: 'backup.listAutomatic',
};

/** Route d'une entrée du menu (entrée du cadre ou rubrique d'un module). */
export function routeOf(key: string): Route {
  return SHELL_ENTRIES.find((e) => e.key === key)?.route ?? { kind: 'section', key };
}

/** Clé de l'entrée du menu correspondant à l'écran affiché (pour la marquer « active »). */
export function keyOfRoute(route: Route): string | null {
  switch (route.kind) {
    case 'my-work':
      return SHELL_KEYS.myWork;
    case 'projects':
    case 'project':
      return SHELL_KEYS.projects;
    case 'meetings':
      return SHELL_KEYS.meetings;
    case 'all-sections':
      return SHELL_KEYS.all;
    case 'help':
      return SHELL_KEYS.help;
    case 'section':
      return route.key;
  }
}

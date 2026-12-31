/**
 * D-1288 (constats UXD-01 et UXD-02 de l'audit du 30/12/2026) : ce qu'une nouveauté nomme entre guillemets se trouve dans « Rechercher ou
 * demander », avec les mots de la personne aussi ; les huit vues du portefeuille ont leur page, leur nom dans la recherche et leur favori.
 */
import { describe, expect, it } from 'vitest';
import nouveautes from '../../docs/guide/NOUVEAUTES.md?raw';
import { menuEntryOf, spaceMenu, spaceOfEntry } from '../../src/core/ui/spaces';
import { workspaceSections } from '../../src/renderer/features/registry';
import { PORTFOLIO_VIEWS } from '../../src/renderer/features/portfolio/views';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { findGestures, type FrameAct } from '../../src/renderer/features/search/gestures';
import { SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';
import type { Route } from '../../src/renderer/shell/navigation';

const tab = (key: string, label: string) => ({ key, label });
/** Un projet dont toutes les rubriques utiles sont là. */
const project: CurrentProjectNav = {
  projectId: 'p1',
  projectName: 'Changer de messagerie',
  openTab: () => undefined,
  addSpace: () => undefined,
  groups: [
    { key: 'tableau', label: 'Tableau de bord', tabs: [tab('cockpit', 'Tableau de bord'), tab('tab:reports', 'Points d’avancement')] },
    { key: 'taches', label: 'Tâches', tabs: [tab('view:actions', 'Actions'), tab('view:kanban', 'Kanban'), tab('tab:agile', 'Suivi des sprints'), tab('tab:quality', 'Recette'), tab('tab:visits', 'Réserves et visites'), tab('tab:training', 'Formations'), tab('tab:guests', 'Invités et programme')] },
    { key: 'planning', label: 'Planning', tabs: [tab('view:planning', 'Planning'), tab('phases', 'Étapes et jalons'), tab('baselines', 'Références du planning')] },
    { key: 'risques', label: 'Risques et décisions', tabs: [tab('tab:raid', 'RAID'), tab('tab:decisions', 'Registre des décisions')] },
    { key: 'budget', label: 'Budget et achats', tabs: [tab('tab:finance', 'Budget'), tab('tab:procurement', 'Marchés et achats')] },
    { key: 'documents', label: 'Documents', tabs: [tab('tab:documents', 'Documents'), tab('tab:diagrams', 'Schémas'), tab('tab:forms', 'Formulaires'), tab('tab:surveys', 'Sondages')] },
    { key: 'fiche', label: 'Fiche projet', tabs: [tab('sheet', 'Fiche projet'), tab('history', 'Historique'), tab('tab:flows', 'Automatismes'), tab('tab:trash', 'Éléments supprimés')] },
  ],
};
const entries = [...SHELL_ENTRIES, ...workspaceSections()].map((e) => ({ key: e.key, label: e.label }));
const ACTS: readonly FrameAct[] = ['favorites', 'lock', 'leave'];
const routeOf = (key: string): Route => (key === 'shell:help' ? { kind: 'help' } : { kind: 'section', key });
const find = (q: string, acts = ACTS) => findGestures(q, { entries, project, acts, routeOf });
const exact = (q: string) => find(q).filter((g) => !g.close);

describe('D-1288 : la recherche connaît les nouveautés', () => {
  it.each([
    ['favoris', 'Choisir mes favoris'],
    ['dicter', 'Dicter une tâche'],
    ['tva', 'Choisir un suivi du budget en HT ou en TTC'],
    ['condition', 'Filtrer une liste selon des conditions'],
    ['tous les lundis', 'Faire revenir une tâche (tous les lundis…)'],
    ['verrouiller', 'Verrouiller l’Espace de travail'],
    ['quitter', 'Fermer ou changer d’Espace de travail'],
    ['quoi de neuf', 'Voir les nouveautés'],
    ['étiquettes', 'Mettre des étiquettes sur les tâches'],
    ['liste d’attente', 'Préparer le programme et inviter des personnes'],
    ['valeur acquise', 'Voir la valeur acquise'],
    ['flèches', 'Dessiner un schéma ou un organigramme'],
    ['jalons qui glissent', 'Voir les jalons qui glissent'],
    ['vérifier le planning', 'Vérifier le planning'],
    ['variante du planning', 'Essayer une variante du planning'],
    ['suivre une fiche', 'Suivre une fiche ou copier son lien'],
    ['téléphone', 'Emporter ma journée sur un téléphone'],
    ['vue enregistrée', 'Garder une vue enregistrée de la liste'],
    ['projet d’exemple', 'Ouvrir un projet d’exemple'],
    ['emporter ma journée', 'Emporter ma journée sur un téléphone'],
    ['reprendre ce texte', 'Reprendre un ancien texte'],
    ['relire les envois', 'Vérifier que deux ordinateurs montrent la même chose'],
    ['partager avec l’équipe', 'Partager un projet avec l’équipe'],
  ])('« %s » propose « %s » parmi les trois premiers', (words, label) => {
    expect(exact(words).slice(0, 3).map((g) => g.label)).toContain(label);
  });

  it.each(PORTFOLIO_VIEWS.map((v) => [v.label, v.key] as const))('« %s » mène à sa page en premier', (label, key) => {
    const [first] = exact(label);
    // « Dépendances » est aussi une rubrique du projet, « Arbitrages » et « Priorités » ont leur geste nommé : même page.
    expect(first!.route).toEqual({ kind: 'section', key });
  });

  it('les gestes du cadre ne sont proposés que s’ils sont possibles', () => {
    expect(find('verrouiller', ['favorites', 'leave']).map((g) => g.label)).not.toContain('Verrouiller l’Espace de travail');
    expect(exact('favoris')[0]!.action).toEqual({ kind: 'frame', act: 'favorites' });
    expect(exact('nouveautés')[0]).toMatchObject({ route: { kind: 'help' }, action: { kind: 'news' } });
  });

  /**
   * Garde : un nom écrit entre guillemets dans les nouveautés, depuis la 0.10.9, se trouve par la recherche. Une nouveauté sans geste :
   * ajouter son geste (ou ses mots) dans `gestures.ts`. Ici : boutons communs, valeurs et phrases citées, qui ne sont pas des fonctions à trouver.
   */
  const NOT_A_FUNCTION = new Set(['Voir … de plus', 'Où garder une copie de cet Espace de travail ?', 'Rétablir', 'au moins une', '@', '+', 'Oui', 'Non', 'Planifier et décider', 'Travaux et aménagement', 'Mes temps de la semaine', 'Changer ce choix…', 'Abandonner les modifications', '0,5', '4 h', 'Prendre ce total comme montant', 'Par année', 'si erreur', 'Combien d’actions en retard ?', 'sep=;', '€', 'Rechercher ou demander', 'https://', '9 h - 17 h (pause 12 h - 14 h)']);
  it('chaque nom cité dans les nouveautés depuis la 0.10.9 se trouve', () => {
    const recent = nouveautes.slice(0, nouveautes.indexOf('\n## 0.10.8'));
    const names = [...new Set([...recent.matchAll(/« ([^»]+) »/g)].map((m) => m[1]!.trim()))];
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => !NOT_A_FUNCTION.has(n) && exact(n.replace(/…$/, '')).length === 0)).toEqual([]);
  });
});

describe('D-1287 : les vues du portefeuille sont des rubriques', () => {
  it('chacune a sa place dans le menu, ou sous « Autres vues » là où tout doit se voir sans défiler', () => {
    for (const v of PORTFOLIO_VIEWS) {
      expect(spaceOfEntry(v.key), v.key).toBe('portefeuille');
      for (const style of ['full', 'groups'] as const) {
        const group = spaceMenu('portefeuille', entries, style).find((g) => g.entries.some((e) => e.key === v.key));
        expect(group?.label, `${v.key} ${style}`).toBe('Planifier et décider');
        expect(menuEntryOf(v.key, style)).toBe(v.key);
      }
      // « Liste courte » et « Deux colonnes » : la vue d'ensemble y mène et reste marquée.
      for (const style of ['short', 'columns'] as const) {
        expect(spaceMenu('portefeuille', entries, style).flatMap((g) => g.entries.map((e) => e.key))).not.toContain(v.key);
        expect(menuEntryOf(v.key, style)).toBe('portfolio');
      }
    }
  });
});

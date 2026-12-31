/**
 * UXE-25 (D-1506) — les mots courants qui ne trouvaient rien, ou trouvaient à côté, mènent au bon geste. « Dans un projet » et « hors d'un
 * projet » sont essayés à part : un geste d'un projet n'est proposé hors de lui que dans les derniers projets ouverts.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { projectTabs, workspaceSections } from '../../src/renderer/features/registry';
import { findGestures, isAsked } from '../../src/renderer/features/search/gestures';
import { routeOf, SHELL_ENTRIES } from '../../src/renderer/shell/menu/model';

const def = BUILTIN_METHODS.filter((d) => d.key === 'builtin.simple').at(-1)!;
const noop = () => undefined;
const project: CurrentProjectNav = { projectId: 'p', projectName: 'Essai', groups: projectNavGroups({ def, items: [], moduleTabs: projectTabs(), baselines: true, proposals: false, copy: false }), openTab: noop };
const entries = [...SHELL_ENTRIES, ...workspaceSections()].map((e) => ({ key: e.key, label: e.label }));
const first = (query: string, inProject: boolean) => findGestures(query, { entries, project: inProject ? project : null, routeOf, acts: ['favorites', 'leave'] })[0];

describe('UXE-25 : mots de la recherche', () => {
  it.each([
    ['grouper', 'Trier ou regrouper une liste sur plusieurs colonnes'],
    ['statistiques', 'Mettre un graphique dans le tableau de bord'],
    ['graphique', 'Mettre un graphique dans le tableau de bord'],
    ['doublon', 'Fusionner deux éléments en double'],
    ['liste d’attente', 'Préparer le programme et inviter des personnes'],
    ['enregistrer une réunion', 'Enregistrer le son d’une réunion'],
    ['qui a modifié', 'Voir l’historique du projet'],
    ['deux fiches', 'Passer à la fiche suivante, ou garder la fiche à côté de la liste'],
    ['inviter quelqu’un', 'Planifier une réunion'],
    ['plan', 'Voir le Gantt et ajuster les dates'],
    ['mentionner', 'Commenter une fiche, y mentionner quelqu’un (@)'],
    ['sous-tâche', 'Ranger les lignes de l’arbre à la souris'],
  ])('dans un projet, « %s »', (query, label) => {
    const found = first(query, true);
    expect(found?.label).toBe(label);
    expect(found?.close).toBeUndefined();
  });

  it.each([
    ['grouper', 'Chercher parmi les tâches de tous les projets'],
    ['langue', 'Aide : Changer la langue'],
    ['zoom', 'Changer l’apparence (clair, sombre)'],
    ['statistiques', 'Compter un champ ou le temps passé dans un rapport'],
    ['verrouiller', 'Protéger l’Espace de travail par un mot de passe'],
    ['protéger', 'Protéger l’Espace de travail par un mot de passe'],
    ['chiffrer', 'Protéger l’Espace de travail par un mot de passe'],
    ['enregistrer une réunion', 'Transcrire un enregistrement ou une vidéo'],
    ['micro', 'Dicter une tâche'],
    ['qui a modifié cette fiche', 'Voir qui a changé quoi'],
    ['tâche récurrente', 'Faire revenir une tâche (tous les lundis…)'],
    ['annuler', 'Aide : Annuler un geste'],
    ['inviter quelqu’un', 'Travailler en équipe : créer ou rejoindre'],
    ['version', 'Mettre à jour l’application'],
  ])('hors d’un projet, « %s »', (query, label) => {
    const found = first(query, false);
    expect(found?.label).toBe(label);
    expect(found?.close).toBeUndefined();
  });

  it('menu de départ : « lisser » mène à l’affichage « Lissage » de « Charge » (D-1510)', () => {
    for (const merged of [false, true]) {
      const nav = { ...project, groups: projectNavGroups({ def, items: [], moduleTabs: projectTabs(), baselines: true, proposals: false, copy: false, merged }) };
      const found = findGestures('lisser', { entries, project: nav, routeOf, acts: [] })[0];
      expect([found?.label, found?.route]).toEqual(['Lisser la charge des personnes', { kind: 'project', projectId: 'p', tab: 'tab:leveling' }]);
      expect(found?.where).toContain('Lissage');
    }
  });

  it('un mot seul doit être toute la saisie, une phrase peut en faire partie', () => {
    expect(isAsked('version', 'version')).toBe(true);
    expect(isAsked('version methode', 'version')).toBe(false);
    expect(first('version de la méthode', true)?.label).toBe('Changer la version de la méthode du projet');
    expect(isAsked('je veux deux fiches ouvertes', 'deux fiches')).toBe(true);
    expect(isAsked('', 'version')).toBe(false);
    expect(isAsked('version', undefined)).toBe(false);
  });

  it('avec un mot de passe demandé à l’ouverture, « verrouiller » verrouille d’abord', () => {
    expect(findGestures('verrouiller', { entries, project: null, routeOf, acts: ['lock'] })[0]?.label).toBe('Verrouiller l’Espace de travail');
  });
});

/**
 * S8 de l'audit de simplicité (D-444) — « Rechercher ou demander » : gestes trouvés sans IA à partir d'une phrase, menant à la
 * page qui les porte ; geste absent quand sa page n'existe pas ; rubriques du projet affiché ; question reprise par l'assistant.
 */
import { describe, expect, it } from 'vitest';
import { queryWords } from '../../src/core/ui/request-words';
import { findGestures } from '../../src/renderer/features/search/gestures';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { onAssistantQuestion, requestAssistantQuestion, takeAssistantQuestion } from '../../src/renderer/shell/menu/assistant-request';
import type { Route } from '../../src/renderer/shell/navigation';

const project: CurrentProjectNav = {
  projectId: 'p1',
  projectName: 'Refonte de l’intranet',
  openTab: () => undefined,
  groups: [
    { key: 'tableau', label: 'Tableau de bord', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }, { key: 'tab:reports', label: 'Points d’avancement' }] },
    { key: 'taches', label: 'Tâches', tabs: [{ key: 'view:actions', label: 'Actions' }, { key: 'view:kanban', label: 'Kanban' }] },
    { key: 'planning', label: 'Planning', tabs: [{ key: 'view:planning', label: 'Planning' }, { key: 'phases', label: 'Étapes et jalons' }, { key: 'baselines', label: 'Références du planning' }] },
    { key: 'risques', label: 'Risques et décisions', tabs: [{ key: 'tab:raid', label: 'RAID' }, { key: 'tab:decisions', label: 'Registre des décisions' }] },
    { key: 'fiche', label: 'Fiche projet', tabs: [{ key: 'sheet', label: 'Fiche projet' }, { key: 'history', label: 'Historique' }] },
  ],
};
const entries = [
  { key: 'shell:my-work', label: 'Mon travail' },
  { key: 'shell:projects', label: 'Projets' },
  { key: 'assistant-ia', label: 'Assistant IA' },
  { key: 'backup', label: 'Sauvegarde et restauration' },
  { key: 'providers', label: 'Services d’IA' },
  { key: 'apparence', label: 'Apparence' },
];
const routeOf = (key: string): Route => ({ kind: 'section', key });
const find = (q: string, withProject = true) => findGestures(q, { entries, project: withProject ? project : null, routeOf });

describe('S8 — gestes trouvés sans IA', () => {
  it('une phrase mène au geste et à sa page dans le projet affiché', () => {
    const [risque] = find('ajouter un risque');
    expect(risque).toMatchObject({ label: 'Ajouter un risque', route: { kind: 'project', projectId: 'p1', tab: 'tab:raid' } });
    expect(risque!.where).toBe('Projet « Refonte de l’intranet » › Risques et décisions › RAID');
    expect(find('exporter vers MS Project')[0]).toMatchObject({ label: 'Exporter vers MS Project', route: { tab: 'view:planning' } });
    expect(find('Clôturer le projet')[0]).toMatchObject({ label: 'Clôturer le projet', route: { tab: 'sheet' } });
    expect(find('gantt')[0]!.route).toEqual({ kind: 'project', projectId: 'p1', tab: 'view:planning' });
  });

  it('casse, accents, pluriel et mots voisins', () => {
    expect(find('CLOTURE')[0]!.label).toBe('Clôturer le projet');
    expect(find('décisions').map((g) => g.label)).toContain('Enregistrer une décision');
    expect(find('baseline')[0]!.route).toMatchObject({ tab: 'baselines' });
    expect(queryWords('Je veux ajouter des risques')).toEqual(['ajouter', 'risque']);
  });

  it('un geste dont la page manque n’est jamais proposé', () => {
    expect(find('budget').map((g) => g.label)).not.toContain('Ajouter une ligne budgétaire');
    expect(find('réunion').some((g) => g.label === 'Planifier une réunion')).toBe(false);
    // Hors d'un projet : aucun geste de projet.
    expect(find('ajouter un risque', false)).toEqual([]);
  });

  it('rubriques du projet et de l’application, gestes de l’application', () => {
    expect(find('kanban').map((g) => g.label)).toContain('Ouvrir « Kanban »');
    expect(find('sauvegarde', false)[0]).toMatchObject({ label: 'Faire ou restaurer une sauvegarde', where: 'Paramètres › Sauvegarde et restauration', route: { kind: 'section', key: 'backup' } });
    expect(find('chatgpt', false).map((g) => g.label)).toContain('Brancher l’assistant IA');
    expect(find('thème sombre', false)[0]!.route).toEqual({ kind: 'section', key: 'apparence' });
  });

  it('les gestes dont le nom contient les mots passent avant ceux d’un mot voisin ; six au plus ; rien pour une lettre', () => {
    const r = find('planning');
    expect(r.length).toBeLessThanOrEqual(6);
    expect(r[0]!.label).toMatch(/planning/i);
    expect(find('a')).toEqual([]);
    expect(find('le la les')).toEqual([]);
  });
});

describe('S8 — question recopiée dans l’assistant', () => {
  it('une seule question en attente, reprise une fois', () => {
    requestAssistantQuestion('  Qu’est-ce qui est en retard ?  ');
    expect(takeAssistantQuestion()).toBe('Qu’est-ce qui est en retard ?');
    expect(takeAssistantQuestion()).toBeNull();
    requestAssistantQuestion('   ');
    expect(takeAssistantQuestion()).toBeNull();
  });

  it('question en attente oubliée après 15 secondes ; conversation affichée : reçue tout de suite, rien en attente', () => {
    requestAssistantQuestion('Les risques ?', 1_000);
    expect(takeAssistantQuestion(17_000)).toBeNull();
    const recues: string[] = [];
    const retirer = onAssistantQuestion((q) => recues.push(q));
    requestAssistantQuestion('Les décisions en attente ?');
    expect(recues).toEqual(['Les décisions en attente ?']);
    expect(takeAssistantQuestion()).toBeNull();
    retirer();
    requestAssistantQuestion('Après');
    expect(recues).toHaveLength(1);
    expect(takeAssistantQuestion()).toBe('Après');
  });
});

describe('S8 : projet affiché publié pour la fenêtre ouverte', () => {
  it('prévient seulement quand le projet ou son menu change ; instantané stable ; ouverture toujours la plus récente', async () => {
    const { currentProjectNav, publishProjectNav, subscribeProjectNav } = await import('../../src/renderer/features/projects/current-project-nav');
    let calls = 0;
    const off = subscribeProjectNav(() => calls++);
    const opened: string[] = [];
    publishProjectNav({ ...project, openTab: (t) => opened.push(`a:${t}`) });
    const first = currentProjectNav();
    publishProjectNav({ ...project, openTab: (t) => opened.push(`b:${t}`) });
    expect(calls).toBe(1);
    expect(currentProjectNav()).toBe(first);
    first!.openTab('tab:raid');
    expect(opened).toEqual(['b:tab:raid']);
    publishProjectNav({ ...project, projectName: 'Autre nom', openTab: () => undefined });
    expect(calls).toBe(2);
    publishProjectNav(null);
    expect(currentProjectNav()).toBeNull();
    expect(calls).toBe(3);
    off();
  });
});

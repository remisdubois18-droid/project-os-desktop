/**
 * Chantier U3 de l'audit du 18/12/2026 — « La recherche comprend le débutant » :
 * - TRV-01 : hors d'un projet, les gestes du projet récent sont proposés, son nom dans le chemin ; les exemples écrits sous le
 *   champ répondent partout ;
 * - TRV-03 : mots voisins du débutant (créer, nouveau, tâche, copie de sécurité, compte rendu, ordre du jour) ; « planning »
 *   propose d'abord la page « Planning » ; trois mots dont un seul manque suffisent ;
 * - GES-03 : « risques » met les éléments de ce genre avant les gestes.
 */
import { describe, expect, it } from 'vitest';
import { asksForGenre, findGestures, SAME_AS } from '../../src/renderer/features/search/gestures';
import { SEARCH_INTRO } from '../../src/renderer/features/search/search-messages';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import type { Route } from '../../src/renderer/shell/navigation';

const project: CurrentProjectNav = {
  projectId: 'p1',
  projectName: 'Refonte de l’intranet',
  openTab: () => undefined,
  groups: [
    { key: 'tableau', label: 'Tableau de bord', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }, { key: 'tab:reports', label: 'Points d’avancement' }] },
    { key: 'taches', label: 'Tâches', tabs: [{ key: 'view:actions', label: 'Actions' }, { key: 'view:kanban', label: 'Kanban' }] },
    { key: 'planning', label: 'Planning', tabs: [{ key: 'view:planning', label: 'Planning' }, { key: 'phases', label: 'Étapes et jalons' }] },
    { key: 'risques', label: 'Risques et décisions', tabs: [{ key: 'tab:raid', label: 'Risques et points ouverts' }, { key: 'tab:decisions', label: 'Registre des décisions' }] },
    { key: 'reunions', label: 'Réunions et communication', tabs: [{ key: 'tab:meetings', label: 'Réunions' }] },
    { key: 'budget', label: 'Budget et achats', tabs: [{ key: 'tab:finance', label: 'Budget' }] },
    { key: 'documents', label: 'Documents', tabs: [{ key: 'tab:imports', label: 'Imports' }] },
    { key: 'fiche', label: 'Fiche projet', tabs: [{ key: 'sheet', label: 'Fiche projet' }, { key: 'history', label: 'Historique' }] },
  ],
};
const { openTab: _ignored, ...recent } = project;
const entries = [
  { key: 'shell:my-work', label: 'Mon travail' },
  { key: 'shell:projects', label: 'Projets' },
  { key: 'backup', label: 'Sauvegarde et restauration' },
  { key: 'imports', label: 'Imports' },
  { key: 'apparence', label: 'Apparence' },
];
const routeOf = (key: string): Route => ({ kind: 'section', key });
const inProject = (q: string) => findGestures(q, { entries, project, routeOf });
const fromMyWork = (q: string, withRecent = true) => findGestures(q, { entries, project: null, recent: withRecent ? recent : null, routeOf });
const first = (r: { label: string }[]) => r[0]?.label;

describe('U3 / TRV-01 — gestes de projet hors d’un projet', () => {
  it('depuis « Mon travail », les gestes du projet récent, son nom dans le chemin', () => {
    for (const q of ['ajouter un risque', 'nouveau risque', 'budget', 'planning', 'gantt', 'ajouter une tâche', 'nouvelle tâche', 'compte rendu', 'préparer la réunion']) {
      const r = fromMyWork(q);
      expect(r.length, q).toBeGreaterThan(0);
      expect(r[0]!.route, q).toMatchObject({ kind: 'project', projectId: 'p1' });
      expect(r[0]!.where, q).toMatch(/^Projet « Refonte de l’intranet » › /);
    }
    expect(fromMyWork('ajouter un risque')[0]).toMatchObject({ label: 'Ajouter un risque', where: 'Projet « Refonte de l’intranet » › Risques et décisions › Risques et points ouverts', route: { tab: 'tab:raid' } });
  });

  it('aucun projet récent : aucun geste de projet, les gestes de l’application restent', () => {
    expect(fromMyWork('ajouter un risque', false)).toEqual([]);
    expect(first(fromMyWork('sauvegarde', false))).toBe('Faire ou restaurer une sauvegarde');
  });

  it('les exemples d’actions écrits sous le champ répondent même sans projet', () => {
    const examples = [...SEARCH_INTRO.matchAll(/« ([^»]+) »/g)].map((m) => m[1]!.trim());
    expect(examples).toEqual(['créer un projet', 'faire une sauvegarde', 'risques', 'en retard']);
    expect(first(fromMyWork('créer un projet', false))).toBe('Créer un projet');
    expect(first(fromMyWork('faire une sauvegarde', false))).toBe('Faire ou restaurer une sauvegarde');
  });

  it('hors d’un projet, à score égal, les gestes de l’application passent avant ceux du projet récent', () => {
    const r = fromMyWork('importer');
    expect(r.findIndex((g) => g.label.startsWith('Importer un fichier'))).toBeLessThan(r.findIndex((g) => g.label === 'Importer dans le projet'));
    const d = inProject('importer');
    expect(d.findIndex((g) => g.label === 'Importer dans le projet')).toBeLessThan(d.findIndex((g) => g.label.startsWith('Importer un fichier')));
  });
});

describe('U3 / TRV-03 — les mots du débutant', () => {
  it('créer, nouveau, noter, saisir disent « ajouter » ; tâche dit « action »', () => {
    for (const q of ['créer un risque', 'nouveau risque', 'noter un risque', 'saisir un risque', 'ajouter un risque']) expect(first(inProject(q)), q).toBe('Ajouter un risque');
    for (const q of ['ajouter une tâche', 'nouvelle tâche', 'créer une action']) expect(first(inProject(q)), q).toBe('Ajouter une action');
    expect(first(inProject('ajouter une décision'))).toBe('Enregistrer une décision');
    expect(first(inProject('nouveau projet'))).toBe('Créer un projet');
    expect(SAME_AS.every((g) => new Set(g).size === g.length)).toBe(true);
  });

  it('copie de sécurité, compte rendu, ordre du jour, préparer la réunion', () => {
    expect(first(fromMyWork('copie de sécurité', false))).toBe('Faire ou restaurer une sauvegarde');
    expect(first(inProject('compte rendu'))).toBe('Rédiger le compte rendu d’une réunion');
    expect(inProject('compte rendu').map((g) => g.label)).not.toContain('Planifier une réunion');
    expect(first(inProject('ordre du jour'))).toBe('Préparer une réunion et son ordre du jour');
    expect(first(inProject('préparer la réunion'))).toBe('Préparer une réunion et son ordre du jour');
    for (const g of inProject('compte rendu')) expect(g.route).toMatchObject({ tab: 'tab:meetings' });
  });

  it('« planning » ouvre d’abord la page Planning, avant les gestes savants', () => {
    expect(first(inProject('planning'))).toBe('Ouvrir « Planning »');
    expect(first(fromMyWork('planning'))).toBe('Ouvrir « Planning »');
    expect(first(inProject('budget'))).toBe('Ouvrir « Budget »');
    expect(inProject('budget').map((g) => g.label)).toContain('Ajouter une ligne budgétaire');
  });

  it('trois mots ou plus : un geste qui en a tous sauf un est proposé, après les autres', () => {
    const r = inProject('ajouter un risque important');
    expect(first(r)).toBe('Ajouter un risque');
    // Deux mots : tous doivent répondre (pas de bruit).
    expect(inProject('risque lundi')).toEqual([]);
    expect(inProject('ajouter rapidement un risque important')).toEqual([]);
  });
});

describe('U3 / GES-03 — un genre tapé met les éléments en tête', () => {
  it('le mot tapé est le genre d’un élément trouvé, au singulier ou au pluriel', () => {
    expect(asksForGenre('risques', ['Risque'])).toBe(true);
    expect(asksForGenre('Les décisions', ['Décision', 'Risque'])).toBe(true);
    expect(asksForGenre('tâches', ['Action'])).toBe(true);
    expect(asksForGenre('en retard', ['Action'])).toBe(false);
    expect(asksForGenre('migration', ['Risque'])).toBe(false);
    expect(asksForGenre('risques', [])).toBe(false);
    // Libellés d'une pièce jointe ou d'une version : jamais lus comme un genre par la fenêtre (elle ne passe que les éléments).
    expect(asksForGenre('contrat', ['Action'])).toBe(false);
  });
});

describe('U3 / TRV-01 — dernier projet affiché retenu pour la session', () => {
  it('retenu à la publication, gardé quand la page se démonte, oublié sur demande', async () => {
    const nav = await import('../../src/renderer/features/projects/current-project-nav');
    nav.forgetLastProjectNav();
    expect(nav.lastProjectNav()).toBeNull();
    nav.publishProjectNav(project);
    nav.publishProjectNav(null);
    expect(nav.currentProjectNav()).toBeNull();
    expect(nav.lastProjectNav()).toEqual(recent);
    nav.forgetLastProjectNav();
    expect(nav.lastProjectNav()).toBeNull();
  });
});

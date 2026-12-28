/**
 * D-812 à D-814 (audit « trouver en quelques secondes ») : les demandes restées sans réponse en trouvent une ; le guide se cherche par
 * partie, avec les repères de la page ; les réglages des rappels se demandent d'ailleurs ; « Annuler » dit où il mène.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { missingRaidParts } from '../../src/core/raid/config';
import { PROJECT_SPACES } from '../../src/core/spaces/catalog';
import { SPACE_NAMES, findGestures } from '../../src/renderer/features/search/gestures';
import { GUIDE_CHAPTERS, chapterLabel } from '../../src/renderer/features/help/guide-help';
import { guideParts, searchGuide } from '../../src/renderer/features/help/guide-search';
import { Markdown } from '../../src/renderer/features/help/markdown';
import { statusButtonLabel } from '../../src/renderer/features/projects/SheetJumps';
import type { CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { onReminderSettings, requestReminderSettings, takeReminderSettings } from '../../src/renderer/shell/menu/reminders-request';
import type { Route } from '../../src/renderer/shell/navigation';

const project: CurrentProjectNav = {
  projectId: 'p1',
  projectName: 'Paie',
  openTab: () => undefined,
  addSpace: () => undefined,
  groups: [
    { key: 'tableau', label: 'Tableau de bord', tabs: [{ key: 'cockpit', label: 'Tableau de bord' }] },
    { key: 'taches', label: 'Tâches', tabs: [{ key: 'view:actions', label: 'Actions' }] },
    { key: 'planning', label: 'Planning', tabs: [{ key: 'view:planning', label: 'Planning' }] },
    { key: 'risques', label: 'Risques et décisions', tabs: [{ key: 'tab:raid', label: 'RAID' }] },
    { key: 'fiche', label: 'Fiche projet', tabs: [{ key: 'sheet', label: 'Fiche projet' }] },
  ],
};
const entries = [
  ['shell:my-work', 'Mon travail'],
  ['shell:projects', 'Projets'],
  ['all-tasks', 'Toutes les tâches'],
  ['workload', 'Charge'],
  ['people', 'Personnes'],
  ['studio', 'Méthodes'],
  ['shell:help', 'Aide'],
  ['apparence', 'Apparence'],
  ['workdays', 'Mes jours de travail'],
].map(([key, label]) => ({ key: key!, label: label! }));
const routeOf = (key: string): Route => ({ kind: 'section', key });
const find = (q: string, p: CurrentProjectNav | null = project) => findGestures(q, { entries, project: p, routeOf });

describe('D-812 — « Rechercher ou demander »', () => {
  it.each(['changer la date d’une tâche', 'tâche bloquée', 'noter une dépense', 'joindre un fichier', 'temps passé', 'clore un projet', 'imprimer le planning', 'mode sombre', 'ajouter un champ', 'régler les rappels', 'ajouter une rubrique', 'réserver une salle', 'heure par heure', 'ajouter une personne'])(
    '« %s » trouve un geste qui répond à tous les mots',
    (q) => {
      const found = find(q);
      expect(found.length).toBeGreaterThan(0);
      expect(found.some((g) => !g.close)).toBe(true);
    },
  );

  it('une demande à moitié comprise donne au plus quatre gestes, marqués « au plus proche » ; des mots inconnus ne donnent rien', () => {
    const found = find('risque xylophone');
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(4);
    expect(found.every((g) => g.close)).toBe(true);
    expect(find('xylophone')).toEqual([]);
    // Un mot trop courant ne suffit pas.
    expect(find('ajouter xylophone')).toEqual([]);
  });

  it('une rubrique absente est proposée, cochée d’avance ; jamais sans projet modifiable', () => {
    const budget = find('budget').find((g) => g.action?.kind === 'add-space');
    expect(budget?.action).toEqual({ kind: 'add-space', space: 'budget' });
    expect(find('budget', { ...project, addSpace: undefined }).some((g) => g.action?.kind === 'add-space')).toBe(false);
    expect(find('budget', null).some((g) => g.action?.kind === 'add-space')).toBe(false);
  });

  it('RAID présent sans type de risque : la rubrique est proposée, pas le geste qui ne mènerait à rien', () => {
    const bare = { ...project, raidMissing: ['risks', 'problems'] as const };
    const found = find('ajouter un risque', bare);
    expect(found.map((g) => g.label)).toContain('Ajouter la rubrique « Risques »');
    expect(found.map((g) => g.label)).not.toContain('Ajouter un risque');
    expect(find('hypothèse', bare).map((g) => g.label)).toContain('Noter une hypothèse');
    expect(find('tous xylophone')).toEqual([]);
  });

  it('les rubriques à ajouter portent le nom du catalogue', () => {
    const labels = Object.fromEntries(PROJECT_SPACES.map((s) => [s.id, s.label]));
    for (const [id, name] of Object.entries(SPACE_NAMES)) expect(name, id).toBe(labels[id]);
  });

  it('les parties absentes de RAID sont celles que le catalogue dit absentes', () => {
    for (const { definition: def } of METHOD_LIBRARY as unknown as { definition: Parameters<typeof missingRaidParts>[0] }[]) {
      const absent = PROJECT_SPACES.filter((s) => ['risks', 'problems', 'assumptions'].includes(s.id) && !s.isPresent(def, def.key)).map((s) => s.id);
      expect(missingRaidParts(def), def.key).toEqual(absent);
    }
  });

  it('« Régler » se demande d’ailleurs, une seule fois, et s’oublie après 15 secondes', () => {
    let heard = 0;
    const stop = onReminderSettings(() => heard++);
    requestReminderSettings(1_000);
    expect(heard).toBe(1);
    expect(takeReminderSettings(2_000)).toBe(true);
    expect(takeReminderSettings(2_000)).toBe(false);
    requestReminderSettings(1_000);
    expect(takeReminderSettings(20_000)).toBe(false);
    stop();
    requestReminderSettings(1_000);
    expect(heard).toBe(2);
    takeReminderSettings(1_000);
  });
});

describe('D-813 — chercher dans le guide', () => {
  const parts = GUIDE_CHAPTERS.flatMap(guideParts);

  it('chaque repère trouvé existe dans la page du chapitre', () => {
    for (const c of GUIDE_CHAPTERS) {
      const html = renderToStaticMarkup(createElement(Markdown, { source: c.text }));
      const known = new Set([...html.matchAll(/data-anchor="([^"]*)"/g)].map((m) => m[1]));
      const missing = guideParts(c).filter((p) => p.anchor !== null && !known.has(p.anchor.replace(/&/g, '&amp;')));
      expect(missing.map((p) => p.anchor), c.file).toEqual([]);
    }
  });

  it('trouve la bonne partie, titre d’abord', () => {
    const { hits, exact } = searchGuide(parts, 'recalculer le planning');
    expect(exact).toBe(true);
    expect(hits[0]!.file).toContain('20-');
    expect(searchGuide(parts, 'clôturer un projet').hits[0]!.file).toContain('05-');
    expect(hits.length).toBeLessThanOrEqual(12);
  });

  it('sans réponse à tous les mots, donne le plus proche et le dit ; rien pour un mot inconnu ou une saisie vide', () => {
    const near = searchGuide(parts, 'corbeille xylophone');
    expect(near.exact).toBe(false);
    expect(near.hits.length).toBeGreaterThan(0);
    expect(searchGuide(parts, 'xylophone').hits).toEqual([]);
    expect(searchGuide(parts, '  ').hits).toEqual([]);
  });

  it('un chapitre dit d’abord ce qu’il explique', () => {
    expect(chapterLabel('5. Phases et jalons')).toBe('Phases et jalons (chapitre 5)');
    expect(chapterLabel('Lexique')).toBe('Lexique');
  });
});

describe('D-814 — bouton de statut', () => {
  it('« Annuler » dit le statut où il mène ; les autres boutons restent ceux de la méthode', () => {
    expect(statusButtonLabel('Annuler', 'Annulée')).toBe('Passer à « Annulée »');
    expect(statusButtonLabel('Annuler la commande', 'Annulée')).toBe('Annuler la commande');
    expect(statusButtonLabel('Terminer', 'Terminée')).toBe('Terminer');
    expect(statusButtonLabel('Annuler', undefined)).toBe('Annuler');
  });
});

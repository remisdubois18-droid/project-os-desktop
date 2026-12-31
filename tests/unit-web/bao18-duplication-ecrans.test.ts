/**
 * BAO-18, étape B — rendu statique de la fenêtre « Dupliquer un projet… » (accessibilité vérifiée au rendu statique ; lecteur d'écran non essayé) : focus
 * initial sur le choix du projet, types en cases à cocher nommées, dates dans un groupe nommé avec son aide, ce qui est dupliqué et ce qui ne l'est jamais
 * dit avant le clic, phrase d'un refus dans une région `alert`, avancement `progressbar` + région `status`, bilan exact (complet, arrêté, refusé).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Project, ProjectSummary } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { copyableTypes, SOURCE_LENT_HERE } from '../../src/core/domain/project-copy';
import { ProjectCopyDialog, ProjectCopyForm, RunPanel, type ProjectCopyFormProps } from '../../src/renderer/features/projects/project-copy/ProjectCopyDialog';
import * as M from '../../src/renderer/features/projects/project-copy/project-copy-messages';
import type { ProjectCopyResult } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { copyCandidates, type ProjectCopyRun } from '../../src/renderer/features/projects/project-copy/use-project-copy';

const noop = () => undefined;
const summary = (id: string, name: string, over: Partial<ProjectSummary> = {}) => ({ id, name, status: 'active', methodKey: 'builtin.phases', ...over }) as unknown as ProjectSummary;
const types = copyableTypes(phasesMethod.objectTypes as ObjectTypeDef[]);
const form = (over: Partial<ProjectCopyFormProps> = {}) =>
  renderToStaticMarkup(
    createElement(ProjectCopyForm, {
      candidates: [summary('p1', 'Refonte'), summary('p2', 'Ancien', { status: 'archived' })],
      sourceId: 'p1',
      onChoose: noop,
      problem: '',
      loading: false,
      showOptions: true,
      name: 'Copie de Refonte',
      onName: noop,
      types,
      unchecked: new Set(['decision']),
      onUnchecked: noop,
      mode: 'shift',
      onMode: noop,
      days: '7',
      onDays: noop,
      startOn: '',
      onStartOn: noop,
      ...over,
    }),
  );
const skipped = { notChosen: 0, archived: 0, labelsUnused: 0, parentsAtRoot: 0, refsCleared: 0, requiredDatesKept: 0, linksOutside: 0, linksOtherKind: 0, projectRefsCleared: 0, factsCleared: 0, factsKept: 0, runsheetsLeft: 0 };
const result = (over: Partial<ProjectCopyResult> = {}): ProjectCopyResult => ({
  project: { id: 'n1', name: 'Copie de Refonte' } as Project,
  stopped: false,
  failure: null,
  phasesDone: 1,
  phasesTotal: 1,
  labelsDone: 1,
  labelsTotal: 1,
  itemsDone: 4,
  itemsTotal: 4,
  schedulingDone: 0,
  peopleLeftOut: [],
  refsDone: 1,
  refsTotal: 1,
  linksDone: 2,
  linksTotal: 2, runsheetsDone: 0, runsheetsTotal: 0, runsheetsRefused: 0,
  skipped,
  complete: true,
  ...over,
});
const run = (over: Partial<ProjectCopyRun>): ProjectCopyRun => ({ phase: 'form', progress: null, result: null, refusal: null, start: async () => undefined, stop: noop, ...over });

describe('la fenêtre « Dupliquer un projet… »', () => {
  it('à l’ouverture : titre, choix du projet avec le focus initial, aide du modèle, projets clos ou archivés proposés', () => {
    const html = renderToStaticMarkup(createElement(ProjectCopyDialog, { projects: [summary('p1', 'Refonte'), summary('p2', 'Ancien', { status: 'archived' })], onClose: noop, onOpen: noop }));
    expect(html).toContain('Dupliquer un projet');
    expect(html).toMatch(/<select[^>]*data-autofocus=""[^>]*data-testid="project-copy-source"/);
    expect(html).toContain('<label for="project-copy-source"');
    expect(html).toContain('Ancien (archivé)');
    expect(html).toContain(M.PROJECT_COPY_MODEL_HELP);
    // Rien de choisi : « Dupliquer » est inactif.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*data-testid="project-copy-submit"/);
  });
  it('seuls les projets supprimés ne sont pas proposés ; une copie partielle ou rendue reste, la fenêtre dit pourquoi', () => {
    const list = copyCandidates([summary('a', 'A'), summary('b', 'B', { deletedAt: '2026-01-01T00:00:00.000Z' }), summary('c', 'C', { copy: true })]);
    expect(list.map((p) => p.id)).toEqual(['a', 'c']);
  });
  it('types en cases nommées (réunions jamais proposées), décochage gardé ; dates dans un groupe nommé avec son aide', () => {
    const html = form();
    expect(html).toContain('<legend>Éléments à dupliquer</legend>');
    expect(html).toContain('data-testid="project-copy-type-action"');
    expect(html).not.toContain('data-testid="project-copy-type-reunion"');
    expect(html).toContain('<input type="checkbox" data-testid="project-copy-type-action" checked=""/>');
    expect(html).toContain('<input type="checkbox" data-testid="project-copy-type-decision"/>');
    expect(html).toContain('role="radiogroup" aria-describedby="project-copy-dates-help"');
    expect(html).toContain('<legend>Dates</legend>');
    expect(html).toMatch(/<input type="radio"[^>]*data-testid="project-copy-dates-shift"[^>]*checked=""/);
    expect(html).toContain('aria-label="Décaler les dates de (jours du calendrier)"');
    expect(html).toContain(M.PROJECT_COPY_DATES_HELP);
  });
  it('ce qui est dupliqué et ce qui ne l’est jamais est dit avant le clic, comme le « tout ou rien »', () => {
    const html = form();
    for (const t of [...M.PROJECT_COPY_COPIED, ...M.PROJECT_COPY_NEVER]) expect(html).toContain(t);
    expect(html).toContain('Les statuts et l’avancement réel : chaque élément part au statut de départ.');
    expect(html).toContain('Les dépendances vers un autre projet et les liens d’un autre genre.');
    expect(html).toContain(M.PROJECT_COPY_ALL_OR_NOTHING);
  });
  it('un refus est dit dans une région `alert` et les options sont cachées', () => {
    const html = form({ problem: SOURCE_LENT_HERE, showOptions: false });
    expect(html).toContain('role="alert"');
    expect(html).toContain(SOURCE_LENT_HERE);
    expect(html).not.toContain('Éléments à dupliquer');
  });
  it('avancement : barre `progressbar` nommée et région `status`', () => {
    const html = renderToStaticMarkup(createElement(RunPanel, { run: run({ phase: 'running', progress: { stage: 'items', itemsDone: 2, itemsTotal: 4 } }), name: 'X' }));
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-label="Duplication en cours : 2 éléments sur 4"');
    expect(html).toContain('role="status"');
  });
});

describe('le bilan', () => {
  it('complet : ce qui est créé, puis ce qui n’est pas copié', () => {
    expect(M.projectCopyOutcome(result(), 'X')).toBe('Le projet « Copie de Refonte » est créé : 4 éléments, 2 dépendances, 1 fin d’étape prévue.');
    const s = M.projectCopyOutcome(result({ skipped: { ...skipped, notChosen: 2, linksOutside: 1, parentsAtRoot: 1, requiredDatesKept: 2 } }), 'X');
    expect(s).toContain('2 éléments de types non cochés (ou réunions) ne sont pas dupliqués.');
    expect(s).toContain('1 dépendance vers un autre projet ou un élément non dupliqué n’est pas reprise.');
    expect(s).toContain('1 élément est rangé à la racine : leur parent n’est pas dupliqué.');
    expect(s).toContain('2 dates obligatoires sont gardées : elles ne se vident pas.');
  });
  it('jours de travail illisibles du projet d’origine (D-1367) : dit au bilan', () => {
    expect(M.projectCopyOutcome(result({ workdaysUnread: true }), 'X')).toContain(M.WORKDAYS_UNREAD);
  });
  it('cartes archivées et étiquettes non posées : dites au bilan, au singulier comme au pluriel', () => {
    const one = M.projectCopyOutcome(result({ skipped: { ...skipped, archived: 1, labelsUnused: 1 } }), 'X');
    expect(one).toContain('1 carte archivée du tableau n’est pas dupliquée.');
    expect(one).toContain('1 étiquette posée sur aucun élément dupliqué n’est pas recréée.');
    const many = M.projectCopyOutcome(result({ skipped: { ...skipped, archived: 3, labelsUnused: 2 } }), 'X');
    expect(many).toContain('3 cartes archivées du tableau ne sont pas dupliquées.');
    expect(many).toContain('2 étiquettes posées sur aucun élément dupliqué ne sont pas recréées.');
    expect(M.PROJECT_COPY_NEVER).toContain('Les cartes archivées du tableau.');
  });
  it('noms laissés vides : combien et où, trois endroits au plus', () => {
    expect(M.projectCopyOutcome(result({ peopleLeftOut: [{ name: 'Helene Petit', on: 'Recenser' }] }), 'X')).toContain(
      '1 nom de personne n’est pas repris : il ressemble à un autre nom de votre liste des personnes. À choisir vous-même : « Helene Petit » (« Recenser »).',
    );
    const many = M.projectCopyOutcome(result({ peopleLeftOut: ['A', 'B', 'C', 'D', 'E'].map((on) => ({ name: 'Helene Petit', on })) }), 'X');
    expect(many).toContain('« Helene Petit » (« C »), et 2 autres endroits.');
  });
  it('arrêté : projet en partie créé, à ouvrir ; source inchangée', () => {
    expect(M.projectCopyOutcome(result({ complete: false, stopped: true, itemsDone: 1, linksDone: 0 }), 'X')).toBe(
      'La duplication est arrêtée : 1 éléments sur 4 sont faits, 0 dépendances sur 2. Le projet « Copie de Refonte » existe en partie : ouvrez-le pour le compléter ou le supprimer. Le projet d’origine n’a pas changé.',
    );
  });
  it('refusé à la création : rien n’est écrit', () => {
    expect(M.projectCopyOutcome(result({ project: null, complete: false, failure: { stage: 'project', message: 'Refusé.', code: 'FORBIDDEN' } }), 'X')).toBe('Le projet n’a pas été créé : Refusé. Rien n’a été écrit.');
  });
  it('mots simples : ni « workflow », ni « template », ni « clone »', () => {
    const all = Object.values(M).filter((v) => typeof v === 'string' || Array.isArray(v)).flat().join(' ');
    for (const word of ['workflow', 'template', 'clone', 'cloner']) expect(all.toLowerCase()).not.toContain(word);
  });
});

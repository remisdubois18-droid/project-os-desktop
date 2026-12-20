/**
 * Mandat D-288, tranche x-e, étape x-e-rex (EXT-E4) — encart « Enseignements des projets clos de cette méthode » de l'assistant de
 * création : règle de lecture (`readClosedLessons`, `isLessonDocument`) sur des lectures simulées, et vue (`ClosedLessonsView`) en
 * rendu statique. Données fictives. Le filtre par droits réel est essayé en intégration (`mandat-x-e.test.ts`), le geste en e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { DocumentSummary } from '../../src/core/contracts/api/documents';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import {
  ClosedLessonsView,
  isLessonDocument,
  LESSONS_FAILED,
  LESSONS_NONE,
  readClosedLessons,
  type ClosedLesson,
} from '../../src/renderer/features/projects/NewProjectWizard';

const projet = (id: string, name: string, status: string, updatedAt: string, extra: Partial<ProjectSummary> = {}) =>
  ({ id, name, methodKey: 'builtin.simple', status, updatedAt, ...extra }) as unknown as ProjectSummary;
const doc = (id: string, ref: string, title: string, extra: Partial<DocumentSummary> = {}) =>
  ({ item: { id, ref, title }, templateName: null, currentVersion: 1, archived: false, updatedAt: '2026-12-01', ...extra }) as unknown as DocumentSummary;

describe('x-e-rex — règle de lecture des enseignements', () => {
  it('mots reconnus dans le titre ou le modèle, accents et casse ignorés ; les autres documents écartés', () => {
    for (const t of ['Bilan de projet', 'REX bascule', 'Retour d’expérience', "Retour d'experience atelier"])
      expect([t, isLessonDocument(doc('d', 'DOC-1', t))]).toEqual([t, true]);
    // Relance 1 (Q-x-e-2, réponse du propriétaire du 2026-12-10) : bilans et REX seulement.
    for (const t of ['Cahier des charges', 'Bilanciel', 'Rexpédition', 'Enseignements du lot 2', 'Registre des enseignements']) expect([t, isLessonDocument(doc('d', 'DOC-1', t))]).toEqual([t, false]);
    expect(isLessonDocument(doc('d', 'DOC-1', 'Synthèse', { templateName: 'Bilan de projet (modèle générique)' }))).toBe(true);
  });

  it('projets clos ou archivés de la même méthode seulement, les plus récents d’abord ; sans droit de lister : absent ; pas de version, archivé : écarté', async () => {
    const asked: string[] = [];
    const lessons = await readClosedLessons('builtin.simple', {
      projects: async () => [
        projet('p1', 'Paie fictive', 'closed', '2026-11-01'),
        projet('p2', 'Archives fictives', 'archived', '2026-12-01'),
        projet('p3', 'Projet en cours', 'active', '2026-12-05'),
        projet('p4', 'Autre méthode', 'closed', '2026-12-05', { methodKey: 'library.services' }),
        projet('p5', 'Projet supprimé', 'closed', '2026-12-06', { deletedAt: '2026-12-07' } as Partial<ProjectSummary>),
        projet('p6', 'Projet caché', 'closed', '2026-12-08'),
      ],
      documents: async (id) => {
        asked.push(id);
        if (id === 'p6') return null;
        if (id === 'p1') return [doc('d1', 'DOC-1', 'Bilan de projet'), doc('d2', 'DOC-2', 'REX sans fichier', { currentVersion: null }), doc('d3', 'DOC-3', 'Bilan archivé', { archived: true })];
        return [doc('d4', 'DOC-1', 'REX — bascule de nuit', { currentVersion: 2 }), doc('d5', 'DOC-2', 'Plan de transition')];
      },
    });
    expect(asked).toEqual(['p6', 'p2', 'p1']);
    expect(lessons.map((l) => [l.projectName, l.ref, l.title, l.version])).toEqual([
      ['Archives fictives', 'DOC-1', 'REX — bascule de nuit', 2],
      ['Paie fictive', 'DOC-1', 'Bilan de projet', 1],
    ]);
  });

  it('au plus `max` enseignements, et aucune lecture au-delà', async () => {
    const asked: string[] = [];
    const lessons = await readClosedLessons(
      'builtin.simple',
      {
        projects: async () => [projet('p1', 'Un', 'closed', '2026-12-02'), projet('p2', 'Deux', 'closed', '2026-12-01')],
        documents: async (id) => {
          asked.push(id);
          return [doc(`${id}a`, 'DOC-1', 'Bilan A'), doc(`${id}b`, 'DOC-2', 'Bilan B')];
        },
      },
      2,
    );
    expect(lessons).toHaveLength(2);
    expect(asked).toEqual(['p1']);
  });
});

describe('x-e-rex — vue de l’encart', () => {
  const l: ClosedLesson = { projectId: 'p1', projectName: 'Paie fictive', documentId: 'd1', ref: 'DOC-1', title: 'Bilan de projet', version: 3 };
  const html = (props: Parameters<typeof ClosedLessonsView>[0]) => renderToStaticMarkup(createElement(ClosedLessonsView, props));
  it('liste : projet, référence, titre, version et « Ouvrir » ; rien n’est recopié, dit à l’écran', () => {
    const h = html({ lessons: [l], failed: false, onOpen: () => {} });
    expect(h).toContain('Enseignements des projets clos de cette méthode');
    expect(h).toContain('Paie fictive');
    expect(h).toContain('DOC-1');
    expect(h).toContain('Bilan de projet');
    expect(h).toContain('(version 3)');
    expect(h).toContain('aria-label="Ouvrir « Bilan de projet » du projet Paie fictive"');
    expect(h).toContain('rien n’est recopié dans le nouveau projet');
    expect(h).not.toContain('(s)');
  });
  it('aucun enseignement, panne de lecture, sans navigation', () => {
    // Audit du 2026-12-18 (C5, GES-05) : sans enseignement, ou pendant la lecture, l'encart n'est pas montré.
    expect(html({ lessons: [], failed: false })).toBe('');
    expect(html({ lessons: null, failed: false })).toBe('');
    expect(html({ lessons: [], failed: false, showEmpty: true })).toContain(LESSONS_NONE);
    expect(html({ lessons: null, failed: true })).toContain(LESSONS_FAILED);
    expect(html({ lessons: [l], failed: false })).not.toContain('Ouvrir');
  });
});

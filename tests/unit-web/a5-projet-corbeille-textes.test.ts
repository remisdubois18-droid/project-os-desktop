/**
 * A5, étape 4 — les textes de « Supprimer un projet » en français clair : aucun mot interne (balayage par mots entiers
 * Unicode, dont les mots que M1 remplace), pluriels par `plural`, phrases exactes de la fiche (à ratifier par ORCH, isolées
 * dans `project-trash-model.ts`), tri de la liste (supprimé le plus récemment d'abord, puis nom, `localeCompare` « fr »),
 * copies partielles ignorées, aucune troncature.
 */
import { describe, expect, it } from 'vitest';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import * as T from '../../src/renderer/features/projects/project-trash-model';

const INTERNAL = ['corbeille', 'deleted', 'revs?', 'objets?', 'workflows?', 'traits?', 'Studio', 'dérogations?', 'identifiants?', 'migrations?', 'statuts? techniques?'];
const whole = new RegExp(`(?<![\\p{L}\\p{N}])(?:${INTERNAL.join('|')})(?![\\p{L}\\p{N}])`, 'iu');
const bad = (text: string): boolean => whole.test(text) || /\(s\)/.test(text);

function summary(over: Partial<ProjectSummary> & { id: string; name: string }): ProjectSummary {
  return {
    code: null,
    description: '',
    methodKey: 'builtin.simple',
    methodVersion: '1.3.0',
    status: 'active',
    fields: {},
    currentPhase: null,
    createdAt: '2026-10-01T08:00:00.000Z',
    createdBy: 'Alex',
    updatedAt: '2026-10-01T08:00:00.000Z',
    updatedBy: 'Alex',
    rev: 1,
    methodName: 'Méthode simple',
    counts: { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 },
    ...over,
  };
}

describe('le détecteur de mots internes', () => {
  it('« corbeille » seul échoue ; « Supprimés » et « restaurer » passent', () => {
    expect(bad('Retrouvez-le dans la corbeille')).toBe(true);
    expect(bad('Le champ deleted')).toBe(true);
    expect(bad('Trois objets')).toBe(true);
    expect(bad('Supprimés (2)')).toBe(false);
    expect(bad('Restaurer le projet')).toBe(false);
    expect(bad('élément(s)')).toBe(true);
  });
});

describe('phrases exactes (à ratifier par ORCH)', () => {
  it('libellés, messages et avis', () => {
    expect(T.trashedChipLabel(1)).toBe('Supprimés (1)');
    expect(T.trashedChipLabel(12)).toBe('Supprimés (12)');
    expect(T.TRASHED_EMPTY).toBe('Aucun projet supprimé.');
    expect(T.projectDeletedMessage('Alpha')).toBe('« Alpha » a été supprimé. Rien n’est effacé : retrouvez-le dans « Projets », rubrique « Supprimés ».');
    expect(T.projectRestoredMessage('Alpha')).toBe('« Alpha » a été restauré : il revient dans vos projets.');
    expect(T.deleteDialogTitle('Alpha')).toBe('Supprimer le projet « Alpha » ?');
    expect(T.NO_DELETE_PROJECT_RIGHT).toBe('Vous n’avez pas le droit de supprimer ce projet.');
    expect(T.NO_RESTORE_PROJECT_RIGHT).toBe('Votre compte ne peut pas restaurer ce projet.');
    expect(T.trashedNoticeTitle('Alpha')).toBe('« Alpha » est supprimé');
  });

  it('la fenêtre de confirmation dit ce qui disparaît, ce qui reste, la capture audio et comment restaurer, avec les accords de plural', () => {
    const one = T.deleteDialogLines({ name: 'Alpha', status: 'active' }, 1).join(' ');
    const many = T.deleteDialogLines({ name: 'Alpha', status: 'closed' }, 3).join(' ');
    const none = T.deleteDialogLines({ name: 'Alpha', status: 'archived' }, 0).join(' ');
    expect(one).toContain('1 élément');
    expect(many).toContain('3 éléments');
    expect(none).toContain('aucun élément');
    for (const t of [one, many, none]) {
      expect(t).toContain('Rien n’est effacé');
      expect(t).toContain('historique');
      expect(t).toContain('dossier partagé');
      expect(t).toContain('enregistrements');
      expect(t).toContain('sauvegardes');
      expect(t).toContain('capture audio en cours');
      expect(t).toContain('« Projets », puis « Supprimés », puis « Restaurer »');
    }
    expect(many).toContain('garde son statut');
    expect(one).not.toContain('garde son statut');
  });
});

describe('aucun mot interne ni pluriel entre parenthèses', () => {
  it('chaque phrase des messages', () => {
    const out: string[] = [
      T.trashedChipLabel(0),
      T.trashedChipLabel(5),
      T.TRASHED_EMPTY,
      T.NO_DELETE_PROJECT_RIGHT,
      T.NO_RESTORE_PROJECT_RIGHT,
      T.projectDeletedMessage('Alpha'),
      T.projectRestoredMessage('Alpha'),
      T.deleteDialogTitle('Alpha'),
      T.trashedNoticeTitle('Alpha'),
      T.DELETE_SECTION_TITLE,
      T.DELETE_SECTION_INTRO,
      T.TRASHED_LIST_TITLE,
      T.trashedNoticeBody({ deletedAt: '2026-10-05T10:00:00.000Z', updatedBy: 'Camille' }),
      ...[0, 1, 2, 40].flatMap((n) => ['active', 'closed', 'archived'].flatMap((s) => T.deleteDialogLines({ name: 'Alpha', status: s as 'active' }, n))),
    ];
    for (const t of out) expect(bad(t), t).toBe(false);
  });
});

describe('la liste des projets supprimés', () => {
  it('le plus récemment supprimé d’abord, puis le nom (français), puis l’identifiant ; copies et projets vivants ignorés', () => {
    const list = [
      summary({ id: 'p1', name: 'Zèbre', deletedAt: '2026-10-05T10:00:00.000Z' }),
      summary({ id: 'p2', name: 'Éclair', deletedAt: '2026-10-05T10:00:00.000Z' }),
      summary({ id: 'p3', name: 'Alpha', deletedAt: '2026-10-06T10:00:00.000Z' }),
      summary({ id: 'p4', name: 'Vivant' }),
      { ...summary({ id: 'p5', name: 'Copie', deletedAt: '2026-10-07T10:00:00.000Z' }), copy: true as const },
      summary({ id: 'p0', name: 'Éclair', deletedAt: '2026-10-05T10:00:00.000Z' }),
    ];
    expect(T.trashedProjects(list).map((p) => p.id)).toEqual(['p3', 'p0', 'p2', 'p1']);
  });

  it('le nom d’un projet n’est jamais tronqué', () => {
    for (const n of [0, 79, 80, 81, 500]) {
      const name = 'é'.repeat(n);
      expect(T.deleteDialogTitle(name)).toBe(`Supprimer le projet « ${name} » ?`);
      expect(T.projectDeletedMessage(name)).toContain(`« ${name} »`);
      expect(T.trashedNoticeTitle(name)).toBe(`« ${name} » est supprimé`);
    }
    const decomposed = 'Café '.repeat(30);
    expect(T.deleteDialogTitle(decomposed)).toContain(decomposed);
  });
});

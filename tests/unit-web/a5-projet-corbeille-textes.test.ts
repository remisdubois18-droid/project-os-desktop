/**
 * A5, étape 4 — les textes de « Supprimer un projet » en français clair : aucun mot interne (balayage par mots entiers
 * Unicode, dont les mots que M1 remplace), pluriels par `plural`, phrases exactes de la fiche (à ratifier par ORCH, isolées
 * dans `project-trash-model.ts`), tri de la liste (supprimé le plus récemment d'abord, puis nom, `localeCompare` « fr »),
 * copies partielles ignorées, aucune troncature.
 */
import { describe, expect, it } from 'vitest';
import type { TeamProjectView } from '../../src/core/contracts/api/team';
import type { ProjectSummary } from '../../src/core/contracts/entities';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { sharedReach, type SharedReach } from '../../src/core/team/reach';
import * as T from '../../src/renderer/features/projects/project-trash-model';
import { equipe, ID } from '../e2e/helpers/equipe';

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

/** Projet partagé avec une équipe : la suppression vaut chez tous, l'effacement leur prend tout. L'écran le dit avant, et nomme les personnes. */
describe('projet partagé', () => {
  const DROITS = Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'edit'])) as NonNullable<TeamProjectView['mine']>;
  const access = (...ids: string[]) => ids.map((memberId) => ({ memberId, access: { kind: 'owner' as const } }));
  const view = (over: Partial<TeamProjectView> = {}): TeamProjectView => ({ projectId: 'p1', shared: true, mine: DROITS, canManage: true, canNameOwners: true, access: access(ID.camille, ID.nadia, ID.hugo), ...over });
  const seul = () => equipe({ members: equipe().members.map((m) => (m.me ? { ...m, devices: m.devices.filter((d) => d.here) } : m)) });

  it('les personnes qui ont accès et vos autres ordinateurs ; ni vous, ni une personne sans accès ou partie', () => {
    expect(sharedReach(view(), equipe())).toEqual({ names: ['Hugo Bernard', 'Nadia Leroy'], mine: true, canStop: true });
    expect(sharedReach(view({ canNameOwners: false, access: [...access(ID.camille, ID.nadia), { memberId: ID.hugo, access: { kind: 'none' } }] }), seul())).toEqual({ names: ['Nadia Leroy'], mine: false, canStop: false });
    const parti = seul();
    expect(sharedReach(view(), { ...parti, members: parti.members.map((m) => (m.me ? m : { ...m, devices: [] })) })).toBeNull();
    expect(sharedReach(view({ shared: false }), equipe())).toBeNull();
    // Une autre copie, avec laquelle rien ne s'échange : le geste reste ici.
    expect(sharedReach(view({ mine: null }), equipe())).toBeNull();
    expect(sharedReach(view(), { kind: 'none' })).toBeNull();
  });

  it('la suppression dit chez qui le projet disparaît, et comment laisser à chacun sa copie', () => {
    const reach = (names: string[] | null, mine = false, canStop = true): SharedReach => ({ names, mine, canStop });
    const text = (r: SharedReach, gesture: 'delete' | 'erase') => Object.values(T.sharedWarning(r, gesture)).join(' ');
    expect(text(reach(['Bo']), 'delete')).toBe('Ce projet est partagé avec Bo. Il disparaîtra aussi chez cette personne. Restauré, il reviendra partout.');
    expect(text(reach(['Bo', 'Cy'], true), 'delete')).toBe('Ce projet est partagé avec Bo et Cy. Il disparaîtra aussi chez ces personnes et sur vos autres ordinateurs. Restauré, il reviendra partout.');
    expect(text(reach([], true), 'delete')).toBe('Ce projet est aussi sur vos autres ordinateurs. Il y sera supprimé aussi. Restauré, il reviendra partout.');
    expect(text(T.REACH_UNKNOWN, 'erase')).toBe('Ce projet est partagé avec votre équipe. Il sera effacé aussi chez les personnes qui y ont accès, avec tout le travail qui s’y trouve. Personne ne pourra le retrouver, sauf dans une sauvegarde faite avant.');
    expect(text(reach(['A', 'B', 'C', 'D', 'E', 'F']), 'delete')).toContain('avec A, B, C, D, E et F.');
    expect(text(reach(['A', 'B', 'C', 'D', 'E', 'F', 'G']), 'delete')).toContain('avec A, B, C, D, E et 2 autres personnes.');
    expect(T.stopSharingAdvice(reach(['Bo']))).toBe('Pour que chacun garde sa copie, arrêtez d’abord le partage. Il s’arrête aussitôt, même si vous annulez ensuite.');
    expect(T.stopSharingAdvice(reach([], true))).toMatch(/^Pour garder vos autres copies, arrêtez/);
    // Lecture en cours ou en échec : rien ne dit encore si la personne peut arrêter le partage.
    expect(T.stopSharingAdvice(T.REACH_UNKNOWN)).toBeNull();
    expect([T.deleteEverywhere(reach(['Bo'])), T.eraseEverywhere(T.REACH_UNKNOWN), T.deleteEverywhere(reach([], true)), T.eraseEverywhere(reach([], true))]).toEqual(['Supprimer pour tout le monde', 'Effacer pour tout le monde', 'Supprimer partout', 'Effacer partout']);
    expect(T.stopSharingAdvice(reach(['Bo'], false, false))).toContain('demandez d’abord à un administrateur de l’équipe');
    for (const g of ['delete', 'erase'] as const) {
      for (const r of [reach(['Bo']), reach(null), reach([], true)]) expect(bad(text(r, g)), text(r, g)).toBe(false);
      expect(T.sharingStopped(g)).toContain('Chacun garde sa copie');
    }
    expect(T.ERASE_KEEPS_LOTS).toContain('y restent, chiffrés');
    expect(bad(T.ERASE_KEEPS_LOTS)).toBe(false);
    expect(T.projectDeletedMessage('Alpha', true)).toContain('ici et partout où il est partagé');
    expect(T.projectPurgedMessage('Alpha', undefined, true)).toContain('ici et partout où il était partagé');
    expect(T.projectRestoredMessage('Alpha', true)).toContain('et partout où il est partagé');
  });
});

describe('aucun mot interne ni pluriel entre parenthèses', () => {
  it('chaque phrase des messages', () => {
    const out: string[] = [
      T.trashedChipLabel(0),
      T.trashedChipLabel(5),
      T.TRASHED_EMPTY,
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

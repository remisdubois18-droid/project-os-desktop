/** D-535 : ce que l'écran offre, grise et explique d'après les droits portés par le projet. */
import { describe, expect, it } from 'vitest';
import type { ProjectTeamRights } from '../../src/core/contracts/entities';
import {
  commentNote,
  everyTypeWritable, hasItemRight, itemReadOnlyReason, itemRightNote, ownerNote, ownsProject, projectReadOnlyReason, projectWritable, readOnlyNote, teamRightNote, typesWritable,
} from '../../src/core/domain/project-writable';
import { TAB_RUBRIC, teamTabNote } from '../../src/core/domain/team-tabs';
import { simpleMethod as def } from '../../src/core/methods/builtin';
import { TEAM_RUBRICS, type TeamProfileCells } from '../../src/core/team/profiles';

const rights = (cells: TeamProfileCells, owner = false): ProjectTeamRights => ({ owner, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, cells[r] ?? 'read'])) as ProjectTeamRights['rights'] });
const project = (cells?: TeamProfileCells, owner = false) => ({ status: 'active' as const, ...(cells ? { teamRights: rights(cells, owner) } : {}) });

describe('projet non partagé', () => {
  it('rien ne change', () => {
    const p = project();
    expect([projectWritable(p, 'budget', 'delete'), ownsProject(p), everyTypeWritable(p), typesWritable(p, def, [])]).toEqual([true, true, true, true]);
    expect([teamRightNote(p, 'budget'), ownerNote(p), itemReadOnlyReason(p, def, 'action'), teamTabNote(p, def, 'tab:finance')]).toEqual([null, null, null, null]);
  });
});

describe('projet partagé', () => {
  const tasks = project({ taches: 'edit' });
  it('offre les gestes de la rubrique ouverte, et dit ce qui manque ailleurs', () => {
    expect([projectWritable(tasks), projectWritable(tasks, 'taches'), projectWritable(tasks, 'taches', 'delete'), projectWritable(tasks, 'budget')]).toEqual([true, true, false, false]);
    expect(teamRightNote(tasks, 'budget')).toMatch(/Modification.*Budget/);
    expect(itemReadOnlyReason(tasks, def, 'action')).toBeNull();
    expect(itemReadOnlyReason(tasks, def, 'risque')).toMatch(/Risques/);
    expect(itemRightNote(tasks, def, 'action', 'delete')).toMatch(/Suppression/);
  });
  it('en Lecture, le commentaire s’ouvre et rien d’autre ; accès retiré, plus rien', () => {
    const lit = project({});
    const ouvert = { ...lit, teamRights: { ...lit.teamRights!, comments: true as const } };
    expect([commentNote(ouvert, def, 'action'), commentNote(ouvert, def), commentNote(project(), def, 'action')]).toEqual([null, null, null]);
    expect(commentNote(lit, def, 'action')).toMatch(/Lecture|Modification/);
    expect(itemReadOnlyReason(ouvert, def, 'action')).not.toBeNull();
    expect(projectWritable(ouvert)).toBe(false);
  });
  it('un type que la méthode ne connaît plus demande toutes les rubriques, comme le jugement des lots', () => {
    expect(hasItemRight(tasks, def, 'disparu')).toBe(false);
    expect(hasItemRight(project(Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'edit']))), def, 'disparu')).toBe(true);
  });
  it('un écran à plusieurs types reste offert dès qu’un type se modifie', () => {
    expect(typesWritable(tasks, def, ['risque', 'action'])).toBe(true);
    expect(typesWritable(tasks, def, ['risque'])).toBe(false);
  });
  it('la Lecture partout se dit une fois, pour tout le projet', () => {
    const reader = project({});
    expect(projectWritable(reader)).toBe(false);
    expect(projectReadOnlyReason(reader)).toBe(teamTabNote(reader, def, 'cockpit'));
    expect(readOnlyNote(reader)).toMatch(/Lecture/);
  });
  it('schémas et parties prenantes disent aussi pourquoi rien ne s’y ajoute', () => {
    expect(teamTabNote(tasks, def, 'tab:diagrams')).toMatch(/Documents/);
    expect(teamTabNote(tasks, def, 'tab:stakeholders')).toMatch(/en lecture pour vous/);
    expect(teamTabNote(project({ autres: 'edit', documents: 'edit' }), def, 'tab:stakeholders')).toBeNull();
  });
  it('les gestes du projet entier restent à la personne responsable', () => {
    expect([ownsProject(tasks), ownsProject(project({}, true))]).toEqual([false, true]);
    expect(ownerNote(tasks)).toMatch(/responsable/);
    expect(projectWritable(project({}, true), 'budget', 'delete')).toBe(true);
  });
  it('un projet qui ne s’échange plus dit depuis quand, partout où un geste est grisé', () => {
    const closed = (why: 'access' | 'left' | 'device' | 'waiting', at: string | null = '2026-12-22T12:00:00.000Z') => ({ status: 'active' as const, teamRights: { ...rights({}), closed: { why, at, removable: false } } });
    const access = 'Ce projet ne vous est plus ouvert depuis le 22/12/2026. Vous gardez ce que vous avez reçu, en lecture.';
    const p = closed('access');
    expect([readOnlyNote(p), teamRightNote(p, 'budget'), ownerNote(p), itemReadOnlyReason(p, def, 'action'), itemRightNote(p, def, 'action', 'delete'), projectReadOnlyReason(p), teamTabNote(p, def, 'tab:finance')]).toEqual(Array(7).fill(access));
    expect(readOnlyNote(closed('left'))).toBe('Vous ne faites plus partie de l’équipe depuis le 22/12/2026. Vous gardez ce que vous avez reçu, en lecture.');
    expect(readOnlyNote(closed('device', null))).toBe('Cet ordinateur ne fait plus partie de l’équipe. Le projet s’y consulte seulement. Pour le modifier, ouvrez-le sur votre autre ordinateur.');
    expect(readOnlyNote(closed('waiting', null))).toMatch(/^L’équipe attend la réponse d’un administrateur/);
  });
  it('un projet clôturé garde sa propre phrase', () => {
    const closed = { status: 'closed' as const, teamRights: rights({}) };
    expect(projectReadOnlyReason(closed)).toBe('Ce projet est clôturé : il se lit, mais ne se modifie plus. Pour le rouvrir, demandez à la personne responsable du projet.');
    expect(projectReadOnlyReason({ ...closed, teamRights: { ...closed.teamRights, owner: true } })).toMatch(/clôturé/);
    expect(teamTabNote(closed, def, 'tab:finance')).toBeNull();
  });
});

describe('phrase en haut d’une rubrique', () => {
  const tasks = project({ taches: 'edit' });
  it('ne se montre que là où la personne ne peut que lire', () => {
    expect(teamTabNote(tasks, def, 'tab:finance')).toMatch(/Budget/);
    expect(teamTabNote(project({ budget: 'edit' }), def, 'tab:finance')).toBeNull();
    expect(teamTabNote(tasks, def, 'cockpit')).toBeNull();
    expect(teamTabNote(tasks, def, 'tab:imports')).toMatch(/est en lecture pour vous/);
    const kanban = def.views.find((v) => v.typeKeys.includes('action'))!;
    expect(teamTabNote(tasks, def, `view:${kanban.key}`)).toBeNull();
    expect(teamTabNote(project({ budget: 'edit' }), def, `view:${kanban.key}`)).toBe('La partie « Tâches » est en lecture pour vous. Pour la modifier, demandez à la personne responsable du projet.');
  });
  it('chaque phrase reste courte', () => {
    for (const tab of [...Object.keys(TAB_RUBRIC), 'tab:imports']) {
      const note = teamTabNote(project({ autres: 'edit' }), def, tab)!;
      for (const sentence of note.split(/(?<=[.!?])\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(25);
    }
  });
});

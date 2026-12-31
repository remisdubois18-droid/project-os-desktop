/**
 * BAO-21, étape 2 (UC-16, UC-37, UC-42) : section « Pour vous » du centre « Rappels », rendu statique (modèle : essais du panneau des
 * rappels). Lignes qui ouvrent l'élément, « Nouveau » écrit (pas seulement une couleur), « Tout marquer comme vu », lectures sautées
 * dites, poste seul dit, identité inconnue dite. Compteur du bouton : distinct du nombre des rappels ; à zéro, ni compteur ni ajout
 * au nom accessible (la phrase actuelle reste celle de `boardBadgeName`).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ActivityLine } from '../../src/core/activity';
import { EMPTY_ACTIVITY, type ActivityLoad } from '../../src/renderer/features/reminders/activity-data';
import {
  activityRows,
  ACTIVITY_HORIZON_NOTE,
  ACTIVITY_PEOPLE_UNREAD,
  ACTIVITY_SOLO_NOTE,
  ACTIVITY_UNIDENTIFIED,
  activityBadgeCount,
  activityLineMeta,
  activityRoute,
  withActivityName,
} from '../../src/renderer/features/reminders/activity-model';
import { ActivitySection } from '../../src/renderer/features/reminders/activity-section';
import { boardBadgeName } from '../../src/renderer/features/reminders/board-cards-model';

const line = (o: Partial<ActivityLine>): ActivityLine => ({
  key: 'mention:c1', kind: 'mention', projectId: 'p1', projectName: 'Alpha', itemId: 'i1', ref: 'A-1', title: 'Relire le cahier', at: '2026-11-19T09:00:00.000Z', seq: 10, by: 'Paul', ...o,
});
const load = (o: Partial<ActivityLoad> = {}): ActivityLoad => ({
  ...EMPTY_ACTIVITY,
  identified: true,
  markAvailable: true,
  result: { lines: [line({}), line({ key: 'assigned:i2', kind: 'assigned', itemId: 'i2', ref: 'A-2', title: 'Préparer', seq: 5 })], mentionsUnread: false },
  lastSeq: 12,
  ...o,
});
const render = (l: ActivityLoad, onMarkSeen: (() => void) | undefined = () => undefined) => renderToStaticMarkup(createElement(ActivitySection, { load: l, onOpen: () => undefined, onMarkSeen }));

describe('section « Pour vous »', () => {
  it('titre avec le nombre et les nouveaux, une ligne par élément, « Nouveau » écrit, « Tout marquer comme vu »', () => {
    const html = render(load({ mark: 7 }));
    expect(html).toContain('aria-label="Pour vous"');
    expect(html).toContain('>Pour vous (2, dont 1 nouveau)</h3>');
    expect(html.match(/class="reminders-line"/g)).toHaveLength(2);
    expect(html.match(/Nouveau /g)).toHaveLength(1);
    expect(html).toContain('data-activity-kind="mention"');
    expect(html).toContain('Paul vous a mentionné');
    expect(html).toContain('Paul vous a désigné');
    expect(html).toContain('Tout marquer comme vu');
    expect(html).toContain(ACTIVITY_HORIZON_NOTE);
  });

  it('tout vu : pas de « Nouveau » ni de bouton ; aucune ligne : phrase dite', () => {
    const seen = render(load({ mark: 12 }));
    expect(seen).not.toContain('Nouveau');
    expect(seen).not.toContain('Tout marquer comme vu');
    expect(seen).toContain('>Pour vous (2)</h3>');
    const empty = render(load({ result: { lines: [], mentionsUnread: false } }));
    expect(empty).toContain('Rien pour vous dans cette période.');
  });

  it('un projet qui arrive avec beaucoup d’éléments : une seule ligne pour ce qu’une personne a confié', () => {
    const given = (n: number, o: Partial<ActivityLine> = {}) => Array.from({ length: n }, (_, i) => line({ key: `assigned:${o.projectId ?? 'p1'}:${i}`, kind: 'assigned', itemId: `g${i}`, ref: `A-${i}`, seq: 20 + i, ...o }));
    expect(activityRows(given(3)).map((r) => r.count)).toEqual([1, 1, 1]);
    const rows = activityRows([line({}), ...given(5), ...given(4, { projectId: 'p2' })]);
    expect(rows.map((r) => r.count)).toEqual([1, 5, 4]);
    expect(rows[1]!.line.seq).toBe(24);
    // Ce qui est vu, ou confié un autre jour, reste à part.
    expect(activityRows(given(5), 23).map((r) => r.count)).toEqual([4, 1]);
    expect(activityRows([...given(4), line({ key: 'x', kind: 'assigned', at: '2026-11-20T09:00:00.000Z', seq: 40 })]).map((r) => r.count)).toEqual([4, 1]);
    const html = render(load({ mark: 7, result: { lines: [line({}), ...given(5)], mentionsUnread: false } }));
    expect(html).toContain('Paul vous a confié 5 éléments');
    expect(html).toContain('>Pour vous (2, dont 2 nouveaux)</h3>');
  });

  it('lectures en échec et liste des personnes non lue : dites, jamais une liste vide trompeuse', () => {
    const html = render(load({ skipped: { failed: 1 }, result: { lines: [], mentionsUnread: true } }));
    expect(html).toContain('Historique d’un projet non lu (lecture en échec).');
    expect(html).toContain(ACTIVITY_PEOPLE_UNREAD);
  });

  it('la phrase « normalement vide » est dite', () => {
    expect(render(load())).toContain(ACTIVITY_SOLO_NOTE);
  });

  it('personne de l’écran inconnue : dit, sans ligne', () => {
    const html = render({ ...EMPTY_ACTIVITY });
    expect(html).toContain(ACTIVITY_UNIDENTIFIED);
    expect(html).not.toContain('reminders-line');
  });

  it('marque non disponible : pas de bouton « Tout marquer comme vu »', () => {
    expect(render(load({ markAvailable: false }))).not.toContain('Tout marquer comme vu');
  });
});

describe('compteur du bouton et itinéraire', () => {
  it('nombre des lignes non vues ; zéro sans identité', () => {
    expect(activityBadgeCount(load({ mark: null }))).toBe(2);
    expect(activityBadgeCount(load({ mark: 7 }))).toBe(1);
    expect(activityBadgeCount(load({ mark: 10 }))).toBe(0);
    expect(activityBadgeCount(null)).toBe(0);
    expect(activityBadgeCount({ ...load(), identified: false })).toBe(0);
  });

  it('nom accessible : phrase actuelle inchangée, « ; N nouveautés pour vous » seulement si N > 0', () => {
    const current = boardBadgeName(3, 1);
    expect(withActivityName(current, 0)).toBe(current);
    expect(withActivityName(current, 1)).toBe(`${current} ; 1 nouveauté pour vous`);
    expect(withActivityName(current, 4)).toBe(`${current} ; 4 nouveautés pour vous`);
  });

  it('chaque ligne ouvre la fiche de l’élément ; texte de la ligne « commentaire »', () => {
    expect(activityRoute(line({}))).toEqual({ kind: 'project', projectId: 'p1', itemId: 'i1' });
    expect(activityLineMeta(line({ kind: 'comment', by: null }), 'hier')).toBe('Une personne a commenté un élément qui vous désigne · hier');
    expect(activityLineMeta(line({ kind: 'reply', by: 'Lucie' }), 'hier')).toBe('Lucie a répondu à votre commentaire · hier');
  });
});

/**
 * BAO-26, étape 4 — écritures d'un lissage (`levelingWrites`) : seules les propositions cochées, l'élément puis ses suivantes, clés réelles des
 * rôles (`debut`, `echeance` de la Méthode simple), jours de travail de son calendrier ; un élément changé depuis la proposition : rien d'écrit.
 * Et les phrases du message et de la lecture seule. Dates écrites à la main (mars 2027, lundi à vendredi).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import type { LevelProposal } from '../../src/core/leveling/leveling';
import { simpleMethod_1_3_0 as def } from '../../src/core/methods/builtin';
import { LEVEL_STARTED_NOTE, LEVEL_TEAM_MENTION } from '../../src/core/leveling/messages';
import { levelingAccess, levelMentionOf } from '../../src/renderer/features/complements/leveling-access';
import { applied, readOnlySentence } from '../../src/renderer/features/complements/leveling-messages';
import { LevelingProposals } from '../../src/renderer/features/complements/LevelingProposals';
import { levelingWrites } from '../../src/renderer/features/complements/leveling-writes';

const team = calendarFor(null, { team: null, people: [], project: null }).calendar;
const item = (ref: string, debut: string, echeance: string): Item =>
  ({ id: `id-${ref}`, ref, typeKey: 'action', title: ref, state: 'a_faire', fields: { debut, echeance }, rev: 3, deletedAt: null }) as unknown as Item;
const proposal = (ref: string, days: number, before: [string, string], after: [string, string], followers: LevelProposal['followers'] = []): LevelProposal => ({
  id: `id-${ref}`,
  ref,
  title: ref,
  days,
  before: { start: before[0], end: before[1] },
  after: { start: after[0], end: after[1] },
  margin: followers.length ? 'total' : 'free',
  resource: 'Claire',
  period: '2027-03-01',
  reason: '',
  followers,
  mention: null,
  started: false,
});

describe('écritures d’un lissage', () => {
  const items = new Map([item('A-1', '2027-03-01', '2027-03-03'), item('A-2', '2027-03-04', '2027-03-04'), item('A-3', '2027-03-01', '2027-03-05')].map((i) => [i.id, i]));
  const current = (id: string) => items.get(id);
  const p1 = proposal('A-1', 5, ['2027-03-01', '2027-03-03'], ['2027-03-08', '2027-03-10'], [
    { id: 'id-A-2', ref: 'A-2', title: 'A-2', days: 5, before: { start: '2027-03-04', end: '2027-03-04' }, after: { start: '2027-03-11', end: '2027-03-11' }, mention: null },
  ]);
  const p3 = proposal('A-3', 3, ['2027-03-01', '2027-03-05'], ['2027-03-04', '2027-03-10']);

  it('cochées seulement : l’élément puis ses suivantes, avec les clés réelles et les valeurs d’avant', () => {
    const w = levelingWrites(def, [p1, p3], new Set(['id-A-1']), current, () => team);
    expect(w.ok).toBe(true);
    if (!w.ok) return;
    expect(w.writes.map((x) => [x.ref, x.item.rev, x.fields, x.before])).toEqual([
      ['A-1', 3, { debut: '2027-03-08', echeance: '2027-03-10' }, { debut: '2027-03-01', echeance: '2027-03-03' }],
      ['A-2', 3, { debut: '2027-03-11', echeance: '2027-03-11' }, { debut: '2027-03-04', echeance: '2027-03-04' }],
    ]);
  });
  it('deux propositions cochées : dans l’ordre des propositions', () => {
    const w = levelingWrites(def, [p1, p3], new Set(['id-A-1', 'id-A-3']), current, () => team);
    expect(w.ok && w.writes.map((x) => x.ref)).toEqual(['A-1', 'A-2', 'A-3']);
  });
  it('un élément changé depuis la proposition : rien n’est écrit, la phrase le dit', () => {
    const moved = (id: string) => (id === 'id-A-2' ? item('A-2', '2027-03-05', '2027-03-05') : items.get(id));
    expect(levelingWrites(def, [p1], new Set(['id-A-1']), moved, () => team)).toEqual({ ok: false, why: 'A-2 a changé depuis la proposition : rien n’est écrit. Proposez un nouveau lissage.' });
  });
  it('un calendrier qui ne donne plus la date proposée : rien n’est écrit', () => {
    // Le samedi et le dimanche comptés : A-3 + 3 jours irait au jeudi 4 → lundi 8, pas au 4 → 10 montré.
    const allDays = calendarFor(null, { team: { rhythm: { weeks: [[1, 2, 3, 4, 5, 6, 7].map((day) => ({ day, part: 'day' as const }))], anchor: null }, rhythms: [], closed: [], worked: [], alsaceMoselle: false, holidaysOff: [] }, people: [], project: null }).calendar;
    expect(levelingWrites(def, [p3], new Set(['id-A-3']), current, () => allDays)).toEqual({ ok: false, why: 'La charge ou les éléments ont changé depuis la proposition : proposez un nouveau lissage.' });
  });
  it('phrases : message d’application et lecture seule', () => {
    expect(applied(['A-2'])).toBe('1 élément repoussé : A-2. La charge est recalculée dans la rubrique « Charge ».');
    expect(applied(['A-2', 'A-4'])).toBe('2 éléments repoussés : A-2, A-4. La charge est recalculée dans la rubrique « Charge ».');
    // m3, m4 (D-274) : sans droit entier, le lissage ne propose rien.
    expect(readOnlySentence(true, true, 'yes')).toBe('Copie partielle : le lissage ne propose rien.');
    expect(readOnlySentence(false, false, 'yes')).toBe('Ce projet n’est pas modifiable : le lissage ne propose rien.');
    expect(readOnlySentence(false, true, 'partial')).toBe('Votre compte ne peut modifier que certains éléments de ce projet : le lissage ne propose rien.');
    expect(readOnlySentence(false, true, 'no')).toBe('Votre compte ne peut pas modifier les éléments de ce projet : le lissage ne propose rien.');
  });
});

describe('droits du lissage (m3, m4) : rien n’est proposé sur un élément que le compte ne peut pas modifier', () => {
  it('droit entier seulement ; partiel, absent, copie, projet clos : aucune proposition, la phrase', () => {
    expect(levelingAccess(false, true, 'yes')).toEqual({ can: true, sentence: null });
    expect(levelingAccess(false, true, 'partial')).toEqual({ can: false, sentence: 'Votre compte ne peut modifier que certains éléments de ce projet : le lissage ne propose rien.' });
    expect(levelingAccess(false, true, 'no')).toEqual({ can: false, sentence: 'Votre compte ne peut pas modifier les éléments de ce projet : le lissage ne propose rien.' });
    expect(levelingAccess(true, true, 'yes')).toEqual({ can: false, sentence: 'Copie partielle : le lissage ne propose rien.' });
    expect(levelingAccess(false, false, 'yes')).toEqual({ can: false, sentence: 'Ce projet n’est pas modifiable : le lissage ne propose rien.' });
    // Droit pas encore lu : rien, et aucune phrase encore.
    expect(levelingAccess(false, true, undefined)).toEqual({ can: false, sentence: null });
  });
  const result = { status: 'ok' as const, before: 1, proposals: [proposal('A-3', 3, ['2027-03-01', '2027-03-05'], ['2027-03-04', '2027-03-10'])], remaining: [], bounded: false };
  const render = (can: boolean, r = result) =>
    renderToStaticMarkup(createElement(LevelingProposals, { can, result: r, checked: new Set(['id-A-3']), toggle: () => undefined, busy: false, onApply: () => undefined }));
  it('sans droit : ni ligne, ni case, ni bouton', () => {
    const html = render(false);
    expect(html).toBe('');
  });
  it('avec le droit : la ligne, sa case cochée et « Appliquer les propositions cochées »', () => {
    const html = render(true);
    expect(html).toContain('data-leveling-item="A-3"');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('Appliquer les propositions cochées');
  });
  it('la ligne d’une commencée le dit ; la mention des jours de l’équipe est sur la ligne (élément et suivante)', () => {
    const p = { ...proposal('A-1', 2, ['2027-03-02', '2027-03-12'], ['2027-03-04', '2027-03-16']), started: true, mention: LEVEL_TEAM_MENTION };
    const html = render(true, { ...result, proposals: [p] });
    expect(html).toContain(LEVEL_STARTED_NOTE);
    expect(html).toContain('Calculé sur les jours de l’équipe : ceux de la personne ne sont pas lisibles par votre compte.');
    const f = proposal('A-1', 5, ['2027-03-01', '2027-03-03'], ['2027-03-08', '2027-03-10'], [
      { id: 'id-A-2', ref: 'A-2', title: 'A-2', days: 5, before: { start: '2027-03-04', end: '2027-03-04' }, after: { start: '2027-03-11', end: '2027-03-11' }, mention: LEVEL_TEAM_MENTION },
    ]);
    const html2 = render(true, { ...result, proposals: [f] });
    expect(html2).toContain('A-2 : Calculé sur les jours de l’équipe');
    expect(render(true)).not.toContain('Calculé sur les jours de l’équipe');
    expect(render(true)).not.toContain('Déjà commencée');
  });
});

describe('mention des jours de l’équipe (m5) : droit `workcal.people`', () => {
  const calendars = { team: null, people: [{ name: 'Eve', rhythm: null, off: [], worked: [], rhythms: [], account: null }], project: null };
  it('sans le droit : la mention pour une autre personne sans jours lus ; jamais pour soi, ni pour une personne dont les jours sont lus, ni sans responsable', () => {
    const read = { calendars, readsPeople: false, me: 'Claire' };
    expect(levelMentionOf('Dan', read, '2027-03-05')).toBe(LEVEL_TEAM_MENTION);
    expect(levelMentionOf('Claire', read, '2027-03-05')).toBeNull();
    expect(levelMentionOf('Eve', read, '2027-03-05')).toBeNull();
    expect(levelMentionOf(null, read, '2027-03-05')).toBeNull();
    expect(levelMentionOf('', read, '2027-03-05')).toBeNull();
  });
  it('avec le droit : aucune mention', () => {
    expect(levelMentionOf('Dan', { calendars, readsPeople: true, me: 'Claire' }, '2027-03-05')).toBeNull();
  });
});

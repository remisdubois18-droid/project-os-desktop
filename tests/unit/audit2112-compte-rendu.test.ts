/**
 * Audit du 21/12/2026, NOV-07 : le brouillon du compte rendu reprend chaque point de l'ordre du jour (même sans note) en
 * sous-titre de « Faits et échanges » ; une section sans contenu se montre vide avec un exemple grisé, et laissée vide elle
 * reste « Aucun élément. » (format du brouillon et des versions publiées inchangé).
 */
import { describe, expect, it } from 'vitest';
import type { AgendaPoint } from '../../src/core/contracts/api/meetings';
import { DEFAULT_MEETING_TYPE } from '../../src/core/meetings/config';
import { buildMinutes, editableBody, EMPTY_SECTION, SECTION_PLACEHOLDERS, storedBody } from '../../src/core/meetings/minutes';
import { mergeRegeneratedSections, onlyAgendaTitles } from '../../src/core/meetings/merge';
import { noteMethod } from '../fixtures/documents/method';

const method = noteMethod();
const point = (position: number, title: string, notes = '', uncertain = false): AgendaPoint => ({
  id: `p${position}`,
  meetingId: 'm1',
  position,
  title,
  itemId: null,
  notes,
  uncertain,
  updatedAt: '2026-12-21T10:00:00.000Z',
  updatedBy: 'Claire',
});
const input = (agenda: AgendaPoint[]) => ({
  method,
  meetingType: DEFAULT_MEETING_TYPE,
  meeting: { id: 'm1', ref: 'R-1', title: 'Comité', typeKey: 'reunion', fields: {}, state: null } as never,
  agenda,
  participants: [],
  generalNotes: '',
  proposals: [],
  resultItems: new Map(),
});
const facts = (agenda: AgendaPoint[]) => buildMinutes(input(agenda)).find((s) => s.kind === 'facts')!.body;

describe('NOV-07 — points de l’ordre du jour repris dans le brouillon', () => {
  it('deux points sans note : les deux sous-titres, pas « Aucun élément. »', () => {
    expect(facts([point(1, 'Budget'), point(2, 'Calendrier')])).toBe('1. Budget\n\n2. Calendrier');
  });

  it('un point avec note, un sans : la note sous son point, l’autre en sous-titre seul', () => {
    expect(facts([point(1, 'Budget', 'Validé.'), point(2, 'Calendrier')])).toBe('1. Budget\n   Validé.\n\n2. Calendrier');
  });

  it('point incertain : toujours rangé dans « Points incertains », pas dans les faits', () => {
    const sections = buildMinutes(input([point(1, 'Budget'), point(2, 'À confirmer', '', true)]));
    expect(sections.find((s) => s.kind === 'facts')!.body).toBe('1. Budget');
    expect(sections.find((s) => s.kind === 'uncertain')!.body).toBe('- 2. À confirmer');
  });

  it('sans ordre du jour : la section garde « Aucun élément. » (format inchangé)', () => {
    expect(facts([])).toBe(EMPTY_SECTION);
  });
});

describe('NOV-07 — section vide affichée vide, avec un exemple grisé', () => {
  it('« Aucun élément. » montré vide, sauf dans une section libre', () => {
    expect(editableBody('pending', EMPTY_SECTION)).toBe('');
    expect(editableBody('pending', 'Texte')).toBe('Texte');
    expect(editableBody('free', EMPTY_SECTION)).toBe(EMPTY_SECTION);
  });

  it('laissée vide, une section reste « Aucun élément. » ; une section libre reste vide', () => {
    expect(storedBody('validated', '')).toBe(EMPTY_SECTION);
    // Une espace tapée en premier n'est pas avalée (relecture du 21/12).
    expect(storedBody('validated', ' ')).toBe(' ');
    expect(storedBody('validated', 'A-1 Écrire')).toBe('A-1 Écrire');
    expect(storedBody('free', '')).toBe('');
  });

  it('chaque nature de section a son exemple', () => {
    for (const s of DEFAULT_MEETING_TYPE.sections) expect(SECTION_PLACEHOLDERS[s.kind]).toBeTruthy();
  });
});

describe('NOV-07 — brouillon d’avant la mise à jour, régénéré', () => {
  const sec = (body: string) => [{ key: 'faits', body }];
  it('« Faits » rempli sur « Aucun élément. » : les seuls sous-titres ajoutés ne créent pas de conflit, le texte est gardé', () => {
    const r = mergeRegeneratedSections(sec(EMPTY_SECTION), sec('Budget validé.'), sec('1. Budget\n\n2. Calendrier'));
    expect(r.conflicts).toEqual([]);
    expect(r.sections[0]!.body).toBe('Budget validé.');
  });
  it('une vraie note nouvelle reste un conflit à trancher (rien n’est perdu)', () => {
    const r = mergeRegeneratedSections(sec(EMPTY_SECTION), sec('Budget validé.'), sec('1. Budget\n   Réserve levée'));
    expect(r.conflicts.map((c) => c.key)).toEqual(['faits']);
  });
  it('sous-titres seuls reconnus', () => {
    expect(onlyAgendaTitles('1. Budget\n\n2. Calendrier')).toBe(true);
    expect(onlyAgendaTitles('1. Budget\n   note')).toBe(false);
    expect(onlyAgendaTitles('')).toBe(false);
  });
});

/** Section de compte rendu « liste d'objets » (SCR-A3, UC-32) : configuration et rendu pur. */
import { describe, expect, it } from 'vitest';
import type { MeetingTypeConfig } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { DEFAULT_MEETING_TYPE, validateMeetingsConfig } from '../../src/core/meetings/config';
import { buildMinutes, EMPTY_SECTION } from '../../src/core/meetings/minutes';
import { noteMethod } from '../fixtures/documents/method';

const method = noteMethod();
const section = { key: 'notes', kind: 'items' as const, title: 'Notes ouvertes', items: { typeKey: 'note', states: ['brouillon', 'a_valider'] } };
const type = (s: MeetingTypeConfig['sections'][number] = section): MeetingTypeConfig => ({ key: 't', label: 'T', sections: [s] });
const note = (n: number, state: string, extra: Partial<Item> = {}): Item =>
  ({ id: `i${n}`, projectId: 'p', typeKey: 'note', ref: `N-${n}`, title: `Note ${n}`, state, fields: { redacteur: 'Zed' }, phase: null, deletedAt: null, ...extra }) as Item;
const base = { method, meeting: note(0, 'brouillon'), agenda: [], participants: [], generalNotes: '', proposals: [], resultItems: new Map() };

describe('configuration des sections « items »', () => {
  const cfg = (sections: unknown[]) => validateMeetingsConfig({ meetingTypes: [{ key: 't', label: 'T', sections }] });
  it('accepte une section items avec options, refuse son absence ou son usage sur une autre nature', () => {
    expect(cfg([section]).issues).toEqual([]);
    expect(cfg([{ key: 'a', kind: 'items', title: 'A' }]).issues[0]!.message).toMatch(/type d’élément/);
    expect(cfg([{ key: 'a', kind: 'free', title: 'A', items: { typeKey: 'note' } }]).issues[0]!.message).toMatch(/ne s’appliquent qu’à/);
    expect(cfg([{ key: 'a', kind: 'items', title: 'A', items: { typeKey: 'note', extra: 1 } }]).config).toBeNull();
  });
  it('les configurations existantes restent lisibles', () => {
    expect(validateMeetingsConfig({ meetingTypes: [DEFAULT_MEETING_TYPE] }).issues).toEqual([]);
  });
});

describe('rendu de la section « items »', () => {
  it('liste ref, titre, faits clés et état, filtre type et états, ordre numérique, ignore supprimés', () => {
    const items = new Map([['notes', [note(10, 'validee'), note(2, 'a_valider'), note(1, 'brouillon'), note(3, 'brouillon', { deletedAt: 'x' } as never), { ...note(4, 'brouillon'), typeKey: 'action' }]]]);
    const [s] = buildMinutes({ ...base, meetingType: type(), sectionItems: items });
    expect(s!.body.split('\n')).toEqual(['- N-1 Note 1 (Rédacteur : Zed) — état : Brouillon', '- N-2 Note 2 (Rédacteur : Zed) — état : À valider']);
  });
  it('sans état configuré, liste tous les états ; sans objet, texte « Aucun élément. »', () => {
    const { states: _s, ...opts } = section.items;
    const all = buildMinutes({ ...base, meetingType: type({ ...section, items: opts }), sectionItems: new Map([['notes', [note(1, 'validee')]]]) });
    expect(all[0]!.body).toContain('N-1');
    expect(buildMinutes({ ...base, meetingType: type() })[0]!.body).toBe(EMPTY_SECTION);
  });
});

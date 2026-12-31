/** « Reprendre ce texte » (D-1362) : quelles lignes de l'Historique le proposent, et quel texte se montre d'abord. */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { historySeries } from '../../src/renderer/features/projects/history-groups';
import { firstShown, pastTexts } from '../../src/renderer/features/projects/past-texts';

const type = { key: 'action', fields: [{ key: 'description', label: 'Description', type: 'longtext' }, { key: 'lieu', label: 'Lieu', type: 'text' }, { key: 'calcul', label: 'Calcul', type: 'longtext', formula: 'x' }] } as unknown as ObjectTypeDef;
let n = 0;
const ligne = (plus: Partial<HistoryEvent>): HistoryEvent => ({ seq: ++n, id: `e${n}`, at: '2026-12-30T10:00:00.000Z', actorId: 'a', actorName: 'Ana', projectId: 'p', entityKind: 'item', entityId: 'i', action: 'updated', changes: [], data: null, correlationId: null, ...plus });
const reunion = (field: string, before: string, after: string, at = '2026-12-30T10:00:00.000Z') => ligne({ entityKind: 'meeting', entityId: 'r', action: 'meetings.notes_updated', at, changes: [{ field, before, after }], data: { summary: 'Notes générales modifiées' } });

describe('lignes qui proposent de reprendre un texte', () => {
  it('un long texte de la fiche, jamais un champ court ni un champ calculé', () => {
    const ev = ligne({ changes: [{ field: 'fields.description', before: 'Avant', after: null }, { field: 'fields.lieu', before: 'A', after: 'B' }, { field: 'fields.calcul', before: 'A', after: 'B' }, { field: 'title', before: 'A', after: 'B' }] });
    expect(pastTexts(ev, type)).toEqual([{ place: { kind: 'field', itemId: 'i', field: 'description' }, label: 'Description', before: 'Avant', after: '' }]);
    expect(pastTexts(ev, undefined)).toEqual([]);
  });

  it('les trois textes d’une réunion', () => {
    expect(['generalNotes', 'briefing', 'agenda.p1.notes', 'agenda.p1.title'].map((f) => pastTexts(reunion(f, 'a', 'b'), undefined)[0]?.place)).toEqual([
      { kind: 'notes', meetingId: 'r' },
      { kind: 'briefing', meetingId: 'r' },
      { kind: 'point', meetingId: 'r', agendaId: 'p1' },
      undefined,
    ]);
  });

  it('rien sur un contenu effacé pour de bon', () => {
    expect(pastTexts(ligne({ changes: [{ field: 'fields.description', before: 'a', after: 'b' }], data: { purged: '2026-12-30' } }), type)).toEqual([]);
  });
});

it('montre d’abord le texte qui n’est pas celui d’aujourd’hui', () => {
  expect(firstShown({ before: 'vieux', after: 'neuf' }, 'neuf')).toBe('before');
  expect(firstShown({ before: 'vieux', after: 'neuf' }, 'plus tard')).toBe('after');
  expect(firstShown({ before: 'vieux', after: '' }, 'plus tard')).toBe('before');
  expect(firstShown({ before: '', after: 'neuf' }, 'neuf')).toBe('after');
});

it('les notes enregistrées pendant la frappe font une seule ligne, du premier texte au dernier', () => {
  const events = [reunion('generalNotes', 'a b', 'a b c', '2026-12-30T10:00:10.000Z'), reunion('generalNotes', 'a', 'a b', '2026-12-30T10:00:05.000Z'), reunion('agenda.p1.notes', '', 'point', '2026-12-30T10:00:04.000Z'), reunion('generalNotes', '', 'a')];
  const series = historySeries(events);
  expect(series.map((x) => x.events.length)).toEqual([2, 1, 1]);
  expect(pastTexts(series[0]!.shown, undefined)[0]).toMatchObject({ before: 'a', after: 'a b c' });
});

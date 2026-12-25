/**
 * BAO-4 relance D-264, étape R-b (UC-18) — écran de la note facultative : ce qui part à l'enregistrement (une note seule change la case ;
 * une note sans temps est signalée avant l'envoi ; retirer le temps retire la note), la phrase « qui lit la note » sous le champ (m11),
 * et la phrase d'un temps d'une autre unité, dont la note n'est pas affichée.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { NOTE_READERS } from '../../src/core/timesheets';
import { cellKey, cellNote, draftChanges, otherUnitGridText, typeCell } from '../../src/renderer/features/timesheets/model';
import { NoteField } from '../../src/renderer/features/timesheets/NoteField';

const MON = '2026-11-16';
const TUE = '2026-11-17';
const week: Pick<TimesheetWeek, 'rows' | 'days'> = {
  days: [MON, TUE],
  rows: [{ itemId: 'i-1', ref: 'A-1', title: 'Migration', typeKey: 'action', status: 'open', cells: [{ day: MON, quantity: 2, note: 'Préparé' }] }],
};
const k = (day: string) => cellKey('i-1', day);
const type = (text: string) => typeCell(new Map(), week.rows[0]!, MON, text);

describe('R-b : ce qui part à l’enregistrement', () => {
  it('la note affichée : celle tapée, sinon celle enregistrée', () => {
    expect(cellNote(week.rows[0]!, MON, new Map())).toBe('Préparé');
    expect(cellNote(week.rows[0]!, MON, new Map([[k(MON), 'Autre']]))).toBe('Autre');
    expect(cellNote(week.rows[0]!, TUE, new Map())).toBe('');
  });

  it('une note seule changée envoie la case avec sa quantité ; une note inchangée (aux espaces près) n’envoie rien', () => {
    expect(draftChanges(week, new Map(), new Map([[k(MON), 'Recette']])).entries).toEqual([{ itemId: 'i-1', day: MON, quantity: 2, expected: 2, note: 'Recette' }]);
    expect(draftChanges(week, new Map(), new Map([[k(MON), '  Préparé ']])).entries).toEqual([]);
    expect(draftChanges(week, new Map(), new Map([[k(MON), '  ']])).entries).toEqual([{ itemId: 'i-1', day: MON, quantity: 2, expected: 2, note: null }]);
    // Quantité seule changée : la note n'est pas envoyée (inchangée).
    expect(draftChanges(week, type('3')).entries).toEqual([{ itemId: 'i-1', day: MON, quantity: 3, expected: 2 }]);
  });

  it('note tapée sur une case sans temps : signalée, rien n’est envoyé pour elle ; temps retiré sans toucher la note : simple retrait', () => {
    const c = draftChanges(week, new Map(), new Map([[k(TUE), 'Seule']]));
    expect(c.noteWithoutTime).toEqual([k(TUE)]);
    expect(c.entries).toEqual([]);
    const cleared = draftChanges(week, type(''), new Map());
    expect(cleared).toMatchObject({ entries: [{ itemId: 'i-1', day: MON, quantity: null, expected: 2 }], noteWithoutTime: [] });
    expect(draftChanges(week, type('0'), new Map([[k(MON), 'Gardée']])).noteWithoutTime).toEqual([k(MON)]);
  });

  it('note invalide (saut de ligne, plus de 500 caractères) : signalée, jamais envoyée', () => {
    expect(draftChanges(week, new Map(), new Map([[k(MON), 'a\nb']])).invalidNotes).toEqual([k(MON)]);
    expect(draftChanges(week, new Map(), new Map([[k(MON), 'a'.repeat(501)]])).invalidNotes).toEqual([k(MON)]);
    expect(draftChanges(week, new Map(), new Map([[k(MON), 'a'.repeat(501)]])).entries).toEqual([]);
  });
});

describe('R-b : phrases de l’écran (m11)', () => {
  it('sous le champ : « Lue par vous et par qui gère les temps du projet ; personne d’autre. », rattachée au champ', () => {
    const html = renderToStaticMarkup(createElement(NoteField, { id: 'n', label: 'Note de A-1 Migration, lundi 16 novembre', value: 'Préparé', disabled: false, error: null, onChange: () => undefined }));
    expect(html).toContain(NOTE_READERS);
    expect(html).toMatch(/aria-describedby="n-lecteurs"/);
    expect(html).toContain('maxLength="500"');
    expect(html).toContain('value="Préparé"');
  });

  it('temps d’une autre unité : ni compté ni affiché, et sa note non plus — l’écran le dit', () => {
    expect(otherUnitGridText(0, 'j')).toBeNull();
    expect(otherUnitGridText(1, 'j')).toContain('Sa note éventuelle n’est pas affichée');
    expect(otherUnitGridText(2, 'j')).toContain('Leurs notes éventuelles ne sont pas affichées');
  });
});

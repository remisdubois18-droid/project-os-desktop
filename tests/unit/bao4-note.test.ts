/**
 * BAO-4 relance D-264, étape R-b (UC-18) — note facultative d'un temps : règles pures et bornes du contrat (m10).
 * Une ligne de texte simple, 500 caractères au plus ; rognée, vide après rognage = aucune note ; sauts de ligne et caractères de
 * contrôle refusés ; `note` absente = inchangée, `null` = retirée. Fusion de deux personnes : notes jointes par « ; », tronquées à 500.
 */
import { describe, expect, it } from 'vitest';
import { timesheetsParams } from '../../src/core/contracts/api/timesheets';
import { cleanNote, joinNotes, NOTE_NEEDS_TIME, NOTE_READERS, TIME_NOTE_MAX } from '../../src/core/timesheets';

const set = timesheetsParams['timesheets.set'];
const cell = (note: unknown) => ({ projectId: 'p-1', entries: [{ itemId: 'i-1', day: '2026-11-16', quantity: 2, note }] });
const parsed = (note: unknown) => set.safeParse(cell(note));

describe('R-b : bornes du contrat', () => {
  it('500 caractères acceptés, 501 refusés', () => {
    expect(TIME_NOTE_MAX).toBe(500);
    expect(parsed('a'.repeat(500)).success).toBe(true);
    expect(parsed('a'.repeat(501)).success).toBe(false);
  });

  it('une ligne : saut de ligne, retour chariot, séparateur de ligne et caractère de contrôle refusés ; une tabulation aussi', () => {
    for (const bad of ['a\nb', 'a\r\nb', 'a\u2028b', 'a\u0007b', 'a\tb']) expect(parsed(bad).success, JSON.stringify(bad)).toBe(false);
    expect(parsed('Préparé la recette — « lot 2 », 50 %').success).toBe(true);
  });

  it('`note` absente, `null` ou texte : trois formes admises ; tout autre type refusé', () => {
    expect(set.safeParse({ projectId: 'p-1', entries: [{ itemId: 'i-1', day: '2026-11-16', quantity: 2 }] }).success).toBe(true);
    expect(parsed(null).success).toBe(true);
    expect(parsed(3).success).toBe(false);
    expect(timesheetsParams['timesheets.setFor'].safeParse({ projectId: 'p-1', personId: 'x-1', entries: [{ itemId: 'i-1', day: '2026-11-16', quantity: 2, note: 'a\nb' }] }).success).toBe(false);
  });
});

describe('R-b : règles pures', () => {
  it('rognage : espaces retirés, vide ou d’espaces = aucune note (`null`)', () => {
    expect(cleanNote('  Recette du lot 2  ')).toBe('Recette du lot 2');
    expect(cleanNote('')).toBeNull();
    expect(cleanNote('    ')).toBeNull();
    expect(cleanNote(null)).toBeNull();
  });

  it('fusion : deux notes jointes par « ; », une seule gardée telle quelle, tronquées à 500 sans couper un caractère', () => {
    expect(joinNotes('a', 'b')).toBe('a ; b');
    expect(joinNotes(null, 'b')).toBe('b');
    expect(joinNotes('a', null)).toBe('a');
    expect(joinNotes(null, null)).toBeNull();
    const long = joinNotes('x'.repeat(400), 'y'.repeat(400))!;
    expect(long).toHaveLength(500);
    expect(long.startsWith(`${'x'.repeat(400)} ; `)).toBe(true);
    // Un caractère hors du plan de base (deux unités) n'est jamais coupé en deux.
    const emoji = joinNotes('x'.repeat(496), '😀😀')!;
    expect(emoji.length).toBeLessThanOrEqual(500);
    expect(emoji).toBe(`${'x'.repeat(496)} ; `.slice(0, 499));
    expect(/[\uD800-\uDBFF]$/.test(emoji)).toBe(false);
  });

  it('phrases dites à l’écran et par le service', () => {
    expect(NOTE_READERS).toBe('Lue par vous et par qui gère les temps du projet ; personne d’autre.');
    expect(NOTE_NEEDS_TIME).toBe('Une note accompagne un temps : saisissez le temps, ou retirez la note.');
  });
});

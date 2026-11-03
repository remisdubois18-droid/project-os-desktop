/**
 * F3D (UC-42 partiel ; D-132 (4)) — noyau pur de la copie rendue : verdict de lecture seule, « refaire le retour », phrases.
 * Constat rouge avant le code : les trois fonctions et les phrases n'existaient pas.
 */
import { describe, expect, it } from 'vitest';
import { handedBackVerdict, type HandedBackLine } from '../../src/core/domain/relay-guard';
import { canRedoReturn } from '../../src/core/domain/project-relay';
import { handedBackBannerText, handedBackRefusalText, handedBackGiveText } from '../../src/core/domain/relay-text';
import { projectWritable, readOnlyNote } from '../../src/core/domain/project-writable';
import { displayText } from '../../src/core/domain/project-file';

const back: HandedBackLine = { role: 'holds', kind: 'lend', state: 'closed', closedReason: 'handed_back', counterpartName: 'Paul', closedAt: '2026-11-04T10:00:00.000Z', fileWritten: true };

describe('handedBackVerdict', () => {
  it('lecture seule pour la ligne la plus récente holds / lend / handed_back, avec ou sans fichier', () => {
    expect(handedBackVerdict(back)).toEqual({ kind: 'readOnly', counterpartName: 'Paul', handedBackAt: '2026-11-04T10:00:00.000Z', fileWritten: true });
    expect(handedBackVerdict({ ...back, fileWritten: false })).toMatchObject({ kind: 'readOnly', fileWritten: false });
  });
  it('none pour aucune ligne, une ligne ouverte, gave fermée, superseded, handed_on, reclaimed, don définitif', () => {
    expect(handedBackVerdict(null).kind).toBe('none');
    expect(handedBackVerdict({ ...back, state: 'open', closedReason: null }).kind).toBe('none');
    expect(handedBackVerdict({ ...back, role: 'gave' }).kind).toBe('none');
    expect(handedBackVerdict({ ...back, closedReason: 'superseded' }).kind).toBe('none');
    expect(handedBackVerdict({ ...back, closedReason: 'handed_on' }).kind).toBe('none');
    expect(handedBackVerdict({ ...back, closedReason: 'reclaimed' }).kind).toBe('none');
    expect(handedBackVerdict({ ...back, kind: 'transfer' }).kind).toBe('none');
  });
  it('nom nettoyé, et « une autre personne » sans nom', () => {
    const v = handedBackVerdict({ ...back, counterpartName: `Pa\u0000ul‮${'x'.repeat(500)}` });
    if (v.kind !== 'readOnly') throw new Error('readOnly attendu');
    expect(v.counterpartName).not.toMatch(/[\u0000‮]/);
    expect(displayText(v.counterpartName)).toBe(v.counterpartName);
    const anon = handedBackVerdict({ ...back, counterpartName: null });
    if (anon.kind !== 'readOnly') throw new Error('readOnly attendu');
    expect(anon.counterpartName).toBe('une autre personne');
  });
});

describe('canRedoReturn', () => {
  it('vrai seulement pour une ligne rendue dont le fichier n’a pas été écrit', () => {
    expect(canRedoReturn({ ...back, fileWritten: false })).toBe(true);
    expect(canRedoReturn(back)).toBe(false);
    expect(canRedoReturn(null)).toBe(false);
    expect(canRedoReturn({ ...back, fileWritten: false, closedReason: 'reclaimed' })).toBe(false);
    expect(canRedoReturn({ ...back, fileWritten: false, role: 'gave' })).toBe(false);
  });
});

describe('phrases de la copie rendue', () => {
  const forbidden = /verrou|\bgel\b|bloqu|interdit|fabriqu|relais|paquet|empreinte/i;
  const pronoun = /\b(il|elle|lui|ils|elles|eux)\b/i;
  for (const name of ['Paul', 'Léa']) {
    const v = { counterpartName: name, handedBackAt: '2026-11-04T10:00:00.000Z' };
    it(`disent à qui et quand, sans mot interdit ni pronom (${name})`, () => {
      const phrases = [handedBackBannerText(v), handedBackRefusalText(v), handedBackGiveText()];
      expect(handedBackBannerText(v)).toContain(`Rendu à ${name} le 04/11/2026`);
      expect(handedBackRefusalText(v)).toContain(`Rendu à ${name} le 04/11/2026`);
      for (const p of phrases) {
        expect(p).not.toMatch(forbidden);
        expect(p).not.toMatch(pronoun);
      }
    });
  }
});

describe('projectWritable / readOnlyNote', () => {
  const p = { status: 'active' as const };
  it('actif, ni copie ni rendu : modifiable', () => {
    expect(projectWritable(p)).toBe(true);
    expect(projectWritable({ ...p, copy: true })).toBe(false);
    expect(projectWritable({ status: 'closed' })).toBe(false);
    expect(projectWritable({ ...p, handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } })).toBe(false);
  });
  it('une phrase pour la copie rendue, aucune sinon', () => {
    expect(readOnlyNote({ ...p, handedBack: { to: 'Paul', at: '2026-11-04T10:00:00.000Z' } })).toContain('Rendu à Paul le 04/11/2026');
    expect(readOnlyNote(p)).toBeNull();
  });
});

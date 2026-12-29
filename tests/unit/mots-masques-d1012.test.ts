/** D-1012 : mots toujours masqués, jusque dans les écritures où ils pourraient échapper au masquage. */
import { describe, expect, it } from 'vitest';
import { cutBeforeMask, maskText, unmaskText } from '../../src/core/providers/anonymize';

const sent = (text: string, words: string[], more: object = {}) => maskText(text, { people: [], amounts: [], words, ...more }).text;

describe('mots toujours masqués', () => {
  it.each([
    ['Santé 2030', 'Suivre le programme Santé 2030.'],
    ['Secret 7', 'Dossier Secret 7 à relire'],
    ['Santé', 'Pôle Santé 12'],
    ['12/05/2027', 'Ouverture le 12/05/2027'],
    ['Hélianthe', '2026Hélianthe'],
    ['Hélianthe', 'V2Hélianthe.docx'],
    ['Hélianthe', 'Hélianthe²'],
    ['Hélianthe', 'Hélianthe2b'],
    ['Hélianthe', 'HELIANTHE'],
    ['PlanAlpha', 'Le plan-alpha'],
    ['PlanAlpha', 'Plan Alpha'],
    ['Plan Alpha', 'PlanAlpha'],
    ['EDF', 'EDF2'],
    ['4512', 'Lot 4 512'],
    ['Strauß', 'STRAUSS'],
  ])('« %s » ne part pas dans « %s »', (word, text) => {
    const m = maskText(text, { people: [], amounts: [], words: [word] });
    expect(m.text).toMatch(/Masqué 1/);
    const flat = (s: string) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase().replace(/ß/g, 'ss');
    expect(flat(m.text.replace(/Masqué \d/g, ''))).not.toContain(flat(word));
    expect(unmaskText(m.text, m).text).toBe(text.normalize('NFC'));
  });

  it('un mot ordinaire voisin n’est pas touché', () => {
    expect(sent('L’alphabet et les plans', ['Alpha', 'Plan'])).toBe('L’alphabet et les plans');
  });

  it('un code court de projet interdit se cherche à la casse près, jamais dans les consignes', () => {
    const hidden = { names: [], codes: ['SI'] };
    expect(sent('Vérifier si le SI répond', [], { hidden })).toBe('Vérifier si le Masqué 1 répond');
    const text = 'Consigne SI. Donnée SI.';
    expect(maskText(text, { people: [], amounts: [], hidden }, { from: 13 }).text).toBe('Consigne SI. Donnée Masqué 1.');
  });

  it('« masqué 3 fois » n’est pas une étiquette inconnue ; « MASQUÉ 9 » l’est', () => {
    const m = maskText('Voir Hélianthe', { people: [], amounts: [], words: ['Hélianthe'] });
    expect(unmaskText('Le bouton est masqué 3 fois, la ligne masquée 2 jours.', m).unknown).toEqual([]);
    expect(unmaskText('Voir MASQUÉ 9.', m).unknown).toHaveLength(1);
  });

  it('un texte coupé avant le masquage perd le mot de la coupe, jamais sa moitié', () => {
    expect(cutBeforeMask('mot Hélianthe', 9)).toBe('mot ');
    expect(cutBeforeMask('mot Hélianthe', 3)).toBe('mot');
    expect(cutBeforeMask('x'.repeat(500), 200)).toHaveLength(200);
  });

  it('de longues listes restent rapides', () => {
    const words = Array.from({ length: 6_000 }, (_, i) => `Projet ${i} confidentiel`);
    const at = Date.now();
    sent('Le projet avance bien cette semaine. '.repeat(3_000), words);
    expect(Date.now() - at).toBeLessThan(6_000);
  });
});

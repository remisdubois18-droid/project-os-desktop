/**
 * V2-3 (Demande AUD-4-D3) : la comparaison des propositions de réunion ne ramène plus à vide un texte non latin ; sans cela,
 * aucune alerte de doublon ni de contradiction n’était levée pour des propositions en cyrillique, grec ou arabe.
 * `tokens` (forme historique, figée par `text-normalisation.test.ts`) n’est pas modifiée ; `similarity` et `proposalAlerts` utilisent
 * `comparisonTokens`.
 */
import { describe, expect, it } from 'vitest';
import { comparisonTokens, similarity } from '../../src/core/meetings/similarity';

describe('similarité de libellés non latins', () => {
  it('un même libellé non latin est semblable à lui-même ; deux libellés sans mot commun ne le sont pas', () => {
    expect(similarity('Подготовить техническое задание', 'Подготовить техническое задание')).toBe(1);
    expect(similarity('Подготовить техническое задание', 'Заказать новые компьютеры')).toBe(0);
    expect(similarity('Προετοιμασία τεχνικών προδιαγραφών', 'Προετοιμασία τεχνικών προδιαγραφών')).toBe(1);
    expect(similarity('إعداد المواصفات الفنية', 'شراء حواسيب جديدة')).toBe(0);
  });
  it('mots partagés : alerte de proximité (même seuil que pour le latin)', () => {
    expect(similarity('Подготовить техническое задание проекта', 'Подготовить техническое задание')).toBeGreaterThanOrEqual(0.6);
  });
  it('la partie latine reste comparée comme avant (accents, pluriels, mots vides)', () => {
    expect([...comparisonTokens('Rédiger LES Cahiers des charges')]).toEqual(['rediger', 'cahier', 'charge']);
    expect(similarity('Задача 1', 'Другая 1')).toBeLessThan(0.6);
  });
});

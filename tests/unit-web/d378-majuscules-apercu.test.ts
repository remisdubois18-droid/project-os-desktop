/**
 * D-378, constat SEC-N14 : à l'aperçu d'un envoi en ligne, les mots à majuscule restés en clair sont surlignés pour que
 * la personne voie un nom que le poste ne connaît pas (sonde de l'audit : « Nadège », « Thibault », « Fatoumata Diallo »,
 * et « Roy », « Luc », gardés en clair par la règle des quatre lettres confirmée par le propriétaire le 17/12/2026).
 * Le texte envoyé n'est jamais changé : seul l'affichage marque ces mots.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { maskText } from '../../src/core/providers/anonymize';
import { CAPITALS_NOTICE, capitalsToCheck } from '../../src/renderer/features/providers/anonymize-texts';
import { SentText } from '../../src/renderer/features/providers/SentText';

const LISTE = { people: [['Jean Martin'], ['Luc Roy']], amounts: [] };
const words = (text: string) => capitalsToCheck(text).map((s) => text.slice(s.start, s.end));

describe('mots à majuscule restés en clair (SEC-N14, D-378)', () => {
  it('noms inconnus et noms courts de la liste, restés en clair après masquage : surlignés', () => {
    const sent = maskText('Roy valide ; Luc relance. Tour de table : Nadège, Thibault et Fatoumata Diallo sont d’accord avec Jean Martin.', LISTE).text;
    expect(sent).toContain('Personne 1');
    // « Tour » (mot ordinaire en tête de phrase) est surligné à tort : un coup d'œil, accepté plutôt qu'un nom sans marque.
    expect(words(sent)).toEqual(['Roy', 'Luc', 'Tour', 'Nadège', 'Thibault', 'Fatoumata', 'Diallo']);
  });

  it('étiquettes, sigles courts et mots outils en tête de phrase : jamais surlignés', () => {
    expect(words('Le chef de projet relance Personne 2 pour Montant A. Pour le SIRH, Identifiant 1 reste masqué.')).toEqual([]);
    // FDP-06 : étiquettes des mentions de santé et des secrets.
    expect(words('Le chef de projet est en Santé 1 ; Secret 2 à changer.')).toEqual([]);
    expect(words('Projet : Refonte\nQuestion : que fait Personne 1 ?')).toEqual(['Refonte']);
  });

  it('rendu : surlignage et mention pour un envoi en ligne ; rien pour une IA du poste ; texte inchangé', () => {
    const text = 'Nadège relance Personne 1.';
    const online = renderToStaticMarkup(createElement(SentText, { text, outside: true }));
    expect(online).toContain('<mark class="providers-capital" data-capital-word="true">Nadège</mark>');
    expect(online).toContain(CAPITALS_NOTICE(1));
    expect(online.replace(/<[^>]+>/g, '')).toContain(text);
    const local = renderToStaticMarkup(createElement(SentText, { text, outside: false }));
    expect(local).not.toContain('<mark');
    expect(local).not.toContain('data-capitals-notice');
  });
});

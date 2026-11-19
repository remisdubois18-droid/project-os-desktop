/**
 * IA-ANON, relance 1 (UC-41) — nom de famille seul d'une personne connue. Réponse du propriétaire (2026-11-19, mot pour
 * mot) : « Oui, 4 lettres et + » — « Martin » est masqué ; « Roy » ne l'est pas. Masquage pur, aucun réseau, aucune base.
 *
 * Relance 2 (décision de l'orchestrateur après la relecture de suivi) : un nom seul reçoit **sa propre étiquette**,
 * retraduite par le mot tel qu'il était écrit, jamais par le nom entier. Relance 3 (décision de l'orchestrateur) : le nom
 * de famille seul est le **dernier mot** du nom (ou ce qui suit le premier mot), sauf écriture marquée par des capitales
 * ou une virgule ; la règle « chaque mot quand l'ordre est inconnu » de la relance 2 est retirée, et les essais qui la
 * figeaient ont été corrigés.
 */
import { describe, expect, it } from 'vitest';
import { maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';

const KNOWN: KnownData = { people: [['Jean Martin', 'J. Martin'], ['Mia Durand'], ['Anne-Sophie de La Tour']], amounts: [] };

describe('nom de famille seul', () => {
  it('« Martin » seul est masqué sous sa propre étiquette, retraduite par le mot écrit ; « Roy » (moins de 4 lettres) ne l’est pas', () => {
    const known: KnownData = { people: [['Jean Martin'], ['Luc Roy']], amounts: [] };
    const m = maskText('Martin relance Roy. Jean Martin confirme, MARTIN aussi.', known);
    expect(m.text).toBe('Personne 1 relance Roy. Personne 2 confirme, Personne 1 aussi.');
    expect(m.table.get('Personne 1')).toBe('Martin');
    expect(m.table.get('Personne 2')).toBe('Jean Martin');
    expect(m.counts.person).toBe(2);
    expect(maskText('Luc Roy arrive', known).text).toBe('Personne 1 arrive');
  });

  it('mots entiers : « Martinez » n’est pas « Martin » ; le prénom seul reste quand l’écriture dit lequel est le nom', () => {
    expect(maskText('Martinez arrive avec Jean.', { people: [['MARTIN Jean']], amounts: [] }).text).toBe('Martinez arrive avec Jean.');
    // Écriture sans capitales ni virgule : le nom de famille est le dernier mot, « Jean » seul reste (relance 3).
    expect(maskText('Martinez arrive avec Jean.', KNOWN).text).toBe('Martinez arrive avec Jean.');
  });

  it('nom à particule : « de La Tour » seul est masqué entier, sous sa propre étiquette', () => {
    const m = maskText('Mme de La Tour a signé.', KNOWN);
    expect(m.text).toBe('Mme Personne 1 a signé.');
    expect(m.table.get('Personne 1')).toBe('de La Tour');
  });

  it('nom de famille tiré d’un alias, d’une écriture « NOM Prénom » et d’une écriture « Nom, Prénom »', () => {
    const known: KnownData = { people: [['DURAND Mia'], ['Paul', 'P. Lefèvre'], ['Blanchard, Zoé']], amounts: [] };
    const m = maskText('Durand puis Lefevre et Blanchard, pas Mia ni Zoé.', known);
    expect(m.text).toBe('Personne 1 puis Personne 2 et Personne 3, pas Mia ni Zoé.');
  });

  it('accents décomposés (NFD) : le nom de famille seul est reconnu aussi', () => {
    expect(maskText('Lefèvre seule'.normalize('NFD'), { people: [['Hélène Lefèvre']], amounts: [] }).text).toBe('Personne 1 seule');
  });

  it('deux personnes connues du même nom : étiquette propre au nom, retraduite par le mot écrit, jamais par l’une des deux', () => {
    const known: KnownData = { people: [['Jean Martin'], ['Lucie Martin']], amounts: [] };
    const m = maskText('Martin a appelé Lucie Martin.', known);
    expect(m.text).toBe('Personne 1 a appelé Personne 2.');
    expect(m.table.get('Personne 1')).toBe('Martin');
    expect(m.table.get('Personne 2')).toBe('Lucie Martin');
    expect(unmaskText('Personne 1 rappelle.', m).text).toBe('Martin rappelle.');
  });

  it('le nom entier l’emporte ; un nom de famille déjà couvert par un nom entier ne pose pas d’étiquette de plus', () => {
    const known: KnownData = { people: [['Marie Paul'], ['Paul Durand']], amounts: [] };
    const m = maskText('Marie Paul Durand vient, puis Durand seul.', known);
    for (const secret of ['Marie', 'Paul', 'Durand']) expect(m.text, secret).not.toContain(secret);
    // Relance 2 : « Durand » seul revient « Durand », jamais « Paul Durand ».
    expect(unmaskText(m.text, m).text).toBe('Marie Paul Durand vient, puis Durand seul.');
  });

  it('un nom de famille séparé de son prénom par un séparateur de données est masqué ; le prénom seul reste (relance 3)', () => {
    expect(maskText('Jean | Martin\nJean\nMartin', KNOWN).text).toBe('Jean | Personne 1\nJean\nPersonne 1');
    expect(maskText('Luc | Roy', { people: [['Luc Roy']], amounts: [] }).text).toBe('Luc | Roy');
  });
});

/**
 * D-344 (US-050, constat SEC-08 de l'audit) — rappel du masquage mesuré sur un corpus de référence. Fonctions pures.
 *
 * Le rappel du périmètre (noms de la liste sous toutes leurs écritures, noms annoncés par une civilité, courriels,
 * téléphones, IBAN, montants, adresses) doit atteindre 99 % ; ce qui est hors de portée des motifs est mesuré et publié.
 * Le relevé est écrit dans `test-results/anonymisation/rappel.md` et repris dans `docs/qualite/MESURE_ANONYMISATION.md`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { civilityNames, maskText, unmaskText, type KnownData } from '../../src/core/providers/anonymize';
import { CORPUS, HORS_PORTEE, LISTE, MOTS_COURANTS, NEUTRES } from '../fixtures/anonymisation/corpus';
import { mesurer, rapport, surMasquage } from '../helpers/mesure-anonymisation';

describe('D-344 — rappel mesuré sur le corpus de référence', () => {
  const dans = mesurer(CORPUS);
  const hors = mesurer(HORS_PORTEE);
  const neutres = surMasquage(NEUTRES, LISTE);
  const courants = surMasquage(MOTS_COURANTS, LISTE);

  it('écrit le relevé de la mesure', () => {
    const dir = join(process.cwd(), 'test-results', 'anonymisation');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'rappel.md'), rapport(dans, hors, neutres, courants));
    writeFileSync(join(dir, 'rappel.json'), JSON.stringify({ dans, hors, neutres, courants }, null, 2));
    expect(dans.apparitions).toBeGreaterThanOrEqual(300);
  });

  it('rappel ≥ 99 % sur le périmètre', () => {
    expect(dans.fuites).toEqual([]);
    expect(dans.rappel).toBeGreaterThanOrEqual(0.99);
  });

  it('chaque genre est représenté', () => {
    expect(Object.keys(dans.parGenre).sort()).toEqual(['IBAN', 'adresse', 'courriel', 'identifiant', 'montant', 'personne', 'santé', 'secret', 'téléphone']);
  });

  it('aucune étiquette dans les textes neutres', () => {
    expect(neutres.filter((n) => n.etiquettes > 0)).toEqual([]);
  });

  it('chaque texte du corpus est entièrement retraduit (aucune étiquette restante ni inconnue)', () => {
    for (const cas of CORPUS) {
      const m = maskText(cas.texte, cas.connus);
      const back = unmaskText(m.text, m);
      expect(back.unknown, cas.id).toEqual([]);
      for (const label of m.table.keys()) expect(back.text, cas.id).not.toContain(label);
    }
  });
});

describe('D-344 — prénom seul et noms annoncés par une civilité', () => {
  const MARTIN_JEAN: KnownData = { people: [['Martin Jean']], amounts: [] };

  it('cas de l’audit : « Martin Jean » inscrit nom avant prénom sans marque, « Martin » seul part masqué', () => {
    const m = maskText('Martin Jean, agent du service RH. Martin rappelle l’échéance ; Jean confirme.', MARTIN_JEAN);
    expect(m.text).not.toMatch(/Martin|Jean/);
    expect(unmaskText(m.text, m).text).toBe('Martin Jean, agent du service RH. Martin rappelle l’échéance ; Jean confirme.');
  });

  it('un prénom seul de la liste est masqué quelle que soit sa casse, comme le nom de famille', () => {
    const known: KnownData = { people: [['Claire Dupuis']], amounts: [] };
    expect(maskText('Claire valide.', known).text).toBe('Personne 1 valide.');
    expect(maskText('vu avec claire.', known).text).toBe('vu avec Personne 1.');
  });

  it('partie d’un nom composé ou élidé de la liste', () => {
    expect(maskText('Voir Lefèvre puis Dubois.', { people: [['Hélène Dubois-Lefèvre']], amounts: [] }).text).toBe('Voir Personne 1 puis Personne 2.');
    expect(maskText('Ormesson signe.', { people: [['Anne d’Ormesson']], amounts: [] }).text).toBe('Personne 1 signe.');
  });

  it('nom pris après une civilité : reconnu ensuite seulement avec une capitale ; titres, jours et mois sautés', () => {
    const none: KnownData = { people: [], amounts: [] };
    expect(maskText('Mme Claire. La note est claire.', none).text).toBe('Mme Personne 1. La note est claire.');
    expect(maskText('M. Dupont Lundi, puis le lundi suivant.', none).text).toBe('M. Personne 1 Lundi, puis le lundi suivant.');
    expect(civilityNames('Monsieur le Professeur Bernard et M. le Maire Jean Dupont')).toEqual(['Bernard', 'Jean Dupont']);
    expect(civilityNames('madame Durand, MME ROUX, Mme. Petit, M.Morel, M. J. Dupont, MM. Faure et Girard, Mesdames Blanc, Roux et Petit')).toEqual([
      'Durand', 'ROUX', 'Petit', 'Morel', 'J. Dupont', 'Faure', 'Girard', 'Blanc', 'Roux',
    ]);
  });

  it('un prénom de moins de quatre lettres ne part pas seul (règle du propriétaire)', () => {
    expect(maskText('Léa valide.', { people: [['Léa Fontaine']], amounts: [] }).text).toBe('Léa valide.');
  });

  it('nom annoncé par une civilité, puis repris seul', () => {
    const m = maskText('M. Dupont ouvre la séance. Dupont présente le budget.', { people: [], amounts: [] });
    expect(m.text).toBe('M. Personne 1 ouvre la séance. Personne 1 présente le budget.');
    expect(unmaskText('Personne 1 valide.', m).text).toBe('Dupont valide.');
  });

  it('un nom de la liste annoncé par une civilité garde l’étiquette de sa personne', () => {
    const m = maskText('Jean Martin arrive. M. Jean Martin signe.', { people: [['Jean Martin']], amounts: [] });
    expect(m.text).toBe('Personne 1 arrive. M. Personne 1 signe.');
  });

  it('titres et fonctions après une civilité ne sont pas des noms', () => {
    expect(civilityNames('M. le Maire, Madame la Directrice, Monsieur le Président, Mme la Responsable et M. le Préfet.')).toEqual([]);
    expect(civilityNames('Mme de Villiers et Monsieur Jean-Luc MOREL')).toEqual(['de Villiers', 'Jean-Luc MOREL']);
  });
});

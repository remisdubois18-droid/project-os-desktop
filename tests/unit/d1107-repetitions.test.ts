/** D-1107 — répétitions écrites dans l'ajout rapide : lues quand elles sont sûres, laissées dans le titre sinon. */
import { describe, expect, it } from 'vitest';
import { parseQuickAdd } from '../../src/core/domain/quick-add';
import { repeatChoices, repeatText } from '../../src/core/domain/quick-repeat';

// Jeudi.
const today = '2026-12-24';
const read = (text: string, refused: string[] = []) => {
  const r = parseQuickAdd(text, { today, people: [], projects: [], refused });
  const p = r.parts.find((x) => x.kind === 'repeat');
  return [r.title, p ? `${repeatText(p.rule)}, ${p.first}` : null];
};

describe('D-1107 — « tous les lundis » dans l’ajout rapide', () => {
  it.each([
    ['Arroser les plantes tous les lundis', 'Arroser les plantes', 'tous les lundis, 2026-12-28'],
    ['Arroser les plantes chaque lundi matin', 'Arroser les plantes', 'tous les lundis, 2026-12-28'],
    ['Arroser les plantes un lundi sur deux', 'Arroser les plantes', 'un lundi sur deux, 2026-12-28'],
    ['Payer le loyer tous les 5 du mois', 'Payer le loyer', 'le 5 de chaque mois, 2027-01-05'],
    ['Payer le loyer le 1er de chaque mois', 'Payer le loyer', 'le 1er de chaque mois, 2027-01-01'],
    ['Payer chaque lundi', 'Payer', 'tous les lundis, 2026-12-28'],
    ['Chaque lundi arroser les plantes', 'arroser les plantes', 'tous les lundis, 2026-12-28'],
    ['Point d’équipe tous les mardis et jeudis', 'Point d’équipe', 'tous les mardis et jeudis, 2026-12-24'],
    ['Relever les compteurs tous les 15 jours', 'Relever les compteurs', 'tous les 15 jours, 2026-12-24'],
    ['Trier les messages chaque jour ouvré', 'Trier les messages', 'du lundi au vendredi, 2026-12-24'],
    ['Envoyer le point chaque mois à Paul', 'Envoyer le point à Paul', 'le 24 de chaque mois, 2026-12-24'],
    ['Renouveler le contrat tous les ans', 'Renouveler le contrat', 'chaque année, 2026-12-24'],
  ])('%s', (text, title, repeat) => expect(read(text)).toEqual([title, repeat]));

  it('une date écrite est le début de la répétition', () => {
    expect(read('Faire le point chaque semaine demain')).toEqual(['Faire le point', 'chaque semaine, 2026-12-25']);
  });
  it('une tournure qui peut dire autre chose reste dans le titre', () => {
    for (const text of ['Relire tous les mois impayés', 'Liste de tous les lundis', 'Ouvrir tous les lundis sauf en août', 'Vérifier toutes les 2 heures', 'Bilan toutes les 2 semaines à partir de lundi', 'Voir tous les lundis du projet']) expect(read(text)[1], text).toBeNull();
  });
  it('refusée d’un clic, elle redevient du texte ; deux répétitions n’en font aucune', () => {
    expect(read('Payer chaque lundi', ['chaque lundi'])[1]).toBeNull();
    expect(read('Payer chaque lundi et relancer chaque mois')[1]).toBeNull();
  });
  it('le choix proposé garde la répétition en place, sans doublon', () => {
    const rule = { unit: 'day' as const, every: 15, anchorDay: 24 };
    expect(repeatChoices(today, rule)[0]).toEqual({ key: 'tous les 15 jours', rule });
    expect(repeatChoices(today, { unit: 'weekdays', every: 1, anchorDay: 8 }).map((c) => c.key)).toEqual(['chaque jour', 'du lundi au vendredi', 'tous les jeudis', 'un jeudi sur deux', 'le 24 de chaque mois', 'tous les 3 mois, le 24', 'chaque année']);
  });
});

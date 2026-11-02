/**
 * T9a — les phrases de la page « Projets » pour les favoris, les récents et la recherche : exactes, troncature
 * idempotente, aucun mot interdit des écrans. Chaque promesse est comparée au comportement par les essais d'intégration
 * (`t9-marques-api`, `t9-sans-effet`) et par l'e2e (leçon 8).
 */
import { describe, expect, it } from 'vitest';
import {
  ADD_FAVORITE,
  CLEAR_RECENT,
  FAVORITES_FULL,
  FAVORITES_HINT,
  FAVORITES_TITLE,
  FAVORITE_FAILED,
  LIST_TITLE,
  MARKS_NOTE,
  RECENT_CLEARED,
  RECENT_HINT,
  RECENT_TITLE,
  REMOVE_FAVORITE,
  SEARCH_HINT,
  SEARCH_LABEL,
  cutName,
  favoriteAnnounced,
  favoriteLabel,
  searchFound,
} from '../../src/renderer/features/projects/project-marks-messages';
import { NO_ACCOUNT_REASON, NO_RIGHT_REASON } from '../../src/renderer/features/projects/use-project-marks';

describe('phrases exactes', () => {
  it('titres et boutons', () => {
    expect([FAVORITES_TITLE, RECENT_TITLE, LIST_TITLE, CLEAR_RECENT, ADD_FAVORITE, REMOVE_FAVORITE, SEARCH_LABEL]).toEqual([
      'Favoris',
      'Récents',
      'Liste des projets',
      'Vider les récents',
      'Mettre en favori',
      'Retirer des favoris',
      'Chercher un projet',
    ]);
  });
  it('notes, limites et raisons', () => {
    expect(MARKS_NOTE).toBe('Vos favoris et vos récents ne sont vus que par vous. Ils ne changent rien aux projets.');
    expect(FAVORITES_HINT).toBe('Au plus 30 favoris.');
    expect(RECENT_HINT).toBe('Les 8 derniers projets que vous avez ouverts.');
    expect(FAVORITES_FULL).toBe('Vous avez déjà 30 favoris : retirez-en un avant d’en ajouter un autre.');
    expect(FAVORITE_FAILED).toBe('Le favori n’a pas pu être enregistré. Réessayez.');
    expect(RECENT_CLEARED).toBe('La liste des récents est vide.');
    expect(SEARCH_HINT).toBe('Cherche dans le nom et dans le code du projet.');
    expect(NO_ACCOUNT_REASON).toBe('Choisissez votre compte pour garder des favoris.');
    expect(NO_RIGHT_REASON).toBe('Votre compte ne peut pas encore garder de favoris dans cet espace.');
  });
  it('phrases construites', () => {
    expect(favoriteLabel('Alpha', false)).toBe('Mettre en favori : Alpha');
    expect(favoriteLabel('Alpha', true)).toBe('Retirer des favoris : Alpha');
    expect(favoriteAnnounced('Alpha', true)).toBe('« Alpha » est dans vos favoris.');
    expect(favoriteAnnounced('Alpha', false)).toBe('« Alpha » n’est plus dans vos favoris.');
    expect(searchFound(1)).toBe('1 projet trouvé');
    expect(searchFound(2)).toBe('2 projets trouvés');
    expect(searchFound(0)).toBe('Aucun projet trouvé.');
  });
});

describe('troncature du nom annoncé : idempotente', () => {
  it('noms de longueur limite, avec accents et paires de substitution', () => {
    for (const name of ['a'.repeat(79), 'a'.repeat(80), 'a'.repeat(81), 'é'.repeat(200), '😀'.repeat(200), 'Projet 😀 é'.repeat(30)]) {
      const once = cutName(name);
      expect(Array.from(once).length).toBeLessThanOrEqual(80);
      expect(cutName(once)).toBe(once);
    }
    expect(cutName('Court')).toBe('Court');
  });
});

describe('aucun mot interdit, aucune promesse que le code ne tient pas', () => {
  const all = [FAVORITES_HINT, RECENT_HINT, MARKS_NOTE, FAVORITES_FULL, FAVORITE_FAILED, RECENT_CLEARED, SEARCH_HINT, NO_ACCOUNT_REASON, NO_RIGHT_REASON].join(' ');
  it('pas de jargon ni d’identifiant technique', () => {
    expect(all).not.toMatch(/ui_|scope|portée|JSON|document de préférences|station|poste/i);
  });
  it('ne promet pas que les favoris restent sur ce poste (non établi pour l’espace individuel : voir la fiche)', () => {
    expect(all).not.toMatch(/ce poste|cet ordinateur/i);
  });
});

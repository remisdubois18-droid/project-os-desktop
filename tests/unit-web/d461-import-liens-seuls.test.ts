/**
 * D-461 (suite de D-424) — aperçu d'un réimport sans aucune ligne à écrire : des liens manquent → bouton « Créer N liens » et phrase
 * qui le dit ; ni ligne ni lien → phrase « Rien à importer » et bouton désactivé ; une ligne à écrire → texte habituel.
 */
import { describe, expect, it } from 'vitest';
import { linksOnlyConfirm } from '../../src/renderer/features/projects/wbs/ImportLinksField';

const links = (created: number, existing = 0) => ({ created, existing, ignored: 0, adjusted: 0, details: [] });

describe('D-461 : confirmation d’un réimport des liens seuls', () => {
  it('liens manquants : création des liens seuls', () => {
    expect(linksOnlyConfirm(0, links(3, 5))).toEqual({
      kind: 'links',
      button: 'Créer 3 liens',
      text: 'Toutes les tâches sont déjà à jour : confirmer crée seulement les 3 liens qui manquent entre elles, en une seule opération tracée dans l’historique (annulable avec le lot).',
    });
    expect(linksOnlyConfirm(0, links(1))).toMatchObject({ kind: 'links', button: 'Créer 1 lien', text: expect.stringContaining('seulement le lien qui manque') });
  });

  it('ni ligne ni lien : rien à importer, phrase claire', () => {
    expect(linksOnlyConfirm(0, links(0, 8))).toEqual({ kind: 'nothing', text: 'Rien à importer : toutes les lignes sont déjà à jour, ignorées ou en erreur, et aucun lien entre les tâches ne manque dans le projet.' });
    expect(linksOnlyConfirm(0, undefined)).toEqual({ kind: 'nothing', text: 'Rien à importer : toutes les lignes sont déjà à jour, ignorées ou en erreur.' });
  });

  it('au moins une ligne à écrire : texte habituel', () => {
    expect(linksOnlyConfirm(2, links(3))).toBeNull();
    expect(linksOnlyConfirm(1, undefined)).toBeNull();
  });
});

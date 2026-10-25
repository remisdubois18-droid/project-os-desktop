/** Correspondances enregistrées par nom de colonne (UC-06, P4a) : logique pure. */
import { describe, expect, it } from 'vitest';
import { appliedWarnings, applySavedMapping, entriesFromColumns, savedSourceSettings, settingsFromSaved } from '../../src/core/imports/saved-mappings';

const TARGETS = ['title', 'ref', 'field:montant_prevu', 'field:montant_engage'];

describe('entriesFromColumns', () => {
  it('normalise les noms (accents, casse, espaces) et mémorise aussi les colonnes ignorées', () => {
    expect(
      entriesFromColumns([
        { header: 'Libellé', target: 'title' },
        { header: '  Budget   VOTÉ ', target: 'field:montant_prevu' },
        { header: 'N° d’engagement', target: '' },
      ]),
    ).toEqual([
      { header: 'libelle', target: 'title' },
      { header: 'budget vote', target: 'field:montant_prevu' },
      { header: 'n d engagement', target: '' },
    ]);
  });
  it('ignore un en-tête vide et ne garde que le premier d’un en-tête en double', () => {
    expect(
      entriesFromColumns([
        { header: '', target: 'title' },
        { header: 'Montant', target: 'field:montant_prevu' },
        { header: 'montant', target: 'field:montant_engage' },
      ]),
    ).toEqual([{ header: 'montant', target: 'field:montant_prevu' }]);
  });
});

describe('applySavedMapping', () => {
  const entries = entriesFromColumns([
    { header: 'Libellé', target: 'title' },
    { header: 'Budget voté', target: 'field:montant_prevu' },
    { header: 'Engagé', target: 'field:montant_engage' },
    { header: 'N° d’engagement', target: '' },
  ]);

  it('convertit les noms en cibles par index, quel que soit l’ordre des colonnes', () => {
    const a = applySavedMapping(entries, ['Engagé', 'LIBELLE', 'N° d’engagement', 'Budget voté'], TARGETS);
    expect(a.mapping).toEqual(['field:montant_engage', 'title', '', 'field:montant_prevu']);
    expect(a.missing).toEqual([]);
    expect(a.added).toEqual([]);
    expect(appliedWarnings(a)).toEqual([]);
  });

  it('signale une colonne enregistrée absente et une colonne nouvelle, sans rien deviner', () => {
    const a = applySavedMapping(entries, ['Libellé', 'Budget voté', 'Observations'], TARGETS);
    expect(a.mapping).toEqual(['title', 'field:montant_prevu', '']);
    expect(a.missing).toEqual(['engage']);
    expect(a.added).toEqual(['Observations']);
    const text = appliedWarnings(a).join(' ');
    expect(text).toContain('absentes du fichier');
    expect(text).toContain('« engage »');
    expect(text).toContain('« Observations »');
  });

  it('une colonne dont la destination n’existe plus dans la méthode reste non importée et est signalée', () => {
    const a = applySavedMapping(entries, ['Libellé', 'Budget voté', 'Engagé'], ['title', 'field:montant_prevu']);
    expect(a.mapping).toEqual(['title', 'field:montant_prevu', '']);
    expect(a.invalidTargets).toEqual(['field:montant_engage']);
    expect(appliedWarnings(a).join(' ')).toContain('field:montant_engage');
  });

  it('en-tête en double : seule la première colonne est appliquée ; une cible n’est alimentée qu’une fois', () => {
    const a = applySavedMapping(entries, ['Libellé', 'libelle', 'Budget voté'], TARGETS);
    expect(a.mapping).toEqual(['title', '', 'field:montant_prevu']);
    expect(a.duplicates).toEqual(['libelle']);
    const twice = applySavedMapping([{ header: 'a', target: 'title' }, { header: 'b', target: 'title' }], ['a', 'b'], TARGETS);
    expect(twice.mapping).toEqual(['title', '']);
  });

  it('un en-tête vide dans le fichier est « nouveau », jamais deviné', () => {
    const a = applySavedMapping(entries, ['Libellé', ''], TARGETS);
    expect(a.mapping).toEqual(['title', '']);
    expect(a.added).toEqual(['']);
  });
});

describe('réglages de lecture et paramètres', () => {
  it('ne reprend encodage et séparateur que s’ils avaient été choisis (pas `auto`)', () => {
    expect(savedSourceSettings({ valueMappings: {}, sheet: null, encoding: 'auto', delimiter: 'auto' })).toEqual({});
    expect(savedSourceSettings({ valueMappings: {}, sheet: 'Budget', encoding: 'windows-1252', delimiter: ';' })).toEqual({ encoding: 'windows-1252', delimiter: ';', sheet: 'Budget' });
  });
  it('assemble correspondance par index et correspondances de valeurs', () => {
    const applied = applySavedMapping([{ header: 'libelle', target: 'title' }], ['Libellé'], TARGETS);
    expect(settingsFromSaved({ valueMappings: { state: { Soldé: 'payee' } }, sheet: null, encoding: null, delimiter: null }, applied)).toEqual({
      mapping: ['title'],
      valueMappings: { state: { Soldé: 'payee' } },
    });
  });
});

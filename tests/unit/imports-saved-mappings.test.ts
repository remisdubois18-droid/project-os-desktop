/** Correspondances enregistrées par nom de colonne (UC-06, P4a) : logique pure. */
import { describe, expect, it } from 'vitest';
import { appliedWarnings, applySavedMapping, entriesFromColumns, readableSource, savedSourceSettings, settingsFromSaved } from '../../src/core/imports/saved-mappings';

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
  it('feuille renommée (D-1317) : la feuille ouverte sert à sa place, et c’est dit ; sinon rien ne change', () => {
    const source = { sheets: ['Février', 'Notes'], sheet: 'Février' };
    const renamed = readableSource({ sheet: 'Janvier', delimiter: ';' }, source);
    expect(renamed.reading).toEqual({ sheet: 'Février', delimiter: ';' });
    expect(renamed.warnings).toEqual(['La feuille « Janvier » n’est pas dans ce classeur : la feuille « Février » est lue à sa place. Vérifiez que c’est la bonne.']);
    expect(readableSource({ sheet: 'Notes' }, source)).toEqual({ reading: { sheet: 'Notes' }, warnings: [] });
    expect(readableSource({}, source)).toEqual({ reading: {}, warnings: [] });
    // Fichier CSV : pas de feuille à remplacer.
    expect(readableSource({ sheet: 'Janvier' }, { sheets: [], sheet: null })).toEqual({ reading: { sheet: 'Janvier' }, warnings: [] });
  });
  it('assemble correspondance par index et correspondances de valeurs', () => {
    const applied = applySavedMapping([{ header: 'libelle', target: 'title' }], ['Libellé'], TARGETS);
    expect(settingsFromSaved({ valueMappings: { state: { Soldé: 'payee' } }, sheet: null, encoding: null, delimiter: null }, applied)).toEqual({
      mapping: ['title'],
      valueMappings: { state: { Soldé: 'payee' } },
    });
  });
});

describe('V2-3 : en-têtes enregistrés avant le changement de règle de comparaison', () => {
  // Entrées telles que l’ancienne règle (a-z0-9 seulement) les a mémorisées.
  const OLD = [
    { header: 'surface m', target: 'title' },
    { header: 'pr ve', target: 'field:montant_prevu' },
    { header: 'stra e', target: 'field:montant_engage' },
  ];
  const HEADERS = ['Surface m²', 'Prøve', 'Straße'];

  it('retrouve une correspondance mémorisée selon l’ancienne règle : aucune colonne signalée absente ni ajoutée', () => {
    const r = applySavedMapping(OLD, HEADERS, TARGETS);
    expect(r.mapping).toEqual(['title', 'field:montant_prevu', 'field:montant_engage']);
    expect(r.missing).toEqual([]);
    expect(r.added).toEqual([]);
  });
  it('une entrée enregistrée avec la règle actuelle reste retrouvée', () => {
    const r = applySavedMapping(entriesFromColumns(HEADERS.map((header, i) => ({ header, target: TARGETS[i + 1]! }))), HEADERS, TARGETS);
    expect(r.mapping).toEqual(TARGETS.slice(1));
    expect(r.missing).toEqual([]);
    expect(r.added).toEqual([]);
  });
  it('un texte non latin composé et décomposé donne la même clé (NFC)', () => {
    const composed = 'й'; // й précomposé
    const decomposed = 'й'; // и + U+0306
    const entries = entriesFromColumns([{ header: `Колонка ${composed}`, target: 'title' }]);
    const r = applySavedMapping(entries, [`Колонка ${decomposed}`], TARGETS);
    expect(r.mapping).toEqual(['title']);
    expect(r.added).toEqual([]);
  });
});

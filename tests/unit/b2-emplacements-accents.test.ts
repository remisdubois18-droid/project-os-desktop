/**
 * B2 (UC-23) — noms d'emplacement accentués : une seule grammaire (toute lettre, forme NFC), la même dans
 * `parsePlaceholder`, `parseTag`, le contrat (`bindingSchema`) et la liste des classeurs ODF.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bindingSchema } from '../../src/core/contracts/api/documents';
import { cellTag, emptyListTag, inspectPart, parsePlaceholder, parseTag, scalarTag, SLOT_NAME_PATTERN, summarizeInspection, type PartInspection } from '../../src/core/documents/wordml';
import { parseXml } from '../../src/core/documents/xml';
import { documentXml, p } from '../fixtures/documents/docx-builder';

const nfd = (s: string) => s.normalize('NFD');
const nfc = (s: string) => s.normalize('NFC');

function inspect(xml: string) {
  const acc: PartInspection = { slots: new Map(), malformed: [] };
  inspectPart(parseXml(xml), acc);
  return summarizeInspection(acc);
}

describe('parsePlaceholder', () => {
  it('accepte les lettres accentuées, la ligature, la liste et sa colonne', () => {
    expect(parsePlaceholder('échéance')).toEqual({ slot: 'échéance', column: null });
    expect(parsePlaceholder(' Élève ')).toEqual({ slot: 'Élève', column: null });
    expect(parsePlaceholder('œuvre')).toEqual({ slot: 'œuvre', column: null });
    expect(parsePlaceholder('naïve.colonne')).toEqual({ slot: 'naïve', column: 'colonne' });
    expect(parsePlaceholder('liste.élément')).toEqual({ slot: 'liste', column: 'élément' });
    expect(parsePlaceholder('ma_zone2')).toEqual({ slot: 'ma_zone2', column: null });
  });

  it('refuse un chiffre ou « _ » en tête, espaces, tirets, plusieurs points, vide, signes invisibles et séparateurs', () => {
    for (const bad of ['1abc', '_a', 'a b', 'a-b', 'a.b.c', '', 'a..b', 'a.', '.a', 'a​b', 'a­b', 'a b', 'a b', '́abc', 'a‎b', 'a﻿b', 'a/b']) {
      expect(parsePlaceholder(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('forme NFD et forme NFC sont un seul nom, rendu en NFC', () => {
    const composed = nfc('échéance');
    const decomposed = nfd('échéance');
    expect(decomposed).not.toBe(composed);
    expect(parsePlaceholder(decomposed)).toEqual({ slot: composed, column: null });
    expect(parsePlaceholder(`liste.${nfd('élément')}`)).toEqual({ slot: 'liste', column: nfc('élément') });
  });

  it('casse et accents ne fusionnent jamais deux emplacements', () => {
    const r = inspect(documentXml(p('{{Échéance}} {{echeance}} {{échéance}}')));
    expect(r.problems).toEqual([]);
    expect(r.slots.map((s) => s.slot).sort()).toEqual(['echeance', 'Échéance', 'échéance']);
  });

  it('deux écritures NFC/NFD du même nom dans un fichier : un seul emplacement', () => {
    const r = inspect(documentXml(p(`{{${nfc('échéance')}}} {{${nfd('échéance')}}}`)));
    expect(r.problems).toEqual([]);
    expect(r.slots).toEqual([{ slot: nfc('échéance'), kind: 'scalar', columns: [], occurrences: 2 }]);
  });

  it('le message dit « lettres (accentuées ou non), chiffres et « _ » »', () => {
    const r = inspect(documentXml(p('{{a-b}}')));
    expect(r.problems[0]!.message).toBe('Emplacement mal formé : « {{a-b}} » (attendu : {{nom}} ou {{liste.colonne}}, lettres (accentuées ou non), chiffres et « _ »).');
  });
});

describe('parseTag (étiquettes pos:… relues pour les écarts)', () => {
  it('aller-retour des trois formes avec accents', () => {
    expect(parseTag(scalarTag('échéance'))).toEqual({ kind: 'scalar', slot: 'échéance' });
    expect(parseTag(emptyListTag('éléments'))).toEqual({ kind: 'empty', slot: 'éléments' });
    expect(parseTag(cellTag('éléments', 'k1', 'libellé'))).toEqual({ kind: 'cell', slot: 'éléments', rowKey: 'k1', column: 'libellé' });
  });

  it('une étiquette relue en NFD est rendue en NFC', () => {
    expect(parseTag(`pos:${nfd('échéance')}`)).toEqual({ kind: 'scalar', slot: nfc('échéance') });
    expect(parseTag(`pos:${nfd('éléments')}[k1].${nfd('libellé')}`)).toEqual({ kind: 'cell', slot: nfc('éléments'), rowKey: 'k1', column: nfc('libellé') });
    expect(parseTag(`pos:${nfd('éléments')}[]`)).toEqual({ kind: 'empty', slot: nfc('éléments') });
  });

  it('refuse une étiquette hors grammaire', () => {
    expect(parseTag('pos:a-b')).toBeNull();
    expect(parseTag('pos:1a')).toBeNull();
    expect(parseTag('pos:a​b')).toBeNull();
  });
});

describe('contrat : slotName', () => {
  const scalar = (slot: string) => bindingSchema.safeParse({ slot, kind: 'scalar', source: 'project.name', label: 'Projet — Nom' });
  const column = (c: string) => bindingSchema.safeParse({ slot: 'liste', kind: 'list', typeKey: 'action', label: 'A', filter: 'all', columns: [{ column: c, source: 'title', label: 'T' }] });

  it('accepte et refuse les mêmes noms que parsePlaceholder', () => {
    for (const ok of ['échéance', 'Élève', 'œuvre', 'naïve', 'ma_zone2', 'projet']) {
      expect(scalar(ok).success, ok).toBe(true);
      expect(column(ok).success, ok).toBe(true);
      expect(parsePlaceholder(ok), ok).not.toBeNull();
    }
    for (const bad of ['1abc', 'a b', 'a-b', 'a.b', '', 'a​b', '́abc']) {
      expect(scalar(bad).success, JSON.stringify(bad)).toBe(false);
      expect(column(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('refuse un nom qui n’est pas en NFC (que parsePlaceholder ramène, lui, à la forme NFC)', () => {
    const r = scalar(nfd('échéance'));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('forme composée (NFC)');
    expect(column(nfd('élément')).success).toBe(false);
  });

  it('la grammaire du contrat et celle du noyau sont écrites de la même façon', () => {
    const source = readFileSync('src/core/contracts/api/documents.ts', 'utf8');
    expect(source).toContain(SLOT_NAME_PATTERN);
  });
});

describe('une seule écriture de la grammaire', () => {
  it('plus aucune expression « A-Za-z » de nom d’emplacement hors des connecteurs', () => {
    const decoupes = ['src/core/documents', 'src/core/contracts/api'].flatMap((d) => readdirSync(d).filter((n) => /^(wordml|documents)/.test(n)).map((n) => `${d}/${n}`));
    expect(decoupes.length).toBeGreaterThan(10);
    for (const f of [...decoupes, 'src/core/spreadsheets/ods.ts']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/A-Za-z\]\[A-Za-z0-9_/);
    }
  });
});

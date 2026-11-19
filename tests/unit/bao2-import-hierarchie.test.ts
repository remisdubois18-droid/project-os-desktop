/**
 * BAO-2 (D-259), étape 4 — parent de chaque ligne d'un planning d'après son niveau (UC-06) : pile des niveaux ; saut de
 * niveau rattaché au dernier niveau ouvert (avertissement) ; ligne non importée remplacée par l'ancêtre importé le plus
 * proche (avertissement) ; au-delà de `WBS_MAX_DEPTH`, rattachée au niveau le plus bas permis (avertissement). Valeurs à la main.
 */
import { describe, expect, it } from 'vitest';
import { hierarchyOf, readOutlineLevel } from '../../src/core/imports/hierarchy';
import { WBS_MAX_DEPTH } from '../../src/core/domain/wbs-tree';

const run = (levels: (number | null)[], kept?: boolean[], lines?: number[]) =>
  hierarchyOf(levels.map((level, i) => ({ level, kept: kept ? kept[i]! : true, line: lines ? lines[i]! : i + 2 })));

describe('BAO-2 — hiérarchie d’un planning importé', () => {
  it('pile des niveaux : enfants, frères, retour au niveau 1', () => {
    expect(run([1, 2, 3, 2, 1, 2])).toEqual({ parentIndex: [null, 0, 1, 0, null, 4], warnings: [null, null, null, null, null, null] });
  });

  it('saut de niveau (1 → 3) : rattaché au dernier niveau ouvert, avec un avertissement', () => {
    const r = run([1, 3, 3, 2]);
    expect(r.parentIndex).toEqual([null, 0, 0, 0]);
    expect(r.warnings[1]).toBe('Niveau 3 après un niveau 1 : rattachée à la ligne 2.');
    expect(r.warnings[2]).toBe('Niveau 3 après un niveau 1 : rattachée à la ligne 2.');
    expect(r.warnings[3]).toBeNull();
  });

  it('ligne non importée : rattachée à l’ancêtre importé le plus proche, ou à la racine', () => {
    const r = run([1, 2, 3, 1, 2], [true, false, true, false, true]);
    expect(r.parentIndex).toEqual([null, null, 0, null, null]);
    expect(r.warnings[2]).toBe('La ligne 3 (parent) n’est pas importée : rattachée à la ligne 2.');
    expect(r.warnings[4]).toBe('La ligne 5 (parent) n’est pas importée : placée à la racine.');
    // Une ligne non importée ne reçoit ni parent ni avertissement.
    expect(r.parentIndex[1]).toBeNull();
    expect(r.warnings[1]).toBeNull();
  });

  it('au-delà de 10 niveaux : rattachée au niveau le plus bas permis (le 10ᵉ), avec un avertissement', () => {
    const levels = Array.from({ length: WBS_MAX_DEPTH + 2 }, (_, i) => i + 1); // 1 à 12
    const r = run(levels);
    expect(r.parentIndex.slice(0, WBS_MAX_DEPTH)).toEqual([null, 0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r.parentIndex[10]).toBe(8); // niveau 11 → sous le 9ᵉ, donc au 10ᵉ
    expect(r.parentIndex[11]).toBe(8); // niveau 12 → idem
    expect(r.warnings[10]).toBe('Niveau 11 au-delà de 10 : rattachée au 10ᵉ niveau (sous la ligne 10).');
    expect(r.warnings[9]).toBeNull();
  });

  it('niveau absent ou illisible : à la racine, sans casser la pile ; lecture du niveau', () => {
    expect(run([1, null, 2]).parentIndex).toEqual([null, null, 0]);
    expect(['1', ' 3 ', '0', '-1', 'x', '', '2.5'].map(readOutlineLevel)).toEqual([1, 3, null, null, null, null, null]);
    expect(run([]).parentIndex).toEqual([]);
  });
});

/**
 * K-LIBRE, étape 1 (a) à (d) (UC-16, UC-42) : le noyau pur des colonnes de départ (`startColumns`, `startColumnOf`), la coupure
 * d'un nom à 60 signes idempotente (leçon 7) et la parité avec l'ancien affichage des étapes (`fixedBoardColumns`).
 * `boardMode` et `freeBoardColumns` ne changent pas (non-régression).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, WorkflowDef } from '../../src/core/contracts/method';
import {
  BOARD_LABEL_MAX,
  PROVISIONAL_COLUMN_ID,
  boardMode,
  cutColumnName,
  fixedBoardColumns,
  freeBoardColumns,
  startColumnOf,
  startColumns,
  validateColumnLabel,
  type DisplaySetting,
} from '../../src/core/domain/board';
import { compareRank, rankFromIndex } from '../../src/core/domain/rank';

const wf: WorkflowDef = {
  key: 'flux',
  label: 'Flux',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'bloquee', label: 'Bloquée', category: 'active' },
    { key: 'fait', label: 'Terminée', category: 'done' },
    { key: 'annule', label: 'Annulée', category: 'cancelled' },
  ],
};
const set = (stateKey: string, extra: Partial<DisplaySetting> = {}): DisplaySetting => ({ stateKey, label: null, hidden: false, rank: null, mergedInto: null, ...extra });
const keys = (settings: DisplaySetting[]) => startColumns(wf, settings).map((c) => c.key);

describe('K-LIBRE : colonnes de départ d’un flux', () => {
  it('sans réglage : les étapes de la méthode, dans son ordre, avec ses noms, places rankFromIndex(i + 1)', () => {
    const cols = startColumns(wf, []);
    expect(cols.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'bloquee', 'fait', 'annule']);
    expect(cols.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
    expect(cols.map((c) => c.rank)).toEqual([1, 2, 3, 4, 5].map(rankFromIndex));
    expect(cols.every((c, i) => i === 0 || compareRank(cols[i - 1]!.rank, c.rank) < 0)).toBe(true);
    expect(cols.map((c) => c.stateKeys)).toEqual([['a_faire'], ['en_cours'], ['bloquee'], ['fait'], ['annule']]);
  });

  it('flux vide : aucune colonne', () => {
    expect(startColumns({ ...wf, states: [] }, [])).toEqual([]);
  });

  it('nom réglé : repris, espaces autour retirés ; nom blanc : celui de la méthode ; coupé à 60', () => {
    const cols = startColumns(wf, [set('en_cours', { label: '  Je m’en occupe  ' }), set('fait', { label: '   ' }), set('annule', { label: 'x'.repeat(100) })]);
    expect(cols.find((c) => c.key === 'en_cours')!.label).toBe('Je m’en occupe');
    expect(cols.find((c) => c.key === 'fait')!.label).toBe('Terminée');
    expect(cols.find((c) => c.key === 'annule')!.label).toBe('x'.repeat(60));
  });

  it('rang réglé : il fixe l’ordre mais n’est pas conservé ; égalité tranchée par la position ; rang hors forme sans erreur', () => {
    const cols = startColumns(wf, [set('fait', { rank: '0' }), set('annule', { rank: '0' }), set('en_cours', { rank: 'é€' }), set('bloquee', { rank: '' })]);
    // compareRank est octet à octet : '' < '0' < 'é€' ; à égalité, la position dans la méthode.
    expect(cols.map((c) => c.key)).toEqual(['bloquee', 'fait', 'annule', 'a_faire', 'en_cours']);
    expect(cols.map((c) => c.rank)).toEqual([1, 2, 3, 4, 5].map(rankFromIndex));
  });

  it('étape regroupée : pas de colonne à elle, ses cartes vont dans l’hôte ; hôte d’abord dans ses étapes', () => {
    const cols = startColumns(wf, [set('bloquee', { mergedInto: 'en_cours' })]);
    expect(cols.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'fait', 'annule']);
    expect(cols.find((c) => c.key === 'en_cours')!.stateKeys).toEqual(['en_cours', 'bloquee']);
    expect(cols.map((c) => c.rank)).toEqual([1, 2, 3, 4].map(rankFromIndex));
  });

  it('règle de regroupement valide : ni chaîne, ni cycle, ni vers soi, ni vers une colonne masquée, ni la colonne de départ', () => {
    // vers soi
    expect(keys([set('en_cours', { mergedInto: 'en_cours' })])).toContain('en_cours');
    // chaîne : bloquee → en_cours, en_cours → fait : l’hôte est lui-même regroupé, le premier regroupement est écarté (bloquee garde sa colonne)
    expect(keys([set('bloquee', { mergedInto: 'en_cours' }), set('en_cours', { mergedInto: 'fait' })])).toEqual(['a_faire', 'bloquee', 'fait', 'annule']);
    // cycle
    expect(keys([set('fait', { mergedInto: 'annule' }), set('annule', { mergedInto: 'fait' })])).toEqual(['a_faire', 'en_cours', 'bloquee', 'fait', 'annule']);
    // vers une colonne masquée : la colonne regroupée garde la sienne
    expect(keys([set('fait', { mergedInto: 'annule' }), set('annule', { hidden: true })])).toContain('fait');
    // la colonne de départ ne se regroupe pas
    expect(keys([set('a_faire', { mergedInto: 'en_cours' })])).toContain('a_faire');
    // hôte inconnu
    expect(keys([set('fait', { mergedInto: '../x' })])).toContain('fait');
  });

  it('étape masquée : devient une colonne visible, à sa place ; réglage d’une étape inconnue ignoré', () => {
    const cols = startColumns(wf, [set('bloquee', { hidden: true }), set('fantome', { label: 'Fantôme', hidden: true })]);
    expect(cols.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'bloquee', 'fait', 'annule']);
    expect(cols.some((c) => c.label === 'Fantôme')).toBe(false);
  });

  it('colonne d’une carte d’après son étape : la sienne, ou celle de l’hôte ; étape inconnue ou sans étape : aucune', () => {
    const cols = startColumns(wf, [set('bloquee', { mergedInto: 'en_cours' })]);
    expect(startColumnOf(cols, 'bloquee')?.key).toBe('en_cours');
    expect(startColumnOf(cols, 'fait')?.key).toBe('fait');
    expect(startColumnOf(cols, 'supprimee')).toBeUndefined();
    expect(startColumnOf(cols, null)).toBeUndefined();
  });
});

describe('K-LIBRE : coupure d’un nom à 60 signes, idempotente (leçon 7)', () => {
  const NFC = 'é';
  const NFD = 'é';
  const inputs: Record<string, string> = {
    '1 signe': 'a',
    '59 signes': 'a'.repeat(59),
    '60 signes': 'a'.repeat(60),
    '61 signes': 'a'.repeat(61),
    '120 signes': 'a'.repeat(120),
    'accents composés à la frontière': `${'a'.repeat(59)}${NFC}${NFC}`,
    'accents décomposés à la frontière': `${'a'.repeat(59)}${NFD}${NFD}`,
    'accent décomposé coupé en deux': `${'a'.repeat(59)}${NFD}`,
    'signe hors plan de base à la frontière': `${'a'.repeat(59)}😀😀`,
    'signe hors plan de base entier': `${'a'.repeat(58)}😀😀`,
    'espaces à la frontière': `${'a'.repeat(58)}      b`,
    'espaces autour': `   ${'a'.repeat(70)}   `,
    'que des espaces': ' '.repeat(80),
    'marques seules': '́'.repeat(80),
  };
  for (const [name, input] of Object.entries(inputs)) {
    it(`${name} : au plus 60 signes, idempotente, jamais un signe cassé`, () => {
      const once = cutColumnName(input);
      expect(once.length).toBeLessThanOrEqual(BOARD_LABEL_MAX);
      expect(cutColumnName(once)).toBe(once);
      expect(once).toBe(once.trim());
      // jamais une moitié de paire de substitution à la fin
      expect(/[\uD800-\uDBFF]$/.test(once)).toBe(false);
      // le résultat non vide passe la validation de l’origine, à l’identique
      if (once !== '') expect(validateColumnLabel(once)).toEqual({ ok: true, label: once });
    });
  }

  it('valeurs attendues', () => {
    expect(cutColumnName('  À faire  ')).toBe('À faire');
    expect(cutColumnName('a'.repeat(60))).toBe('a'.repeat(60));
    expect(cutColumnName('a'.repeat(61))).toBe('a'.repeat(60));
    expect(cutColumnName(`${'a'.repeat(59)}😀😀`)).toBe('a'.repeat(59));
    expect(cutColumnName(`${'a'.repeat(59)}${NFD}`)).toBe('a'.repeat(59));
    expect(cutColumnName(`${'a'.repeat(58)}      b`)).toBe('a'.repeat(58));
    expect(cutColumnName(' '.repeat(80))).toBe('');
  });
});

describe('K-LIBRE : parité avec l’ancien affichage des étapes', () => {
  const tables: Record<string, DisplaySetting[]> = {
    'aucun réglage': [],
    renommée: [set('en_cours', { label: 'Je m’en occupe' })],
    masquée: [set('annule', { hidden: true })],
    regroupée: [set('bloquee', { mergedInto: 'en_cours' })],
    'rang réglé': [set('fait', { rank: '1' }), set('en_cours', { rank: 'z' })],
    plusieurs: [set('en_cours', { label: 'Doing', rank: 'zz' }), set('bloquee', { mergedInto: 'en_cours' }), set('annule', { hidden: true }), set('fait', { rank: '0' })],
    'regroupement invalide': [set('bloquee', { mergedInto: 'en_cours' }), set('en_cours', { mergedInto: 'fait' })],
  };
  const states = [...wf.states.map((s) => s.key), 'supprimee'];
  for (const [name, settings] of Object.entries(tables)) {
    it(`${name} : mêmes colonnes, même ordre, mêmes noms, mêmes cartes (aux colonnes masquées près, devenues visibles)`, () => {
      const old = fixedBoardColumns(wf, settings);
      const cols = startColumns(wf, settings);
      // ordre et noms : les colonnes affichées avant sont dans le même ordre relatif ; les masquées s’y ajoutent
      const hiddenKeys = new Set(old.hidden.map((c) => c.key));
      expect(cols.filter((c) => !hiddenKeys.has(c.key)).map((c) => c.key)).toEqual(old.shown.map((c) => c.key));
      expect(cols.filter((c) => !hiddenKeys.has(c.key)).map((c) => c.label)).toEqual(old.shown.map((c) => c.label));
      // cartes : la colonne de chaque étape connue est celle de l’ancien écran, sauf pour une étape masquée
      for (const state of states) {
        const before = old.shown.find((c) => c.stateKeys.includes(state))?.key;
        const after = startColumnOf(cols, state)?.key;
        if (hiddenKeys.has(state)) expect(after).toBe(state);
        else expect(after, `étape ${state}`).toBe(before);
      }
    });
  }
});

describe('K-LIBRE : non-régression du noyau existant', () => {
  const def = (types: { key: string; workflow?: string }[]) =>
    ({ objectTypes: types, workflows: [wf] }) as unknown as MethodDefinition;

  it('boardMode : mêmes résultats qu’avant', () => {
    expect(boardMode(def([{ key: 'a', workflow: 'flux' }]), { typeKeys: ['a'] }).mode).toBe('fixed');
    expect(boardMode(def([{ key: 'a' }]), { typeKeys: ['a'] }).mode).toBe('free');
    expect(boardMode(def([{ key: 'a', workflow: 'flux' }, { key: 'b' }]), { typeKeys: ['a', 'b'] }).mode).toBe('mixed');
    expect(boardMode(def([{ key: 'a', workflow: 'inconnu' }]), { typeKeys: ['a'] }).mode).toBe('mixed');
  });

  it('freeBoardColumns : première colonne par défaut, colonne provisoire sans colonne', () => {
    const cards = [{ id: 'c1', typeKey: 't' }, { id: 'c2', typeKey: 't' }];
    const cols = [{ id: 'x', label: 'X', rank: 'a' }, { id: 'y', label: 'Y', rank: 'b' }];
    const out = freeBoardColumns(cols, cards, [{ itemId: 'c2', columnId: 'y' }, { itemId: 'c1', columnId: 'disparue' }]);
    expect(out.columns.map((c) => c.cardIds)).toEqual([['c1'], ['c2']]);
    const empty = freeBoardColumns([], cards, []);
    expect(empty.columns).toHaveLength(1);
    expect(empty.columns[0]!.id).toBe(PROVISIONAL_COLUMN_ID);
  });

  it('validateColumnLabel (demande 12) : caractères de contrôle et sauts de ligne refusés, même sous les espaces', () => {
    for (const bad of ['Deux\nlignes', 'Retour\rchariot', 'Tab\tulation', 'nul\u0000', 'del\u007f', 'sép\u2028arateur', 'para\u2029graphe', 'c1\u0085x']) {
      const check = validateColumnLabel(bad);
      expect(check.ok, JSON.stringify(bad)).toBe(false);
      if (!check.ok) expect(check.message).toBe('Le nom d’une colonne ne peut pas contenir de saut de ligne ni de caractère de contrôle.');
    }
    // Les espaces autour sont retirés d'abord : un saut de ligne en bout de nom n'est pas un nom refusé.
    expect(validateColumnLabel('  Idées\n')).toEqual({ ok: true, label: 'Idées' });
    expect(validateColumnLabel('À faire — « vite »')).toEqual({ ok: true, label: 'À faire — « vite »' });
  });
});

/**
 * D1B, étape 1 (UC-16, UC-37, UC-42) : le noyau pur du tableau (mode fixe / libre / mélangé, colonnes affichées, rang des
 * colonnes, retrait, regroupement, bornes) et la règle de la vue Kanban de la méthode (types sans étapes permis).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../../src/core/contracts/method';
import {
  BOARD_LABEL_MAX,
  BOARD_MAX_COLUMNS,
  BOARD_REMOVE_MAX_CARDS,
  COLUMN_RANK_OVERFLOW_MESSAGE,
  PROVISIONAL_COLUMN_ID,
  boardMode,
  freeBoardColumns,
  hiddenSummary,
  rankForColumnMove,
  fixedBoardColumns,
  validateColumnLabel,
  validateHide,
  validateMerge,
  validateRemoveColumn,
  validateNewColumns,
  type DisplaySetting,
} from '../../src/core/domain/board';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { compareRank, isValidRank, rankBetween, rankFromIndex } from '../../src/core/domain/rank';
import { BUILTIN_METHODS, blankMethod } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';

const wf: WorkflowDef = {
  key: 'flux',
  label: 'Flux',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'fait', label: 'Terminée', category: 'done' },
    { key: 'annule', label: 'Annulée', category: 'cancelled' },
  ],
};

const type = (key: string, workflow: string | undefined, n: number) => ({
  key,
  label: key,
  pluralLabel: `${key}s`,
  refPrefix: String.fromCharCode(65 + n),
  traits: ['action'],
  fields: [],
  ...(workflow ? { workflow } : {}),
});
/** Méthode d'essai valide pour le schéma : la vierge, dont on remplace les types, les flux et les vues. */
function method(opts: { typeWorkflows: Record<string, string | undefined>; kanbanTypes: string[] }): MethodDefinition {
  return {
    ...blankMethod,
    key: 'essai.tableau',
    objectTypes: Object.entries(opts.typeWorkflows).map(([k, w], n) => type(k, w, n)),
    workflows: [wf],
    phases: [],
    views: [{ key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: opts.kanbanTypes }],
  } as unknown as MethodDefinition;
}
const view = (typeKeys: string[]): ViewDef => ({ key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys });

const s = (stateKey: string, o: Partial<DisplaySetting> = {}): DisplaySetting => ({ stateKey, label: null, hidden: false, rank: null, mergedInto: null, ...o });

describe('mode du tableau, lu dans la méthode', () => {
  it('fixe : les types de la vue partagent un même flux', () => {
    const def = method({ typeWorkflows: { carte: 'flux', tache: 'flux' }, kanbanTypes: ['carte', 'tache'] });
    expect(boardMode(def, view(['carte', 'tache']))).toEqual({ mode: 'fixed', workflow: wf });
    expect(boardMode(def, view(['carte']))).toEqual({ mode: 'fixed', workflow: wf });
  });
  it('libre : aucun des types n’a de flux', () => {
    const def = method({ typeWorkflows: { carte: undefined, note: undefined }, kanbanTypes: ['carte', 'note'] });
    expect(boardMode(def, view(['carte', 'note']))).toEqual({ mode: 'free', workflow: null });
  });
  it('mélangé : certains types ont un flux, d’autres non', () => {
    const def = method({ typeWorkflows: { carte: 'flux', note: undefined }, kanbanTypes: ['carte', 'note'] });
    expect(boardMode(def, view(['carte', 'note'])).mode).toBe('mixed');
  });
  it('mélangé : deux flux différents', () => {
    const def = { ...method({ typeWorkflows: { carte: 'flux', autre: 'autre' }, kanbanTypes: ['carte', 'autre'] }), workflows: [wf, { ...wf, key: 'autre' }] } as MethodDefinition;
    expect(boardMode(def, view(['carte', 'autre'])).mode).toBe('mixed');
  });
  it('type inconnu de la méthode ou flux introuvable : mélangé, jamais d’effondrement', () => {
    const def = method({ typeWorkflows: { carte: 'flux' }, kanbanTypes: ['carte'] });
    expect(boardMode(def, view(['fantome'])).mode).toBe('mixed');
    const broken = method({ typeWorkflows: { carte: 'absent' }, kanbanTypes: ['carte'] });
    expect(boardMode(broken, view(['carte'])).mode).toBe('mixed');
  });
});

describe('mode fixe : colonnes affichées = méthode ⨝ réglages', () => {
  it('sans réglage : les étapes de la méthode dans son ordre, avec ses noms', () => {
    const r = fixedBoardColumns(wf, []);
    expect(r.shown.map((c) => [c.key, c.label, c.renamed])).toEqual([
      ['a_faire', 'À faire', false],
      ['en_cours', 'En cours', false],
      ['fait', 'Terminée', false],
      ['annule', 'Annulée', false],
    ]);
    expect(r.hidden).toEqual([]);
  });
  it('le rang implicite est décalé : rankFromIndex(position + 1), jamais la plus petite clé', () => {
    const r = fixedBoardColumns(wf, []);
    expect(r.shown.map((c) => c.rank)).toEqual([1, 2, 3, 4].map(rankFromIndex));
    expect(r.shown[0]!.rank).not.toBe(rankFromIndex(0));
  });
  it('nom changé : le nom affiché est celui du réglage, le nom de la méthode est gardé', () => {
    const c = fixedBoardColumns(wf, [s('en_cours', { label: 'Je m’en occupe' })]).shown.find((x) => x.key === 'en_cours')!;
    expect(c).toMatchObject({ label: 'Je m’en occupe', methodLabel: 'En cours', renamed: true });
  });
  it('nom égal à celui de la méthode : pas de « renommée »', () => {
    expect(fixedBoardColumns(wf, [s('en_cours', { label: 'En cours' })]).shown.find((x) => x.key === 'en_cours')!.renamed).toBe(false);
  });
  it('colonne masquée : sortie des colonnes affichées, rendue à part', () => {
    const r = fixedBoardColumns(wf, [s('annule', { hidden: true })]);
    expect(r.shown.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'fait']);
    expect(r.hidden.map((c) => c.key)).toEqual(['annule']);
  });
  it('la colonne de départ ne se masque pas (un réglage reçu est ignoré à l’affichage)', () => {
    const r = fixedBoardColumns(wf, [s('a_faire', { hidden: true })]);
    expect(r.shown.map((c) => c.key)).toContain('a_faire');
    expect(r.hidden).toEqual([]);
  });
  it('ordre par rang, puis position dans la méthode', () => {
    const r = fixedBoardColumns(wf, [s('fait', { rank: rankBetween(null, rankFromIndex(2)) })]);
    expect(r.shown.map((c) => c.key)).toEqual(['a_faire', 'fait', 'en_cours', 'annule']);
    // égalité de rang : la position dans la méthode tranche
    const eq = fixedBoardColumns(wf, [s('annule', { rank: rankFromIndex(2) })]);
    expect(eq.shown.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'annule', 'fait']);
  });
  it('une ligne pour une étape inconnue est ignorée ; une étape nouvelle apparaît visible, à sa place', () => {
    const r = fixedBoardColumns(wf, [s('disparue', { label: 'X', hidden: true, rank: '5' })]);
    expect(r.shown.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'fait', 'annule']);
    const longer: WorkflowDef = { ...wf, states: [...wf.states.slice(0, 2), { key: 'revue', label: 'Revue', category: 'active' }, ...wf.states.slice(2)] };
    expect(fixedBoardColumns(longer, [s('fait', { label: 'Fini' })]).shown.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'revue', 'fait', 'annule']);
  });
  it('catégorie d’étape conservée (styles du tableau)', () => {
    expect(fixedBoardColumns(wf, []).shown.map((c) => c.category)).toEqual(['todo', 'active', 'done', 'cancelled']);
  });

  describe('déplacer une colonne (rang absolu, une seule ligne)', () => {
    const others = (without: string) => fixedBoardColumns(wf, []).shown.filter((c) => c.key !== without);
    it('monter la deuxième étape en première position : rang valide et plus petit', () => {
      const r = rankForColumnMove(others('en_cours').map((c) => c.rank), 0);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(isValidRank(r.rank)).toBe(true);
        expect(compareRank(r.rank, rankFromIndex(1))).toBeLessThan(0);
        expect(r.rank).toBe('00000000V');
        // et l’affichage suit
        expect(fixedBoardColumns(wf, [s('en_cours', { rank: r.rank })]).shown.map((c) => c.key)).toEqual(['en_cours', 'a_faire', 'fait', 'annule']);
      }
    });
    it('déplacer avant la première étape (la première elle-même, derrière une autre puis devant)', () => {
      const r = rankForColumnMove(others('annule').map((c) => c.rank), 0);
      expect(r.ok && compareRank(r.rank, rankFromIndex(1)) < 0).toBe(true);
    });
    it('descendre la dernière sous l’avant-dernière puis après la dernière', () => {
      const r = rankForColumnMove(others('a_faire').map((c) => c.rank), 3);
      expect(r.ok && compareRank(r.rank, rankFromIndex(4)) > 0).toBe(true);
    });
    it('entre deux voisines', () => {
      const r = rankForColumnMove(others('annule').map((c) => c.rank), 1);
      expect(r.ok && compareRank(r.rank, rankFromIndex(1)) > 0 && compareRank(r.rank, rankFromIndex(2)) < 0).toBe(true);
    });
    it('voisines de rang égal : la colonne se place après le groupe égal, sans échec', () => {
      const r = rankForColumnMove(['V', 'V', 'W'], 1);
      expect(r.ok && compareRank(r.rank, 'V') > 0 && compareRank(r.rank, 'W') < 0).toBe(true);
    });
    it('première colonne libre : rankBetween(null, null) est licite ici', () => {
      expect(rankForColumnMove([], 0)).toEqual({ ok: true, rank: 'V' });
      const up = rankForColumnMove(['V'], 0);
      expect(up.ok && compareRank(up.rank, 'V') < 0).toBe(true);
    });
    it('échec du calcul : pas de rang, ordre inchangé, phrase du choix 5', () => {
      const r = rankForColumnMove(['0', '00'], 1);
      expect(r).toEqual({ ok: false, message: COLUMN_RANK_OVERFLOW_MESSAGE });
      expect(COLUMN_RANK_OVERFLOW_MESSAGE).toBe('Cette colonne a été déplacée trop de fois à cet endroit : placez-la ailleurs.');
      const long = 'z'.repeat(128);
      expect(rankForColumnMove([long], 1)).toEqual({ ok: false, message: COLUMN_RANK_OVERFLOW_MESSAGE });
    });
  });

  describe('regroupement', () => {
    it('une colonne accueille une autre : une seule colonne affichée, les deux étapes portées', () => {
      const r = fixedBoardColumns(wf, [s('annule', { mergedInto: 'fait' })]);
      expect(r.shown.map((c) => c.key)).toEqual(['a_faire', 'en_cours', 'fait']);
      const host = r.shown.find((c) => c.key === 'fait')!;
      expect(host.stateKeys).toEqual(['fait', 'annule']);
      expect(r.shown.find((c) => c.key === 'en_cours')!.stateKeys).toEqual(['en_cours']);
    });
    it('l’étape de dépôt est celle de l’hôte (la clé de la colonne affichée)', () => {
      expect(fixedBoardColumns(wf, [s('annule', { mergedInto: 'fait' })]).shown.find((c) => c.stateKeys.includes('annule'))!.key).toBe('fait');
    });
    it('défense : chaîne, cycle, vers soi, vers une colonne masquée ou vers une étape inconnue sont ignorés à l’affichage', () => {
      const chain = fixedBoardColumns(wf, [s('annule', { mergedInto: 'fait' }), s('fait', { mergedInto: 'en_cours' })]);
      expect(chain.shown.every((c) => c.stateKeys.length >= 1)).toBe(true);
      expect(chain.shown.flatMap((c) => c.stateKeys).sort()).toEqual(['a_faire', 'annule', 'en_cours', 'fait']);
      const self = fixedBoardColumns(wf, [s('fait', { mergedInto: 'fait' })]);
      expect(self.shown.map((c) => c.key)).toContain('fait');
      const cycle = fixedBoardColumns(wf, [s('fait', { mergedInto: 'annule' }), s('annule', { mergedInto: 'fait' })]);
      expect(cycle.shown.flatMap((c) => c.stateKeys).sort()).toEqual(['a_faire', 'annule', 'en_cours', 'fait']);
      const toHidden = fixedBoardColumns(wf, [s('fait', { hidden: true }), s('annule', { mergedInto: 'fait' })]);
      expect(toHidden.shown.map((c) => c.key)).toContain('annule');
      const unknown = fixedBoardColumns(wf, [s('annule', { mergedInto: 'rien' })]);
      expect(unknown.shown.map((c) => c.key)).toContain('annule');
    });
    it('validateMerge refuse : soi, inconnue, chaîne, cycle, hôte masqué, colonne de départ accueillie', () => {
      expect(validateMerge(wf, [], 'annule', 'annule')).toMatch(/elle-même/);
      expect(validateMerge(wf, [], 'annule', 'rien')).toMatch(/n’existe pas/);
      expect(validateMerge(wf, [], 'rien', 'fait')).toMatch(/n’existe pas/);
      expect(validateMerge(wf, [s('annule', { mergedInto: 'fait' })], 'fait', 'en_cours')).toMatch(/accueille/);
      expect(validateMerge(wf, [s('fait', { mergedInto: 'en_cours' })], 'annule', 'fait')).toMatch(/déjà regroupée/);
      expect(validateMerge(wf, [s('fait', { mergedInto: 'annule' })], 'annule', 'fait')).not.toBeNull();
      expect(validateMerge(wf, [s('fait', { hidden: true })], 'annule', 'fait')).toMatch(/masquée/);
      expect(validateMerge(wf, [], 'a_faire', 'fait')).toMatch(/reçoit les cartes nouvelles/);
      expect(validateMerge(wf, [s('annule', { hidden: true })], 'annule', 'fait')).toMatch(/masquée/);
    });
    it('validateMerge accepte la colonne de départ comme hôte et un regroupement simple', () => {
      expect(validateMerge(wf, [], 'annule', 'fait')).toBeNull();
      expect(validateMerge(wf, [], 'fait', 'a_faire')).toBeNull();
    });
  });

  describe('masquage', () => {
    it('la colonne de départ refuse, une autre accepte', () => {
      expect(validateHide(wf, [], 'a_faire')).toMatch(/reçoit les cartes nouvelles/);
      expect(validateHide(wf, [], 'annule')).toBeNull();
      expect(validateHide(wf, [], 'rien')).toMatch(/n’existe pas/);
    });
    it('une colonne qui accueille ou qui est accueillie ne se masque pas', () => {
      expect(validateHide(wf, [s('annule', { mergedInto: 'fait' })], 'fait')).toMatch(/regroupement/);
      expect(validateHide(wf, [s('annule', { mergedInto: 'fait' })], 'annule')).toMatch(/regroupement/);
    });
  });

  it('résumé des colonnes masquées et compte de cartes', () => {
    const r = fixedBoardColumns(wf, [s('annule', { hidden: true }), s('fait', { hidden: true })]);
    const cards = [{ state: 'annule' }, { state: 'annule' }, { state: 'fait' }, { state: 'en_cours' }, { state: null }];
    expect(hiddenSummary(r.hidden, cards)).toEqual({ columns: 2, cards: 3 });
    expect(hiddenSummary([], cards)).toEqual({ columns: 0, cards: 0 });
  });
});

describe('mode libre : colonnes et place des cartes', () => {
  const col = (id: string, label: string, rank: string) => ({ id, label, rank });
  const card = (id: string, typeKey = 'carte') => ({ id, typeKey });

  it('tri par rang puis identifiant', () => {
    const r = freeBoardColumns([col('c2', 'B', 'V'), col('c1', 'A', 'V'), col('c0', 'Z', 'G')], [], []);
    expect(r.columns.map((c) => c.id)).toEqual(['c0', 'c1', 'c2']);
  });
  it('une carte sans placement est dans la première colonne', () => {
    const r = freeBoardColumns([col('b', 'Fait', 'W'), col('a', 'À faire', 'V')], [card('x')], []);
    expect(r.columns.find((c) => c.id === 'a')!.cardIds).toEqual(['x']);
    expect(r.columns.find((c) => c.id === 'b')!.cardIds).toEqual([]);
  });
  it('une carte placée dans une colonne disparue est dans la première colonne', () => {
    const r = freeBoardColumns([col('a', 'À faire', 'V'), col('b', 'Fait', 'W')], [card('x'), card('y')], [{ itemId: 'x', columnId: 'b' }, { itemId: 'y', columnId: 'disparue' }]);
    expect(r.columns.find((c) => c.id === 'b')!.cardIds).toEqual(['x']);
    expect(r.columns.find((c) => c.id === 'a')!.cardIds).toEqual(['y']);
  });
  it('aucune colonne : colonne provisoire « Cartes » qui porte toutes les cartes', () => {
    const r = freeBoardColumns([], [card('x'), card('y')], []);
    expect(r.columns).toEqual([{ id: PROVISIONAL_COLUMN_ID, label: 'Cartes', rank: '', provisional: true, cardIds: ['x', 'y'] }]);
  });
  it('une carte d’un type hors de la vue est ignorée', () => {
    const r = freeBoardColumns([col('a', 'À faire', 'V')], [card('x'), card('z', 'autre')], [], ['carte']);
    expect(r.columns[0]!.cardIds).toEqual(['x']);
  });
  describe('retrait', () => {
    const cols = [col('a', 'À faire', 'V'), col('b', 'Fait', 'W'), col('c', 'Idées', 'X')];
    it('la première colonne se refuse avec sa phrase', () => {
      expect(validateRemoveColumn(cols, 'a', null, 0)).toBe('La première colonne reçoit les cartes nouvelles : placez d’abord une autre colonne en première position.');
    });
    it('colonne vide : permise sans destination', () => {
      expect(validateRemoveColumn(cols, 'c', null, 0)).toBeNull();
    });
    it('colonne non vide sans destination refusée, avec le nombre de cartes', () => {
      expect(validateRemoveColumn(cols, 'c', null, 3)).toBe('La colonne « Idées » contient 3 cartes. Où les mettre ?');
      expect(validateRemoveColumn(cols, 'c', null, 1)).toMatch(/1 carte\./);
    });
    it('destination = elle-même, inconnue : refusées ; destination valable : permise', () => {
      expect(validateRemoveColumn(cols, 'c', 'c', 3)).not.toBeNull();
      expect(validateRemoveColumn(cols, 'c', 'rien', 3)).not.toBeNull();
      expect(validateRemoveColumn(cols, 'c', 'b', 3)).toBeNull();
    });
    it('colonne inconnue refusée', () => {
      expect(validateRemoveColumn(cols, 'rien', null, 0)).not.toBeNull();
    });
    it('plus de cartes que la borne : refus en français, jamais de coupure', () => {
      expect(validateRemoveColumn(cols, 'c', 'b', BOARD_REMOVE_MAX_CARDS + 1)).toBe('La colonne « Idées » contient plus de 500 cartes : déplacez-en d’abord une partie.');
      expect(validateRemoveColumn(cols, 'c', 'b', BOARD_REMOVE_MAX_CARDS)).toBeNull();
    });
  });
});

describe('bornes partagées par l’écran et le service', () => {
  it('libellé : vide, blanc, trop long refusés ; espaces autour retirés ; doublons permis', () => {
    expect(validateColumnLabel('  Idées ')).toEqual({ ok: true, label: 'Idées' });
    expect(validateColumnLabel('   ').ok).toBe(false);
    expect(validateColumnLabel('x'.repeat(BOARD_LABEL_MAX)).ok).toBe(true);
    const long = validateColumnLabel('x'.repeat(BOARD_LABEL_MAX + 1));
    expect(long).toEqual({ ok: false, message: 'Le nom d’une colonne tient en 60 signes au plus.' });
  });
  it('bornes proposées : 30 colonnes, 60 signes', () => {
    expect(BOARD_MAX_COLUMNS).toBe(30);
    expect(BOARD_LABEL_MAX).toBe(60);
  });
  it('plafond de colonnes compté sur l’ensemble (tout ou rien)', () => {
    expect(validateNewColumns(28, 2)).toBeNull();
    expect(validateNewColumns(29, 2)).toMatch(/30 colonnes au plus/);
    expect(validateNewColumns(0, 0)).not.toBeNull();
    expect(validateNewColumns(0, 11)).not.toBeNull();
  });
});

describe('règle de la méthode : la vue Kanban', () => {
  const check = (def: MethodDefinition) => {
    const issues = validateMethodDefinition(def).issues;
    // Les essais ne comptent que ceux de la vue Kanban, mais la méthode d'essai doit être valide par ailleurs.
    expect(issues.filter((i) => !/Kanban/.test(i.message))).toEqual([]);
    return issues.filter((i) => /Kanban/.test(i.message));
  };
  it('types sans flux : valide', () => {
    expect(check(method({ typeWorkflows: { carte: undefined }, kanbanTypes: ['carte'] }))).toEqual([]);
    expect(check(method({ typeWorkflows: { carte: undefined, note: undefined }, kanbanTypes: ['carte', 'note'] }))).toEqual([]);
  });
  it('types qui partagent un flux : valide comme avant', () => {
    expect(check(method({ typeWorkflows: { carte: 'flux', tache: 'flux' }, kanbanTypes: ['carte', 'tache'] }))).toEqual([]);
  });
  it('mélange refusé avec la phrase actuelle du Studio', () => {
    const issues = check(method({ typeWorkflows: { carte: 'flux', note: undefined }, kanbanTypes: ['carte', 'note'] }));
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toBe('La vue Kanban « Tableau » exige des types partageant un même workflow.');
  });
  it('deux flux différents : toujours refusé', () => {
    const def = { ...method({ typeWorkflows: { carte: 'flux', autre: 'autre' }, kanbanTypes: ['carte', 'autre'] }), workflows: [wf, { ...wf, key: 'autre' }] } as MethodDefinition;
    expect(check(def)).toHaveLength(1);
  });
  it('les méthodes fournies et prêtes à l’emploi restent valides et leur tableau est fixe', () => {
    const all = [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)];
    expect(all.length).toBeGreaterThanOrEqual(14); // 6 versions fournies d'avant, 8 méthodes prêtes à l'emploi, et « Tableau libre »
    for (const m of all) {
      expect(validateMethodDefinition(m).issues, m.key).toEqual([]);
      // Seule la méthode fournie « Tableau libre » (étape 8) a un tableau libre ; toutes les autres sont à étapes.
      const expected = m.key === 'builtin.board' ? 'free' : 'fixed';
      for (const v of m.views.filter((x) => x.kind === 'kanban')) expect(boardMode(m, v).mode, `${m.key}/${v.key}`).toBe(expected);
    }
  });
});

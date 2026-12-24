/**
 * Tranche l3-6 (D-293 Q28) : la règle unique « le statut suit la colonne » (`src/core/domain/board-status.ts`), fonctions pures.
 * Quatre branches de `effectivePlacement`, `needsIntake`, `dropIntent`, `switchPreview`, `statusEligibility` (aucun statut commun ;
 * statuts sans colonne de départ, dont celles de « Commencer avec les statuts » ; statuts regroupés de l'ancien affichage) et phrases du
 * Journal. Essai écrit avant le code (rouge sur la base : le module n'existe pas).
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../../src/core/contracts/method';
import {
  STATUS_CHOICE_INELIGIBLE,
  dropIntent,
  effectivePlacement,
  effectivePlacements,
  needsIntake,
  statusChoiceSummary,
  statusColumnPairs,
  statusEligibility,
  switchPreview,
  type StatusLayout,
} from '../../src/core/domain/board-status';

const flow: WorkflowDef = {
  key: 'tache',
  label: 'Suivi',
  initial: 'a_faire',
  states: [
    { key: 'a_faire', label: 'À faire', category: 'todo' },
    { key: 'en_cours', label: 'En cours', category: 'active' },
    { key: 'terminee', label: 'Terminée', category: 'done' },
  ],
};
const idOf = (k: string) => `col-${k}`;
const pairs = statusColumnPairs(flow, ['col-a_faire', 'col-en_cours', 'col-terminee', 'libre'], idOf);
const layout = (over: Partial<StatusLayout> = {}): StatusLayout => ({
  follows: true,
  statusColumns: pairs,
  archivedStatusColumns: [],
  visibleIds: new Set(['col-a_faire', 'col-en_cours', 'col-terminee', 'libre']),
  knownIds: new Set(['col-a_faire', 'col-en_cours', 'col-terminee', 'libre', 'archivee']),
  ...over,
});

describe('statusColumnPairs : colonne de départ existante ↔ statut', () => {
  it('un couple par statut dont la colonne existe, dans l’ordre des statuts', () => {
    expect(pairs).toEqual([
      { columnId: 'col-a_faire', stateKey: 'a_faire' },
      { columnId: 'col-en_cours', stateKey: 'en_cours' },
      { columnId: 'col-terminee', stateKey: 'terminee' },
    ]);
  });
  it('statuts regroupés de l’ancien affichage : seule la colonne hôte existe, seule elle suit un statut', () => {
    expect(statusColumnPairs(flow, new Set(['col-a_faire', 'col-en_cours']), idOf)).toEqual([
      { columnId: 'col-a_faire', stateKey: 'a_faire' },
      { columnId: 'col-en_cours', stateKey: 'en_cours' },
    ]);
  });
  it('colonnes créées par « Commencer avec les statuts » (identifiants tirés au hasard) : aucun couple', () => {
    expect(statusColumnPairs(flow, ['8f1c-a', '8f1c-b', '8f1c-c'], idOf)).toEqual([]);
  });
});

describe('effectivePlacement : quatre branches', () => {
  it('« Non » ou sans réponse : le rangement brut, la règle d’avant', () => {
    expect(effectivePlacement({ ...layout({ follows: false }), raw: 'col-a_faire', state: 'en_cours' })).toBe('col-a_faire');
    expect(effectivePlacement({ ...layout({ follows: false }), raw: undefined, state: 'en_cours' })).toBeUndefined();
  });
  it('rangement dans une colonne libre archivée : la carte reste masquée avec elle', () => {
    expect(effectivePlacement({ ...layout(), raw: 'archivee', state: 'en_cours' })).toBe('archivee');
  });
  it('rangement dans une colonne libre visible : la colonne libre l’emporte', () => {
    expect(effectivePlacement({ ...layout(), raw: 'libre', state: 'en_cours' })).toBe('libre');
  });
  it('sans rangement, colonne disparue ou colonne-statut : la colonne-statut visible de son statut', () => {
    expect(effectivePlacement({ ...layout(), raw: undefined, state: 'en_cours' })).toBe('col-en_cours');
    expect(effectivePlacement({ ...layout(), raw: 'disparue', state: 'terminee' })).toBe('col-terminee');
    expect(effectivePlacement({ ...layout(), raw: 'col-a_faire', state: 'en_cours' })).toBe('col-en_cours');
  });
  it('colonne-statut archivée : elle ne masque que les cartes parties avec elle, jamais celles qui prennent ce statut ensuite', () => {
    const sansTerminee = layout({ statusColumns: pairs.slice(0, 2), archivedStatusColumns: pairs.slice(2), visibleIds: new Set(['col-a_faire', 'col-en_cours', 'libre']) });
    expect(effectivePlacement({ ...sansTerminee, raw: 'col-terminee', state: 'terminee' })).toBe('col-terminee');
    // Terminée ensuite : elle reste dans la colonne visible où elle est rangée, sinon avec les cartes nouvelles.
    expect(effectivePlacement({ ...sansTerminee, raw: 'col-en_cours', state: 'terminee' })).toBe('col-en_cours');
    expect(effectivePlacement({ ...sansTerminee, raw: undefined, state: 'terminee' })).toBeUndefined();
    expect(needsIntake({ ...sansTerminee, raw: undefined, state: 'terminee' })).toBe(true);
    // Rouverte, ou seulement rangée dans « Terminée » par un geste groupé : elle reste visible.
    expect(effectivePlacement({ ...sansTerminee, raw: 'col-terminee', state: 'en_cours' })).toBe('col-en_cours');
    expect(effectivePlacement({ ...sansTerminee, raw: 'libre', state: 'terminee' })).toBe('libre');
    expect(effectivePlacement({ ...sansTerminee, follows: false, raw: undefined, state: 'terminee' })).toBeUndefined();
  });
  it('colonne du premier statut archivée : une carte neuve va aux cartes nouvelles, jamais masquée à sa naissance', () => {
    const sansAFaire = layout({ statusColumns: pairs.slice(1), archivedStatusColumns: pairs.slice(0, 1), visibleIds: new Set(['col-en_cours', 'col-terminee', 'libre']) });
    expect(effectivePlacement({ ...sansAFaire, raw: undefined, state: 'a_faire' })).toBeUndefined();
    expect(needsIntake({ ...sansAFaire, raw: undefined, state: 'a_faire' })).toBe(true);
    // Les cartes que la colonne montrait y ont été rangées en l'archivant : elles sont parties avec elle.
    expect(effectivePlacement({ ...sansAFaire, raw: 'col-a_faire', state: 'a_faire' })).toBe('col-a_faire');
    // Une carte neuve rangée dans la colonne des cartes nouvelles y reste.
    expect(effectivePlacement({ ...sansAFaire, raw: 'col-en_cours', state: 'a_faire' })).toBe('col-en_cours');
    // Deux colonnes archivées : rangée dans l'une avec le statut de l'autre, la carte reste visible.
    const deux = layout({ statusColumns: pairs.slice(1, 2), archivedStatusColumns: [pairs[0]!, pairs[2]!], visibleIds: new Set(['col-en_cours', 'libre']) });
    expect(effectivePlacement({ ...deux, raw: 'col-a_faire', state: 'terminee' })).toBeUndefined();
  });
  it('sinon le rangement brut (puis la colonne d’accueil) : statut sans colonne visible, carte sans statut', () => {
    const sansEnCours = layout({ statusColumns: pairs.filter((p) => p.stateKey !== 'en_cours') });
    expect(effectivePlacement({ ...sansEnCours, raw: 'col-a_faire', state: 'en_cours' })).toBe('col-a_faire');
    expect(effectivePlacement({ ...layout(), raw: undefined, state: null })).toBeUndefined();
  });
  it('effectivePlacements : la liste donnée à freeBoardColumns (cartes sans colonne effective absentes)', () => {
    const cards = [{ id: '1', state: 'en_cours' }, { id: '2', state: 'a_faire' }, { id: '3', state: null }];
    expect(effectivePlacements(cards, [{ itemId: '2', columnId: 'libre' }], layout())).toEqual([
      { itemId: '1', columnId: 'col-en_cours' },
      { itemId: '2', columnId: 'libre' },
    ]);
  });
});

describe('needsIntake : cartes « sans colonne » en mode « Oui »', () => {
  it('sans rangement valable et sans colonne-statut visible', () => {
    expect(needsIntake({ ...layout(), raw: undefined, state: 'en_cours' })).toBe(false);
    expect(needsIntake({ ...layout(), raw: undefined, state: null })).toBe(true);
    expect(needsIntake({ ...layout(), raw: 'disparue', state: null })).toBe(true);
    expect(needsIntake({ ...layout(), raw: 'archivee', state: null })).toBe(false);
    expect(needsIntake({ ...layout({ follows: false }), raw: undefined, state: 'en_cours' })).toBe(true);
  });
});

describe('dropIntent', () => {
  it('même colonne : réordonner ; colonne libre ou même statut : ranger ; autre statut en « Oui » : changer le statut', () => {
    expect(dropIntent({ state: 'a_faire', columnId: 'col-a_faire' }, 'col-a_faire', layout())).toEqual({ kind: 'reorder' });
    expect(dropIntent({ state: 'a_faire', columnId: 'col-a_faire' }, 'libre', layout())).toEqual({ kind: 'place' });
    expect(dropIntent({ state: 'a_faire', columnId: 'libre' }, 'col-a_faire', layout())).toEqual({ kind: 'place' });
    expect(dropIntent({ state: 'a_faire', columnId: 'col-a_faire' }, 'col-en_cours', layout())).toEqual({ kind: 'transition', to: 'en_cours' });
  });
  it('« Non » : jamais de changement de statut', () => {
    expect(dropIntent({ state: 'a_faire', columnId: 'col-a_faire' }, 'col-en_cours', layout({ follows: false }))).toEqual({ kind: 'place' });
  });
  it('carte sans statut : ranger seulement', () => {
    expect(dropIntent({ state: null, columnId: 'libre' }, 'col-en_cours', layout())).toEqual({ kind: 'place' });
  });
});

describe('switchPreview : rien ne change en silence', () => {
  const cards = [
    { id: '1', ref: 'A-1', state: 'en_cours' },
    { id: '2', ref: 'A-2', state: 'a_faire' },
    { id: '3', ref: 'A-3', state: 'terminee' },
    { id: '4', ref: 'A-4', state: 'terminee' },
  ];
  const placements = [{ itemId: '1', columnId: 'col-a_faire' }, { itemId: '3', columnId: 'libre' }, { itemId: '4', columnId: 'col-terminee' }];
  it('vers « Oui » : les cartes qui rejoindront la colonne de leur statut', () => {
    expect(switchPreview(cards, placements, { ...layout({ follows: false }), intakeId: 'col-a_faire' }, true)).toEqual(['A-1']);
  });
  it('vers « Non » : les cartes qui reviennent dans la colonne où elles sont rangées', () => {
    expect(switchPreview(cards, placements, { ...layout(), intakeId: 'col-a_faire' }, false)).toEqual(['A-1']);
  });
  it('même valeur : aucune', () => {
    expect(switchPreview(cards, placements, { ...layout(), intakeId: 'col-a_faire' }, true)).toEqual([]);
  });
});

describe('statusEligibility', () => {
  const view = (key: string, typeKeys: string[]): ViewDef => ({ key, label: key, kind: 'kanban', typeKeys }) as ViewDef;
  const def = {
    objectTypes: [{ key: 'tache', workflow: 'tache' }, { key: 'note' }],
    workflows: [flow],
  } as unknown as MethodDefinition;
  it('aucun statut commun (cartes sans statuts) : « no-shared-status »', () => {
    expect(statusEligibility(def, [view('k', ['note'])], {})).toBe('no-shared-status');
  });
  it('statuts communs sans colonne de départ : « no-status-column »', () => {
    expect(statusEligibility(def, [view('k', ['tache'])], { k: [] })).toBe('no-status-column');
  });
  it('une vue avec une colonne-statut : « ok »', () => {
    expect(statusEligibility(def, [view('k', ['tache']), view('n', ['note'])], { k: pairs })).toBe('ok');
  });
});

describe('phrases du Journal et refus', () => {
  it('sans jargon ni « (s) »', () => {
    expect(statusChoiceSummary(true)).toBe('Déplacer une carte change désormais son statut et l’avancement du projet (choix du chef de projet)');
    expect(statusChoiceSummary(false)).toBe('Déplacer une carte ne change plus son statut ni l’avancement du projet (choix du chef de projet)');
    expect(STATUS_CHOICE_INELIGIBLE).toBe('Les cartes de ce projet n’ont pas de statuts communs : déplacer une carte ne peut que la ranger.');
    for (const s of [statusChoiceSummary(true), statusChoiceSummary(false), STATUS_CHOICE_INELIGIBLE]) expect(s).not.toMatch(/transition|\(s\)|workflow|flux/i);
  });
});

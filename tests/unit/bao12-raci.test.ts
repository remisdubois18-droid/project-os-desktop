/**
 * BAO-12, étape 2 — matrice RACI : calcul pur sur les éléments lus et les liens `stakeholders.raci_*`. Une cellule peut porter
 * plusieurs lettres (deux postes, échec en cours de changement) : elles sont toutes montrées, avec un avertissement et un geste
 * qui n'en garde qu'une. Changer une lettre = créer la nouvelle, puis retirer l'ancienne.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import {
  RACI_KINDS,
  computeRaciMatrix,
  isRaciKind,
  planRaciChange,
  raciLetterOfKind,
  raciWriteRights,
  resolveStakeholdersConfig,
  validateStakeholdersConfig,
  withRecommendedStakeholders,
  type RaciLink,
} from '../../src/core/stakeholders';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { LINK_KIND_PATTERN } from '../../src/backend/modules/core/links';
import { element, methodeEssai, partie } from '../fixtures/bao12/methode';

const def = methodeEssai();
const config = resolveStakeholdersConfig(def).config!;
let n = 0;
const lien = (fromId: string, toId: string, kind: string): RaciLink => ({ id: `l-${++n}`, fromId, toId, kind });

const claire = partie('Claire');
const octave = partie('Octave');
const a1 = element('action', 'Rédiger le cahier des charges', {}, { state: 'a_faire' });
const a2 = element('action', 'Valider le budget', {}, { state: 'a_faire' });
const a3 = element('action', 'Clore le lot 1', {}, { state: 'terminee' });
const decision = element('decision', 'Hors matrice');

describe('genres de lien', () => {
  it('quatre genres propres au module, acceptés par le motif des liens du noyau', () => {
    expect(RACI_KINDS).toEqual({ R: 'stakeholders.raci_r', A: 'stakeholders.raci_a', C: 'stakeholders.raci_c', I: 'stakeholders.raci_i' });
    for (const k of Object.values(RACI_KINDS)) expect(LINK_KIND_PATTERN.test(k)).toBe(true);
    expect(raciLetterOfKind('stakeholders.raci_a')).toBe('A');
    expect(raciLetterOfKind('depends_on')).toBeNull();
    expect(raciLetterOfKind('stakeholders.raci_x')).toBeNull();
    expect(isRaciKind('stakeholders.raci_i')).toBe(true);
    expect(isRaciKind('relates')).toBe(false);
  });
});

describe('exemple recommandé et bloc', () => {
  it('l’exemple désigne les types d’action de la méthode comme lignes de la matrice', () => {
    expect(config.raci).toEqual({ activityTypes: ['action'] });
  });

  it('méthode sans type d’action ni de livrable : pas de matrice, bloc valide', () => {
    const sans: MethodDefinition = { ...structuredClone(simpleMethod_1_3_0), key: 'test.sans', version: '1.0.0' };
    for (const t of sans.objectTypes) t.traits = t.traits.filter((x) => x !== 'action' && x !== 'deliverable');
    const after = withRecommendedStakeholders(sans);
    expect(resolveStakeholdersConfig(after).config!.raci).toBeUndefined();
    expect(validateMethodDefinition(after).issues).toEqual([]);
  });

  it('un bloc sans matrice reçoit la matrice ; une matrice déjà là n’est pas remplacée', () => {
    const sans = structuredClone(def);
    delete (sans.modules!.stakeholders as { raci?: unknown }).raci;
    expect(resolveStakeholdersConfig(withRecommendedStakeholders(sans)).config!.raci).toEqual({ activityTypes: ['action'] });
    const autre = structuredClone(def);
    (autre.modules!.stakeholders as { raci?: unknown }).raci = { activityTypes: ['decision'] };
    expect(resolveStakeholdersConfig(withRecommendedStakeholders(autre)).config!.raci).toEqual({ activityTypes: ['decision'] });
  });

  it('type d’activité inconnu, en double, ou type de partie prenante : problème nommé', () => {
    const bloc = (types: string[]) => ({ ...structuredClone(def.modules!.stakeholders as object), raci: { activityTypes: types } });
    const messages = (b: unknown) => validateStakeholdersConfig(b, def).issues.map((i) => `${i.path} : ${i.message}`);
    expect(messages(bloc(['inconnu']))).toEqual(['modules.stakeholders.raci.activityTypes.0 : Type d’élément inconnu : inconnu.']);
    expect(messages(bloc(['action', 'action']))).toEqual(['modules.stakeholders.raci.activityTypes.1 : Type d’activité cité deux fois : action.']);
    expect(messages(bloc(['partie_prenante']))).toEqual([
      'modules.stakeholders.raci.activityTypes.0 : Le type « Partie prenante » est un type de partie prenante : il ne peut pas être une ligne du tableau « Qui fait quoi » (RACI).',
    ]);
  });
});

describe('matrice', () => {
  const items = [claire, octave, a1, a2, a3, decision];

  it('lignes = activités ouvertes des types choisis ; colonnes = parties prenantes ; ordre reçu', () => {
    const m = computeRaciMatrix(def, config, items, []);
    expect(m.columns.map((c) => c.id)).toEqual([claire.id, octave.id]);
    expect(m.rows.map((r) => r.activity.id)).toEqual([a1.id, a2.id]);
    expect(m.rows[0]!.activity).toEqual({ id: a1.id, ref: a1.ref, title: 'Rédiger le cahier des charges', typeLabel: 'Action' });
    expect(m.hiddenClosed).toBe(1);
    expect(computeRaciMatrix(def, config, items, [], { scope: 'all' }).rows.map((r) => r.activity.id)).toEqual([a1.id, a2.id, a3.id]);
  });

  it('une lettre = un lien, de la partie prenante vers l’activité', () => {
    const links = [lien(claire.id, a1.id, RACI_KINDS.A), lien(octave.id, a1.id, RACI_KINDS.R), lien(octave.id, a2.id, RACI_KINDS.I)];
    const m = computeRaciMatrix(def, config, items, links);
    const cell = (row: number, col: number) => m.rows[row]!.cells[col]!;
    expect(cell(0, 0)).toEqual({ activityId: a1.id, stakeholderId: claire.id, letters: [{ letter: 'A', linkIds: [links[0]!.id] }], conflict: false, duplicates: 0 });
    expect(cell(0, 1).letters.map((l) => l.letter)).toEqual(['R']);
    expect(cell(1, 0).letters).toEqual([]);
    expect(cell(1, 1).letters.map((l) => l.letter)).toEqual(['I']);
    expect(m.conflicts).toBe(0);
  });

  it('avertissements de ligne, jamais un refus : aucun « A », plusieurs « A », ligne vide dite à part', () => {
    const links = [lien(claire.id, a1.id, RACI_KINDS.A), lien(octave.id, a1.id, RACI_KINDS.A), lien(octave.id, a2.id, RACI_KINDS.R)];
    const m = computeRaciMatrix(def, config, [...items, element('action', 'Sans lettre', {}, { state: 'a_faire' })], links);
    expect(m.rows.map((r) => r.warning)).toEqual(['Plusieurs « A » (2)', 'Aucun « A »', null]);
    expect(m.rows.map((r) => r.empty)).toEqual([false, false, true]);
  });

  it('plusieurs lettres dans une cellule : toutes montrées, dans l’ordre R, A, C, I, et comptées « à corriger »', () => {
    const links = [lien(claire.id, a1.id, RACI_KINDS.I), lien(claire.id, a1.id, RACI_KINDS.R), lien(claire.id, a1.id, RACI_KINDS.R)];
    const m = computeRaciMatrix(def, config, items, links);
    const cell = m.rows[0]!.cells[0]!;
    expect(cell.letters).toEqual([
      { letter: 'R', linkIds: [links[1]!.id, links[2]!.id] },
      { letter: 'I', linkIds: [links[0]!.id] },
    ]);
    expect(cell.conflict).toBe(true);
    expect(m.conflicts).toBe(1);
    // Le même lien posé deux fois (deux postes) n'est pas un conflit de lettres, mais se retire en entier.
    const doublon = computeRaciMatrix(def, config, items, [links[1]!, links[2]!]).rows[0]!.cells[0]!;
    expect(doublon.conflict).toBe(false);
    expect(doublon.letters).toEqual([{ letter: 'R', linkIds: [links[1]!.id, links[2]!.id] }]);
  });

  it('un lien vers un élément supprimé, non lu, hors type, ou d’un autre genre n’est pas montré', () => {
    const supprimee = partie('Supprimée', {}, { deletedAt: '2026-02-01T00:00:00Z' });
    const links = [
      lien(supprimee.id, a1.id, RACI_KINDS.A),
      lien('non-lu', a1.id, RACI_KINDS.A),
      lien(claire.id, 'non-lue', RACI_KINDS.R),
      lien(claire.id, decision.id, RACI_KINDS.R),
      lien(claire.id, a1.id, 'depends_on'),
      lien(a1.id, claire.id, RACI_KINDS.R), // sens inverse : pas une lettre
    ];
    const m = computeRaciMatrix(def, config, [...items, supprimee], links);
    expect(m.columns.map((c) => c.id)).toEqual([claire.id, octave.id]);
    expect(m.rows.flatMap((r) => r.cells.flatMap((c) => c.letters))).toEqual([]);
  });

  it('sans matrice configurée : rien', () => {
    const { raci: _raci, ...sans } = config;
    expect(computeRaciMatrix(def, sans, items, [])).toEqual({ columns: [], rows: [], conflicts: 0, duplicates: 0, hiddenClosed: 0 });
  });
});

describe('changement d’une cellule', () => {
  const cellule = (links: RaciLink[]) => computeRaciMatrix(def, config, [claire, a1], links).rows[0]!.cells[0]!;

  it('poser une lettre dans une cellule vide : un seul lien créé', () => {
    expect(planRaciChange(cellule([]), 'R')).toEqual([{ op: 'create', kind: RACI_KINDS.R, fromId: claire.id, toId: a1.id }]);
  });

  it('retirer la lettre : un seul lien retiré', () => {
    const l = lien(claire.id, a1.id, RACI_KINDS.C);
    expect(planRaciChange(cellule([l]), null)).toEqual([{ op: 'delete', linkId: l.id }]);
  });

  it('changer de lettre : créer la nouvelle D’ABORD, puis retirer l’ancienne', () => {
    const l = lien(claire.id, a1.id, RACI_KINDS.C);
    expect(planRaciChange(cellule([l]), 'A')).toEqual([
      { op: 'create', kind: RACI_KINDS.A, fromId: claire.id, toId: a1.id },
      { op: 'delete', linkId: l.id },
    ]);
  });

  it('même lettre : rien à faire', () => {
    expect(planRaciChange(cellule([lien(claire.id, a1.id, RACI_KINDS.C)]), 'C')).toEqual([]);
  });

  it('cellule à plusieurs lettres : n’en garder qu’une retire les autres sans rien créer', () => {
    const r = lien(claire.id, a1.id, RACI_KINDS.R);
    const i1 = lien(claire.id, a1.id, RACI_KINDS.I);
    const i2 = lien(claire.id, a1.id, RACI_KINDS.I);
    expect(planRaciChange(cellule([r, i1, i2]), 'R')).toEqual([
      { op: 'delete', linkId: i1.id },
      { op: 'delete', linkId: i2.id },
    ]);
    // Garder « I » : le doublon de « I » est retiré aussi, un seul lien reste.
    expect(planRaciChange(cellule([r, i1, i2]), 'I')).toEqual([
      { op: 'delete', linkId: r.id },
      { op: 'delete', linkId: i2.id },
    ]);
  });
});

describe('doublon d’un lien dans une case (relance 1)', () => {
  const r1 = lien(claire.id, a1.id, RACI_KINDS.R);
  const r2 = lien(claire.id, a1.id, RACI_KINDS.R);

  it('la même lettre portée par deux liens : dite « en double », comptée, sans être un conflit de lettres', () => {
    const m = computeRaciMatrix(def, config, [claire, octave, a1, a2], [r1, r2, lien(octave.id, a1.id, RACI_KINDS.A)]);
    const cell = m.rows[0]!.cells[0]!;
    expect(cell).toMatchObject({ conflict: false, duplicates: 1, letters: [{ letter: 'R', linkIds: [r1.id, r2.id] }] });
    expect(m.rows[0]!.cells[1]!.duplicates).toBe(0);
    expect(m.conflicts).toBe(0);
    expect(m.duplicates).toBe(1);
    // Le geste « retirer le doublon » : garder la lettre retire le lien en trop, sans rien créer.
    expect(planRaciChange(cell, 'R')).toEqual([{ op: 'delete', linkId: r2.id }]);
  });

  it('doublon dans une case en conflit : compté aussi', () => {
    const m = computeRaciMatrix(def, config, [claire, a1], [r1, r2, lien(claire.id, a1.id, RACI_KINDS.I)]);
    expect(m.rows[0]!.cells[0]).toMatchObject({ conflict: true, duplicates: 1 });
    expect(m).toMatchObject({ conflicts: 1, duplicates: 1 });
  });
});

describe('droits d’écriture de la matrice (relance 1)', () => {
  const droits = (create: 'yes' | 'no' | 'partial', remove: 'yes' | 'no' | 'partial', tryAnyway = false, writable = true) => raciWriteRights({ writable, create, remove, tryAnyway });

  it('projet en lecture seule, ou création refusée : rien, et la raison', () => {
    expect(droits('yes', 'yes', true, false)).toEqual({ canCreate: false, canRemove: false, notice: 'read-only' });
    expect(droits('no', 'yes')).toEqual({ canCreate: false, canRemove: false, notice: 'no-create' });
  });

  it('création « selon l’élément » : rien sans geste explicite', () => {
    expect(droits('partial', 'yes')).toEqual({ canCreate: false, canRemove: false, notice: 'ask-create' });
    expect(droits('partial', 'yes', true)).toEqual({ canCreate: true, canRemove: true, notice: null });
  });

  it('retrait « selon l’élément » : traité comme la création — aucun retrait sans geste explicite', () => {
    expect(droits('yes', 'partial')).toEqual({ canCreate: true, canRemove: false, notice: 'ask-remove' });
    expect(droits('yes', 'partial', true)).toEqual({ canCreate: true, canRemove: true, notice: null });
    expect(droits('partial', 'partial')).toEqual({ canCreate: false, canRemove: false, notice: 'ask-create' });
    expect(droits('partial', 'partial', true)).toEqual({ canCreate: true, canRemove: true, notice: null });
  });

  it('retrait refusé : poser seulement, même après le geste', () => {
    expect(droits('yes', 'no')).toEqual({ canCreate: true, canRemove: false, notice: 'no-remove' });
    expect(droits('partial', 'no', true)).toEqual({ canCreate: true, canRemove: false, notice: 'no-remove' });
    expect(droits('yes', 'yes')).toEqual({ canCreate: true, canRemove: true, notice: null });
  });
});


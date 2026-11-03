/**
 * T12a (UC-37) — règles pures : chaque déclencheur et condition (oui/non), bornes, action inconnue, garde-fous (origine, pause, désactivée,
 * carte à étapes, plafond), ordre déterministe, nom coupé idempotent et nom forgé refusé. Aucun import d'un `.tsx` ; aucun jour courant.
 */
import { describe, expect, it } from 'vitest';
import {
  RULE_ACTIONS_MAX,
  RULE_CAP_DEFAULT,
  byRuleOrder,
  cleanRuleName,
  guard,
  inLastHour,
  matches,
  readRuleSpec,
  referencesOf,
  serializeRuleSpec,
  validateCap,
  validateRuleSpec,
  type GuardInput,
  type RuleCardView,
  type RuleSpec,
} from '../../src/core/domain/automation-rules';

const C1 = '00000000-0000-4000-8000-000000000001';
const C2 = '00000000-0000-4000-8000-000000000002';
const L1 = '00000000-0000-4000-8000-0000000000a1';
const L2 = '00000000-0000-4000-8000-0000000000a2';
const card = (o: Partial<RuleCardView> = {}): RuleCardView => ({ columnId: C1, done: false, labelIds: new Set(), ...o });
const spec = (o: Partial<RuleSpec> = {}): RuleSpec => ({ when: { kind: 'arrives', column: C1 }, only: [], then: [{ kind: 'done', done: true }], ...o });

describe('T12a : déclencheurs', () => {
  it('« une carte arrive dans X » : créée ou rangée dans X, oui ; ailleurs, non ; un autre événement, non', () => {
    const s = spec();
    expect(matches(s, { kind: 'card.created' }, card())).toBe(true);
    expect(matches(s, { kind: 'card.moved' }, card())).toBe(true);
    expect(matches(s, { kind: 'card.moved' }, card({ columnId: C2 }))).toBe(false);
    expect(matches(s, { kind: 'card.done' }, card())).toBe(false);
    expect(matches(s, { kind: 'card.labelAdded', labelId: L1 }, card())).toBe(false);
  });
  it('« l’étiquette Y est posée » : seulement cette étiquette', () => {
    const s = spec({ when: { kind: 'labelAdded', label: L1 } });
    expect(matches(s, { kind: 'card.labelAdded', labelId: L1 }, card())).toBe(true);
    expect(matches(s, { kind: 'card.labelAdded', labelId: L2 }, card())).toBe(false);
    expect(matches(s, { kind: 'card.labelAdded' }, card())).toBe(false);
    expect(matches(s, { kind: 'card.moved' }, card())).toBe(false);
  });
  it('« une carte est cochée Terminé »', () => {
    const s = spec({ when: { kind: 'done' } });
    expect(matches(s, { kind: 'card.done' }, card({ done: true }))).toBe(true);
    expect(matches(s, { kind: 'card.undone' }, card())).toBe(false);
  });
});

describe('T12a : conditions', () => {
  const s = (only: RuleSpec['only']) => spec({ only });
  const ev = { kind: 'card.moved' } as const;
  it('dans / pas dans une colonne', () => {
    expect(matches(s([{ kind: 'column', column: C1, is: true }]), ev, card())).toBe(true);
    expect(matches(s([{ kind: 'column', column: C2, is: true }]), ev, card())).toBe(false);
    expect(matches(s([{ kind: 'column', column: C2, is: false }]), ev, card())).toBe(true);
  });
  it('a / n’a pas une étiquette', () => {
    expect(matches(s([{ kind: 'label', label: L1, has: true }]), ev, card({ labelIds: new Set([L1]) }))).toBe(true);
    expect(matches(s([{ kind: 'label', label: L1, has: true }]), ev, card())).toBe(false);
    expect(matches(s([{ kind: 'label', label: L1, has: false }]), ev, card())).toBe(true);
    expect(matches(s([{ kind: 'label', label: L1, has: false }]), ev, card({ labelIds: new Set([L1]) }))).toBe(false);
  });
  it('« n’est pas terminée » ; deux conditions se cumulent', () => {
    expect(matches(s([{ kind: 'notDone' }]), ev, card())).toBe(true);
    expect(matches(s([{ kind: 'notDone' }]), ev, card({ done: true }))).toBe(false);
    expect(matches(s([{ kind: 'notDone' }, { kind: 'label', label: L1, has: true }]), ev, card())).toBe(false);
  });
});

describe('T12a : bornes et formes', () => {
  const raw = (o: Record<string, unknown> = {}) => ({ when: { kind: 'arrives', column: C1 }, only: [], then: [{ kind: 'done', done: true }], ...o });
  it('3 actions oui, 4 non ; 2 conditions oui, 3 non ; zéro action non', () => {
    const act = { kind: 'label', mode: 'add', label: L1 };
    expect(validateRuleSpec(raw({ then: [act, act, act] })).ok).toBe(true);
    expect(validateRuleSpec(raw({ then: [act, act, act, act] })).ok).toBe(false);
    expect(RULE_ACTIONS_MAX).toBe(3);
    const cond = { kind: 'notDone' };
    expect(validateRuleSpec(raw({ only: [cond, cond] })).ok).toBe(true);
    expect(validateRuleSpec(raw({ only: [cond, cond, cond] })).ok).toBe(false);
    expect(validateRuleSpec(raw({ then: [] })).ok).toBe(false);
  });
  it('action inconnue refusée — et surtout jamais l’échéance, le responsable, l’étape (D-66, D-69, D-112)', () => {
    for (const kind of ['due', 'assignee', 'transition', 'state', 'phase', 'delete', 'script', '']) {
      const r = validateRuleSpec(raw({ then: [{ kind, days: 3 }] }));
      expect(r.ok, kind).toBe(false);
    }
  });
  it('clé en trop, identifiant mal formé, valeur de mauvais type, tableau, chaîne : refusés', () => {
    expect(validateRuleSpec(raw({ extra: 1 })).ok).toBe(false);
    expect(validateRuleSpec(raw({ when: { kind: 'arrives', column: '../x' } })).ok).toBe(false);
    expect(validateRuleSpec(raw({ when: { kind: 'arrives', column: 'x'.repeat(10000) } })).ok).toBe(false);
    expect(validateRuleSpec(raw({ when: { kind: 'arrives', column: C1, extra: true } })).ok).toBe(false);
    expect(validateRuleSpec(raw({ then: [{ kind: 'done', done: 'oui' }] })).ok).toBe(false);
    expect(validateRuleSpec([]).ok).toBe(false);
    expect(validateRuleSpec('x').ok).toBe(false);
    expect(validateRuleSpec(null).ok).toBe(false);
  });
  it('un seul rangement par règle ; un commentaire vide ou trop long est refusé', () => {
    expect(validateRuleSpec(raw({ then: [{ kind: 'move', column: C1 }, { kind: 'move', column: C2 }] })).ok).toBe(false);
    expect(validateRuleSpec(raw({ then: [{ kind: 'comment', text: '   ' }] })).ok).toBe(false);
    expect(validateRuleSpec(raw({ then: [{ kind: 'comment', text: 'x'.repeat(2001) }] })).ok).toBe(false);
    expect(validateRuleSpec(raw({ then: [{ kind: 'comment', text: 'x'.repeat(2000) }] })).ok).toBe(true);
  });
  it('lecture : texte discordant, trop long ou JSON cassé = null (illisible), jamais une exception ; aller-retour canonique', () => {
    expect(readRuleSpec('{')).toBeNull();
    expect(readRuleSpec('x'.repeat(9000))).toBeNull();
    expect(readRuleSpec(42)).toBeNull();
    expect(readRuleSpec(JSON.stringify({ when: { kind: 'arrives', column: C1 }, only: [], then: [{ kind: 'due', days: 2 }] }))).toBeNull();
    const s = spec({ only: [{ kind: 'notDone' }], then: [{ kind: 'move', column: C2 }, { kind: 'archive' }] });
    expect(readRuleSpec(serializeRuleSpec(s))).toEqual(s);
    expect(serializeRuleSpec(readRuleSpec(serializeRuleSpec(s))!)).toBe(serializeRuleSpec(s));
  });
  it('références : colonnes et étiquettes citées', () => {
    const s = spec({ when: { kind: 'labelAdded', label: L1 }, only: [{ kind: 'column', column: C1, is: true }], then: [{ kind: 'move', column: C2 }, { kind: 'label', mode: 'remove', label: L2 }] });
    const r = referencesOf(s);
    expect(r.columns.sort()).toEqual([C1, C2].sort());
    expect(r.labels.sort()).toEqual([L1, L2].sort());
  });
});

describe('T12a : garde-fous', () => {
  const g = (o: Partial<GuardInput> = {}) => guard({ origin: 'person', paused: false, enabled: true, archived: false, readable: true, cardOnSteps: false, usedInHour: 0, cap: RULE_CAP_DEFAULT, ...o });
  it('seule la personne réveille : bouton, répétitions, règle → jamais (boucle impossible)', () => {
    expect(g()).toEqual({ run: true });
    for (const origin of ['button', 'due-repeat', 'card-repeat', 'rule', 'inconnue']) expect(g({ origin }), origin).toEqual({ run: false, why: 'origin' });
  });
  it('pause, mise de côté, désactivée, à corriger, carte à étapes : jamais', () => {
    expect(g({ paused: true })).toEqual({ run: false, why: 'paused' });
    expect(g({ archived: true })).toEqual({ run: false, why: 'archived' });
    expect(g({ enabled: false })).toEqual({ run: false, why: 'disabled' });
    expect(g({ readable: false })).toEqual({ run: false, why: 'unreadable' });
    expect(g({ cardOnSteps: true })).toEqual({ run: false, why: 'steps' });
  });
  it('plafond : 99 passe, 100 coupe ; plafond réglé', () => {
    expect(RULE_CAP_DEFAULT).toBe(100);
    expect(g({ usedInHour: 99 })).toEqual({ run: true });
    expect(g({ usedInHour: 100 })).toEqual({ run: false, why: 'cap' });
    expect(g({ usedInHour: 10, cap: 10 })).toEqual({ run: false, why: 'cap' });
    expect(g({ usedInHour: 9, cap: 10 })).toEqual({ run: true });
  });
  it('heure glissante : limite exacte, une milliseconde avant, après une heure et une milliseconde', () => {
    const now = '2026-03-10T12:00:00.000Z';
    expect(inLastHour('2026-03-10T12:00:00.000Z', now)).toBe(true);
    expect(inLastHour('2026-03-10T11:00:00.001Z', now)).toBe(true);
    expect(inLastHour('2026-03-10T11:00:00.000Z', now)).toBe(false);
    expect(inLastHour('2026-03-10T10:59:59.999Z', now)).toBe(false);
    expect(inLastHour('2026-03-10T12:00:00.001Z', now)).toBe(false);
    expect(inLastHour('pas une date', now)).toBe(false);
  });
  it('plafond réglable : 10 à 500, entier', () => {
    for (const ok of [10, 100, 500]) expect(validateCap(ok).ok).toBe(true);
    for (const no of [9, 501, 0, -1, 10.5, '100', null, NaN, Infinity]) expect(validateCap(no).ok, String(no)).toBe(false);
  });
  it('ordre déterministe sur des rangs égaux : rang puis identifiant', () => {
    const r = [{ id: 'b', position: 1 }, { id: 'a', position: 1 }, { id: 'c', position: 0 }];
    expect(byRuleOrder(r).map((x) => x.id)).toEqual(['c', 'a', 'b']);
    expect(byRuleOrder([...r].reverse()).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('T12a : nom d’une règle', () => {
  it('facultatif ; coupé à 60 signes, idempotent, jamais au milieu d’un signe composé', () => {
    expect(cleanRuleName(undefined)).toEqual({ ok: true, value: '' });
    for (const name of ['x'.repeat(60), 'x'.repeat(61), 'é'.repeat(61), 'é'.repeat(61), '😀'.repeat(61), 'œ'.repeat(70), `${'a'.repeat(59)}😀`, `${'a'.repeat(59)}é`]) {
      const once = cleanRuleName(name);
      expect(once.ok).toBe(true);
      const v = (once as { value: string }).value;
      expect(Array.from(v).length).toBeLessThanOrEqual(60);
      expect(cleanRuleName(v)).toEqual({ ok: true, value: v });
      expect(v).not.toMatch(/[\uD800-\uDBFF]$/);
      expect(v).not.toMatch(/^\p{M}/u);
    }
    expect((cleanRuleName('x'.repeat(60)) as { value: string }).value).toHaveLength(60);
    expect((cleanRuleName('x'.repeat(61)) as { value: string }).value.length).toBeLessThanOrEqual(60);
  });
  it('nom forgé refusé : commande, retour à la ligne, marques RTL, largeur nulle', () => {
    for (const forged of ['a\u0000b', 'a\nb', 'a\tb', 'a‮b', 'a​b', 'a⁦b', 'a﻿b', 'a\u0085b']) expect(cleanRuleName(forged).ok, JSON.stringify(forged)).toBe(false);
    expect(cleanRuleName(12).ok).toBe(false);
    expect(cleanRuleName('   ')).toEqual({ ok: true, value: '' });
  });
});

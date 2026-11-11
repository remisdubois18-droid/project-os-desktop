/** T11a — gestes fermés d'un bouton : bornes, refus (jamais coupé), gestes interdits, plafonds, aperçu, identifiant déterministe, bilan. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BUTTON_COMMENT_MAX, BUTTON_MAX_CARDS_CREATED, BUTTON_MAX_CARDS_TOUCHED, BUTTON_MAX_STEPS, BUTTON_NAME_MAX, BUTTONS_PER_BOARD_MAX,
} from '../../src/core/domain/automation-limits';
import {
  canTransitionRun, needsPreview, parseEffects, parseStep, planButtonRun, readSpec, runIdFor, serializeSpec, validateButtonName, validateSpec,
  type ButtonSpec, type PlanCard, type PlanRights, type PlanState,
} from '../../src/core/domain/automation-steps';
import { UUID_PATTERN } from '../../src/core/domain/ids';
import { createWorkCalendar } from '../../src/core/domain/workdays';

const C1 = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a01';
const C2 = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1a02';
const TODAY = '2026-03-10';
const state: PlanState = {
  columns: [{ id: C1, label: 'À faire', archived: false }, { id: C2, label: 'En cours', archived: false }],
  labelNames: ['Urgent'], me: 'Camille', templates: [],
  // CAL-f : les jours de l'équipe, lundi à vendredi sans férié (l'échéance se compte en jours de travail)
  dueDays: () => ({ ok: true, calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5], holidays: () => [] }), origin: 'jours de l’équipe' }),
};
const ALL: PlanRights = { place: true, setDone: true, labels: true, edit: true, archive: true, comment: true, create: true };
const card = (n: number, over: Partial<PlanCard> = {}): PlanCard => ({ id: `0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1b${String(n).padStart(2, '0')}`, ref: `C-${n}`, title: `Carte ${n}`, columnId: C1, done: false, hasDoneBox: true, onSteps: false, archived: false, deleted: false, canEdit: true, labelNames: [], due: null, assignee: null, ...over });
const board = (steps: unknown[]) => ({ target: { kind: 'column', column: C1, doneOnly: false }, steps });

describe('T11a — plafonds', () => {
  it('valeurs de P4', () => {
    expect([BUTTON_MAX_CARDS_TOUCHED, BUTTON_MAX_STEPS, BUTTONS_PER_BOARD_MAX, BUTTON_MAX_CARDS_CREATED]).toEqual([20, 10, 30, 20]);
  });
});

describe('T11a — nom d’un bouton', () => {
  it('trop long : refusé, jamais coupé', () => {
    const long = 'a'.repeat(BUTTON_NAME_MAX + 1);
    expect(validateButtonName(long).ok).toBe(false);
    expect(validateButtonName('a'.repeat(BUTTON_NAME_MAX))).toEqual({ ok: true, value: 'a'.repeat(BUTTON_NAME_MAX) });
  });
  it('idempotent', () => {
    const once = validateButtonName('  Clôturer   la semaine ');
    expect(once).toEqual({ ok: true, value: 'Clôturer la semaine' });
    if (once.ok) expect(validateButtonName(once.value)).toEqual(once);
  });
  it.each(['', '   ', 'a\u0000b'])('refusé : %j', (v) => expect(validateButtonName(v).ok).toBe(false));
});

describe('T11a — les sept gestes', () => {
  it.each([
    [{ kind: 'move', column: C1 }], [{ kind: 'done', done: true }], [{ kind: 'label', mode: 'add', name: 'Urgent' }], [{ kind: 'due', days: 7 }],
    [{ kind: 'due', days: null }], [{ kind: 'assignee', who: 'me' }], [{ kind: 'assignee', who: 'person', name: 'Nina' }], [{ kind: 'archive' }], [{ kind: 'comment', text: 'Fait' }],
  ])('accepté : %j', (s) => expect(parseStep(s).ok).toBe(true));
  it.each([
    ['clé inconnue', { kind: 'done', done: true, x: 1 }],
    ['geste inconnu : changer l’étape', { kind: 'transition', state: 'closed' }],
    ['geste inconnu : clôturer', { kind: 'close' }],
    ['geste inconnu : supprimer', { kind: 'delete' }],
    ['N hors bornes', { kind: 'due', days: 366 }],
    ['N négatif', { kind: 'due', days: -1 }],
    ['N décimal', { kind: 'due', days: 1.5 }],
    ['colonne mal formée', { kind: 'move', column: '../x' }],
    ['commentaire vide', { kind: 'comment', text: '  ' }],
    ['responsable nommé sans nom', { kind: 'assignee', who: 'person' }],
    ['nom avec un responsable « moi »', { kind: 'assignee', who: 'me', name: 'x' }],
  ])('refusé : %s', (_n, s) => expect(parseStep(s).ok).toBe(false));
  it('commentaire trop long : refusé, jamais coupé', () => {
    expect(parseStep({ kind: 'comment', text: 'x'.repeat(BUTTON_COMMENT_MAX + 1) }).ok).toBe(false);
    expect(parseStep({ kind: 'comment', text: 'x'.repeat(BUTTON_COMMENT_MAX) }).ok).toBe(true);
  });
  it('11 gestes : refusé ; 10 : accepté', () => {
    const s = (n: number) => board(Array.from({ length: n }, (_, i) => ({ kind: 'label', mode: 'add', name: `E${i}` })));
    expect(validateSpec(s(BUTTON_MAX_STEPS), 'board').ok).toBe(true);
    expect(validateSpec(s(BUTTON_MAX_STEPS + 1), 'board').ok).toBe(false);
  });
  it('portée et cible doivent s’accorder ; un bouton de carte déplace une seule fois', () => {
    expect(validateSpec({ target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] }, 'card').ok).toBe(true);
    expect(validateSpec({ target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] }, 'board').ok).toBe(false);
    expect(validateSpec(board([{ kind: 'done', done: true }]), 'card').ok).toBe(false);
    expect(validateSpec({ target: { kind: 'card' }, steps: [{ kind: 'move', column: C1 }, { kind: 'move', column: C2 }] }, 'card').ok).toBe(false);
    expect(validateSpec({ target: { kind: 'card' }, steps: [] }, 'card').ok).toBe(false);
  });
  it('une carte créée ne se déplace ni ne s’archive', () => {
    expect(validateSpec({ target: { kind: 'new', template: C1, column: C2 }, steps: [{ kind: 'archive' }] }, 'board').ok).toBe(false);
    expect(validateSpec({ target: { kind: 'new', template: C1, column: C2 }, steps: [] }, 'board').ok).toBe(true);
  });
  it('lecture tolérante : texte illisible = null, jamais d’exception ; forme canonique idempotente', () => {
    expect(readSpec('{pas du json', 'card')).toBeNull();
    expect(readSpec('{"target":{"kind":"card"},"steps":[{"kind":"eval","code":"1"}]}', 'card')).toBeNull();
    expect(readSpec(42, 'card')).toBeNull();
    expect(readSpec('x'.repeat(100_000), 'card')).toBeNull();
    const spec = validateSpec({ target: { kind: 'card' }, steps: [{ kind: 'archive' }] }, 'card');
    if (!spec.ok) throw new Error('attendu');
    const text = serializeSpec(spec.value);
    expect(serializeSpec(readSpec(text, 'card') as ButtonSpec)).toBe(text);
  });
  it('un bouton qui archive, ou qui vise des colonnes, passe par l’aperçu', () => {
    expect(needsPreview({ target: { kind: 'card' }, steps: [{ kind: 'archive' }] })).toBe(true);
    expect(needsPreview({ target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] })).toBe(false);
    expect(needsPreview(board([{ kind: 'done', done: true }]) as ButtonSpec)).toBe(true);
  });
});

describe('T11a — aperçu (today en paramètre)', () => {
  const spec = (steps: unknown[]) => (validateSpec(board(steps), 'board') as { ok: true; value: ButtonSpec }).value;
  it('dit ce qui change et ce qui n’est pas touché, avec la raison', () => {
    const plan = planButtonRun(spec([{ kind: 'move', column: C2 }, { kind: 'due', days: 7 }]), [card(1), card(2, { onSteps: true }), card(3, { archived: true }), card(4, { deleted: true }), card(5, { canEdit: false }), card(6, { columnId: C2, due: '2026-03-19' })], state, ALL, TODAY);
    expect(plan.willDo.map((w) => w.ref)).toEqual(['C-1']);
    expect(plan.willDo[0]!.lines).toEqual(['passe de « À faire » à « En cours »', 'a pour échéance le 2026-03-19 (jours de l’équipe)']); // mardi 10 + 7 jours de travail
    expect(plan.notTouched.map((n) => [n.ref, n.why])).toEqual([
      ['C-2', 'la carte suit les statuts de la méthode'], ['C-3', 'la carte est archivée'], ['C-4', 'la carte est supprimée'], ['C-5', 'votre compte ne peut pas la modifier'], ['C-6', 'déplacer : déjà dans « En cours » ; échéance : déjà au 2026-03-19'],
    ]);
  });
  it('« dans N jours de travail » ne dépend que du paramètre, à la fin d’un mois comme d’une année bissextile', () => {
    const p = (today: string) => planButtonRun(spec([{ kind: 'due', days: 30 }]), [card(1)], state, ALL, today).willDo[0]!.lines[0];
    expect(p('2028-02-10')).toBe('a pour échéance le 2028-03-23 (jours de l’équipe)'); // jeudi + 30 jours de travail = six semaines plus tard (année bissextile)
    expect(p('2026-12-31')).toBe('a pour échéance le 2027-02-11 (jours de l’équipe)'); // changement d'année
  });
  it('plafond : les cartes au-delà de 20 sont dites et non touchées', () => {
    const cards = Array.from({ length: 27 }, (_, i) => card(i + 1));
    const plan = planButtonRun(spec([{ kind: 'done', done: true }]), cards, state, ALL, TODAY);
    expect(plan.willDo).toHaveLength(20);
    expect(plan.overflow).toBe(7);
    expect(plan.notTouched).toHaveLength(7);
  });
  it('droit manquant : le bouton est grisé avec la phrase, rien n’est prévu', () => {
    const plan = planButtonRun(spec([{ kind: 'done', done: true }, { kind: 'archive' }]), [card(1)], state, { ...ALL, archive: false }, TODAY);
    expect(plan.blocked).toBe('Ce bouton fait aussi : archiver des cartes — que votre compte ne peut pas faire.');
    expect(plan.willDo).toEqual([]);
  });
  it('colonne disparue : le geste est « non applicable », dit', () => {
    const gone = '0190a1b2-c3d4-7e5f-8a6b-7c8d9e0f1aff';
    const plan = planButtonRun(spec([{ kind: 'move', column: gone }, { kind: 'done', done: true }]), [card(1)], state, ALL, TODAY);
    expect(plan.willDo[0]!.lines).toEqual(['est cochée « Terminé »']);
    expect(plan.willDo[0]!.skippedSteps[0]).toContain('la colonne n’existe plus');
  });
  it('un aperçu rendu deux fois est identique', () => {
    const a = planButtonRun(spec([{ kind: 'done', done: true }]), [card(1)], state, ALL, TODAY);
    expect(planButtonRun(spec([{ kind: 'done', done: true }]), [card(1)], state, ALL, TODAY)).toEqual(a);
  });
});

describe('T11a — exécutions', () => {
  it('l’identifiant est déterministe, de la forme d’un identifiant de l’application, et distinct selon la clé', () => {
    const a = runIdFor('repeat', C1, '2026-03-10');
    expect(a).toBe(runIdFor('repeat', C1, '2026-03-10'));
    expect(UUID_PATTERN.test(a)).toBe(true);
    expect(runIdFor('repeat', C1, '2026-03-11')).not.toBe(a);
    expect(runIdFor('due', C1, '2026-03-10')).not.toBe(a);
    expect(runIdFor('button', C2, '2026-03-10')).not.toBe(a);
  });
  it('machine d’états', () => {
    expect(canTransitionRun('started', 'done')).toBe(true);
    expect(canTransitionRun('started', 'undone')).toBe(false);
    expect(canTransitionRun('done', 'undone')).toBe(true);
    expect(canTransitionRun('done', 'started')).toBe(false);
    expect(canTransitionRun('undone', 'done')).toBe(false);
  });
  it('bilan : forme exacte, taille bornée, valeurs hostiles refusées', () => {
    const ok = JSON.stringify({ cards: [{ id: C1, changes: [{ kind: 'done', before: false, after: true }, { kind: 'move', before: { column: C1, rank: '0001' }, after: { column: C2, rank: null } }] }] });
    expect(parseEffects(ok)).not.toBeNull();
    for (const hostile of ['pas du json', '[]', JSON.stringify({ cards: [], x: 1 }), JSON.stringify({ cards: [{ id: '../x', changes: [] }] }), JSON.stringify({ cards: [{ id: C1, changes: [{ kind: 'eval', before: 1, after: 2 }] }] }), JSON.stringify({ cards: [{ id: C1, changes: [{ kind: 'done', before: { a: 1 }, after: 1 }] }] }), 'x'.repeat(40_000), 7]) {
      expect(parseEffects(hostile), String(hostile).slice(0, 30)).toBeNull();
    }
  });
});

describe('T11a — balayage du noyau des gestes', () => {
  it('ne nomme aucune méthode qui changerait l’étape, le projet, les risques ou la suppression', () => {
    for (const f of ['automation-steps.ts', 'automation-events.ts', 'automation-limits.ts']) {
      const src = readFileSync(new URL(`../../src/core/domain/${f}`, import.meta.url), 'utf8');
      for (const m of ['items.transition', 'items.delete', 'projects.', 'phases.', 'risks.', 'eval(', 'new Function', 'child_process']) expect(src.includes(m), `${f} : ${m}`).toBe(false);
    }
  });
});

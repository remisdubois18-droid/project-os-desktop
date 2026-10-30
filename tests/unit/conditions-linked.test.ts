/** Condition de transition `linked` (fiche SCR-A1) : évaluation pure, résolveur d'objets liés, contrat. */
import { describe, expect, it } from 'vitest';
import { ConditionSchema, type Condition, type MethodDefinition } from '../../src/core/contracts/method';
import { evaluateCondition, linkedResolver, type LinkedCandidate } from '../../src/core/domain/conditions';
import { checkTransition } from '../../src/core/domain/workflow';

const def = {
  objectTypes: [
    { key: 'reunion', label: 'Réunion', pluralLabel: 'Réunions', workflow: 'reunion', fields: [] },
    {
      key: 'reserve',
      label: 'Réserve',
      pluralLabel: 'Réserves',
      workflow: 'reserve',
      fields: [
        { key: 'reunion', label: 'Réunion', type: 'reference', refType: 'reunion' },
        { key: 'responsable', label: 'Responsable', type: 'text' },
      ],
    },
  ],
  workflows: [
    { key: 'reunion', label: 'R', initial: 'planifiee', states: [{ key: 'planifiee', label: 'Planifiée', category: 'todo' }, { key: 'tenue', label: 'Tenue', category: 'done' }] },
    {
      key: 'reserve',
      label: 'RS',
      initial: 'ouverte',
      states: [
        { key: 'ouverte', label: 'Ouverte', category: 'active' },
        { key: 'bloquante', label: 'Bloquante', category: 'active' },
        { key: 'levee', label: 'Levée', category: 'done' },
      ],
    },
  ],
} as unknown as MethodDefinition;

const item = (id: string, state: string, fields: Record<string, string | null> = {}, deletedAt: string | null = null): LinkedCandidate => ({
  id,
  typeKey: 'reserve',
  title: `Réserve ${id}`,
  state,
  fields,
  deletedAt,
});
const subject = { title: 'Séance', state: 'planifiee', fields: {} };
const none: Condition = { op: 'linked', typeKey: 'reserve', via: { link: 'meetings.agenda_item' }, states: ['bloquante'], require: 'none' };

describe('condition linked', () => {
  it('par lien (dans un sens ou l’autre) : refuse tant qu’une réserve bloquante est liée, ignore autres états, autres réunions et supprimées', () => {
    const items = [item('a', 'bloquante'), item('b', 'ouverte'), item('c', 'bloquante'), item('d', 'bloquante', {}, '2026-01-01'), item('e', 'bloquante')];
    const links = [
      { fromId: 'M', toId: 'a', kind: 'meetings.agenda_item' },
      { fromId: 'b', toId: 'M', kind: 'meetings.agenda_item' },
      { fromId: 'M', toId: 'c', kind: 'autre_genre' },
      { fromId: 'M', toId: 'd', kind: 'meetings.agenda_item' },
      { fromId: 'X', toId: 'e', kind: 'meetings.agenda_item' },
    ];
    const r = evaluateCondition(none, subject, { linked: linkedResolver(def, 'M', { items, links }) });
    expect(r).toEqual({ ok: false, reasons: ['Il ne doit rester aucun élément « Réserve » à l’état « Bloquante » lié (1 trouvé).'] });
    const levee = items.map((i) => (i.id === 'a' ? { ...i, state: 'levee' } : i));
    expect(evaluateCondition(none, subject, { linked: linkedResolver(def, 'M', { items: levee, links }) }).ok).toBe(true);
  });

  it('par champ reference, avec message configuré et {n}', () => {
    const c: Condition = { op: 'linked', typeKey: 'reserve', via: { reference: 'reunion' }, states: ['bloquante'], require: 'none', message: '{n} réserves bloquantes sont encore ouvertes' };
    const items = [item('a', 'bloquante', { reunion: 'M' }), item('b', 'bloquante', { reunion: 'M' }), item('c', 'bloquante', { reunion: 'Z' })];
    expect(evaluateCondition(c, subject, { linked: linkedResolver(def, 'M', { items }) })).toEqual({ ok: false, reasons: ['2 réserves bloquantes sont encore ouvertes'] });
  });

  it('min et filled', () => {
    const items = [item('a', 'ouverte', { reunion: 'M', responsable: 'Ana' }), item('b', 'ouverte', { reunion: 'M', responsable: null })];
    const ctx = { linked: linkedResolver(def, 'M', { items }) };
    const via = { reference: 'reunion' };
    expect(evaluateCondition({ op: 'linked', typeKey: 'reserve', via, require: 'min', count: 2 }, subject, ctx).ok).toBe(true);
    expect(evaluateCondition({ op: 'linked', typeKey: 'reserve', via, require: 'min', count: 3 }, subject, ctx).reasons[0]).toContain('Il faut au moins 3 éléments « Réserve »');
    const f = evaluateCondition({ op: 'linked', typeKey: 'reserve', via, require: 'filled', field: 'responsable' }, subject, ctx);
    expect(f.reasons[0]).toBe('Le champ « Responsable » est à renseigner sur 1 élément « Réserve » : « Réserve b ».');
  });

  it('non évaluable (pas de résolveur, liens non fournis, type inconnu) : échoue, jamais un passage silencieux', () => {
    expect(evaluateCondition(none, subject).ok).toBe(false);
    expect(evaluateCondition(none, subject, { linked: linkedResolver(def, 'M', { items: [] }) }).ok).toBe(false);
    expect(evaluateCondition({ ...none, typeKey: 'inconnu' }, subject, { linked: linkedResolver(def, 'M', { items: [], links: [] }) }).ok).toBe(false);
  });

  it('objet à créer (sans identifiant) : aucun objet lié', () => {
    const c: Condition = { op: 'linked', typeKey: 'reserve', via: { reference: 'reunion' }, require: 'none' };
    expect(evaluateCondition(c, subject, { linked: linkedResolver(def, null, { items: [item('a', 'ouverte', { reunion: null })] }) }).ok).toBe(true);
  });

  it('checkTransition transmet le résolveur', () => {
    const wf = { ...def.workflows[0]!, transitions: [{ from: ['planifiee'], to: 'tenue', conditions: [none], derogable: true }] } as never;
    const linked = linkedResolver(def, 'M', { items: [item('a', 'bloquante')], links: [{ fromId: 'M', toId: 'a', kind: 'meetings.agenda_item' }] });
    expect(checkTransition(wf, subject, 'tenue', [], 'reunion', linked)).toMatchObject({ allowed: false, derogable: true });
    expect(checkTransition(wf, subject, 'tenue', [], 'reunion', linkedResolver(def, 'M', { items: [], links: [] })).allowed).toBe(true);
  });

  it('contrat : formes valides acceptées, formes incohérentes refusées', () => {
    expect(ConditionSchema.safeParse(none).success).toBe(true);
    expect(ConditionSchema.safeParse({ op: 'linked', typeKey: 'reserve', via: { reference: 'reunion' }, require: 'min', count: 2 }).success).toBe(true);
    expect(ConditionSchema.safeParse({ op: 'linked', typeKey: 'reserve', via: { link: 'k' }, require: 'min' }).success).toBe(false);
    expect(ConditionSchema.safeParse({ op: 'linked', typeKey: 'reserve', via: { link: 'k' }, require: 'none', count: 1 }).success).toBe(false);
    expect(ConditionSchema.safeParse({ op: 'linked', typeKey: 'reserve', via: {}, require: 'none' }).success).toBe(false);
    expect(ConditionSchema.safeParse({ op: 'linked', typeKey: 'reserve', via: { link: 'k' }, require: 'filled' }).success).toBe(false);
  });
});

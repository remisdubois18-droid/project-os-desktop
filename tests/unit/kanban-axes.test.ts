/** Axes et affichage du tableau Kanban (D-550, D-551) : règles pures. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { NO_VALUE, axisChoices, axisGroups, dueWritten, groupKeysOf, knownAxis, manyGroups, mergeChanges, planAxisChange, type AxisCard, type AxisContext } from '../../src/core/domain/board-axes';
import { DEFAULT_DISPLAY, extraFieldChoices, normalizeDisplay, sameDisplay, sumChoices, sumOf } from '../../src/core/domain/board-display';

const def = {
  objectTypes: [
    {
      key: 'action', label: 'Action', pluralLabel: 'Actions', refPrefix: 'A', traits: [],
      fields: [
        { key: 'resp', label: 'Responsable', type: 'person' },
        { key: 'prio', label: 'Priorité', type: 'enum', options: [{ key: 'haute', label: 'Haute' }, { key: 'basse', label: 'Basse' }] },
        { key: 'fin', label: 'Échéance', type: 'date' },
        { key: 'urgent', label: 'Urgent', type: 'boolean' },
        { key: 'domaine', label: 'Domaine', type: 'enum', required: true, options: [{ key: 'reseau', label: 'Réseau' }] },
        { key: 'jours', label: 'Jours prévus', type: 'number' },
        { key: 'cout', label: 'Coût', type: 'enum', options: [{ key: 'fort', label: 'Fort' }], formula: { op: 'const' } },
      ],
      roles: { assignee: 'resp', priority: 'prio', due: 'fin' },
    },
    { key: 'note', label: 'Note', pluralLabel: 'Notes', refPrefix: 'N', traits: [], fields: [{ key: 'texte', label: 'Texte', type: 'longtext' }] },
  ],
  phases: [{ key: 'etude', label: 'Étude' }, { key: 'realisation', label: 'Réalisation' }],
} as unknown as MethodDefinition;

const card = (id: string, fields: Record<string, unknown> = {}, more: Partial<AxisCard> = {}): AxisCard => ({ id, typeKey: 'action', fields, phase: null, ...more });
const TODAY = '2026-12-23'; // mercredi
const ctxOf = (cards: AxisCard[], more: Partial<AxisContext> = {}): AxisContext => ({
  def, typeKeys: ['action', 'note'], cards, labels: [{ id: 'l2', name: 'Zone', color: 'bleu' }, { id: 'l1', name: 'Écran', color: 'vert' }],
  labelIdsOf: () => [], late: new Set(), today: TODAY, ...more,
});
const labelsOf = (axis: Parameters<typeof axisGroups>[0], ctx: AxisContext) => axisGroups(axis, ctx).map((g) => g.label);

describe('axes proposés', () => {
  it('les axes courants, puis les champs à choix de la méthode, sans doublon', () => {
    expect(axisChoices(ctxOf([])).map((c) => c.label)).toEqual(['Responsable', 'Priorité', 'Échéance', 'Étiquette', 'Type', 'Étape', 'Urgent', 'Domaine', 'Coût']);
    expect(axisChoices(ctxOf([], { typeKeys: ['note'], labels: [] })).map((c) => c.key)).toEqual(['phase']);
  });
  it('les mots de la méthode, quand tous les types du tableau ont le même ; sinon le mot général (relevé kanban-10)', () => {
    const [action, note] = def.objectTypes as [MethodDefinition['objectTypes'][number], MethodDefinition['objectTypes'][number]];
    const named = (label: string) => action.fields.map((f) => (f.key === 'prio' ? { ...f, label } : f));
    const other = { ...def, objectTypes: [{ ...action, fields: named('Classe de service') }, note] } as MethodDefinition;
    const priority = (d: MethodDefinition) => axisChoices(ctxOf([], { def: d, typeKeys: d.objectTypes.map((t) => t.key) })).find((c) => c.key === 'priority')!.label;
    expect(priority(other)).toBe('Classe de service');
    expect(labelsOf('priority', ctxOf([], { def: other })).at(-1)).toBe('Non renseigné');
    expect(labelsOf('priority', ctxOf([])).at(-1)).toBe('Sans priorité');
    expect(priority({ ...other, objectTypes: [...other.objectTypes, { ...action, key: 'essai' }] } as MethodDefinition)).toBe('Priorité'); // deux noms différents
  });
  it('la date écrite par un groupe d’échéance se lit dans les changements', () => {
    const ctx = ctxOf([]);
    expect(dueWritten(card('a'), [{ attach: 'l1' }, { fields: { fin: '2026-12-25' } }], ctx)).toBe('2026-12-25');
    expect(dueWritten(card('a'), [{ fields: { fin: null, prio: 'haute' } }], ctx)).toBeNull();
    expect(dueWritten(card('n', {}, { typeKey: 'note' }), [{ phase: 'etude' }], ctx)).toBeNull();
  });
  it('un axe disparu de la méthode est ignoré', () => {
    const choices = axisChoices(ctxOf([]));
    expect(knownAxis('field:urgent', choices)).toBe('field:urgent');
    expect(knownAxis('field:ancien', choices)).toBeNull();
    expect(knownAxis(null, choices)).toBeNull();
  });
});

describe('groupes', () => {
  it('personnes sans tenir compte des accents, puis « Sans responsable »', () => {
    const ctx = ctxOf([card('a', { resp: 'Zoé' }), card('b', { resp: 'Élise' }), card('c', { resp: '  ' })]);
    expect(labelsOf('person', ctx)).toEqual(['Élise', 'Zoé', 'Sans responsable']);
    expect(groupKeysOf('person', ctx.cards[2]!, ctx)).toEqual([NO_VALUE]);
  });
  it('une personne nommée « none » ne se confond pas avec le groupe sans valeur', () => {
    const ctx = ctxOf([card('a', { resp: 'none' })]);
    expect(groupKeysOf('person', ctx.cards[0]!, ctx)).not.toEqual([NO_VALUE]);
    expect(labelsOf('person', ctx)).toEqual(['none', 'Sans responsable']);
  });
  it('les options de la méthode paraissent même vides ; une option retirée va dans « Sans… »', () => {
    const ctx = ctxOf([card('a', { prio: 'ancienne' })]);
    expect(labelsOf('priority', ctx)).toEqual(['Haute', 'Basse', 'Sans priorité']);
    expect(groupKeysOf('priority', ctx.cards[0]!, ctx)).toEqual([NO_VALUE]);
  });
  it('une carte paraît sous chacune de ses étiquettes connues', () => {
    const ctx = ctxOf([card('a')], { labelIdsOf: () => ['l1', 'l2', 'retirée'] });
    expect(groupKeysOf('label', ctx.cards[0]!, ctx)).toEqual(['=l1', '=l2']);
    expect(labelsOf('label', ctx)).toEqual(['Écran', 'Zone', 'Sans étiquette']);
  });
  it('échéances : chaque date dans une seule période', () => {
    const at = (fin: string, late = false) => { const c = card('a', { fin }); const ctx = ctxOf([c], late ? { late: new Set(['a']) } : {}); return axisGroups('due', ctx).find((g) => groupKeysOf('due', c, ctx).includes(g.key))?.label; };
    expect(at('2026-12-20', true)).toBe('En retard');
    expect(at('2026-12-20')).toBe('Date passée');
    expect(at('2026-12-23')).toBe('Aujourd’hui');
    expect(at('2026-12-24')).toBe('Demain');
    expect(at('2026-12-27')).toBe('Cette semaine');
    expect(at('2026-12-28')).toBe('Semaine prochaine');
    expect(at('2027-01-03')).toBe('Semaine prochaine');
    expect(at('2027-01-04')).toBe('Plus tard');
    expect(labelsOf('due', ctxOf([]))).toEqual(['Aujourd’hui', 'Demain', 'Cette semaine', 'Semaine prochaine', 'Plus tard', 'Sans échéance']);
  });
  it('en fin de semaine, « Cette semaine » ne paraît plus', () => {
    expect(labelsOf('due', ctxOf([], { today: '2026-12-26' }))).not.toContain('Cette semaine');
    expect(labelsOf('due', ctxOf([], { today: '2026-12-27' }))).not.toContain('Cette semaine');
  });
});

describe('champ à plusieurs personnes (D-613)', () => {
  const people = (required = false): MethodDefinition => ({ ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'equipe', label: 'Participants', type: 'people', required }] } : t)) }) as MethodDefinition;
  const at = (names: string[] | undefined, required = false) => { const c = card('a', names ? { equipe: names } : {}); return { c, ctx: ctxOf([c, card('b', { equipe: ['Zoé'] })], { def: people(required) }) }; };
  const plan = (names: string[] | undefined, from: string, to: string, required = false) => { const { c, ctx } = at(names, required); return planAxisChange('field:equipe', c, from, to, ctx); };
  const gives = (names: string[] | null) => ({ ok: true, change: { fields: { equipe: names } } });
  it('proposé ; une carte paraît sous chaque personne citée', () => {
    const { c, ctx } = at(['Élise', 'Sam']);
    expect(axisChoices(ctx).some((x) => x.key === 'field:equipe')).toBe(true);
    expect(groupKeysOf('field:equipe', c, ctx)).toEqual(['=Élise', '=Sam']);
    expect(labelsOf('field:equipe', ctx)).toEqual(['Élise', 'Sam', 'Zoé', 'Non renseigné']);
    expect([manyGroups('field:equipe', ctx), manyGroups('label', ctx), manyGroups('person', ctx), manyGroups(null, ctx)]).toEqual([true, true, false, false]);
  });
  it('la personne du groupe quitté est échangée, les autres restent à leur place', () => {
    expect(plan(['Élise', 'Sam'], '=Élise', '=Zoé')).toEqual(gives(['Zoé', 'Sam']));
    expect(plan(['Élise', 'Sam'], '=Élise', '=Sam')).toEqual(gives(['Sam']));
    expect(plan(undefined, NO_VALUE, '=Zoé')).toEqual(gives(['Zoé']));
    // Carte neuve dont la vue exige déjà une personne : elle est gardée.
    expect(plan(['Élise'], '', '=Zoé')).toEqual(gives(['Élise', 'Zoé']));
  });
  it('vers « Non renseigné » : seulement si une seule personne est citée, et si le champ est facultatif', () => {
    expect(plan(['Élise'], '=Élise', NO_VALUE)).toEqual(gives(null));
    expect(plan(['Élise', 'Sam'], '=Élise', NO_VALUE).ok).toBe(false);
    expect(plan(['Élise'], '=Élise', NO_VALUE, true).ok).toBe(false);
    // Ajout dans « Non renseigné » d'une vue qui exige déjà quelqu'un : la carte paraîtrait ailleurs.
    expect(plan(['Élise'], '', NO_VALUE).ok).toBe(false);
  });
  it('même clé, liste de choix dans un autre type : un choix n’est jamais écrit comme une personne', () => {
    const base = people();
    const other = { ...base.objectTypes.find((t) => t.key === 'action')!, key: 'autre', fields: [{ key: 'equipe', label: 'Équipe', type: 'enum' as const, options: [{ key: 'haute', label: 'Haute' }] }] };
    const c = card('a', { equipe: ['Élise'] });
    const ctx = ctxOf([c], { def: { ...base, objectTypes: [...base.objectTypes, other] } as MethodDefinition, typeKeys: ['action', 'autre'] });
    expect(planAxisChange('field:equipe', c, '=Élise', '=haute', ctx)).toMatchObject({ ok: false, reason: expect.stringContaining('« Haute » n’en est pas une') });
    expect(planAxisChange('field:equipe', c, '=Élise', '=Sam', ctx)).toEqual(gives(['Sam']));
  });
});

describe('changer de groupe', () => {
  const plan = (axis: Parameters<typeof planAxisChange>[0], c: AxisCard, from: string, to: string, more: Partial<AxisContext> = {}) => planAxisChange(axis, c, from, to, ctxOf([c], more));
  it('même groupe : rien à écrire', () => expect(plan('person', card('a'), NO_VALUE, NO_VALUE)).toEqual({ ok: true, change: null }));
  it('responsable, priorité, oui/non, phase', () => {
    expect(plan('person', card('a'), NO_VALUE, '=Zoé')).toEqual({ ok: true, change: { fields: { resp: 'Zoé' } } });
    expect(plan('person', card('a', { resp: 'Zoé' }), '=Zoé', NO_VALUE)).toEqual({ ok: true, change: { fields: { resp: null } } });
    expect(plan('priority', card('a'), NO_VALUE, '=haute')).toEqual({ ok: true, change: { fields: { prio: 'haute' } } });
    expect(plan('field:urgent', card('a'), '=false', '=true')).toEqual({ ok: true, change: { fields: { urgent: true } } });
    expect(plan('phase', card('a'), NO_VALUE, '=etude')).toEqual({ ok: true, change: { phase: 'etude' } });
  });
  it('échéance : une date précise, jamais inventée pour « En retard » ou « Plus tard »', () => {
    expect(plan('due', card('a'), NO_VALUE, '=week')).toEqual({ ok: true, change: { fields: { fin: '2026-12-25' } } });
    expect(plan('due', card('a'), NO_VALUE, '=nextWeek')).toEqual({ ok: true, change: { fields: { fin: '2027-01-01' } } });
    // Jeudi : il ne reste que le week-end, aucun jour travaillé.
    expect(plan('due', card('a'), NO_VALUE, '=week', { today: '2026-12-24' })).toEqual({ ok: false, reason: 'Aucun jour travaillé dans ce groupe : changez l’échéance dans la carte.' });
    // Jours du projet : le vendredi férié est passé, la dernière date travaillée est prise (relevé kanban-9).
    const isWorkday = (iso: string) => iso !== '2027-01-01' && iso !== '2027-01-02' && iso !== '2027-01-03';
    expect(plan('due', card('a'), NO_VALUE, '=nextWeek', { isWorkday })).toEqual({ ok: true, change: { fields: { fin: '2026-12-31' } } });
    expect(plan('due', card('a'), NO_VALUE, '=nextWeek', { isWorkday: () => false }).ok).toBe(false);
    for (const to of ['=late', '=later', '=past']) expect(plan('due', card('a'), NO_VALUE, to).ok).toBe(false);
    expect(plan('due', card('a', { fin: TODAY }), '=today', NO_VALUE)).toEqual({ ok: true, change: { fields: { fin: null } } });
  });
  it('étiquette : celle du groupe quitté est échangée, les autres restent', () => {
    const held = { labelIdsOf: () => ['l1'] };
    expect(plan('label', card('a'), '=l1', '=l2', held)).toEqual({ ok: true, change: { detach: 'l1', attach: 'l2' } });
    expect(plan('label', card('a'), '=l1', NO_VALUE, held)).toEqual({ ok: true, change: { detach: 'l1' } });
    expect(plan('label', card('a'), '=l1', '=l2', { labelIdsOf: () => ['l1', 'l2'] })).toEqual({ ok: true, change: { detach: 'l1' } });
    expect(plan('label', card('a'), '=l1', NO_VALUE, { labelIdsOf: () => ['l1', 'l2'] }).ok).toBe(false);
  });
  it('refus dits : type, champ absent de ce type, obligatoire, calculé', () => {
    expect(plan('type', card('a'), '=action', '=note').ok).toBe(false);
    expect(plan('person', card('a', {}, { typeKey: 'note' }), NO_VALUE, '=Zoé')).toEqual({ ok: false, reason: 'Note : ce type n’a pas cette information.' });
    expect(plan('field:domaine', card('a', { domaine: 'reseau' }), '=reseau', NO_VALUE)).toEqual({ ok: false, reason: '« Domaine » est obligatoire.' });
    expect(plan('field:cout', card('a'), NO_VALUE, '=fort').ok).toBe(false);
  });
  it('ligne et colonne changées ensemble : une seule écriture', () => {
    expect(mergeChanges({ fields: { resp: 'Zoé' } }, { fields: { prio: 'haute' } })).toEqual([{ fields: { resp: 'Zoé', prio: 'haute' } }]);
    expect(mergeChanges({ attach: 'l1' }, { phase: 'etude' })).toEqual([{ attach: 'l1', phase: 'etude' }]);
    expect(mergeChanges(null, null)).toEqual([]);
  });
});

describe('affichage', () => {
  it('une valeur hostile ou inconnue revient à l’affichage de départ', () => {
    for (const raw of [null, 'x', [], { lanes: 3, hidden: 'x', fields: {}, sum: false }]) expect(normalizeDisplay(raw)).toEqual(DEFAULT_DISPLAY);
    expect(normalizeDisplay({ hidden: ['due', 'inconnu'] }).hidden).toEqual(['due']);
    expect(normalizeDisplay({ fields: ['a', 'b', 'c', 'd', 'e', 'a'] }).fields).toHaveLength(4);
  });
  it('les lignes et les colonnes ne prennent jamais le même axe', () => {
    expect(normalizeDisplay({ lanes: 'person', columns: 'person' })).toMatchObject({ lanes: null, columns: 'person' });
    expect(sameDisplay(DEFAULT_DISPLAY, normalizeDisplay({}))).toBe(true);
  });
  it('champs à montrer et à additionner', () => {
    expect(extraFieldChoices(def, ['action', 'note']).map((f) => f.key)).toEqual(['urgent', 'domaine', 'jours', 'cout']);
    expect(sumChoices(def, ['action']).map((f) => f.key)).toEqual(['jours']);
    expect(sumOf([{ fields: { jours: 0.1 } }, { fields: { jours: 0.2 } }, { fields: {} }], 'jours')).toBe(0.3);
    expect(sumOf([{ fields: { jours: '3' } }], 'jours')).toBeNull();
  });
});

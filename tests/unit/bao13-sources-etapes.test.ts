/**
 * BAO-13 étape 2 — sources « Étapes du projet », nombres d'éléments et totaux du budget (logique pure, `sources.ts`).
 * Valeurs attendues écrites à la main. Méthode fournie avec étapes : cycle hybride 1.0.0 ; méthode sans étape : la méthode
 * de test des documents (méthode simple, `phases: []`).
 */
import { describe, expect, it } from 'vitest';
import type { Binding, ListBinding, TemplateSlot } from '../../src/core/contracts/api/documents';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { hybride_1_0_0 } from '../../src/core/methods/library';
import { buildRenderModel, parseDerivedSource, parseSource, PHASES_LIST, resolveScalar, sourceCatalog, validateBindings, methodWords, type DataContext } from '../../src/core/documents/sources';
import { noteMethod } from '../fixtures/documents/method';

const hyb = hybride_1_0_0 as MethodDefinition;
const docType = hyb.objectTypes.find((t) => t.key === 'document')!;

const project: Project = {
  id: 'p1', name: 'Refonte', code: 'PRJ', description: null, methodKey: hyb.key, methodVersion: hyb.version, status: 'active', currentPhase: 'conception',
  fields: {}, createdAt: '2026-09-01T08:00:00.000Z', updatedAt: '2026-09-01T08:00:00.000Z', rev: 1,
} as unknown as Project;

const PHASES = {
  rows: [
    { key: 'cadrage', label: 'Cadrage', status: 'passed' as const, milestone: 'Lancement décidé', plannedEnd: '2026-10-01', exitedAt: '2026-10-03T09:30:00.000Z' },
    { key: 'conception', label: 'Conception générale', status: 'active' as const, milestone: 'Conception validée', plannedEnd: '2026-11-15', exitedAt: null },
    { key: 'realisation', label: 'Réalisation itérative', status: 'pending' as const, milestone: 'Réalisation terminée', plannedEnd: null, exitedAt: null },
  ],
  current: 'Conception générale',
  milestone: 'Conception validée',
};

function ctxOf(over: Partial<DataContext> = {}, def: MethodDefinition = hyb): DataContext {
  return {
    def, project, methodName: def.name, doc: null, docType, items: [] as Item[],
    generation: { date: '2026-11-27', author: 'Camille', version: 1 },
    ...over,
  };
}

const ETAPES: ListBinding = {
  slot: 'etapes', kind: 'list', typeKey: '@etapes', label: 'Étapes du projet', filter: 'all',
  columns: [
    { column: 'etape', source: 'label', label: 'Étape' },
    { column: 'statut', source: 'status', label: 'Statut de l’étape' },
    { column: 'jalon', source: 'milestone', label: 'Jalon de sortie' },
    { column: 'fin_prevue', source: 'plannedEnd', label: 'Fin prévue' },
    { column: 'validee_le', source: 'exitedAt', label: 'Date de validation' },
  ],
};

/** Séparateur de milliers du noyau (`formatAmount`) : espace insécable. */
const nb = (t: string) => t.replace(/(\d) (\d{3})/g, '$1\u00a0$2');

describe('BAO-13 étape 2 — catalogue', () => {
  it('méthode avec étapes : catalogue d’avant inchangé en tête, puis étapes, nombres et budget à la fin', () => {
    const cat = sourceCatalog(hyb, docType);
    const before = [
      'project.name', 'project.code', 'project.description', 'project.method',
      ...hyb.projectFields.map((f) => `project.fields.${f.key}`),
      'doc.ref', 'doc.title', 'doc.state',
      ...docType.fields.map((f) => `doc.fields.${f.key}`),
      'generation.date', 'generation.author', 'generation.version',
    ];
    // Doc-B3 : « À rédiger dans le document » ajoutée après ; D-345 : « Colonne de la liste » en dernier.
    expect(cat.scalars.map((s) => s.source)).toEqual([...before, 'phases.current', 'phases.milestone', 'stats.overdue', 'stats.done', 'stats.open', 'budget.totals', 'redaction.texte', 'liste.colonne']);
    expect(cat.scalars.slice(-8, -2).map((s) => s.label)).toEqual([
      'Étapes — Étape actuelle', 'Étapes — Jalon à franchir',
      'Nombre d’éléments — En retard', 'Nombre d’éléments — Terminés', 'Nombre d’éléments — Ouverts',
      'Budget — Totaux du budget',
    ]);
    const types = hyb.objectTypes.filter((t) => t.key !== 'document').map((t) => t.key);
    // Doc-B3 : « Tableau à remplir dans le document » ajouté après les étapes.
    expect(cat.lists.map((l) => l.typeKey)).toEqual([...types, '@etapes', '@a_remplir']);
    expect(PHASES_LIST).toBe('@etapes');
    const etapes = cat.lists.at(-2)!;
    expect(etapes.label).toBe('Étapes du projet');
    expect(etapes.columns.map((c) => [c.source, c.label])).toEqual([
      ['label', 'Étape'], ['status', 'Statut de l’étape'], ['milestone', 'Jalon de sortie'], ['plannedEnd', 'Fin prévue'], ['exitedAt', 'Date de validation'],
    ]);
  });

  it('méthode sans étape : ni liste « Étapes du projet » ni valeur d’étape ; nombres et budget proposés', () => {
    const def = noteMethod();
    expect(def.phases).toEqual([]);
    const cat = sourceCatalog(def, def.objectTypes.find((t) => t.key === 'note')!);
    expect(cat.lists.map((l) => l.typeKey)).toEqual(['action', 'decision', 'reunion', '@a_remplir']);
    expect(cat.scalars.map((s) => s.source).filter((s) => s.startsWith('phases.'))).toEqual([]);
    expect(cat.scalars.slice(-6).map((s) => s.source)).toEqual(['stats.overdue', 'stats.done', 'stats.open', 'budget.totals', 'redaction.texte', 'liste.colonne']);
  });
});

describe('BAO-13 étape 2 — analyse et contrôle', () => {
  it('chemins dérivés reconnus ; chemins d’avant inchangés', () => {
    expect(parseDerivedSource('phases.current')).toEqual({ scope: 'phases', attr: 'current' });
    expect(parseDerivedSource('stats.overdue')).toEqual({ scope: 'stats', attr: 'overdue' });
    expect(parseDerivedSource('budget.totals')).toEqual({ scope: 'budget', attr: 'totals' });
    for (const bad of ['phases.x', 'stats', 'stats.overdue.x', 'budget.planned', 'project.name']) expect(parseDerivedSource(bad)).toBeNull();
    // `parseSource` ne change pas : les chemins dérivés n'y sont pas (aucun appelant d'avant ne les prend pour une donnée du projet).
    expect(parseSource('phases.current')).toBeNull();
    expect(parseSource('project.name')).toEqual({ scope: 'project', attr: 'name' });
  });

  const slots: TemplateSlot[] = [
    { slot: 'etapes', kind: 'list', columns: ['etape', 'statut', 'jalon', 'fin_prevue', 'validee_le'], occurrences: 1 },
    { slot: 'en_retard', kind: 'scalar', columns: [], occurrences: 1 },
  ];
  const ok: Binding[] = [ETAPES, { slot: 'en_retard', kind: 'scalar', source: 'stats.overdue', label: 'Nombre d’éléments — En retard' }];

  it('correspondances valides sur une méthode avec étapes', () => {
    expect(validateBindings(ok, slots, { def: hyb, docTypeKey: 'document' })).toEqual([]);
  });

  it('colonne inconnue d’« @etapes » : erreur', () => {
    const bad = [{ ...ETAPES, columns: [...ETAPES.columns.slice(0, 4), { column: 'validee_le', source: 'fields.x', label: 'X' }] }, ok[1]!];
    expect(validateBindings(bad, slots, { def: hyb, docTypeKey: 'document' })).toEqual([{ slot: 'etapes', severity: 'error', message: '« etapes.validee_le » : la donnée « X » n’est pas connue pour cette liste.', detail: 'fields.x' }]);
  });

  it('source dérivée inconnue : erreur', () => {
    const bad: Binding[] = [ETAPES, { slot: 'en_retard', kind: 'scalar', source: 'stats.retards', label: 'X' }];
    expect(validateBindings(bad, slots, { def: hyb, docTypeKey: 'document' })).toEqual([{ slot: 'en_retard', severity: 'error', message: '« en_retard » : la donnée « X » n’est pas connue de Project OS.', detail: 'stats.retards' }]);
  });

  it('méthode sans étape : une correspondance vers « @etapes » est signalée « type absent »', () => {
    const def = noteMethod();
    const issues = validateBindings([ETAPES], [slots[0]!], { def, docTypeKey: 'note' });
    expect(issues).toEqual([{ slot: 'etapes', severity: 'error', message: `« etapes » : le type d’élément « Étapes du projet » n’existe pas dans la méthode ${methodWords(def)}.`, detail: '@etapes' }]);
    const valeurs = validateBindings([{ slot: 'x', kind: 'scalar', source: 'phases.current', label: 'Étapes — Étape actuelle' }], [{ slot: 'x', kind: 'scalar', columns: [], occurrences: 1 }], { def, docTypeKey: 'note' });
    expect(valeurs).toEqual([{ slot: 'x', severity: 'error', message: `« x » : la méthode ${methodWords(def)} n’a aucune étape.`, detail: 'phases.current' }]);
  });
});

describe('BAO-13 étape 2 — résolution et modèle de rendu', () => {
  it('liste des étapes : une ligne par étape, clé = clé de l’étape, aucun élément ; statuts, jalons et dates', () => {
    const built = buildRenderModel([ETAPES], ctxOf({ phases: () => PHASES }));
    expect(built.rows.etapes).toEqual(['cadrage', 'conception', 'realisation']);
    const rows = built.model.lists.etapes!.rows.map((r) => [r.key, ...['etape', 'statut', 'jalon', 'fin_prevue', 'validee_le'].map((c) => r.cells[c]!.text)]);
    expect(rows).toEqual([
      ['cadrage', 'Cadrage', 'Passée', 'Lancement décidé', '01/10/2026', '03/10/2026'],
      ['conception', 'Conception générale', 'En cours', 'Conception validée', '15/11/2026', null],
      ['realisation', 'Réalisation itérative', 'À venir', 'Réalisation terminée', null, null],
    ]);
    expect(built.values['etapes[cadrage].validee_le']).toMatchObject({ text: '03/10/2026', itemId: null, source: 'exitedAt' });
    expect(built.missing.map((m) => [m.rowKey, m.column])).toEqual([['conception', 'validee_le'], ['realisation', 'fin_prevue'], ['realisation', 'validee_le']]);
  });

  it('filtres : « ouverts » = à venir et en cours ; « terminés » = passées', () => {
    const open = buildRenderModel([{ ...ETAPES, filter: 'open' }], ctxOf({ phases: () => PHASES }));
    expect(open.rows.etapes).toEqual(['conception', 'realisation']);
    const closed = buildRenderModel([{ ...ETAPES, filter: 'closed' }], ctxOf({ phases: () => PHASES }));
    expect(closed.rows.etapes).toEqual(['cadrage']);
    expect(closed.model.lists.etapes!.rows[0]!.cells.statut!.text).toBe('Passée');
  });

  it('étape actuelle et jalon à franchir ; aucune étape en cours : valeur absente', () => {
    const ctx = ctxOf({ phases: () => PHASES });
    expect(resolveScalar('phases.current', ctx)).toMatchObject({ text: 'Conception générale', reason: null, itemId: null });
    expect(resolveScalar('phases.milestone', ctx)).toMatchObject({ text: 'Conception validée', reason: null });
    const closed = ctxOf({ phases: () => ({ ...PHASES, current: null, milestone: null }) });
    expect(resolveScalar('phases.current', closed)).toMatchObject({ text: null, reason: 'Aucune étape en cours' });
  });

  it('étapes non lisibles par le compte (null) : aucune ligne, aucune valeur, jamais inventée', () => {
    const ctx = ctxOf({ phases: () => null });
    const built = buildRenderModel([ETAPES, { slot: 'x', kind: 'scalar', source: 'phases.current', label: 'Étapes — Étape actuelle' }], ctx);
    expect(built.rows.etapes).toEqual([]);
    expect(built.model.scalars.x!.text).toBeNull();
    expect(built.missing.map((m) => [m.slot, m.reason])).toEqual([
      ['etapes', 'Étapes du projet non lisibles par ce compte'],
      ['x', 'Étapes du projet non lisibles par ce compte'],
    ]);
  });

  it('méthode sans étape : une correspondance d’avant vers « @etapes » reste vide et signalée « type absent »', () => {
    const def = noteMethod();
    const built = buildRenderModel([ETAPES], ctxOf({ phases: () => PHASES }, def));
    expect(built.rows.etapes).toEqual([]);
    expect(built.missing).toEqual([{ slot: 'etapes', rowKey: null, column: null, label: 'Étapes du projet', reason: `Ce type d’élément n’existe pas dans la méthode ${methodWords(def)}` }]);
  });

  it('nombres d’éléments : rendus tels quels ; non lisibles : absents', () => {
    const ctx = ctxOf({ counts: () => ({ overdue: 2, done: 0, open: 5 }) });
    expect(resolveScalar('stats.overdue', ctx).text).toBe('2');
    expect(resolveScalar('stats.done', ctx).text).toBe('0');
    expect(resolveScalar('stats.open', ctx).text).toBe('5');
    expect(resolveScalar('stats.open', ctxOf({ counts: () => null }))).toMatchObject({ text: null, reason: 'Nombres d’éléments non lisibles par ce compte' });
  });

  it('totaux du budget : phrase du budget ; compte qui ne lit pas tout le budget : rien (texte vide, aucune valeur absente signalée)', () => {
    const full = ctxOf({ budget: () => ({ configured: true, currency: '€', amounts: [{ label: 'prévu', value: 120000 }, { label: 'commandé', value: 104000 }, { label: 'payé', value: 98500 }] }) });
    expect(resolveScalar('budget.totals', full).text).toBe(nb('Budget : prévu 120 000,00 €, commandé 104 000,00 €, payé 98 500,00 €'));
    const b: Binding = { slot: 'totaux_du_budget', kind: 'scalar', source: 'budget.totals', label: 'Budget — Totaux du budget' };
    const omitted = buildRenderModel([b], ctxOf({ budget: () => null }));
    expect(omitted.model.scalars.totaux_du_budget!.text).toBe('');
    expect(omitted.missing).toEqual([]);
    expect(JSON.stringify(omitted)).not.toMatch(/budget du projet|lit pas/i);
    const none = buildRenderModel([b], ctxOf({ budget: () => ({ configured: false }) }));
    expect(none.missing.map((m) => m.reason)).toEqual(['Budget non configuré dans la méthode du projet']);
  });
});
